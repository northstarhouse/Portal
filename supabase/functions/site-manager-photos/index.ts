// Supporting photographs from an event (Venue Rentals > client card > "Upload supporting photos").
// Each photo goes into the client's existing Google Drive folder (the one the final paperwork goes to) and is listed on the client's
// record under __venue_checklist.site_manager_photos. Photos are kept apart from the final paperwork: they do not count as paperwork and are not emailed.
// The folder already exists by then (it is made when the first payment or the paperwork is filed); if it does not, the upload is refused.
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_SERVICE_ACCOUNT_KEY = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY")!;
const PHOTO_TYPES = /^image\/(jpeg|png|heic|heif|webp|gif)$/;
const MAX_BYTES = 10 * 1024 * 1024;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-app-token",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...CORS } });
const clean = (t: string) => t.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 90);

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (!r.ok) throw new Error(`Database ${path.split("?")[0]} failed: ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

function b64url(bytes: ArrayBuffer | Uint8Array) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function pemToBuf(pem: string) {
  const raw = atob(pem.replace(/-----BEGIN PRIVATE KEY-----/, "").replace(/-----END PRIVATE KEY-----/, "").replace(/\s+/g, ""));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}
async function driveToken(): Promise<string> {
  const sa = JSON.parse(GOOGLE_SERVICE_ACCOUNT_KEY);
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claims = b64url(new TextEncoder().encode(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/drive", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })));
  const key = await crypto.subtle.importKey("pkcs8", pemToBuf(sa.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claims}`));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${head}.${claims}.${b64url(sig)}`,
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${res.status}`);
  return (await res.json()).access_token;
}
async function uploadFile(token: string, name: string, parentId: string, mimeType: string, bytes: Uint8Array) {
  const boundary = `nsh-${crypto.randomUUID()}`;
  const enc = new TextEncoder();
  const body = new Blob([
    enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parentId] })}\r\n`),
    enc.encode(`--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`), bytes, enc.encode(`\r\n--${boundary}--`),
  ]);
  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id", {
    method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": `multipart/related; boundary=${boundary}` }, body,
  });
  if (!r.ok) throw new Error(`Drive ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r.json();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const body = await req.json().catch(() => ({}));
    const id = String(body.response_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ ok: false, error: "response_id required" }, 400);
    const mimeType = String(body.mime_type || "");
    if (!PHOTO_TYPES.test(mimeType)) return json({ ok: false, error: "Upload a photo (JPG, PNG, HEIC or WebP)." }, 400);
    const raw = atob(String(body.data || ""));
    if (raw.length > MAX_BYTES) return json({ ok: false, error: "That photo is over 10 MB. Please upload a smaller copy." }, 400);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);

    const pb = (await rest(`nsh_form_responses?select=id&id=eq.${id}`))?.[0];
    if (!pb) return json({ ok: false, error: "Client not found." }, 404);
    const rec = (await rest(`venue_drive_folders?select=folder_id,folder_url&response_id=eq.${id}`))?.[0];
    if (!rec) return json({ ok: false, error: "This client has no Drive folder yet. Upload the site manager paperwork first." }, 400);

    const fileName = `Site Manager Photo - ${clean(String(body.filename || "")) || "photo"}`;
    const token = await driveToken();
    const up = await uploadFile(token, fileName, rec.folder_id, mimeType, bytes);
    const entry = { name: fileName, file_id: up.id, url: `https://drive.google.com/file/d/${up.id}/view`, folder_url: rec.folder_url, uploaded_at: new Date().toISOString() };
    // read again just before saving, so a checklist change made meanwhile is kept
    const cur = (await rest(`nsh_form_responses?select=answers&id=eq.${id}`))?.[0]?.answers || {};
    const checklist = { ...(cur.__venue_checklist || {}) };
    checklist.site_manager_photos = [...(Array.isArray(checklist.site_manager_photos) ? checklist.site_manager_photos : []), entry];
    const saved = await rest(`nsh_form_responses?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ answers: { ...cur, __venue_checklist: checklist } }) });
    return json({ ok: true, file: entry, record: saved?.[0] || null, emailed: false });
  } catch (e: any) {
    return json({ ok: false, error: e.message || String(e) }, 400);
  }
});
