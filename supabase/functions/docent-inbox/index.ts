// The Docents mailbox (docents@thenorthstarhouse.org) inside the Volunteer Hub: read the correspondence and reply from the Hub.
// Only private tour requests are handled here: mail is imported, listed and sent only for people who submitted the Docent Tour
// request form (matched by the email on their request); everything else in the mailbox is ignored.
//
// POST body, one of:
//   { action: "sync" }                                   pull new mail from the Docents Gmail inbox into docent_messages
//   { action: "broadcast", subject, body, dates? }       email everyone who RSVP'd for an upcoming PUBLIC tour (optionally only certain tour dates, YYYY-MM-DD),
//                                                        each person getting their own copy, from docents@
//   { action: "requesters" }                             the people who requested a private tour (name, email, date, what they asked)
//   { action: "list" }                                   every saved message (newest first); the Hub groups them by person
//   { action: "send", to, subject, body, name? }         email a person from docents@ (a reply or a new message) and record it
//
// Only a signed-in Hub volunteer may call it: the caller's Supabase sign-in token is checked and must belong to a volunteer in
// the 2026 Volunteers list (the public anon key is refused). Mail is read through the same Google service account the venue
// inbox uses, acting as the mailbox (domain-wide delegation, gmail.readonly). Replies go out through the send-email function from
// docents@northstarhouse.org with Reply-To docents@thenorthstarhouse.org, so the person's answer lands back in this mailbox
// and is pulled in by the next sync. Each Gmail message is stored once (docent_messages.gmail_id is unique).

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_SERVICE_ACCOUNT_KEY = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY");
const MAILBOX = "docents@thenorthstarhouse.org";
const DOCENT_TOUR_FORM_ID = "0635cd26-b0c7-4076-b9b1-bd25d1949467";
const PUBLIC_TOUR_RSVP_FORM_ID = "74efea38-e863-4050-921e-234b563be78e";

