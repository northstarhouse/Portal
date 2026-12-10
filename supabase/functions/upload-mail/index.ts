// Uploads a scan of general mail into a "Mail" folder living alongside the
// Checks/month folders inside the same Acknowledgement Templates Shared Drive
// (acknowledgment_settings.output_folder_id), using the same service account
// already configured for the Donor Acknowledgment system.
//
// POST body: { filename: string, mimeType: string, base64: string, kind?: "mail" | "check" | "deposit" | "bill", billDate?: "YYYY-MM-DD", billAmount?: number }
// kind "check" files the scan in the shared Checks folder instead; kind "deposit" files a bank deposit slip/receipt in a
// "Bank Deposits" folder (created on first use, next to the Mail folder). Either way Wyn is emailed a link (copy to media@),
// and the upload is written to the Activity Log with its Drive link, who uploaded it and whether the email went out;
// failed uploads are logged too. Tools > Mail & Checks lists them.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_SERVICE_ACCOUNT_KEY = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY")!;

// Same Shared Drive root the Acknowledgement Templates / Checks folders live in.
const MAIL_PARENT_FOLDER_ID = "1M4p35h-L_V0Ikgz2YNJh5eklp62Dp0wx";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-app-token",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

const sbHeaders = (extra?: Record<string, string>) => ({
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  "Content-Type": "application/json",
  ...extra,
});

// ---------- Google service-account auth (same pattern as generate-acknowledgment / upload-check) ----------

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
  const header = { alg: "RS256", typ: "JWT" };
  const claims = {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/drive",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  const encHeader = base64url(new TextEncoder().encode(JSON.stringify(header)));
  const encClaims = base64url(new TextEncoder().encode(JSON.stringify(claims)));
  const signingInput = `${encHeader}.${encClaims}`;

  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(signingInput));
  const jwt = `${signingInput}.${base64url(signature)}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${jwt}`,
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${res.status} ${await res.text()}`);
  const data = await res.json();
  cachedToken = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return cachedToken.token;
}

// ---------- Drive folder + upload ----------

// Warm cache: survives across invocations of the same function instance, so a
// batch of mail uploads back-to-back only resolves the "Mail" folder once.
let warmMailFolderId: string | null = null;
let warmDepositFolderId: string | null = null;
let warmBillsFolderId: string | null = null;
let warmIntakeFolderId: string | null = null;
let warmChecksFolderId: string | null = null;

async function driveFindOrCreateFolder(name: string, parentId: string, token: string) {
  const escaped = name.replace(/'/g, "\\'");
  const q = `name='${escaped}' and mimeType='application/vnd.google-apps.folder' and '${parentId}' in parents and trashed=false`;
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&includeItemsFromAllDrives=true&supportsAllDrives=true&fields=files(id,name)`;
  const listRes = await fetch(listUrl, { headers: { Authorization: `Bearer ${token}` } });
  if (!listRes.ok) throw new Error(`Drive folder lookup failed: ${listRes.status} ${await listRes.text()}`);
  const found = await listRes.json();
  if (found.files && found.files.length > 0) return found.files[0].id as string;

  const createRes = await fetch("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: "application/vnd.google-apps.folder", parents: [parentId] }),
  });
  if (!createRes.ok) throw new Error(`Drive folder create failed: ${createRes.status} ${await createRes.text()}`);
  const created = await createRes.json();
  return created.id as string;
}

async function resolveMailFolder(token: string) {
  if (warmMailFolderId) return warmMailFolderId;
  warmMailFolderId = await driveFindOrCreateFolder("Mail", MAIL_PARENT_FOLDER_ID, token);
  return warmMailFolderId;
}

// Checks and Bank Deposits both live directly inside the shared parent folder, next to Mail; each is created the first time it is needed.
async function resolveChecksFolder(token: string) {
  if (warmChecksFolderId) return warmChecksFolderId;
  warmChecksFolderId = await driveFindOrCreateFolder("Checks", MAIL_PARENT_FOLDER_ID, token);
  return warmChecksFolderId;
}

