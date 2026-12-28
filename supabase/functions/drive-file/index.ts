// Opens a Google Drive file inside the Portal: the Portal asks for a Drive file id, this fetches it with the Portal's own Drive account
// and streams it back, so a signed-in Portal user does not need access to the Drive folder.
// Any signed-in Portal session may open any file this account can read (decided with Haley). Google Docs/Sheets/Slides come back as PDF.
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const GOOGLE_SERVICE_ACCOUNT_KEY = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY")!;
const MAX_BYTES = 40 * 1024 * 1024;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-app-token",
  "Access-Control-Expose-Headers": "Content-Disposition, X-File-Name",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...CORS } });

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
  const claims = b64url(new TextEncoder().encode(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/drive.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 })));
  const key = await crypto.subtle.importKey("pkcs8", pemToBuf(sa.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${head}.${claims}`));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${head}.${claims}.${b64url(sig)}`,
  });
  if (!res.ok) throw new Error(`Google token exchange failed: ${res.status}`);
  return (await res.json()).access_token;
}

async function signedIn(req: Request) {
  const token = req.headers.get("x-app-token") || "";
  if (!token) return false;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/has_valid_app_session`, {
    method: "POST",
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, "Content-Type": "application/json", "x-app-token": token },
    body: "{}",
  });
  return r.ok && (await r.json()) === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    if (!(await signedIn(req))) return json({ ok: false, error: "Please sign in to the Portal again." }, 401);
    const body = await req.json().catch(() => ({}));
    const id = String(body.file_id || "");
    if (!/^[A-Za-z0-9_-]{10,}$/.test(id)) return json({ ok: false, error: "file_id required" }, 400);
    const token = await driveToken();
    const auth = { Authorization: `Bearer ${token}` };
    const metaRes = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true&fields=name,mimeType,size`, { headers: auth });
    if (!metaRes.ok) return json({ ok: false, error: metaRes.status === 404 ? "The Portal cannot open this file." : `Drive ${metaRes.status}` }, metaRes.status === 404 ? 404 : 502);
    const meta = await metaRes.json();
    const mime = String(meta.mimeType || "application/octet-stream");
    if (mime === "application/vnd.google-apps.folder") return json({ ok: false, error: "That is a folder." }, 400);
    const native = /^application\/vnd\.google-apps\.(document|spreadsheet|presentation|drawing)$/.test(mime);
    if (!native && Number(meta.size) > MAX_BYTES) return json({ ok: false, error: "That file is too large to open here." }, 413);
    const fileRes = await fetch(
      native ? `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=application/pdf` : `https://www.googleapis.com/drive/v3/files/${id}?alt=media&supportsAllDrives=true`,
      { headers: auth },
    );
    if (!fileRes.ok || !fileRes.body) return json({ ok: false, error: `Drive ${fileRes.status}` }, 502);
    const name = String(meta.name || "file") + (native && !/\.pdf$/i.test(String(meta.name || "")) ? ".pdf" : "");
    return new Response(fileRes.body, {
      status: 200,
      headers: {
        "Content-Type": native ? "application/pdf" : mime,
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
        "X-File-Name": encodeURIComponent(name),
        "Cache-Control": "private, no-store",
        ...CORS,
      },
    });
  } catch (e: any) {
    return json({ ok: false, error: e.message || String(e) }, 500);
  }
});
