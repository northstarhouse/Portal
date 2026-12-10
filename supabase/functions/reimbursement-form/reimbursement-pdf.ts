// The North Star House Reimbursement Form as a PDF, drawn directly: page 1 is the form filled in with the reimbursement's details
// (laid out like the paper form), and each receipt follows on its own page (photos and PDF receipts are placed as-is).
import { PDFDocument, StandardFonts, rgb } from "npm:pdf-lib@1.17.1";
import fontkit from "npm:@pdf-lib/fontkit@1.1.1";

const TITLE = rgb(0.545, 0.435, 0.278); // #8b6f47
const BROWN = rgb(0.42, 0.322, 0.196);
const GOLD = rgb(0.533, 0.424, 0.267);
const INK = rgb(0.1, 0.09, 0.08);
const GRAY = rgb(0.33, 0.31, 0.28);
const PEACH = rgb(0.969, 0.914, 0.851); // #f7e9d9
const W = 612, H = 792, ML = 72, TW = 468;

const clean = (s: unknown) => String(s == null ? "" : s).replace(/\r/g, "").replace(/\t/g, " ").replace(/[^\n\x20-\x7E\xA0-\xFF‘’“”–—•…]/g, "?");
const money = (n: unknown) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usDate = (d: unknown) => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[2]}/${m[3]}/${m[1]}` : clean(d); };

export type Fonts = { regular?: Uint8Array; bold?: Uint8Array; italic?: Uint8Array };
export type Receipt = { name: string; url: string; mime: string; bytes?: Uint8Array };

export async function reimbursementPdf(r: Record<string, any>, receipts: Receipt[], logoUrl: string, fonts: Fonts = {}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("North Star House Reimbursement Form");
  pdf.setAuthor("North Star Historic Conservancy");
  pdf.registerFontkit(fontkit);
  const emb = async (bytes: Uint8Array | undefined, fallback: any) => { try { return bytes ? await pdf.embedFont(bytes, { subset: true }) : await pdf.embedFont(fallback); } catch { return await pdf.embedFont(fallback); } };
  const serif = await emb(fonts.regular, StandardFonts.TimesRoman);
  const bold = await emb(fonts.bold, StandardFonts.TimesRomanBold);
  const ital = await emb(fonts.italic, StandardFonts.TimesRomanItalic);

  const wrap = (text: string, font: any, size: number, width: number): string[] => {
    const out: string[] = [];
    for (const para of clean(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const t = line ? line + " " + word : word;
        if (font.widthOfTextAtSize(t, size) <= width) { line = t; continue; }
        if (line) out.push(line);
        line = word;
        while (font.widthOfTextAtSize(line, size) > width) {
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
  const footer = (page: any, n: number, total: number) => {
    center(page, "North Star Historic Conservancy  ·  P.O. Box 1538, Grass Valley, CA 95945  ·  www.NorthStarHouse.org  ·  530-477-7126", serif, 8, 32, GRAY);
    page.drawText(`Page ${n} of ${total}`, { x: W - ML - 50, y: 20, size: 8, font: serif, color: GRAY });
  };
  const band = (page: any) => { page.drawRectangle({ x: 0, y: H - 10, width: W, height: 10, color: BROWN }); page.drawRectangle({ x: 0, y: H - 13, width: W, height: 3, color: GOLD }); };

  const who = clean(r.purchased_by || r.volunteer_name || "");
  const aboutLabel = r.area === "Construction" ? "Project" : r.area === "Events" ? "Event" : "Event / project";

  // ---------- page 1: the form ----------
  const p1 = pdf.addPage([W, H]);
  // brand header: logo on the brown band, like the volunteer form's second page
  let logo: any = null;
  try { const lr = await fetch(logoUrl); if (lr.ok) { const lb = new Uint8Array(await lr.arrayBuffer()); try { logo = await pdf.embedPng(lb); } catch { logo = await pdf.embedJpg(lb); } } } catch { /* band without a logo */ }
  p1.drawRectangle({ x: 0, y: H - 74, width: W, height: 74, color: BROWN });
  p1.drawRectangle({ x: 0, y: H - 78, width: W, height: 4, color: GOLD });
  if (logo) { const lh = 46, lw = (logo.width / logo.height) * lh; p1.drawImage(logo, { x: (W - lw) / 2, y: H - 60, width: lw, height: lh }); }
  else center(p1, "North Star House", bold, 20, H - 48, rgb(1, 1, 1));
  center(p1, "North Star House Reimbursement Form", bold, 26, H - 124, TITLE);

  const box = (page: any, x: number, y: number, w: number, h: number) => page.drawRectangle({ x, y, width: w, height: h, color: PEACH, borderColor: INK, borderWidth: 0.9 });
  // Name / Date
  p1.drawText("Name:", { x: ML, y: H - 172, size: 13, font: serif, color: INK });
  box(p1, ML + 46, H - 178, 210, 22);
  p1.drawText(who.slice(0, 36), { x: ML + 53, y: H - 171, size: 12, font: serif, color: INK });
  p1.drawText("Date:", { x: ML + 290, y: H - 172, size: 13, font: serif, color: INK });
  box(p1, ML + 328, H - 178, 140, 22);
  p1.drawText(usDate(r.date), { x: ML + 335, y: H - 171, size: 12, font: serif, color: INK });
  p1.drawLine({ start: { x: ML, y: H - 194 }, end: { x: ML + TW, y: H - 194 }, thickness: 0.7, color: rgb(0.55, 0.55, 0.55) });
  center(p1, "Add together all costs associated with a specific activity or area.", bold, 11, H - 222);
  center(p1, "Put total amount and attach the itemized receipts.", bold, 11, H - 237);

  // Description / Amount lines
  let y = H - 276;
  p1.drawText("Description:", { x: ML, y, size: 10.5, font: serif, color: INK });
  p1.drawText("Amount:", { x: ML + 372, y, size: 10.5, font: serif, color: INK });
  y -= 14;
  const descX = ML, descW = 360, amtX = ML + 372, amtW = 96;
  const desc = clean(r.description || "");
  for (let i = 0; i < 6; i++) {
    const rowTop = y - i * 29;
    box(p1, descX, rowTop - 24, descW, 22);
    box(p1, amtX, rowTop - 24, amtW, 22);
    p1.drawLine({ start: { x: descX, y: rowTop - 27 }, end: { x: descX + descW, y: rowTop - 27 }, thickness: 0.6, color: INK });
    p1.drawLine({ start: { x: amtX, y: rowTop - 27 }, end: { x: amtX + amtW, y: rowTop - 27 }, thickness: 0.6, color: INK });
    if (i === 0) {
      let d = desc; while (d.length > 3 && serif.widthOfTextAtSize(d, 11.5) > descW - 14) d = d.slice(0, -2);
      if (d !== desc) d = d.trimEnd() + "…";
      p1.drawText(d, { x: descX + 6, y: rowTop - 18, size: 11.5, font: serif, color: INK });
      const m = money(r.amount);
      p1.drawText(m, { x: amtX + amtW - 6 - serif.widthOfTextAtSize(m, 11.5), y: rowTop - 18, size: 11.5, font: serif, color: INK });
    }
  }
  y = y - 6 * 29 - 16;
  p1.drawText("TOTAL:", { x: ML + 286, y: y - 8, size: 14, font: bold, color: INK });
  box(p1, amtX, y - 14, amtW, 24);
  const tot = money(r.amount);
  p1.drawText(tot, { x: amtX + amtW - 6 - bold.widthOfTextAtSize(tot, 12), y: y - 7, size: 12, font: bold, color: INK });
  p1.drawLine({ start: { x: amtX, y: y - 17 }, end: { x: amtX + amtW, y: y - 17 }, thickness: 0.6, color: INK });
  y -= 40;
  p1.drawText("Signature:", { x: ML, y, size: 12, font: serif, color: INK });
  p1.drawLine({ start: { x: ML + 58, y: y - 2 }, end: { x: ML + 300, y: y - 2 }, thickness: 0.7, color: INK });

  // Details on file
  y -= 34;
  center(p1, "Details on file", bold, 12.5, y, INK);
  y -= 12;
  const rows: [string, string][] = [
    ["Purchased by", who],
    ["Area", clean(r.area)],
    [aboutLabel, clean(r.event_name)],
    ["What was bought", clean(r.description)],
    ["Type", clean(r.type)],
    ["Status", clean(r.status)],
    ["Notes", clean(r.notes)],
    ["Receipts", receipts.length ? `${receipts.length} attached (page${receipts.length === 1 ? "" : "s"} 2${receipts.length > 1 ? "+" : ""})` : "None attached yet"],
  ].filter((x) => x[1].trim() !== "") as [string, string][];
  const lw = 120, size = 10.5, lead = 12.5;
  for (const [label, value] of rows) {
    const vl = wrap(value, serif, size, TW - lw - 14);
    const h = Math.max(19, vl.length * lead + 8);
    p1.drawRectangle({ x: ML, y: y - h, width: lw, height: h, borderColor: rgb(0.7, 0.66, 0.58), borderWidth: 0.6, color: rgb(0.98, 0.965, 0.94) });
    p1.drawRectangle({ x: ML + lw, y: y - h, width: TW - lw, height: h, borderColor: rgb(0.7, 0.66, 0.58), borderWidth: 0.6 });
    p1.drawText(label, { x: ML + 7, y: y - 13, size, font: serif, color: GRAY });
    vl.forEach((t, i) => p1.drawText(t, { x: ML + lw + 7, y: y - 13 - i * lead, size, font: serif, color: INK }));
    y -= h;
    if (y < 70) break;
  }

  // ---------- receipts: one page each (a PDF receipt keeps all its pages) ----------
  const header = (page: any, text: string) => {
    band(page);
    page.drawText(text, { x: ML, y: H - 40, size: 12, font: bold, color: BROWN });
    page.drawText(`${who} · ${money(r.amount)} · ${clean(r.description).slice(0, 60)}`, { x: ML, y: H - 55, size: 9.5, font: ital, color: GRAY });
  };
  const maxW = TW, maxH = 650, top = H - 70;
  for (let i = 0; i < receipts.length; i++) {
    const rc = receipts[i];
    const label = `Receipt ${i + 1} of ${receipts.length}`;
    let placed = false;
    try {
      if (rc.bytes && /^image\/(jpeg|jpg)$/i.test(rc.mime)) {
        const img = await pdf.embedJpg(rc.bytes);
        const pg = pdf.addPage([W, H]); header(pg, label);
        const sc = Math.min(maxW / img.width, maxH / img.height, 1.6); const dw = img.width * sc, dh = img.height * sc;
        pg.drawImage(img, { x: (W - dw) / 2, y: top - dh, width: dw, height: dh }); placed = true;
      } else if (rc.bytes && /^image\/png$/i.test(rc.mime)) {
        const img = await pdf.embedPng(rc.bytes);
        const pg = pdf.addPage([W, H]); header(pg, label);
        const sc = Math.min(maxW / img.width, maxH / img.height, 1.6); const dw = img.width * sc, dh = img.height * sc;
        pg.drawImage(img, { x: (W - dw) / 2, y: top - dh, width: dw, height: dh }); placed = true;
      } else if (rc.bytes && /pdf/i.test(rc.mime)) {
        const pages = await pdf.embedPdf(rc.bytes);
        pages.forEach((ep: any, k: number) => {
          const pg = pdf.addPage([W, H]); header(pg, pages.length > 1 ? `${label} (page ${k + 1} of ${pages.length})` : label);
          const sc = Math.min(maxW / ep.width, maxH / ep.height, 1.6); const dw = ep.width * sc, dh = ep.height * sc;
          pg.drawPage(ep, { x: (W - dw) / 2, y: top - dh, width: dw, height: dh });
        });
        placed = true;
      }
    } catch { placed = false; }
    if (!placed) {
      const pg = pdf.addPage([W, H]); header(pg, label);
      pg.drawText("This receipt could not be placed on the page (unsupported file type or too large).", { x: ML, y: top - 20, size: 11, font: serif, color: INK });
      pg.drawText("Open the original in Google Drive:", { x: ML, y: top - 40, size: 11, font: serif, color: INK });
      wrap(rc.url, serif, 9.5, TW).forEach((t, k) => pg.drawText(t, { x: ML, y: top - 58 - k * 12, size: 9.5, font: serif, color: BROWN }));
    }
  }

  const pages = pdf.getPages();
  pages.forEach((pg, i) => footer(pg, i + 1, pages.length));
  return await pdf.save();
}
