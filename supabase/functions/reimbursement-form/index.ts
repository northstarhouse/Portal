// Re-creates a reimbursement as the paper "North Star House Reimbursement Form" in Google Drive, as a PDF: page 1 is the form filled in
// (who bought it, area, project / event, what was bought, amount), and each receipt follows on its own page.
//
// Where it lands:  Portal Backend > Reimbursements, one PDF per reimbursement named "#<id> - <date> - <name> - <what was bought>".
// Running it again for the same reimbursement (for example when another receipt is attached later) replaces that PDF.
//
// POST body: { id: number }   (an "Op Budget" row with needs_reimbursement = true)
// Called by a database trigger (see migrations_manual/reimbursement_form_drive.sql) whenever a reimbursement is added or its
// receipts / details change, and can be called by hand.

import { reimbursementPdf, type Receipt, type Fonts } from "./reimbursement-pdf.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_SERVICE_ACCOUNT_KEY = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY")!;
const PARENT_FOLDER_ID = "1M4p35h-L_V0Ikgz2YNJh5eklp62Dp0wx"; // Portal Backend shared folder

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-app-token",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS_HEADERS } });

function base64url(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let str = "";
  for (const b of arr) str += String.fromCharCode(b);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function pemToArrayBuffer(pem: string) {
  const b64 = pem.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, "");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
let cachedToken: { token: string; expiresAt: number } | null = null;
async function getDriveAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) return cachedToken.token;
  const sa = JSON.parse(GOOGLE_SERVICE_ACCOUNT_KEY);
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: sa.client_email, scope: "https://www.googleapis.com/auth/drive", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 };
  const signingInput = `${base64url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })))}.${base64url(new TextEncoder().encode(JSON.stringify(claims)))}`;
  const key = await crypto.subtle.importKey("pkcs8", pemToArrayBuffer(sa.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signingInput));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${signingInput}.${base64url(signature)}`,
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  cachedToken = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return cachedToken.token;
}

const DRIVE = "https://www.googleapis.com/drive/v3/files";
const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
async function driveList(query: string, token: string, fields = "files(id,name,mimeType)") {
  const r = await fetch(`${DRIVE}?q=${encodeURIComponent(query)}&includeItemsFromAllDrives=true&supportsAllDrives=true&fields=${encodeURIComponent(fields)}&pageSize=200`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Drive lookup failed: ${r.status} ${await r.text()}`);
  return (await r.json()).files as { id: string; name: string; mimeType: string }[];
}
async function findOrCreateFolder(name: string, parentId: string, token: string) {
  const found = await driveList(`name='${q(name)}' and mimeType='application/vnd.google-apps.folder' and '${parentId}' in parents and trashed=false`, token);
  if (found.length) return found[0].id;
  const r = await fetch(`${DRIVE}?supportsAllDrives=true`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: [parentId] }),
  });
  if (!r.ok) throw new Error(`Drive folder create failed: ${r.status} ${await r.text()}`);
  return (await r.json()).id as string;
}
async function trash(id: string, token: string) {
  await fetch(`${DRIVE}/${id}?supportsAllDrives=true`, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) });
}
// Cardo (the Portal's serif), served by the Portal site; the PDF falls back to Times if it cannot be fetched.
let fontsCache: Fonts | null = null;
async function loadFonts(): Promise<Fonts> {
  if (fontsCache) return fontsCache;
  const get = async (n: string) => { try { const r = await fetch("https://northstarhouse.github.io/Portal/assets/fonts/" + n); return r.ok ? new Uint8Array(await r.arrayBuffer()) : undefined; } catch { return undefined; } };
  const [regular, bold, italic] = await Promise.all([get("Cardo-Regular.ttf"), get("Cardo-Bold.ttf"), get("Cardo-Italic.ttf")]);
  if (regular && bold && italic) fontsCache = { regular, bold, italic };
  return { regular, bold, italic };
}

