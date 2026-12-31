// The wording and layout side of a thank-you letter: fills a Word template for one gift, and joins several filled letters.
// The fill-in rules are the same as in ../generate-acknowledgment/index.ts. If one changes, change the other too.

import JSZip from "npm:jszip@3.10.1";

function base64url(bytes: ArrayBuffer) {
  let str = "";
  for (const b of new Uint8Array(bytes)) str += String.fromCharCode(b);
  return btoa(str);
}

// ---------- Docx template merge ----------

const OPTIONAL_BLANK_TOKENS = new Set(["ADDRESS_LINE_2", "RECIPIENT_ADDRESS_LINE2", "RETURN_ADDRESS_LINE2"]);

function paragraphText(paragraphXml: string): string {
  const matches = [...paragraphXml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)];
  return matches.map((m) => m[1]).join("");
}

function buildRunXml(rPrXml: string, text: string): string {
  const lines = text.split("\n");
  return lines
    .map((line, i) => {
      const t = `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`;
      return i === 0 ? `<w:r>${rPrXml}${t}</w:r>` : `<w:r>${rPrXml}<w:br/>${t}</w:r>`;
    })
    .join("");
}

function escapeXml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Replace every {{Token}} paragraph-by-paragraph. Each paragraph's runs are collapsed into
// one run (losing any mid-paragraph bold/italic switches) so a token split across Word's
// auto-generated run boundaries still resolves correctly -- these templates don't use
// mid-paragraph formatting, so the tradeoff is safe here.
function fillDocumentXml(documentXml: string, variables: Record<string, string>): { xml: string; missing: string[] } {
  const missing: string[] = [];
  const filled = documentXml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, (paragraphXml) => {
    const text = paragraphText(paragraphXml);
    const tokenMatches = [...text.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)];
    if (tokenMatches.length === 0) return paragraphXml;

    // whole-paragraph optional blank line (e.g. a lone {{ADDRESS_LINE_2}})
    if (tokenMatches.length === 1 && text.trim() === `{{${tokenMatches[0][1].trim()}}}` && OPTIONAL_BLANK_TOKENS.has(tokenMatches[0][1].trim())) {
      const value = variables[tokenMatches[0][1].trim()] ?? "";
      if (!value.trim()) return "";
    }

    let replaced = text;
    for (const [, rawToken] of tokenMatches) {
      const token = rawToken.trim();
      if (!(token in variables)) {
        missing.push(token);
        continue;
      }
      replaced = replaced.split(`{{${rawToken}}}`).join(variables[token]);
    }
    if (missing.length) return paragraphXml;

    const pPrMatch = paragraphXml.match(/<w:pPr>[\s\S]*?<\/w:pPr>/);
    const pPr = pPrMatch ? pPrMatch[0] : "";
    const rPrMatch = pPr.match(/<w:rPr>[\s\S]*?<\/w:rPr>/);
    const rPr = rPrMatch ? rPrMatch[0] : "";
    return `<w:p>${pPr}${buildRunXml(rPr, replaced)}</w:p>`;
  });
  return { xml: filled, missing: [...new Set(missing)] };
}

export async function mergeDocxTemplate(templateBytes: Uint8Array, variables: Record<string, string>) {
  const zip = await JSZip.loadAsync(templateBytes);
  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) throw new Error("Template is not a valid .docx (missing word/document.xml)");
  const documentXml = await docXmlFile.async("string");

  const { xml, missing } = fillDocumentXml(documentXml, variables);
  if (missing.length) {
    throw new Error(`Template variable(s) could not be filled: ${missing.join(", ")}`);
  }

  zip.file("word/document.xml", xml);
  const outBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return { bytes: outBytes };
}

// ---------- Donor name / greeting / address logic ----------

function lastNameOf(fullName: string) {
  const parts = (fullName || "").trim().split(/\s+/);
  return parts[parts.length - 1] || "";
}