async function resolveBillsFolder(token: string) {
  if (warmBillsFolderId) return warmBillsFolderId;
  warmBillsFolderId = await driveFindOrCreateFolder("Bills", MAIL_PARENT_FOLDER_ID, token);
  return warmBillsFolderId;
}

async function resolveIntakeFolder(token: string) {
  if (warmIntakeFolderId) return warmIntakeFolderId;
  warmIntakeFolderId = await driveFindOrCreateFolder("Volunteer Intake Forms", MAIL_PARENT_FOLDER_ID, token);
  return warmIntakeFolderId;
}

async function resolveDepositFolder(token: string) {
  if (warmDepositFolderId) return warmDepositFolderId;
  warmDepositFolderId = await driveFindOrCreateFolder("Bank Deposits", MAIL_PARENT_FOLDER_ID, token);
  return warmDepositFolderId;
}

async function driveUploadFile(filename: string, bytes: Uint8Array, mimeType: string, folderId: string, token: string, asGoogleDoc = false) {
  const metadata: Record<string, unknown> = { name: filename, parents: [folderId] };
  if (asGoogleDoc) metadata.mimeType = "application/vnd.google-apps.document"; // Drive converts the uploaded HTML into an editable Google Doc
  const boundary = `nsh-${crypto.randomUUID()}`;
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [
    encoder.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`),
    encoder.encode(`--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
    bytes,
    encoder.encode(`\r\n--${boundary}--`),
  ];
  const body = new Blob(parts);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    },
  );
  if (!res.ok) throw new Error(`Drive upload failed for ${filename}: ${res.status} ${await res.text()}`);
  return res.json() as Promise<{ id: string; webViewLink: string }>;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// ---------- Checks folder, notifications, log ----------

// The shared "Checks" folder (same one upload-check files donation checks into).
const CHECKS_FOLDER_ID = "1H_XL4zTyR8la-QB5pty8pRiGzXJ9lvNT";
const WYN_EMAIL = "wyn.spiller@gmail.com";
// Uploads are no longer emailed one by one. Each is filed in Drive and queued; "Compile all unsent" in Mail & Checks sends Wyn
// ONE email with everything queued, attached, and marks each upload as sent.
const SEND_ON_UPLOAD = false;
const LOGO_URL = "https://northstarhouse.github.io/venue/assets/logo.png";

const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Where the file lives in Drive, in words and with a link to the folder.
const driveFolderName = (kind: string) => (kind === "check" ? "Checks/Website Payments" : kind === "deposit" ? "Bank Deposits" : kind === "bill" ? "Bills" : "Mail");
const drivePath = (kind: string) => `Administrative > Portal Backend - Checks, Receipts & Mail > ${driveFolderName(kind)}`;
const whereText = (kind: string, filename: string) => `Saved as "${filename}" in Google Drive: ${drivePath(kind)}.`;
const whereHtml = (kind: string, filename: string, folderUrl: string) =>
  `<p style="margin:22px 0 0;font-size:13px;line-height:1.6;color:#777;">Saved as <strong>${escHtml(filename)}</strong> in Google Drive:<br><a href="${folderUrl}" style="color:#886c44;">${escHtml(drivePath(kind))}</a></p>`;

function noticeHtml(headline: string, line: string, url: string, previewHtml = "", whereBlock = "") {
  return `<div style="background:#f7f3ec;padding:32px 16px;font-family:Helvetica,Arial,sans-serif;"><div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e8e0d5;overflow:hidden;">
<div style="background:#6b5232;padding:22px;text-align:center;"><img src="${LOGO_URL}" alt="North Star House" width="170" style="display:block;margin:0 auto;max-width:170px;height:auto;"></div>
<div style="height:4px;background:#886c44;"></div>
<div style="padding:30px 36px;text-align:center;"><h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:24px;font-weight:400;color:#2a2420;">${headline}</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#555;">${line}</p>${previewHtml}
<a href="${url}" style="display:inline-block;background:#886c44;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 26px;border-radius:6px;">View in Google Drive</a>${whereBlock}</div>
<div style="background:#f7f3ec;padding:16px 36px;border-top:1px solid #e8e0d5;text-align:center;font-size:11px;color:#999;">North Star House</div></div></div>`;
}


