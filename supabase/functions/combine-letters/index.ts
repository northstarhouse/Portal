// Puts several thank-you letters into one editable Google Doc, one letter per page, in the same Drive month folder
// the single letters go to. Used by "Open Letters as One Google Doc" on Acknowledgments to Process.
// Nothing is written back to the donations rows, and the single PDFs are left alone.
//
// POST body: { donationIds: string[] }
//        or { brickDonationIds: string[] } -> one letter thanking one donor for all of those bricks together, plus an envelope,
//           each as its own Google Doc.

import JSZip from "npm:jszip@3.10.1";
import { getDriveAccessToken } from "./google-auth.ts";
import { buildVariableMap, combineDocx, formatDate, mergeDocxTemplate } from "./letters.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const TZ = "America/Los_Angeles";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-app-token",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS_HEADERS } });
}

const sbHeaders = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };

async function sbGet(path: string) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: sbHeaders });
  if (!res.ok) throw new Error(`Could not read the gift details (${res.status})`);
  return res.json();
}

async function fetchTemplate(path: string): Promise<Uint8Array> {
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/acknowledgment-templates/${path}`, { headers: sbHeaders });
  if (!res.ok) throw new Error(`Could not load template "${path}" (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

// "This will be used at our upcoming event NAME on DATE." for an in-kind gift attached to an event (same as generate-acknowledgment).
async function buildEventSentence(donation: any, today: string): Promise<string> {
  const name = String(donation.event_name || "").trim();
  if (!name || donation.acknowledgment_type !== "In-Kind Donation") return "";
  let ymd = "";
  try {
    const ec = await sbGet(`events_committee?name=eq.${encodeURIComponent(name)}&select=date&limit=1`);
    if (ec[0]?.date) ymd = String(ec[0].date).slice(0, 10);
    if (!ymd) {
      const se = await sbGet(`site_events?title=eq.${encodeURIComponent(name)}&date_tbd=eq.false&select=start_at&limit=1`);
      if (se[0]?.start_at) ymd = new Date(se[0].start_at).toLocaleDateString("en-CA", { timeZone: TZ });
    }
  } catch (_e) { /* no date found: the sentence just leaves it out */ }
  if (!ymd) return ` This will be used at our upcoming event ${name}.`;
  const when = formatDate(new Date(ymd + "T12:00:00"));
  return ymd >= today ? ` This will be used at our upcoming event ${name} on ${when}.` : ` This was used at our event ${name} on ${when}.`;
}

async function monthFolder(settings: any, today: string, token: string) {
  const root = settings.output_folder_id;
  if (!root) throw new Error("No Drive folder is set for letters (Acknowledgment Templates > Output Folder ID)");
  const name = new Date(today + "T12:00:00Z").toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  const q = `name='${name}' and mimeType='application/vnd.google-apps.folder' and '${root}' in parents and trashed=false`;
  const found = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&includeItemsFromAllDrives=true&supportsAllDrives=true&fields=files(id)`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!found.ok) throw new Error(`Drive folder lookup failed (${found.status})`);
  let id = (await found.json()).files?.[0]?.id;
  if (!id) {
    const made = await fetch("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: [root] }),
    });
    if (!made.ok) throw new Error(`Drive folder could not be created (${made.status})`);
    id = (await made.json()).id;
  }
  return { id: id as string, label: `${settings.output_folder_name || "Acknowledgements"} / ${name}` };
}

async function uploadAsGoogleDoc(name: string, bytes: Uint8Array, folderId: string, token: string) {
  const boundary = `nsh-${crypto.randomUUID()}`;
  const meta = { name, parents: [folderId], mimeType: "application/vnd.google-apps.document" };
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
    `--${boundary}\r\nContent-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document\r\n\r\n`,
    bytes,
    `\r\n--${boundary}--`,
  ]);
  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink",
    { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}` }, body },
  );
  if (!res.ok) throw new Error(`Google Drive did not accept the document (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as { id: string; webViewLink: string };
}

async function combineLetters(ids: string[]) {
  const wanted = [...new Set(ids.map(String))];
  if (wanted.length === 0) throw new Error("No letters were selected");
  if (wanted.length > 40) throw new Error("Please choose 40 letters or fewer at a time");
  if (!wanted.every((id) => /^[0-9a-f-]{36}$/i.test(id))) throw new Error("Unrecognized gift");

  const [settingsRows, donations, templates] = await Promise.all([
    sbGet("acknowledgment_settings?select=*&limit=1"),
    sbGet(`donations?id=in.(${wanted.join(",")})&select=*`),
    sbGet("acknowledgment_templates?select=*"),
  ]);
  const settings = settingsRows[0] || {};
  const donorIds = [...new Set(donations.map((d: any) => d.donor_id).filter(Boolean))];
  const donors = donorIds.length ? await sbGet(`donors?id=in.(${donorIds.join(",")})&select=*`) : [];
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });

  const files = new Map<string, Uint8Array>();
  const letters: Uint8Array[] = [];
  const skipped: { name: string; reason: string }[] = [];
  for (const id of wanted) { // keeps the order they were selected in
    const donation = donations.find((d: any) => d.id === id);
    const donor = donation && donors.find((d: any) => d.id === donation.donor_id);
    if (!donor) { skipped.push({ name: "Unknown donor", reason: "gift or donor not found" }); continue; }
    const type = donation.type === "Sponsorship" ? "Sponsorship" : donation.acknowledgment_type;
    const template = templates.find((t: any) => t.acknowledgment_type === type && t.active && t.letter_storage_path);
    if (!template) { skipped.push({ name: donor.formal_name, reason: type ? `no letter template for ${type}` : "no type set yet" }); continue; }
    try {
      const gift = { ...donation, acknowledgment_type: type };
      const { vars } = buildVariableMap(gift, donor, settings, { letterDate: today, eventSentence: await buildEventSentence(gift, today) });
      const path = template.letter_storage_path;
      if (!files.has(path)) files.set(path, await fetchTemplate(path));
      letters.push((await mergeDocxTemplate(files.get(path)!, vars)).bytes);
    } catch (err: any) {
      skipped.push({ name: donor.formal_name, reason: err.message || String(err) });
    }
  }
  if (letters.length === 0) throw new Error("None of these letters could be made: " + skipped.map((s) => `${s.name} (${s.reason})`).join("; "));

  const combined = await combineDocx(letters);
  const token = await getDriveAccessToken();
  const folder = await monthFolder(settings, today, token);
  const docName = `${today} - Thank-You Letters (${letters.length})`;
  const doc = await uploadAsGoogleDoc(docName, combined, folder.id, token);
  return { docName, docUrl: doc.webViewLink, docFileId: doc.id, folderPath: folder.label, count: letters.length, skipped };
}

const COUNT_WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

async function brickLetter(ids: string[]) {
  const wanted = [...new Set(ids.map(String))];
  if (wanted.length < 2 || wanted.length > 10 || !wanted.every((id) => /^[0-9a-f-]{36}$/i.test(id))) throw new Error("Choose 2 to 10 brick gifts");
  const [settingsRows, gifts, templates] = await Promise.all([
    sbGet("acknowledgment_settings?select=*&limit=1"),
    sbGet(`donations?id=in.(${wanted.join(",")})&type=eq.Brick%20Purchase&select=*`),
    sbGet("acknowledgment_templates?acknowledgment_type=eq.Brick%20Purchase&select=*"),
  ]);
  const settings = settingsRows[0] || {};
  if (gifts.length !== wanted.length) throw new Error("Some of these are not brick purchases");
  if (new Set(gifts.map((g: any) => g.donor_id)).size !== 1) throw new Error("These bricks are from different donors");
  if (new Set(gifts.map((g: any) => g.date)).size !== 1) throw new Error("These bricks were bought on different days");
  const donor = (await sbGet(`donors?id=eq.${gifts[0].donor_id}&select=*`))[0];
  const template = templates[0];
  if (!donor || !template?.letter_storage_path || !template?.envelope_storage_path) throw new Error("Donor or template not found");

  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const total = gifts.reduce((sum: number, g: any) => sum + Number(g.amount || 0), 0);
  const { vars, addressComplete } = buildVariableMap({ ...gifts[0], amount: total }, donor, settings, { letterDate: today });
  if (!addressComplete) throw new Error("This donor does not have a complete mailing address");
  const cityLine = `${donor.mailing_city}, ${donor.mailing_state} ${donor.mailing_zip}`;
  vars.Address = [donor.mailing_address_line1, donor.mailing_address_line2, cityLine].filter(Boolean).join("\n");
  vars.RECIPIENT_CITY_STATE_ZIP = cityLine;
  vars.RETURN_ADDRESS_CITY_STATE_ZIP = `${settings.return_address_city}, ${settings.return_address_state} ${settings.return_address_zip}`;

  const zip = await JSZip.loadAsync((await mergeDocxTemplate(await fetchTemplate(template.letter_storage_path), vars)).bytes);
  let xml = await zip.file("word/document.xml")!.async("string");
  const swap = (from: string, to: string) => {
    if (xml.split(from).length !== 2) throw new Error("The brick letter template wording has changed, so this letter needs to be written by hand");
    xml = xml.split(from).join(to);
  };
  const money = "$" + total.toLocaleString("en-US", { minimumFractionDigits: total % 1 ? 2 : 0 });
  swap(`with your gift of ${vars.Amount}, received on`, `with ${COUNT_WORDS[gifts.length]} brick purchases totaling ${money}, received`);
  swap("Your brick represents a lasting", "Your bricks represent a lasting");
  // the letter's table has white cells and lines that can cover the letterhead photo behind it
  xml = xml.replace(/w:fill="ffffff"/g, 'w:fill="auto"').replace(/w:color="ffffff" w:space="0" w:sz="8" w:val="single"/g, 'w:val="nil"');
  zip.file("word/document.xml", xml);
  const letterBytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  const envelopeBytes = (await mergeDocxTemplate(await fetchTemplate(template.envelope_storage_path), vars)).bytes;

  const token = await getDriveAccessToken();
  const folder = await monthFolder(settings, today, token);
  const letter = await uploadAsGoogleDoc(`${today} - ${vars.DonorName} - Letter for ${COUNT_WORDS[gifts.length]} bricks`, letterBytes, folder.id, token);
  const envelope = await uploadAsGoogleDoc(`${today} - ${vars.DonorName} - Envelope (new)`, envelopeBytes, folder.id, token);
  return { letterUrl: letter.webViewLink, letterFileId: letter.id, envelopeUrl: envelope.webViewLink, envelopeFileId: envelope.id, folderPath: folder.label };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ success: false, error: "Unsupported method" }, 405);
  try {
    const body = await req.json();
    if (Array.isArray(body.brickDonationIds)) return json({ success: true, ...(await brickLetter(body.brickDonationIds)) });
    return json({ success: true, ...(await combineLetters(Array.isArray(body.donationIds) ? body.donationIds : [])) });
  } catch (err: any) {
    return json({ success: false, error: err.message || String(err) }, 500);
  }
});