// ---------- form ----------
const esc = (x: unknown) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const money = (n: unknown) => "$" + Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usDate = (d: unknown) => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[2]}/${m[3]}/${m[1]}` : String(d || ""); };
const safe = (s: string) => s.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim();

function receiptUrls(v: unknown): string[] {
  if (!v) return [];
  const s = String(v);
  try { const p = JSON.parse(s); if (Array.isArray(p)) return p.map(String); } catch { /* single url */ }
  return [s];
}
const driveId = (u: string) => (u.match(/\/d\/([a-zA-Z0-9_-]+)/) || u.match(/[?&]id=([a-zA-Z0-9_-]+)/) || [])[1] || "";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Unsupported method" }, 405);
  try {
    const { id } = await req.json();
    const itemId = Number(id);
    if (!(itemId > 0)) return json({ error: "id is required" }, 400);

    const rowRes = await fetch(`${SUPABASE_URL}/rest/v1/${encodeURIComponent("Op Budget")}?id=eq.${itemId}&select=*`, { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } });
    const row = (await rowRes.json())?.[0];
    if (!row) return json({ error: "Reimbursement not found" }, 404);
    if (!row.needs_reimbursement) return json({ skipped: "not a reimbursement" });

    const token = await getDriveAccessToken();
    const reimbursements = await findOrCreateFolder("Reimbursements", PARENT_FOLDER_ID, token);
    const who = safe(String(row.purchased_by || row.volunteer_name || "Unknown"));
    // "12.10.2026 - Mark Hermes - Reimbursement"; the reimbursement id is kept in the file's hidden properties so a rerun can find and replace it
    const dm = String(row.date || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    const baseName = `${dm ? `${+dm[2]}.${+dm[3]}.${dm[1]}` : String(row.date || "")} - ${who} - Reimbursement`;

    // the receipts, downloaded from Drive, go onto the pages after the form
    const receipts: Receipt[] = [];
    for (const u of receiptUrls(row.receipt_url)) {
      const fid = driveId(u);
      if (!fid) { receipts.push({ name: u, url: u, mime: "" }); continue; }
      const metaRes = await fetch(`${DRIVE}/${fid}?supportsAllDrives=true&fields=name,mimeType,size`, { headers: { Authorization: `Bearer ${token}` } });
      const meta = metaRes.ok ? await metaRes.json() : { name: fid, mimeType: "" };
      const rc: Receipt = { name: meta.name || fid, url: u, mime: meta.mimeType || "" };
      if (/^(image\/(jpeg|png)|application\/pdf)$/i.test(rc.mime) && Number(meta.size || 0) <= 15 * 1024 * 1024) {
        const dl = await fetch(`${DRIVE}/${fid}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
        if (dl.ok) rc.bytes = new Uint8Array(await dl.arrayBuffer());
      }
      receipts.push(rc);
    }

    const pdfBytes = await reimbursementPdf(row, receipts, "https://northstarhouse.github.io/venue/assets/logo.png", await loadFonts());

    // replace this reimbursement's earlier file, if any
    const byId = await driveList(`appProperties has { key='reimbursementId' and value='${itemId}' } and '${reimbursements}' in parents and trashed=false`, token);
    const legacy = (await driveList(`name contains '#${itemId} - ' and mimeType!='application/vnd.google-apps.folder' and '${reimbursements}' in parents and trashed=false`, token)).filter((f) => f.name.startsWith(`#${itemId} - `));
    for (const f of [...byId, ...legacy]) await trash(f.id, token);

    const boundary = `nsh-${crypto.randomUUID()}`;
    const enc = new TextEncoder();
    const up = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}` },
      body: new Blob([enc.encode(`--${boundary}
Content-Type: application/json; charset=UTF-8

${JSON.stringify({ name: baseName + ".pdf", parents: [reimbursements], appProperties: { reimbursementId: String(itemId) } })}
`), enc.encode(`--${boundary}
Content-Type: application/pdf

`), pdfBytes, enc.encode(`
--${boundary}--`)]),
    });
    if (!up.ok) throw new Error(`Drive upload failed: ${up.status} ${await up.text()}`);
    const doc = await up.json();
    // Show it in Mail & Checks as an unsent item, so "Compile all unsent" emails it to Wyn with the other uploads.
    // A still-unsent entry for this reimbursement is updated in place (new file); otherwise a fresh unsent entry is added.
    try {
      const sb = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" };
      const detail = { reimbursement_id: itemId, file_id: doc.id, url: doc.webViewLink, filename: baseName + ".pdf", folder_url: `https://drive.google.com/drive/folders/${reimbursements}`, amount: Number(row.amount || 0), what: String(row.description || "").slice(0, 80), area: String(row.area || "").slice(0, 60), about: String(row.event_name || "").slice(0, 80), queued: true, emailed: false };
      const prevRes = await fetch(`${SUPABASE_URL}/rest/v1/activity_log?select=id,detail&action=eq.reimbursement_uploaded&detail->>reimbursement_id=eq.${itemId}&order=created_at.desc&limit=1`, { headers: sb });
      const prev = prevRes.ok ? (await prevRes.json())?.[0] : null;
      if (prev && prev.detail?.queued === true) {
        await fetch(`${SUPABASE_URL}/rest/v1/activity_log?id=eq.${prev.id}`, { method: "PATCH", headers: { ...sb, Prefer: "return=minimal" }, body: JSON.stringify({ detail }) });
      } else {
        await fetch(`${SUPABASE_URL}/rest/v1/activity_log`, { method: "POST", headers: { ...sb, Prefer: "return=minimal" }, body: JSON.stringify({ action: "reimbursement_uploaded", tag: "Reimbursement", description: `Reimbursement filed in Drive: ${baseName}.pdf`, volunteer_name: who, detail }) });
      }
    } catch { /* the PDF is filed either way */ }
    return json({ success: true, url: doc.webViewLink, folder: `https://drive.google.com/drive/folders/${reimbursements}`, receipts: receipts.length, placed: receipts.filter((x) => x.bytes).length });
  } catch (err: any) {
    return json({ success: false, error: err.message || String(err) }, 500);
  }
});
