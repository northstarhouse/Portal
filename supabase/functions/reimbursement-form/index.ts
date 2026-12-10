// Re-creates a reimbursement as the paper "North Star House Reimbursement Form" in Google Drive, filled in with the details on file
// (who bought it, area, project / event, what was bought, amount), with copies of the receipts saved next to it.
//
// Where it lands:  Portal Backend > Reimbursements, as ONE combined Google Doc per reimbursement named
// "#<id> - <date> - <name> - <what was bought>": the filled-in form first, then every receipt photo underneath it (PDF or other
// non-photo receipts are linked instead). Running it again for the same reimbursement (for example when another receipt is
// attached later) replaces that Doc.
//
// POST body: { id: number }   (an "Op Budget" row with needs_reimbursement = true)
// Called by a database trigger (see migrations_manual/reimbursement_form_drive.sql) whenever a reimbursement is added or its
// receipts / details change, and can be called by hand.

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
async function uploadHtmlAsDoc(name: string, html: string, folderId: string, token: string) {
  const boundary = `nsh-${crypto.randomUUID()}`;
  const enc = new TextEncoder();
  const body = new Blob([
    enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [folderId], mimeType: "application/vnd.google-apps.document" })}\r\n`),
    enc.encode(`--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n`),
    enc.encode(html),
    enc.encode(`\r\n--${boundary}--`),
  ]);
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  if (!r.ok) throw new Error(`Drive upload failed: ${r.status} ${await r.text()}`);
  return await r.json() as { id: string; webViewLink: string };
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

type Rcpt = { name: string; url: string; src?: string };
function formHtml(r: Record<string, any>, receipts: Rcpt[]) {
  const who = r.purchased_by || r.volunteer_name || "";
  const SH = "background:#f7e9d9;";
  const cell = "border:1px solid #333;padding:6px 8px;font-size:12pt;";
  const aboutLabel = r.area === "Construction" ? "Project" : r.area === "Events" ? "Event" : "Event / project";
  const blankRow = `<tr><td style="${cell}${SH}">&nbsp;</td><td style="${cell}${SH}">&nbsp;</td></tr>`;
  const lines = [
    `<tr><td style="${cell}${SH}">${esc(r.description)}</td><td style="${cell}${SH}text-align:right;">${money(r.amount)}</td></tr>`,
    ...Array(5).fill(blankRow),
  ].join("");
  const detail = (k: string, v: unknown) => (v == null || String(v).trim() === "" ? "" : `<tr><td style="border:1px solid #bbb;padding:5px 8px;width:30%;color:#555;font-size:11pt;">${k}</td><td style="border:1px solid #bbb;padding:5px 8px;font-size:11pt;">${esc(v)}</td></tr>`);
  const details = [
    detail("Purchased by", who),
    detail("Area", r.area),
    detail(aboutLabel, r.event_name),
    detail("What was bought", r.description),
    detail("Type", r.type),
    detail("Status", r.status),
    detail("Volunteer email", r.volunteer_email),
    detail("Volunteer address", r.volunteer_address),
    detail("Notes", r.notes),
    detail("Reviewer notes", r.reviewer_notes),
    detail("Portal record", "#" + r.id),
  ].join("");
  const rec = receipts.length
    ? receipts.map((x, i) => x.src
        ? `<p style="font-size:11pt;margin:14px 0 4px;">Receipt ${i + 1} of ${receipts.length}</p><p><img src="${x.src}" width="560" alt="Receipt ${i + 1}"></p>`
        : `<p style="font-size:11pt;margin:14px 0 4px;">Receipt ${i + 1} of ${receipts.length}: <a href="${esc(x.url)}">${esc(x.name)}</a> (open in Drive)</p>`).join("")
    : `<p style="font-size:11pt;color:#a04545;margin:2px 0;">No receipt attached yet.</p>`;
  return `<html><body style="font-family:Georgia,serif;">