function resolveDonorNameAndGreeting(donor: any) {
  const isOrg = ["Organization", "Corporate", "Foundation"].includes(donor.account_type);
  let donorName: string;
  let defaultGreeting: string;

  if (isOrg) {
    donorName = donor.formal_name;
    defaultGreeting = `Friends at ${donor.formal_name}`;
  } else if (donor.joint_donor_name) {
    const last = lastNameOf(donor.formal_name);
    const first = donor.informal_first_name || donor.formal_name.replace(new RegExp(`\\s*${last}$`), "");
    donorName = `${first} and ${donor.joint_donor_name} ${last}`.replace(/\s+/g, " ").trim();
    defaultGreeting = `${first} and ${donor.joint_donor_name}`;
  } else {
    donorName = donor.formal_name;
    defaultGreeting = donor.informal_first_name || donor.formal_name;
  }

  const greeting = donor.preferred_letter_greeting || defaultGreeting;
  return { donorName, greeting };
}

function addressLines(donor: any) {
  if (donor.mailing_address_line1 && donor.mailing_city && donor.mailing_state && donor.mailing_zip) {
    return {
      line1: donor.mailing_address_line1,
      line2: donor.mailing_address_line2 || "",
      city: donor.mailing_city,
      state: donor.mailing_state,
      zip: donor.mailing_zip,
      complete: true,
    };
  }
  return { line1: donor.address || "", line2: "", city: "", state: "", zip: "", complete: false };
}

export function formatDate(d: Date) {
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

function formatAmount(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n || 0);
}

