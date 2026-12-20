// Attachments on Ideas & Initiatives. POST uploads a file into the "Ideas & Initiatives Attachments" Drive folder (inside the
// same Shared Drive as the other Portal Backend folders). GET ?fileId=<id> streams a file back out of that folder only, so people
// can open attachments inside the Portal without having any access to Drive.
//
// POST body: { filename, mimeType, base64 }

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_SERVICE_ACCOUNT_KEY = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY")!;

// Same Shared Drive root the Acknowledgements/Checks/Mail folders live in.
const ATTACHMENTS_PARENT_FOLDER_ID = "1M4p35h-L_V0Ikgz2YNJh5eklp62Dp0wx";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-app-token",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

// ---------- Google service-account auth (same pattern as generate-acknowledgment / upload-check / upload-mail) ----------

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
// batch of attachment uploads back-to-back only resolves the "Ideas & Initiatives Attachments"
// folder once.
let warmAttachmentsFolderId: string | null = null;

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

async function resolveAttachmentsFolder(token: string) {
  if (warmAttachmentsFolderId) return warmAttachmentsFolderId;
  warmAttachmentsFolderId = await driveFindOrCreateFolder("Quarterly Report Attachments", ATTACHMENTS_PARENT_FOLDER_ID, token);
  return warmAttachmentsFolderId;
}