// ---------- Volunteer Intake Form: branded layout (same fields and order as the paper form) ----------
function intakeHtml(a: Record<string, any>) {
  const v = (id: string) => { const x = a[id]; const t = Array.isArray(x) ? x.join(", ") : (x == null ? "" : String(x)); return t.trim() ? escHtml(t).split("\n").join("<br>") : "&nbsp;"; };
  const dob = (() => { const m = String(a.vi_dob || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[2]}/${m[3]}/${m[1]}` : escHtml(String(a.vi_dob || "")) || "&nbsp;"; })();
  const dateTxt = (d: unknown) => { const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[2]}/${m[3]}/${m[1]}` : escHtml(String(d || "")) || "&nbsp;"; };
  const BR = "#6b5232", GOLD = "#886c44", CREAM = "#f7f3ec", LINE = "#cdbf9f";
  const cellL = `border:1px solid ${LINE};background:${CREAM};padding:7px 10px;color:#5a4a33;font-size:11pt;width:36%;vertical-align:top;`;
  const cellR = `border:1px solid ${LINE};padding:7px 10px;color:#1f1a14;font-size:12pt;vertical-align:top;`;
  const tbl = (rows: [string, string, number?][]) => `<table width="100%" style="width:100%;border-collapse:collapse;margin:0 0 12px;">` + rows.map((r) => `<tr><td style="${cellL}">${r[0]}</td><td style="${cellR}${r[2] ? "height:" + r[2] + "px;" : ""}">${r[1]}</td></tr>`).join("") + "</table>";
  const h = (t: string) => `<p style="font-family:Georgia,serif;font-size:13pt;font-weight:bold;color:${BR};margin:18px 0 6px;padding-bottom:3px;border-bottom:2px solid ${GOLD};">${t}</p>`;
  const header = `<table width="100%" style="width:100%;border-collapse:collapse;"><tr><td bgcolor="${BR}" style="background:${BR};padding:16px;text-align:center;"><img src="${LOGO_URL}" width="190" alt="North Star House"></td></tr><tr><td bgcolor="${GOLD}" style="background:${GOLD};height:5px;font-size:2pt;line-height:5px;">&nbsp;</td></tr></table>`;
  const footer = `<p style="text-align:center;font-size:9pt;color:#8a7a5f;margin:26px 0 0;border-top:1px solid ${LINE};padding-top:6px;">North Star Historic Conservancy · P.O. Box 1538, Grass Valley, CA 95945 · www.NorthStarHouse.org · 530-477-7126</p>`;
  const agreed = (id: string, label: string) => (Array.isArray(a[id]) ? a[id].length > 0 : !!a[id]) ? `<p style="font-size:10.5pt;margin:2px 0;">&#9745; ${label}</p>` : `<p style="font-size:10.5pt;margin:2px 0;color:#999;">&#9744; ${label}</p>`;
  const P = (t: string) => `<p style="font-size:11.5pt;line-height:1.5;color:#2a2420;margin:0 0 10px;">${t}</p>`;
  return `<html><body style="font-family:Georgia,serif;">${header}
<h1 style="text-align:center;font-family:Georgia,serif;color:${BR};font-size:26pt;font-weight:normal;margin:18px 0 4px;">Volunteer Intake Form</h1>
<p style="text-align:center;font-size:10pt;color:#8a7a5f;margin:0 0 6px;">Received ${new Date().toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", month: "long", day: "numeric", year: "numeric" })}</p>
${h("Personal Information")}${tbl([["Full Name:", v("vi_name")], ["Phone Number:", v("vi_phone")], ["Email:", v("vi_email")], ["Address:", v("vi_address")], ["Date of Birth:", dob]])}
${h("Emergency Contact Information")}${tbl([["Primary Contact Name:", v("vi_ec_name")], ["Relationship:", v("vi_ec_rel")], ["Phone Number:", v("vi_ec_phone")]])}
${h("Medical Information <span style='font-weight:normal;font-size:10.5pt;color:#8a7a5f;'>(Optional but Recommended)</span>")}${tbl([["Do you have any medical conditions we should be aware of? (e.g., asthma, diabetes, epilepsy)", v("vi_med"), 60], ["Are you allergic to any medications or substances?", v("vi_allergy"), 50], ["Do you require any special accommodations?", v("vi_access"), 50]])}
<p style="text-align:center;font-size:10pt;color:#5a4a33;margin:12px 0 0;"><b><i>For Office Use Only:</i></b> <i>Received by:</i> ____________________ &nbsp; <i>Processed Date:</i> ______________</p>
${footer}
<br style="page-break-before:always">
${header}
<h2 style="font-family:Georgia,serif;color:${BR};font-size:18pt;font-weight:normal;margin:18px 0 8px;">Volunteer Waiver &amp; Release</h2>
${P("Thank you for your generosity and willingness to volunteer at North Star Historic Conservancy! Your efforts help preserve history and create a welcoming space for the community. While we take every precaution to ensure a safe environment, we recognize that some volunteer activities may involve physical tasks, the use of tools or equipment, and outdoor conditions.")}
${P("<b>Waiver and Release of Liability:</b> By signing below, I acknowledge that I am voluntarily participating in these activities and accept responsibility for any risks, injuries, or damages that may arise. I understand that North Star Historic Conservancy, its directors, employees, and affiliates cannot be held liable for any accidents, injuries, illnesses, losses, or damages that may occur while volunteering. I release and discharge North Star Historic Conservancy from any and all claims, liabilities, or demands related to my volunteer work.")}
${P("<b>Medical Treatment Authorization:</b> In the unlikely event of an emergency, I authorize North Star Historic Conservancy representatives to provide or seek necessary medical care on my behalf if I am unable to do so myself. I understand that I am responsible for any associated medical costs.")}
${P("<b>Photo and Media Release:</b> I grant North Star Historic Conservancy permission to use photos or videos that include my image for promotional, educational, and historical documentation purposes.")}
${P("<b>Acknowledgment and Signature:</b> I have read and understand this waiver and release of liability and agree to its terms. I sign this document willingly and acknowledge its legal significance.")}
<p style="margin:10px 0 2px;">${agreed("vi_agree1", "Waiver and Release of Liability")}${agreed("vi_agree2", "Medical Treatment Authorization")}${agreed("vi_agree3", "Photo and Media Release")}${agreed("vi_agree4", "Acknowledgment and Signature")}</p>
<table width="100%" style="width:100%;border-collapse:collapse;margin-top:22px;"><tr>
<td style="font-size:12pt;padding:6px 0;width:60%;">Signature: <u>&nbsp;${v("vi_sign")}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u></td>
<td style="font-size:12pt;padding:6px 0;">Date: <u>&nbsp;${dateTxt(a.vi_sign_date)}&nbsp;&nbsp;&nbsp;&nbsp;</u></td></tr>
<tr><td colspan="2" style="font-size:12pt;padding:6px 0;">Printed Name: <u>&nbsp;${v("vi_print_name")}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u></td></tr></table>
${footer}
</body></html>`;
}

async function signedInName(token: string) {
  if (!token) return null;
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/app_sessions?select=actor_name&token=eq.${encodeURIComponent(token)}&expires_at=gt.${new Date().toISOString()}`, { headers: sbHeaders() });
    const rows = r.ok ? await r.json() : [];
    return rows?.[0]?.actor_name || null;
  } catch { return null; }
}

const logRow = (row: Record<string, unknown>) => fetch(`${SUPABASE_URL}/rest/v1/activity_log`, {
  method: "POST", headers: sbHeaders({ Prefer: "return=minimal" }), body: JSON.stringify(row),
}).catch(() => {});

// ---------- HTTP entrypoint ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Unsupported method" }, 405);

  let kind: "mail" | "check" | "deposit" | "bill" = "mail";
  let billDate = "";
  let billAmount: number | null = null;
  let billFor = "";
  let depositedBy = "";
  let donationId = 0;
  let skipEmail = false;
  let alsoAttach: { filename: string; mimeType: string; base64: string; url: string }[] = [];
  let billArea = "";
  let filename = "";
  let by: string | null = null;
  try {
    const body = await req.json();
    kind = body.kind === "check" ? "check" : body.kind === "deposit" ? "deposit" : body.kind === "bill" ? "bill" : "mail";
    billDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.billDate || "")) ? String(body.billDate) : "";
    billAmount = Number.isFinite(Number(body.billAmount)) && Number(body.billAmount) > 0 ? Math.round(Number(body.billAmount) * 100) / 100 : null;
    billFor = String(body.billFor || "").trim().slice(0, 200);
    depositedBy = String(body.depositedBy || "").trim().slice(0, 80);
    donationId = Number(body.donationId) > 0 ? Math.floor(Number(body.donationId)) : 0;
    // A batch of files goes out as ONE email: the earlier files are uploaded with skipEmail, and the last one carries them all.
    skipEmail = body.skipEmail === true;
    alsoAttach = (Array.isArray(body.alsoAttach) ? body.alsoAttach : []).filter((a: any) => a && a.filename && a.base64).slice(0, 40)
      .map((a: any) => ({ filename: String(a.filename), mimeType: String(a.mimeType || "application/octet-stream"), base64: String(a.base64), url: String(a.url || "") }));
    billArea = String(body.billArea || "").trim().slice(0, 60);
    filename = String(body.filename || "");
    const { mimeType, base64 } = body;
    // { action: "setup" } just makes sure the Checks and Bank Deposits folders exist and returns their links.
    // { action: "intake", filename, html } re-creates a Volunteer Intake Form as a Google Doc in the Volunteer Intake Forms folder.
    if (body.action === "intake") {
      const intakeAnswers = body.answers && typeof body.answers === "object" ? body.answers : null;
      if (!filename || (!body.html && !intakeAnswers)) return json({ error: "filename and the form answers are required" }, 400);
      const t = await getDriveAccessToken();
      const fid = await resolveIntakeFolder(t);
      const up = await driveUploadFile(filename, new TextEncoder().encode(intakeAnswers ? intakeHtml(intakeAnswers) : String(body.html)), "text/html", fid, t, true);
      // Keep it as a PDF: export the Doc, file the PDF beside it, remove the Doc.
      let finalUp = up;
      const pdfRes = await fetch(`https://www.googleapis.com/drive/v3/files/${up.id}/export?mimeType=application/pdf`, { headers: { Authorization: `Bearer ${t}` } });
      if (pdfRes.ok) {
        const pdf = await driveUploadFile(filename + ".pdf", new Uint8Array(await pdfRes.arrayBuffer()), "application/pdf", fid, t);
        await fetch(`https://www.googleapis.com/drive/v3/files/${up.id}?supportsAllDrives=true`, { method: "PATCH", headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify({ trashed: true }) });
        finalUp = pdf;
      }
      await logRow({ action: "intake_form_filed", tag: "Volunteer", description: `Volunteer intake form filed in Drive: ${filename}`, volunteer_name: await signedInName(req.headers.get("x-app-token") || ""), detail: { url: finalUp.webViewLink, file_id: finalUp.id, folder_url: `https://drive.google.com/drive/folders/${fid}`, filename } });
      return json({ success: true, url: finalUp.webViewLink, folder: `https://drive.google.com/drive/folders/${fid}` });
    }
    if (body.action === "setup") {
      const t = await getDriveAccessToken();
      const [checks, deposits, mail, bills] = [await resolveChecksFolder(t), await resolveDepositFolder(t), await resolveMailFolder(t), await resolveBillsFolder(t)];
      const link = (id: string) => `https://drive.google.com/drive/folders/${id}`;
      return json({ success: true, checks: link(checks), bankDeposits: link(deposits), mail: link(mail), bills: link(bills) });
    }
    // { action: "compile" } emails Wyn everything uploaded but not yet sent, in one message with the files attached, then marks each as sent.
    if (body.action === "compile") {
      const t = await getDriveAccessToken();
      const acts = "mail_uploaded,check_uploaded,deposit_uploaded,bill_uploaded";
      const rr = await fetch(`${SUPABASE_URL}/rest/v1/activity_log?select=id,action,description,detail,created_at&action=in.(${acts})&order=created_at.asc&limit=400`, { headers: sbHeaders() });
      const all = rr.ok ? await rr.json() : [];
      const pending = (Array.isArray(all) ? all : []).filter((r: any) => r.detail && r.detail.file_id && (r.detail.queued === true || r.detail.emailed === false));
      if (!pending.length) return json({ success: true, count: 0 });
      const kindOf = (a: string) => a === "check_uploaded" ? "Check" : a === "deposit_uploaded" ? "Bank deposit" : a === "bill_uploaded" ? "Bill" : "Mail";
      const attachments: { filename: string; content: string; content_type: string }[] = [];
      let size = 0;
      const lines: string[] = [];
      for (const r of pending as any[]) {
        const d = r.detail;
        const extra = r.action === "deposit_uploaded" && d.deposited_by ? " (deposited by " + d.deposited_by + ")"
          : r.action === "bill_uploaded" ? " (" + [d.amount != null ? "$" + Number(d.amount).toFixed(2) : "", d.bill_for || "", d.area ? "area: " + d.area : ""].filter(Boolean).join(", ") + ")" : "";
        let note = "";
        const meta = await (await fetch(`https://www.googleapis.com/drive/v3/files/${d.file_id}?supportsAllDrives=true&fields=mimeType,size`, { headers: { Authorization: `Bearer ${t}` } })).json().catch(() => ({}));
        const okType = /^(image\/(jpeg|png|gif|webp)|application\/pdf)$/i.test(meta.mimeType || "");
        if (okType && size + Number(meta.size || 0) * 1.34 <= 18 * 1024 * 1024) {
          const dl = await fetch(`https://www.googleapis.com/drive/v3/files/${d.file_id}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${t}` } });
          if (dl.ok) {
            const bytes = new Uint8Array(await dl.arrayBuffer());
            let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            attachments.push({ filename: d.filename || r.description, content: btoa(bin), content_type: meta.mimeType });
            size += bin.length * 1.34; note = " [attached]";
          }
        }
        if (!note) note = " [Drive link only]";
        lines.push(`${kindOf(r.action)}: ${d.filename || r.description}${extra}${note} — ${d.url || ""}`);
      }
      const n = pending.length;
      const listHtml = '<ul style="text-align:left;display:inline-block;margin:0 0 8px;padding-left:20px;font-size:14px;color:#555;line-height:1.6;">' + lines.map((l) => "<li>" + escHtml(l.replace(/ — https?:\/\/\S+$/, "")) + "</li>").join("") + "</ul>";
      const send = await fetch(`${SUPABASE_URL}/functions/v1/send-email`, {
        method: "POST", headers: sbHeaders(),
        body: JSON.stringify({
          to: [WYN_EMAIL],
          subject: `${n} New Upload${n === 1 ? "" : "s"} for Your Review`,
          body: `${n} upload${n === 1 ? " has" : "s have"} been compiled for your review:\n\n${lines.join("\n")}\n\nView in Google Drive: https://drive.google.com/drive/folders/${MAIL_PARENT_FOLDER_ID}`,
          html: noticeHtml(`${n} New Upload${n === 1 ? "" : "s"} for Your Review`, `${attachments.length} file${attachments.length === 1 ? " is" : "s are"} attached. Anything too large to attach is linked in Drive.`, `https://drive.google.com/drive/folders/${MAIL_PARENT_FOLDER_ID}`, listHtml, ""),
          ...(attachments.length ? { attachments } : {}),
        }),
      });
      if (!send.ok) return json({ success: false, error: `The email to Wyn did not send (${send.status}). Nothing was marked as sent.` }, 200);
      const when = new Date().toISOString();
      for (const r of pending as any[]) {
        await fetch(`${SUPABASE_URL}/rest/v1/activity_log?id=eq.${r.id}`, { method: "PATCH", headers: { ...sbHeaders(), Prefer: "return=minimal" }, body: JSON.stringify({ detail: { ...r.detail, queued: false, emailed: true, emailed_to: [WYN_EMAIL], compiled_at: when } }) });
      }
      return json({ success: true, count: n, attached: attachments.length });
    }
    by = await signedInName(req.headers.get("x-app-token") || "");
    if (!filename || !mimeType || !base64) return json({ error: "filename, mimeType, and base64 are required" }, 400);

    const bytes = base64ToBytes(base64);
    const token = await getDriveAccessToken();
    const folderId = kind === "check" ? await resolveChecksFolder(token) : kind === "deposit" ? await resolveDepositFolder(token) : kind === "bill" ? await resolveBillsFolder(token) : await resolveMailFolder(token);
    const uploaded = await driveUploadFile(filename, bytes, mimeType, folderId, token);

    // A check chosen from the donation drop-down is attached to that donation record, the same as the donor page does.
    if (kind === "check" && donationId) {
      await fetch(`${SUPABASE_URL}/rest/v1/donations?id=eq.${donationId}`, { method: "PATCH", headers: { ...sbHeaders(), Prefer: "return=minimal" }, body: JSON.stringify({ check_drive_url: uploaded.webViewLink, check_drive_file_id: uploaded.id, check_uploaded_at: new Date().toISOString() }) });
    }

    // Tell Wyn (copy to media@ is added by send-email).
    const label = kind === "check" ? "Check" : kind === "deposit" ? "Bank Deposit" : kind === "bill" ? "Bill" : "Mail";
    const billBits = [billAmount != null ? "$" + billAmount.toFixed(2) : "", billDate ? "dated " + billDate : "", billFor ? "for " + billFor : "", billArea ? "area: " + billArea : ""].filter(Boolean).join(" ");
    const what = kind === "check" ? "A new check" : kind === "deposit" ? "A new bank deposit" + (depositedBy ? " (deposited by " + depositedBy + ")" : "") : kind === "bill" ? "A new bill" + (billBits ? " (" + billBits + ")" : "") : "New mail";
    let emailed = false, emailError: string | null = null;
    // The scan goes with the email. Mail images appear inline in the message; check scans (and PDFs) are attached as a file.
    // Anything large or of another type stays a Drive link only.
    const isImage = /^image\/(jpeg|png|gif|webp)$/i.test(String(mimeType));
    const isPdf = /^application\/pdf$/i.test(String(mimeType));
    const withCopy = bytes.length <= 8 * 1024 * 1024 && (isImage || isPdf);
    const inline = kind === "mail" && isImage;
    const own = withCopy ? [{ filename: filename, content: base64, content_type: String(mimeType), ...(inline ? { content_id: "mailpreview" } : {}) }] : [];
    const earlier = alsoAttach.filter((a) => /^(image\/(jpeg|png|gif|webp)|application\/pdf)$/i.test(a.mimeType)).map((a) => ({ filename: a.filename, content: a.base64, content_type: a.mimeType }));
    const attachments = [...earlier, ...own].slice(0, 41);
    const batchLinks = alsoAttach.filter((a) => a.url).map((a) => `${a.filename}: ${a.url}`).join("\n");
    const previewHtml = withCopy && inline
      ? `<div style="margin:0 0 24px;border:1px solid #e8e0d5;"><img src="cid:mailpreview" alt="Scan of the mail" style="display:block;width:100%;max-width:528px;height:auto;margin:0 auto;"></div>`
      : "";
    const copyLine = attachments.length > 1 ? ` The ${attachments.length} files are attached (${alsoAttach.length + 1} uploaded together).` : withCopy && !inline ? " A copy is attached." : "";
    if (!skipEmail && SEND_ON_UPLOAD) try {
      const r = await fetch(`${SUPABASE_URL}/functions/v1/send-email`, {
        method: "POST",
        headers: sbHeaders(),
        body: JSON.stringify({
          to: [WYN_EMAIL],
          subject: `New ${label} Uploaded`,
          body: `New ${label} Uploaded\n\n${what} has been uploaded for your review.${copyLine}\n\nView in Google Drive: ${uploaded.webViewLink}${batchLinks ? "\n\nAlso uploaded:\n" + batchLinks : ""}\n\n${whereText(kind, filename)} Folder: https://drive.google.com/drive/folders/${folderId}`,
          html: noticeHtml(`New ${label} Uploaded`, `${what} has been uploaded for your review.${copyLine}`, uploaded.webViewLink, previewHtml, whereHtml(kind, filename, `https://drive.google.com/drive/folders/${folderId}`)),
          ...(attachments.length ? { attachments } : {}),
        }),
      });
      emailed = r.ok;
      if (!r.ok) emailError = `email service ${r.status}: ${(await r.text()).slice(0, 200)}`;
    } catch (e) { emailError = (e as Error).message; }

    await logRow({
      action: kind === "check" ? "check_uploaded" : kind === "deposit" ? "deposit_uploaded" : kind === "bill" ? "bill_uploaded" : "mail_uploaded",
      tag: kind === "check" ? "Check" : kind === "deposit" ? "Deposit" : kind === "bill" ? "Bill" : "Mail",
      description: `${label} uploaded: ${filename}`,
      volunteer_name: by,
      detail: { ...(skipEmail ? { batched: true } : {}), ...(kind === "check" && donationId ? { donation_id: donationId } : {}), ...(kind === "deposit" ? { deposited_by: depositedBy || null } : {}), ...(kind === "bill" ? { bill_date: billDate || null, amount: billAmount, bill_for: billFor || null, area: billArea || null } : {}), url: uploaded.webViewLink, file_id: uploaded.id, folder_url: `https://drive.google.com/drive/folders/${folderId}`, filename, by, emailed: SEND_ON_UPLOAD && !skipEmail ? emailed : null, queued: !SEND_ON_UPLOAD, emailed_to: emailed ? [WYN_EMAIL] : [], email_error: emailError },
    });

    return json({ success: true, url: uploaded.webViewLink, fileId: uploaded.id, emailed, skipped: skipEmail || !SEND_ON_UPLOAD });
  } catch (err: any) {
    const msg = err?.message || String(err);
    await logRow({
      action: kind === "check" ? "check_upload_failed" : kind === "deposit" ? "deposit_upload_failed" : kind === "bill" ? "bill_upload_failed" : "mail_upload_failed",
      tag: kind === "check" ? "Check" : kind === "deposit" ? "Deposit" : kind === "bill" ? "Bill" : "Mail",
      description: `${kind === "check" ? "Check" : kind === "deposit" ? "Bank Deposit" : kind === "bill" ? "Bill" : "Mail"} upload FAILED: ${filename || "(no file)"}`,
      volunteer_name: by,
      detail: { filename, by, error: msg.slice(0, 300) },
    });
    return json({ success: false, error: msg }, 500);
  }
});