export function buildVariableMap(donation: any, donor: any, settings: any, overrides: any) {
  const { donorName, greeting: defaultGreeting } = resolveDonorNameAndGreeting(donor);
  const greeting = overrides?.greeting || defaultGreeting;
  const mailingName = overrides?.mailingName || donorName;
  const addr = addressLines(donor);
  const letterDate = overrides?.letterDate ? new Date(overrides.letterDate) : new Date();
  const contribDate = donation.date ? new Date(donation.date) : letterDate;
  const signerName = overrides?.signerName || donation.signer_name || settings?.default_signer_name || "Ken Underwood";
  const signerTitle = overrides?.signerTitle || donation.signer_title || settings?.default_signer_title || "President";

  const addressBlock = [addr.line1, addr.line2, [addr.city, addr.state, addr.zip].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join("\n");

  // The gift is written into a sentence ("your donation of two bottles of wine"), so it goes in lower case; ALL-CAPS words (DVD, USB) are left alone.
  const giftWording = (t: unknown) => String(t || "").trim().split(/(\s+)/).map((w) => (/^[A-Z0-9&.'-]{2,}$/.test(w) && /[A-Z]{2}/.test(w) ? w : w.toLowerCase())).join("");
  const vars: Record<string, string> = {
    DonorName: mailingName,
    Address: addressBlock,
    Name: greeting,
    Amount: formatAmount(donation.amount),
    Date: formatDate(contribDate),
    "Restricted Purpose / Project": donation.event_name || donation.donation_notes || "",
    "Name of Honoree": donation.honoree_name || donation.memorial_recipient || "",
    "Description of Donated Goods/Services": giftWording(donation.in_kind_description),
    "Event Sentence": overrides?.eventSentence || "",
    "Estimated Value": donation.in_kind_value != null ? formatAmount(donation.in_kind_value) : "",

    LETTER_DATE: formatDate(letterDate),
    DONOR_NAME: mailingName,
    GREETING: greeting,
    ADDRESS_LINE_1: addr.line1,
    ADDRESS_LINE_2: addr.line2,
    CITY: addr.city,
    STATE: addr.state,
    ZIP: addr.zip,
    CONTRIBUTION_DATE: formatDate(contribDate),
    CONTRIBUTION_AMOUNT: formatAmount(donation.amount),
    CONTRIBUTION_TYPE: donation.acknowledgment_type || donation.type || "",
    MEMBERSHIP_LEVEL: donation.membership_level || "",
    MEMBERSHIP_START_DATE: donation.membership_start_date ? formatDate(new Date(donation.membership_start_date)) : "",
    MEMBERSHIP_EXPIRATION_DATE: donation.membership_expiration_date ? formatDate(new Date(donation.membership_expiration_date)) : "",
    EVENT_NAME: donation.event_name || "",
    SPONSORSHIP_LEVEL: donation.sponsorship_level || "",
    BRICK_INSCRIPTION: donation.brick_inscription || "",
    MEMORIAL_NAME: donation.memorial_recipient || "",
    HONOREE_NAME: donation.honoree_name || "",
    IN_KIND_DESCRIPTION: giftWording(donation.in_kind_description),
    EVENT_SENTENCE: overrides?.eventSentence || "",
    TAX_DEDUCTIBLE_AMOUNT: donation.tax_deductible_amount != null ? formatAmount(donation.tax_deductible_amount) : "",
    GOODS_SERVICES_VALUE: donation.goods_services_value != null ? formatAmount(donation.goods_services_value) : "",
    SIGNER_NAME: signerName,
    SIGNER_TITLE: signerTitle,

    RETURN_ADDRESS_LINE1: settings?.org_legal_name || "North Star House",
    RETURN_ADDRESS_LINE2: settings?.return_address_line1 || "",
    RETURN_ADDRESS_CITY_STATE_ZIP: [settings?.return_address_city, settings?.return_address_state, settings?.return_address_zip]
      .filter(Boolean)
      .join(", "),
    RECIPIENT_NAME: mailingName,
    RECIPIENT_ADDRESS_LINE1: addr.line1,
    RECIPIENT_ADDRESS_LINE2: addr.line2,
    RECIPIENT_CITY_STATE_ZIP: [addr.city, addr.state, addr.zip].filter(Boolean).join(", "),
  };

  return { vars, donorName, greeting, mailingName, addressComplete: addr.complete, letterDate };
}

// ---------- Several letters in one document ----------

// Joins already-merged letters into one .docx, each as its own section so it keeps its own header, footer and margins.
// All letter templates share the same styles and fonts, so those come from the first letter; pictures, headers and footers
// are copied over under new names (the same picture is only stored once).
export async function combineDocx(letters: Uint8Array[]): Promise<Uint8Array> {
  const out = await JSZip.loadAsync(letters[0]);
  const text = (zip: any, path: string) => zip.file(path).async("string") as Promise<string>;
  const stored = new Map<string, string>(); // part fingerprint -> its name in the combined file
  let relCount = 0, partCount = 0;
  let docXml = await text(out, "word/document.xml");
  const bodyOpen = docXml.indexOf(">", docXml.indexOf("<w:body")) + 1;
  const head = docXml.slice(0, bodyOpen);
  const newRels: string[] = [];
  const newTypes: string[] = [];
  const bodies: string[] = [];

  const resolveTarget = (t: string) => (t.startsWith("/") ? t.slice(1) : "word/" + t);
  const relTags = (xml: string) => [...xml.matchAll(/<Relationship\b[^>]*?\/?>/g)].map((m) => m[0]);
  const attr = (tag: string, name: string) => (tag.match(new RegExp(`\\b${name}="([^"]*)"`)) || [])[1] || "";

  async function copyMedia(zip: any, target: string) {
    const bytes: Uint8Array = await zip.file(resolveTarget(target)).async("uint8array");
    const digest = base64url(await crypto.subtle.digest("SHA-256", bytes));
    let name = stored.get(digest);
    if (!name) {
      name = `media/combined${++partCount}.${target.split(".").pop()}`;
      out.file("word/" + name, bytes);
      stored.set(digest, name);
    }
    return name;
  }

  for (let i = 0; i < letters.length; i++) {
    const zip = i === 0 ? await JSZip.loadAsync(letters[0]) : await JSZip.loadAsync(letters[i]);
    const xml = await text(zip, "word/document.xml");
    let body = xml.slice(xml.indexOf(">", xml.indexOf("<w:body")) + 1, xml.lastIndexOf("</w:body>"));
    const idMap = new Map<string, string>();
    for (const tag of relTags(await text(zip, "word/_rels/document.xml.rels"))) {
      const id = attr(tag, "Id"), type = attr(tag, "Type"), target = attr(tag, "Target");
      const kind = type.split("/").pop() || "";
      if (!["image", "header", "footer", "hyperlink"].includes(kind)) continue;
      const newId = `rIdC${++relCount}`;
      let newTarget = target;
      if (kind === "image") newTarget = await copyMedia(zip, target);
      if (kind === "header" || kind === "footer") {
        const relPath = `word/_rels/${target}.rels`;
        const partXml = await text(zip, resolveTarget(target));
        let partRels = zip.file(relPath) ? await text(zip, relPath) : "";
        for (const rt of relTags(partRels)) {
          if (attr(rt, "Type").endsWith("/image")) {
            partRels = partRels.replace(rt, rt.replace(`Target="${attr(rt, "Target")}"`, `Target="${await copyMedia(zip, attr(rt, "Target"))}"`));
          }
        }
        newTarget = `${kind}C${++partCount}.xml`;
        out.file("word/" + newTarget, partXml);
        if (partRels) out.file(`word/_rels/${newTarget}.rels`, partRels);
        newTypes.push(`<Override PartName="/word/${newTarget}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}+xml"/>`);
      }
      idMap.set(id, newId);
      newRels.push(`<Relationship Id="${newId}" Type="${type}" Target="${newTarget}"${/TargetMode="External"/.test(tag) ? ' TargetMode="External"' : ""}/>`);
    }
    body = body.replace(/\b(r:(?:id|embed|link|pict))="([^"]+)"/g, (m, a, id) => (idMap.has(id) ? `${a}="${idMap.get(id)}"` : m));

    if (i < letters.length - 1) {
      // The closing section settings of every letter but the last go inside its final paragraph, which starts the next
      // letter on a new page without adding a blank line that could spill onto an extra page.
      const at = body.lastIndexOf("<w:sectPr");
      const sect = body.slice(at, body.lastIndexOf("</w:sectPr>") + "</w:sectPr>".length);
      let content = body.slice(0, at);
      const last = content.lastIndexOf("<w:p>") > content.lastIndexOf("<w:p ") ? content.lastIndexOf("<w:p>") : content.lastIndexOf("<w:p ");
      const tail = content.slice(last);
      if (last >= 0 && /^<w:p\b[^>]*[^/]?>[\s\S]*<\/w:p>\s*$/.test(tail) && !/^<w:p\b[^>]*\/>/.test(tail)) {
        const withSect = /^<w:p\b[^>]*>\s*<w:pPr>/.test(tail)
          ? tail.replace(/<w:rPr>[\s\S]*?<\/w:rPr>\s*<\/w:pPr>|<\/w:pPr>/, (m) => m.replace("</w:pPr>", sect + "</w:pPr>"))
          : tail.replace(/^(<w:p\b[^>]*>)/, `$1<w:pPr>${sect}</w:pPr>`);
        content = content.slice(0, last) + withSect;
      } else {
        content += `<w:p><w:pPr>${sect}</w:pPr></w:p>`;
      }
      body = content;
    }
    bodies.push(body);
  }

  docXml = head + bodies.join("") + "</w:body></w:document>";
  // each picture needs its own drawing id
  let drawing = 0;
  docXml = docXml.replace(/<wp:docPr\b([^>]*?)\bid="[^"]*"/g, (_m, a) => `<wp:docPr${a}id="${++drawing}"`);
  out.file("word/document.xml", docXml);

  const relsPath = "word/_rels/document.xml.rels";
  out.file(relsPath, (await text(out, relsPath)).replace("</Relationships>", newRels.join("") + "</Relationships>"));
  const ctPath = "[Content_Types].xml";
  out.file(ctPath, (await text(out, ctPath)).replace("</Types>", newTypes.join("") + "</Types>"));
  return out.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
}
