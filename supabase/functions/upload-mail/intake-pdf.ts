// The Volunteer Intake Form as a PDF, laid out like North Star House's paper form (page 1: the three tables; page 2: the waiver,
// agreements and signature) with the logo band and footer. Drawn directly (no Google Docs conversion) so it looks the same everywhere.
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";

const GOLD_TITLE = rgb(0.478, 0.361, 0.039);
const BROWN = rgb(0.42, 0.322, 0.196); // #6b5232
const GOLD = rgb(0.533, 0.424, 0.267); // #886c44
const INK = rgb(0.1, 0.09, 0.08);
const GRAY = rgb(0.33, 0.31, 0.28);
const W = 612, H = 792, ML = 72, TW = 468;

// The built-in fonts only know Latin-1 plus a few punctuation marks; anything else becomes "?" instead of failing the whole PDF.
const clean = (s: unknown) => String(s == null ? "" : s).replace(/\r/g, "").replace(/\t/g, " ").replace(/[^\n\x20-\x7E\xA0-\xFF‘’“”–—•…]/g, "?");

export type IntakeFonts = { regular?: Uint8Array; bold?: Uint8Array; italic?: Uint8Array; script?: Uint8Array };

export async function intakePdf(a: Record<string, any>, logoUrl: string, fonts: IntakeFonts = {}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Volunteer Intake Form");
  pdf.setAuthor("North Star Historic Conservancy");
  // Cardo (the Portal's serif) when its font files were supplied; otherwise the built-in Times.
  pdf.registerFontkit(fontkit);
  const emb = async (bytes: Uint8Array | undefined, fallback: any) => { try { return bytes ? await pdf.embedFont(bytes, { subset: true }) : await pdf.embedFont(fallback); } catch { return await pdf.embedFont(fallback); } };
  const serif = await emb(fonts.regular, StandardFonts.TimesRoman);
  const bold = await emb(fonts.bold, StandardFonts.TimesRomanBold);
  const ital = await emb(fonts.italic, StandardFonts.TimesRomanItalic);
  const boldItal = bold;
  const script = await emb(fonts.script, StandardFonts.TimesRomanItalic);
  let logo: any = null;
  try {
    const r = await fetch(logoUrl);
    if (r.ok) { const b = new Uint8Array(await r.arrayBuffer()); try { logo = await pdf.embedPng(b); } catch { logo = await pdf.embedJpg(b); } }
  } catch { /* the band is drawn without a logo */ }

  const val = (id: string) => { const x = a[id]; return clean(Array.isArray(x) ? x.join(", ") : x).trim(); };
  const dateTxt = (d: unknown) => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[2]}/${m[3]}/${m[1]}` : clean(d); };

  const wrap = (text: string, font: any, size: number, width: number): string[] => {
    const out: string[] = [];
    for (const para of clean(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const t = line ? line + " " + word : word;
        if (font.widthOfTextAtSize(t, size) <= width) { line = t; continue; }
        if (line) out.push(line);
        line = word;
        while (font.widthOfTextAtSize(line, size) > width) { // a single very long word
          let i = line.length - 1; while (i > 1 && font.widthOfTextAtSize(line.slice(0, i), size) > width) i--;
          out.push(line.slice(0, i)); line = line.slice(i);
        }
      }
      out.push(line);
    }
    return out;
  };
  const center = (page: any, text: string, font: any, size: number, y: number, color = INK) =>
    page.drawText(text, { x: (W - font.widthOfTextAtSize(text, size)) / 2, y, size, font, color });

  const footer = (page: any) => center(page, "North Star Historic Conservancy  ·  P.O. Box 1538, Grass Valley, CA 95945  ·  www.NorthStarHouse.org  ·  530-477-7126", serif, 8, 32, GRAY);

  // table: rows of [label, answer, minHeight]; returns the y below it
  const table = (page: any, top: number, rows: [string, string, number?][]) => {
    const lw = Math.round(TW * 0.43), size = 11.5, pad = 7, lead = 14;
    let y = top;
    for (const [label, answer, minH] of rows) {
      const ll = wrap(label, serif, size, lw - pad * 2), al = wrap(answer, serif, size, TW - lw - pad * 2);
      const h = Math.max(minH || 0, Math.max(ll.length, al.length || 1) * lead + pad * 2 - 2, 28);
      page.drawRectangle({ x: ML, y: y - h, width: lw, height: h, borderColor: INK, borderWidth: 0.8, color: rgb(0.98, 0.965, 0.94) });
      page.drawRectangle({ x: ML + lw, y: y - h, width: TW - lw, height: h, borderColor: INK, borderWidth: 0.8 });
      ll.forEach((t, i) => page.drawText(t, { x: ML + pad, y: y - pad - 10 - i * lead, size, font: serif, color: GRAY }));
      al.forEach((t, i) => page.drawText(t, { x: ML + lw + pad, y: y - pad - 10 - i * lead, size, font: serif, color: INK }));
      y -= h;
    }
    return y;
  };
  const heading = (page: any, text: string, y: number, note = "") => {
    const size = 13;
    const full = text + (note ? " " + note : "");
    const x = (W - (bold.widthOfTextAtSize(text, size) + (note ? serif.widthOfTextAtSize(" " + note, size - 1) : 0))) / 2;
    page.drawText(text, { x, y, size, font: bold, color: INK });
    if (note) page.drawText(" " + note, { x: x + bold.widthOfTextAtSize(text, size), y, size: size - 1, font: serif, color: INK });
    void full;
  };

  // ---------- page 1 ----------
  const p1 = pdf.addPage([W, H]);
  p1.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: BROWN });
  p1.drawRectangle({ x: 0, y: H - 13, width: W, height: 3, color: GOLD });
  center(p1, "Volunteer Intake Form", bold, 31, H - 96, GOLD_TITLE);
  heading(p1, "Personal Information", H - 132);
  let y = table(p1, H - 144, [["Full Name:", val("vi_name")], ["Phone Number:", val("vi_phone")], ["Email:", val("vi_email")], ["Address:", val("vi_address")], ["Date of Birth:", dateTxt(a.vi_dob)]]);
  heading(p1, "Emergency Contact Information", y - 30);
  y = table(p1, y - 42, [["Primary Contact Name:", val("vi_ec_name")], ["Relationship:", val("vi_ec_rel")], ["Phone Number:", val("vi_ec_phone")]]);
  heading(p1, "Medical Information", y - 30, "(Optional but Recommended)");
  y = table(p1, y - 42, [
    ["Do you have any medical conditions we should be aware of? (e.g., asthma, diabetes, epilepsy)", val("vi_med"), 80],
    ["Are you allergic to any medications or substances?", val("vi_allergy"), 64],
    ["Do you require any special accommodations?", val("vi_access"), 64],
  ]);
  const off = "For Office Use Only: ";
  const ox = ML + 40;
  p1.drawText(off, { x: ox, y: y - 24, size: 10, font: boldItal, color: INK });
  const rx = ox + boldItal.widthOfTextAtSize(off, 10);
  p1.drawText("Received by:", { x: rx, y: y - 24, size: 10, font: ital, color: INK });
  p1.drawLine({ start: { x: rx + 62, y: y - 26 }, end: { x: rx + 150, y: y - 26 }, thickness: 0.6, color: INK });
  p1.drawText("Processed Date:", { x: rx + 160, y: y - 24, size: 10, font: ital, color: INK });
  p1.drawLine({ start: { x: rx + 232, y: y - 26 }, end: { x: rx + 300, y: y - 26 }, thickness: 0.6, color: INK });
  footer(p1);

  // ---------- page 2 ----------
  const p2 = pdf.addPage([W, H]);
  p2.drawRectangle({ x: 0, y: H - 96, width: W, height: 96, color: BROWN });
  p2.drawRectangle({ x: 0, y: H - 100, width: W, height: 4, color: GOLD });
  if (logo) { const lh = 52, lw = (logo.width / logo.height) * lh; p2.drawImage(logo, { x: (W - lw) / 2, y: H - 74, width: lw, height: lh }); }
  else center(p2, "North Star House", bold, 22, H - 62, rgb(1, 1, 1));

  y = H - 130;
  const size = 11, lead = 15;
  const para = (parts: [string, boolean][]) => {
    const words: { w: string; b: boolean }[] = [];
    for (const [t, b] of parts) for (const w of clean(t).split(/\s+/).filter(Boolean)) words.push({ w, b });
    let line: { w: string; b: boolean }[] = [], used = 0;
    const flush = () => {
      let x = ML;
      for (const t of line) { const f = t.b ? bold : serif; p2.drawText(t.w, { x, y, size, font: f, color: INK }); x += f.widthOfTextAtSize(t.w + " ", size); }
      y -= lead; line = []; used = 0;
    };
    for (const t of words) {
      const f = t.b ? bold : serif, ww = f.widthOfTextAtSize(t.w + " ", size);
      if (used + ww - f.widthOfTextAtSize(" ", size) > TW && line.length) flush();
      line.push(t); used += ww;
    }
    if (line.length) flush();
    y -= 7;
  };
  para([["Thank you for your generosity and willingness to volunteer at North Star Historic Conservancy! Your efforts help preserve history and create a welcoming space for the community. While we take every precaution to ensure a safe environment, we recognize that some volunteer activities may involve physical tasks, the use of tools or equipment, and outdoor conditions.", false]]);
  para([["Waiver and Release of Liability:", true], ["By signing below, I acknowledge that I am voluntarily participating in these activities and accept responsibility for any risks, injuries, or damages that may arise. I understand that North Star Historic Conservancy, its directors, employees, and affiliates cannot be held liable for any accidents, injuries, illnesses, losses, or damages that may occur while volunteering. I release and discharge North Star Historic Conservancy from any and all claims, liabilities, or demands related to my volunteer work.", false]]);
  para([["Medical Treatment Authorization:", true], ["In the unlikely event of an emergency, I authorize North Star Historic Conservancy representatives to provide or seek necessary medical care on my behalf if I am unable to do so myself. I understand that I am responsible for any associated medical costs.", false]]);
  para([["Photo and Media Release:", true], ["I grant North Star Historic Conservancy permission to use photos or videos that include my image for promotional, educational, and historical documentation purposes.", false]]);
  para([["Acknowledgment and Signature:", true], ["I have read and understand this waiver and release of liability and agree to its terms. I sign this document willingly and acknowledge its legal significance.", false]]);

  y -= 4;
  const agreed = (id: string) => (Array.isArray(a[id]) ? a[id].length > 0 : !!a[id]);
  for (const [id, label] of [["vi_agree1", "Waiver and Release of Liability"], ["vi_agree2", "Medical Treatment Authorization"], ["vi_agree3", "Photo and Media Release"], ["vi_agree4", "Acknowledgment and Signature"]] as const) {
    p2.drawRectangle({ x: ML, y: y - 1, width: 9, height: 9, borderColor: INK, borderWidth: 0.8 });
    if (agreed(id)) { p2.drawLine({ start: { x: ML + 1.5, y: y + 3 }, end: { x: ML + 4, y: y + 0.5 }, thickness: 1.2, color: INK }); p2.drawLine({ start: { x: ML + 4, y: y + 0.5 }, end: { x: ML + 8, y: y + 7 }, thickness: 1.2, color: INK }); }
    p2.drawText(label, { x: ML + 16, y, size: 10.5, font: agreed(id) ? serif : ital, color: agreed(id) ? INK : GRAY });
    y -= 16;
  }

  y -= 26;
  const sig = val("vi_sign"), sdate = dateTxt(a.vi_sign_date), pn = val("vi_print_name");
  p2.drawText("Signature:", { x: ML, y, size: 12, font: serif, color: INK });
  p2.drawLine({ start: { x: ML + 62, y: y - 2 }, end: { x: ML + 290, y: y - 2 }, thickness: 0.7, color: INK });
  if (sig) p2.drawText(sig, { x: ML + 68, y: y + 1, size: 18, font: script, color: rgb(0.1, 0.1, 0.35) });
  p2.drawText("Date:", { x: ML + 310, y, size: 12, font: serif, color: INK });
  p2.drawLine({ start: { x: ML + 342, y: y - 2 }, end: { x: ML + 440, y: y - 2 }, thickness: 0.7, color: INK });
  if (sdate) p2.drawText(sdate, { x: ML + 348, y: y + 2, size: 12, font: serif, color: INK });
  y -= 34;
  p2.drawText("Printed Name:", { x: ML, y, size: 12, font: serif, color: INK });
  p2.drawLine({ start: { x: ML + 78, y: y - 2 }, end: { x: ML + 290, y: y - 2 }, thickness: 0.7, color: INK });
  if (pn) p2.drawText(pn, { x: ML + 84, y: y + 2, size: 12, font: serif, color: INK });
  footer(p2);

  return await pdf.save();
}