async function driveUploadFile(filename: string, bytes: Uint8Array, mimeType: string, folderId: string, token: string, extraMetadata: Record<string, unknown> = {}) {
  const metadata = { name: filename, parents: [folderId], ...extraMetadata };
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

// Word-type documents are saved as PDFs: Drive converts the upload to a Google Doc, exports it as a PDF, and the temporary Doc is deleted.
const WORD_TYPES = ["application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.oasis.opendocument.text", "application/rtf", "text/rtf"];
function isWordDoc(filename: string, mimeType: string) {
  return WORD_TYPES.includes(mimeType) || /\.(docx?|odt|rtf)$/i.test(filename);
}
async function convertToPdf(filename: string, bytes: Uint8Array, mimeType: string, folderId: string, token: string) {
  const temp = await driveUploadFile(filename, bytes, mimeType, folderId, token, { mimeType: "application/vnd.google-apps.document" });
  try {
    const ex = await fetch(`https://www.googleapis.com/drive/v3/files/${temp.id}/export?mimeType=application%2Fpdf&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
    if (!ex.ok) throw new Error(`Drive PDF export failed: ${ex.status} ${await ex.text()}`);
    const pdfBytes = new Uint8Array(await ex.arrayBuffer());
    const pdfName = filename.replace(/\.(docx?|odt|rtf)$/i, "") + ".pdf";
    const pdf = await driveUploadFile(pdfName, pdfBytes, "application/pdf", folderId, token);
    return { ...pdf, name: pdfName };
  } finally {
    await fetch(`https://www.googleapis.com/drive/v3/files/${temp.id}?supportsAllDrives=true`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  }
}

// ---------- Per-initiative folders in NSH Archives > Documents ----------
// Each idea/initiative gets its own folder at NSH Archives > Documents > Ideas & Initiatives > <Category> > "<title> <year>", holding a snapshot of what
// was first submitted (Initial Submission doc) and a copy of every attachment. Folders are found by the idea's id, so a later title change
// never creates a second folder.
const ARCHIVE_DOCUMENTS_ROOT_FOLDER_ID = "1N9mnKscP4fAs8qSY7QOZEmm4JfQUnBP2"; // NSH Archives > Documents (the Documents root the Volunteer Hub upload uses)
// category: undefined = leave the folder where it is; a name = file it under that category folder; "" = no category, so it sits directly in Ideas & Initiatives.
// The top folder used to be called "_Ideas & Initiatives"; if it still has the old name it is renamed rather than duplicated.
async function resolveIdeasRoot(token: string) {
  const find = async (name: string) => {
    const q = `name='${name.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and '${ARCHIVE_DOCUMENTS_ROOT_FOLDER_ID}' in parents and trashed=false`;
    const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&includeItemsFromAllDrives=true&supportsAllDrives=true&fields=files(id)`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error(`Drive folder lookup failed: ${r.status} ${await r.text()}`);
    return ((await r.json()).files || [])[0]?.id as string | undefined;
  };
  const current = await find("Ideas & Initiatives");
  if (current) return current;
  const old = await find("_Ideas & Initiatives");
  if (old) {
    const rn = await fetch(`https://www.googleapis.com/drive/v3/files/${old}?supportsAllDrives=true`, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ name: "Ideas & Initiatives" }) });
    if (!rn.ok) throw new Error(`Renaming the Ideas & Initiatives folder failed: ${rn.status} ${await rn.text()}`);
    return old;
  }
  return driveFindOrCreateFolder("Ideas & Initiatives", ARCHIVE_DOCUMENTS_ROOT_FOLDER_ID, token);
}
async function resolveInitiativeFolder(ideaId: string, title: string, year: string, category: string | undefined, token: string) {
  const rootId = await resolveIdeasRoot(token);
  const catName = String(category ?? "").replace(/[\\/:*?"<>|]/g, "").trim().slice(0, 60);
  const parentId = catName ? await driveFindOrCreateFolder(catName, rootId, token) : rootId;
  const q = `mimeType='application/vnd.google-apps.folder' and trashed=false and appProperties has { key='ideaId' and value='${ideaId}' }`;
  const found = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&includeItemsFromAllDrives=true&supportsAllDrives=true&fields=files(id,parents)`, { headers: { Authorization: `Bearer ${token}` } });
  if (!found.ok) throw new Error(`Initiative folder lookup failed: ${found.status} ${await found.text()}`);
  const list = (await found.json()).files || [];
  const clean = String(title || "Untitled").replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 90) || "Untitled";
  const folderName = year ? `${clean} ${year}` : clean;
  if (list.length) {
    // Moved into the chosen category folder when the category is given and the folder is somewhere else.
    if (category !== undefined && !(list[0].parents || []).includes(parentId)) {
      const from = (list[0].parents || []).join(",");
      const mv = await fetch(`https://www.googleapis.com/drive/v3/files/${list[0].id}?addParents=${parentId}${from ? `&removeParents=${from}` : ""}&supportsAllDrives=true`, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: "{}" });
      if (!mv.ok) throw new Error(`Moving the initiative folder failed: ${mv.status} ${await mv.text()}`);
    }
    // When a year is given (creation / one-time rename pass) the folder is renamed to match; otherwise it is left as it is.
    if (year && title) await fetch(`https://www.googleapis.com/drive/v3/files/${list[0].id}?supportsAllDrives=true`, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ name: folderName }) });
    return list[0].id as string;
  }
  const created = await fetch("https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: folderName, mimeType: "application/vnd.google-apps.folder", parents: [parentId], appProperties: { ideaId } }),
  });
  if (!created.ok) throw new Error(`Initiative folder create failed: ${created.status} ${await created.text()}`);
  return (await created.json()).id as string;
}
async function driveHasNamed(name: string, folderId: string, token: string) {
  const q = `name='${name.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}' and '${folderId}' in parents and trashed=false`;
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&includeItemsFromAllDrives=true&supportsAllDrives=true&fields=files(id)`, { headers: { Authorization: `Bearer ${token}` } });
  return r.ok && ((await r.json()).files || []).length > 0;
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// ---------- HTTP entrypoint ----------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });

  try {
    if (req.method === "GET") {
      const fileId = new URL(req.url).searchParams.get("fileId") || "";
      if (!/^[A-Za-z0-9_-]{10,}$/.test(fileId)) return json({ error: "fileId is required" }, 400);
      const token = await getDriveAccessToken();
      const folderId = await resolveAttachmentsFolder(token);
      const metaRes = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,mimeType,parents&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
      if (!metaRes.ok) return json({ error: "File not found" }, 404);
      const meta = await metaRes.json();
      // Only ever serve files that live in the attachments folder -- never an arbitrary Drive file.
      if (!Array.isArray(meta.parents) || !meta.parents.includes(folderId)) return json({ error: "Not an idea attachment" }, 403);
      const dl = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
      if (!dl.ok) return json({ error: "Could not read the file" }, 502);
      return new Response(dl.body, { headers: { "Content-Type": meta.mimeType || "application/octet-stream", "X-File-Name": encodeURIComponent(meta.name || "file"), "Access-Control-Expose-Headers": "X-File-Name", ...CORS_HEADERS } });
    }
    if (req.method !== "POST") return json({ error: "Unsupported method" }, 405);

    const body = await req.json();
    if (body.action === "initiative") {
      const ideaId = String(body.ideaId || "");
      if (!/^\d{1,9}$/.test(ideaId)) return json({ error: "ideaId is required" }, 400);
      const token = await getDriveAccessToken();
      const year = /^\d{4}$/.test(String(body.year || "")) ? String(body.year) : "";
      const category = typeof body.category === "string" ? body.category : undefined;
      const folderId = await resolveInitiativeFolder(ideaId, String(body.title || ""), year, category, token);
      let summary = "skipped", copied = "skipped";
      if (body.summaryHtml && !(await driveHasNamed("Initial Submission", folderId, token))) {
        await driveUploadFile("Initial Submission", new TextEncoder().encode(String(body.summaryHtml)), "text/html", folderId, token, { mimeType: "application/vnd.google-apps.document" });
        summary = "created";
      }
      if (body.copyFileId) {
        const attFolder = await resolveAttachmentsFolder(token);
        const fileId = String(body.copyFileId);
        if (!/^[A-Za-z0-9_-]{10,}$/.test(fileId)) return json({ error: "bad copyFileId" }, 400);
        const metaRes = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,parents&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
        if (!metaRes.ok) return json({ error: "File not found" }, 404);
        const meta = await metaRes.json();
        // Only files that live in the idea attachments folder can be copied.
        if (!Array.isArray(meta.parents) || !meta.parents.includes(attFolder)) return json({ error: "Not an idea attachment" }, 403);
        const name = String(body.copyName || meta.name || "attachment");
        if (await driveHasNamed(name, folderId, token)) copied = "exists";
        else {
          const cp = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/copy?supportsAllDrives=true&fields=id`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ name, parents: [folderId] }) });
          if (!cp.ok) throw new Error(`Attachment copy failed: ${cp.status} ${await cp.text()}`);
          copied = "copied";
        }
      }
      return json({ success: true, folderId, folderUrl: `https://drive.google.com/drive/folders/${folderId}`, summary, copied });
    }
    const { filename, mimeType, base64 } = body;
    if (!filename || !mimeType || !base64) return json({ error: "filename, mimeType, and base64 are required" }, 400);

    const bytes = base64ToBytes(base64);
    const token = await getDriveAccessToken();
    const folderId = await resolveAttachmentsFolder(token);
    if (isWordDoc(filename, mimeType)) {
      try {
        const pdf = await convertToPdf(filename, bytes, mimeType, folderId, token);
        return json({ success: true, url: pdf.webViewLink, fileId: pdf.id, name: pdf.name, mimeType: "application/pdf", converted: true });
      } catch (e) {
        console.error("PDF conversion failed, saving the original file instead:", e);
      }
    }
    const uploaded = await driveUploadFile(filename, bytes, mimeType, folderId, token);

    return json({ success: true, url: uploaded.webViewLink, fileId: uploaded.id });
  } catch (err: any) {
    return json({ success: false, error: err.message || String(err) }, 500);
  }
});