<h1 style="text-align:center;color:#8b6f47;font-size:26pt;margin:8px 0 18px;">North Star House Reimbursement Form</h1>
<table style="width:100%;border-collapse:collapse;margin-bottom:6px;"><tr>
<td style="font-size:13pt;width:50%;">Name: <span style="${SH}border:1px solid #333;padding:3px 10px;">&nbsp;${esc(who)}&nbsp;&nbsp;</span></td>
<td style="font-size:13pt;text-align:right;">Date: <span style="${SH}border:1px solid #333;padding:3px 10px;">&nbsp;${esc(usDate(r.date))}&nbsp;&nbsp;</span></td></tr></table>
<hr>
<p style="text-align:center;font-size:11pt;"><b>Add together all costs associated with a specific activity or area.<br>Put total amount and attach the itemized receipts.</b></p>
<table style="width:100%;border-collapse:collapse;margin:14px 0 8px;">
<tr><td style="font-size:11pt;padding:4px 2px;">Description:</td><td style="font-size:11pt;padding:4px 2px;width:22%;">Amount:</td></tr>
${lines}</table>
<p style="text-align:right;font-size:14pt;margin:8px 0 18px;"><b>TOTAL:</b> <span style="${SH}border:1px solid #333;padding:3px 12px;">&nbsp;${money(r.amount)}&nbsp;</span></p>
<p style="font-size:12pt;">Signature: ______________________________________________</p>
<p style="text-align:center;font-size:12pt;margin:22px 0 6px;"><b>Details on file</b></p>
<table style="width:100%;border-collapse:collapse;">${details}</table>
<p style="font-size:12pt;margin:16px 0 4px;"><b>Receipts</b></p>${rec}
</body></html>`;
}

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
    const docName = `#${itemId} - ${row.date || ""} - ${who} - ${safe(String(row.description || "")).slice(0, 50)}`;

    // receipts: photos are embedded in the Doc; anything else is linked
    const receipts: Rcpt[] = [];
    const ids: string[] = [];
    for (const u of receiptUrls(row.receipt_url)) {
      const fid = driveId(u);
      if (!fid) { receipts.push({ name: u, url: u }); continue; }
      const metaRes = await fetch(`${DRIVE}/${fid}?supportsAllDrives=true&fields=name,mimeType,size`, { headers: { Authorization: `Bearer ${token}` } });
      const meta = metaRes.ok ? await metaRes.json() : { name: fid, mimeType: "" };
      const r: Rcpt = { name: meta.name || fid, url: u };
      if (/^image\/(jpeg|png|gif)$/i.test(meta.mimeType || "") && Number(meta.size || 0) <= 6 * 1024 * 1024) {
        const dl = await fetch(`${DRIVE}/${fid}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
        if (dl.ok) {
          const bytes = new Uint8Array(await dl.arrayBuffer());
          let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          r.src = `data:${meta.mimeType};base64,${btoa(bin)}`;
          ids.push(fid);
        }
      }
      receipts.push(r);
    }

    // remove the earlier version of this reimbursement's Doc
    const old = await driveList(`name contains '#${itemId} - ' and mimeType!='application/vnd.google-apps.folder' and '${reimbursements}' in parents and trashed=false`, token);
    for (const f of old) if (f.name.startsWith(`#${itemId} - `)) await trash(f.id, token);

    let doc = await uploadHtmlAsDoc(docName, formHtml(row, receipts), reimbursements, token);
    // Make sure the photos really came through. If the converter ignored them, retry with temporary link access so Google can fetch them.
    if (ids.length) {
      const imgCount = async () => {
        const ex = await fetch(`${DRIVE}/${doc.id}/export?mimeType=${encodeURIComponent("text/html")}`, { headers: { Authorization: `Bearer ${token}` } });
        return ex.ok ? ((await ex.text()).match(/<img /g) || []).length : -1;
      };
      const got = await imgCount();
      if (got >= 0 && got < ids.length) {
        const perm: { id: string; pid: string }[] = [];
        try {
          for (const fid of ids) {
            const pr = await fetch(`${DRIVE}/${fid}/permissions?supportsAllDrives=true`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ type: "anyone", role: "reader" }) });
            if (pr.ok) perm.push({ id: fid, pid: (await pr.json()).id });
          }
          let k = 0;
          const linked = receipts.map((x) => (x.src ? { ...x, src: `https://drive.google.com/uc?export=view&id=${ids[k++]}` } : x));
          await trash(doc.id, token);
          doc = await uploadHtmlAsDoc(docName, formHtml(row, linked), reimbursements, token);
        } finally {
          for (const x of perm) await fetch(`${DRIVE}/${x.id}/permissions/${x.pid}?supportsAllDrives=true`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
        }
      }
    }

    // Keep it as a PDF: export the finished Doc, save the PDF in the same folder, and remove the Doc.
    const pdfRes = await fetch(`${DRIVE}/${doc.id}/export?mimeType=application/pdf`, { headers: { Authorization: `Bearer ${token}` } });
    if (pdfRes.ok) {
      const pdfBytes = new Uint8Array(await pdfRes.arrayBuffer());
      const boundary = `nsh-${crypto.randomUUID()}`;
      const enc = new TextEncoder();
      const up = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}` },
        body: new Blob([enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: docName + ".pdf", parents: [reimbursements] })}\r\n`), enc.encode(`--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`), pdfBytes, enc.encode(`\r\n--${boundary}--`)]),
      });
      if (up.ok) { const f = await up.json(); await trash(doc.id, token); doc = { id: f.id, webViewLink: f.webViewLink }; }
    }
    return json({ success: true, url: doc.webViewLink, folder: `https://drive.google.com/drive/folders/${reimbursements}`, receipts: receipts.length, embedded: ids.length });
  } catch (err: any) {
    return json({ success: false, error: err.message || String(err) }, 500);
  }
});