// People who asked for a private tour, by email (newest request wins for the name).
async function tourRequesters() {
  const rows = await sb(`/rest/v1/nsh_form_responses?select=id,answers,created_at&form_id=eq.${DOCENT_TOUR_FORM_ID}&order=created_at.desc&limit=1000`).then((r) => r.json());
  const by = new Map<string, { email: string; name: string; requested: string; notes: string }>();
  for (const r of Array.isArray(rows) ? rows : []) {
    const a = r.answers || {};
    const email = String(a.dt_email || "").trim().toLowerCase();
    if (!email || by.has(email)) continue;
    by.set(email, { email, name: `${a.dt_first || ""} ${a.dt_last || ""}`.trim() || email, requested: r.created_at, notes: String(a.dt_notes || "") });
  }
  return by;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-app-token",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS } });
const sb = (path: string, init: RequestInit = {}) =>
  fetch(`${SUPABASE_URL}${path}`, { ...init, headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json", ...(init.headers || {}) } });

// ---------- who is asking ----------
async function signedInVolunteer(req: Request): Promise<string | null> {
  const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!bearer) return null;
  const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${bearer}` } });
  if (!u.ok) return null;
  const email = String((await u.json())?.email || "").trim().toLowerCase();
  if (!email) return null;
  const v = await sb(`/rest/v1/${encodeURIComponent("2026 Volunteers")}?select=${encodeURIComponent('"First Name","Last Name"')}&Email=ilike.${encodeURIComponent(email)}&limit=1`).then((r) => r.json());
  const row = Array.isArray(v) ? v[0] : null;
  return row ? `${row["First Name"] || ""} ${row["Last Name"] || ""}`.trim() || email : null;
}

// The name on outgoing mail: first name only, e.g. "Rich · North Star House Docents" (the full name stays in the message log).
const docentSender = (full: string) => `${String(full || "").trim().split(/\s+/)[0] || "North Star House"} · North Star House Docents`;

// ---------- Gmail ----------
function b64url(bytes: ArrayBuffer | Uint8Array) {
  const a = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = "";
  for (const b of a) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function gmailToken(): Promise<string> {
  const sa = JSON.parse(GOOGLE_SERVICE_ACCOUNT_KEY!);
  const now = Math.floor(Date.now() / 1000);
  const enc = new TextEncoder();
  const input = `${b64url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })))}.${b64url(enc.encode(JSON.stringify({
    iss: sa.client_email, sub: MAILBOX, scope: "https://www.googleapis.com/auth/gmail.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  })))}`;
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(input));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${input}.${b64url(sig)}`,
  });
  const d = await r.json();
  if (!r.ok) throw new Error(`Google sign-in as ${MAILBOX} failed (${r.status}): ${d.error_description || d.error || ""}`);
  return d.access_token;
}
// deno-lint-ignore no-explicit-any
type Part = any;
function decode(data: string): string {
  const bin = atob(data.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}
function findBody(part: Part, mime: string): string {
  if (!part) return "";
  if (part.mimeType === mime && part.body?.data) return decode(part.body.data);
  for (const p of part.parts || []) { const t = findBody(p, mime); if (t) return t; }
  return "";
}
const htmlToText = (h: string) => h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, " ");
// Just what the person wrote: drop the quoted copy of the earlier email.
function newTextOnly(t: string) {
  const cut = t.search(/^\s*(On .{5,200}wrote:|-{2,}\s*Original Message\s*-{2,}|From:\s.+\nSent:\s)/m);
  let out = cut > 0 ? t.slice(0, cut) : t;
  out = out.split("\n").filter((l) => !/^\s*>/.test(l)).join("\n");
  return out.replace(/\n{3,}/g, "\n\n").trim().slice(0, 6000);
}
const header = (m: Part, name: string) => (m.payload?.headers || []).find((h: { name: string }) => h.name.toLowerCase() === name.toLowerCase())?.value || "";
function parseAddr(v: string) {
  const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return m ? { name: m[1].trim(), email: m[2].trim().toLowerCase() } : { name: "", email: v.trim().toLowerCase() };
}

async function syncInbox() {
  if (!GOOGLE_SERVICE_ACCOUNT_KEY) throw new Error("Google service account is not configured");
  const auth = { Authorization: `Bearer ${await gmailToken()}` };
  // People writing to the mailbox (not automated mail, not our own copies).
  const q = "in:inbox newer_than:14d -category:promotions -category:social -from:(noreply OR no-reply OR mailer-daemon OR notifications OR voice-noreply@google.com)";
  const list = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=100&q=${encodeURIComponent(q)}`, { headers: auth }).then((r) => r.json());
  if (list.error) throw new Error(`Gmail: ${list.error.message || JSON.stringify(list.error)}`);
  const ids: string[] = (list.messages || []).map((m: { id: string }) => m.id);
  if (!ids.length) return 0;
  const requesters = await tourRequesters();
  const seenRows = await sb(`/rest/v1/docent_messages?select=gmail_id&gmail_id=in.(${ids.map((i) => `"${i}"`).join(",")})`).then((r) => r.json());
  const seen = new Set((Array.isArray(seenRows) ? seenRows : []).map((r: { gmail_id: string }) => r.gmail_id));
  let imported = 0;
  for (const id of ids.filter((i) => !seen.has(i))) {
    const m = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, { headers: auth }).then((r) => r.json());
    if (m.error) continue;
    const from = parseAddr(header(m, "From"));
    if (!from.email || from.email === MAILBOX) continue;
    if (!requesters.has(from.email)) continue; // only people who requested a private tour
    const text = findBody(m.payload, "text/plain") || htmlToText(findBody(m.payload, "text/html"));
    const body = newTextOnly(text);
    if (!body) continue;
    const when = Number(m.internalDate) ? new Date(Number(m.internalDate)).toISOString() : new Date().toISOString();
    const res = await sb("/rest/v1/docent_messages?on_conflict=gmail_id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ gmail_id: id, direction: "incoming", person_email: from.email, person_name: from.name || from.email, subject: header(m, "Subject") || "(no subject)", body, created_at: when }),
    });
    if (res.ok) imported++;
  }
  return imported;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "Unsupported method" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    // Scheduled import (every 15 minutes): only pulls new mail from people who requested a tour into docent_messages. It returns nothing but a count.
    if (action === "autosync") {
      try { return json({ success: true, imported: await syncInbox() }); }
      catch (e) { return json({ success: false, error: (e as Error).message }, 200); }
    }

    const who = await signedInVolunteer(req);
    if (!who) return json({ error: "Sign in to the Volunteer Hub to use the Docents inbox." }, 401);

    if (action === "sync") {
      try { return json({ success: true, imported: await syncInbox() }); }
      catch (e) { return json({ success: false, error: (e as Error).message }, 200); }
    }

    if (action === "list") {
      const rows = await sb("/rest/v1/docent_messages?select=*&order=created_at.desc&limit=1500").then((r) => r.json());
      const ok = await tourRequesters();
      return json({ success: true, messages: (Array.isArray(rows) ? rows : []).filter((m: { person_email: string }) => ok.has(m.person_email)) });
    }

    if (action === "broadcast") {
      const subject = String(body.subject || "").trim().slice(0, 300);
      const text = String(body.body || "").trim();
      if (!subject || !text) return json({ error: "A subject and a message are required." }, 400);
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
      const rows = await sb(`/rest/v1/nsh_form_responses?select=answers&form_id=eq.${PUBLIC_TOUR_RSVP_FORM_ID}&answers->>pt_tour_date=gte.${today}&limit=2000`).then((r) => r.json());
      const only = Array.isArray(body.dates) && body.dates.length ? new Set(body.dates.map(String)) : null;
      const people = new Map<string, string>();
      for (const r of Array.isArray(rows) ? rows : []) {
        const a = r.answers || {};
        const email = String(a.pt_email || "").trim().toLowerCase();
        if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) continue;
        if (only && !only.has(String(a.pt_tour_date))) continue;
        if (!people.has(email)) people.set(email, String(a.pt_name || "").trim());
      }
      if (!people.size) return json({ success: false, error: "No one with an email address has RSVP'd for those tours." }, 200);
      let sent = 0; const failed: string[] = [];
      for (const [email, name] of people) {
        const first = name.split(/\s+/)[0] || "";
        const personal = text.replace(/\{name\}/gi, first || "there");
        const r = await fetch(`${SUPABASE_URL}/functions/v1/send-email`, {
          method: "POST", headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({ to: [email], subject, body: personal, fromEmail: "docents@northstarhouse.org", replyTo: MAILBOX, sender: docentSender(who) }),
        });
        if (r.ok) sent++; else failed.push(email);
      }
      return json({ success: true, sent, failed: failed.length, total: people.size });
    }

    if (action === "requesters") {
      return json({ success: true, requesters: Array.from((await tourRequesters()).values()) });
    }

    if (action === "send") {
      const to = String(body.to || "").trim().toLowerCase();
      const subject = String(body.subject || "").trim().slice(0, 300);
      const text = String(body.body || "").trim();
      if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to)) return json({ error: "Enter a valid email address." }, 400);
      if (!subject || !text) return json({ error: "A subject and a message are required." }, 400);
      if (!(await tourRequesters()).has(to)) return json({ error: "This inbox is for private tour requests only. That address has not requested a tour." }, 400);
      const sent = await fetch(`${SUPABASE_URL}/functions/v1/send-email`, {
        method: "POST",
        headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ to: [to], subject, body: text, fromEmail: "docents@northstarhouse.org", replyTo: MAILBOX, sender: docentSender(who) }),
      });
      if (!sent.ok) return json({ success: false, error: `The email could not be sent (${sent.status}): ${(await sent.text()).slice(0, 200)}` }, 200);
      const saved = await sb("/rest/v1/docent_messages", {
        method: "POST", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ direction: "outgoing", person_email: to, person_name: String(body.name || "").trim() || to, subject, body: text, sent_by: who }),
      }).then((r) => r.json());
      return json({ success: true, message: Array.isArray(saved) ? saved[0] : null });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ success: false, error: (e as Error).message || String(e) }, 500);
  }
});
