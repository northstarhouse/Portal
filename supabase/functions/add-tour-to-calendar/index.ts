// Creates a real Google Calendar event for a booked estate tour. Invoked by
// a Postgres trigger (see add_tour_calendar_sync.sql) whenever an
// estate_tours row's status becomes 'booked' -- works regardless of which
// app performed the write (the public booking site's atomic claim, or
// Portal's own "Schedule a Tour"), since the hook is on the table itself.
//
// Reuses the same GOOGLE_SERVICE_ACCOUNT_KEY already set up for Drive (see
// generate-acknowledgment/index.ts) with an added Calendar scope, rather
// than provisioning a second service account. The calendar
// (thenorthstarhouse@gmail.com) must be shared with that service account's
// client_email, granting "Make changes to events" -- a service account has
// no calendar access by default even with the right OAuth scope, and that
// sharing step has to be done once by hand in Google Calendar's own
// settings, not from here.
//
// POST body: { id: uuid } -- the estate_tours row id. Looks the row up
// itself (rather than trusting a full payload from the trigger) so it
// always acts on current data.
//
// Idempotent: does nothing if the row already has a gcal_event_id (set
// after a successful create), so a retried trigger delivery or a second
// UPDATE that leaves status='booked' can't create a duplicate event.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GOOGLE_SERVICE_ACCOUNT_KEY = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_KEY")!;
const CALENDAR_ID = "thenorthstarhouse@gmail.com";
const TIME_ZONE = "America/Los_Angeles";

const sbHeaders = (extra?: Record<string, string>) => ({
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  "Content-Type": "application/json",
  ...extra,
});

async function sbGet(path: string) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: sbHeaders() });
  if (!res.ok) throw new Error(`Supabase GET ${path} failed: ${res.status} ${await res.text()}`);
  return res.json();
}

async function sbPatch(path: string, body: unknown) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: "PATCH",
    headers: sbHeaders({ Prefer: "return=minimal" }),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Supabase PATCH ${path} failed: ${res.status} ${await res.text()}`);
}

// ---------- Google service-account auth (same JWT/OAuth2 flow as
// generate-acknowledgment, scoped to Calendar instead of Drive) ----------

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

async function getCalendarAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) return cachedToken.token;

  const sa = JSON.parse(GOOGLE_SERVICE_ACCOUNT_KEY);
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claims = {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/calendar.events",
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

type Tour = {
  id: string;
  date: string | null;
  start_time: string | null;
  duration_min: number | null;
  guide_name: string | null;
  visitor_name: string | null;
  visitor_email: string | null;
  visitor_phone: string | null;
  status: string;
  gcal_event_id: string | null;
  inquiry_form_id: string | null;
  inquiry_answers: Record<string, unknown> | null;
};

// Tour requests all come through estate_tours, but the visitor filled out one
// of several different inquiry forms on the public site -- Weddings has its
// own form id, while Private/Public Events, Non-Profit, and Memorials all
// share one form id and are told apart by a preset "event type" answer.
// Mirrors tourCategoryLabel() in the Portal app (src/app.jsx).
const WEDDING_FORM_ID = "1eea2137-f94d-414b-a977-4ed622214580";
const EVENT_TYPE_FIELD_ID = "0uj9rtfk";

// Guide colors on the calendar: Derek yellow ("Banana"), Jen blue ("Peacock"). Other guides keep the calendar default.
// Calendar event title. Women's History Month tours carry their full name ("Women's History Month - Venue Tour").
function tourCalendarTitle(category?: string | null): string {
  if (category === "Wedding second walk-through") return "Wedding Walk Through";
  if (/women'?s history month/i.test(String(category || ""))) return String(category);
  return "Estate Tour";
}

function guideColor(guide: string | null): string | null {
  const g = String(guide || "").trim();
  if (/^derek\b/i.test(g)) return "5";
  if (/^jen(nifer)?\b/i.test(g)) return "7";
  return null;
}

function tourCategoryLabel(tour: Tour): string {
  if (tour.inquiry_form_id === WEDDING_FORM_ID) return "Wedding";
  const eventType = tour.inquiry_answers?.[EVENT_TYPE_FIELD_ID];
  if (eventType === "Non-Profit Event") return "Non-Profit";
  if (eventType === "Memorial") return "Memorials";
  if (eventType === "Private Event" || eventType === "Public Event") return "Event";
  return "Tour";
}

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") return new Response(JSON.stringify({ error: "POST only" }), { status: 405 });
    const body = await req.json();
    const { id } = body;
    // One-time recolor: set the guide color on every upcoming booked tour already on the calendar.
    if (body.recolor === true) {
      const today = new Date().toISOString().slice(0, 10);
      const tours: Tour[] = await sbGet(`estate_tours?status=eq.booked&date=gte.${today}&gcal_event_id=not.is.null&select=id,guide_name,gcal_event_id`);
      const token = await getCalendarAccessToken();
      const out = { updated: 0, skipped: 0, failed: [] as string[] };
      for (const t of tours) {
        const colorId = guideColor(t.guide_name);
        if (!colorId) { out.skipped++; continue; }
        const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID)}/events/${encodeURIComponent(t.gcal_event_id!)}`, {
          method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ colorId }),
        });
        if (r.ok) out.updated++; else out.failed.push(t.id + ": " + r.status);
      }
      return new Response(JSON.stringify({ ok: true, ...out }), { headers: { "Content-Type": "application/json" } });
    }
    if (!id) return new Response(JSON.stringify({ error: "id required" }), { status: 400 });

    const rows: Tour[] = await sbGet(`estate_tours?id=eq.${encodeURIComponent(id)}&select=*`);
    const tour = rows[0];
    if (!tour) return new Response(JSON.stringify({ error: "No tour with that id" }), { status: 404 });
    if (tour.status !== "booked") return new Response(JSON.stringify({ ok: true, skipped: "not booked" }));
    if (tour.gcal_event_id) return new Response(JSON.stringify({ ok: true, skipped: "already synced", eventId: tour.gcal_event_id }));
    if (!tour.date || !tour.start_time) return new Response(JSON.stringify({ ok: true, skipped: "missing date/time" }));

    const duration = tour.duration_min || 45;
    const startDateTime = `${tour.date}T${tour.start_time}`;
    const startMs = new Date(`${tour.date}T${tour.start_time}Z`).getTime(); // wall-clock arithmetic only; Z here is just to get Date to parse it, timeZone below is what actually governs it
    const endDateTime = new Date(startMs + duration * 60000).toISOString().slice(0, 19);

    const contactLines = [
      `Type: ${tourCategoryLabel(tour)}`,
      tour.visitor_email ? `Email: ${tour.visitor_email}` : null,
      tour.visitor_phone ? `Phone: ${tour.visitor_phone}` : null,
      tour.guide_name ? `Guide: ${tour.guide_name}` : null,
    ].filter(Boolean).join("\n");

    const token = await getCalendarAccessToken();
    const eventRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID)}/events`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          summary: `${tourCalendarTitle((tour as { category?: string | null }).category)} with ${tour.visitor_name || "a Visitor"}`,
          description: contactLines || undefined,
          start: { dateTime: startDateTime, timeZone: TIME_ZONE },
          end: { dateTime: endDateTime, timeZone: TIME_ZONE },
          // organizer.email can't be changed to an identity this service
          // account doesn't control (Calendar silently keeps the real
          // one), but displayName is a friendly label Calendar does let
          // you override -- trying it here; the response below reports
          // back what Google actually assigned either way.
          organizer: { displayName: "North Star House" },
          // Guide colors: Derek blue ("Blueberry"), Jen green ("Basil", the closest event color to Avocado, which
          // Google only offers for whole calendars). Other guides keep the calendar's default color.
          ...(guideColor(tour.guide_name) ? { colorId: guideColor(tour.guide_name) } : {}),
        }),
      },
    );
    if (!eventRes.ok) {
      const errText = await eventRes.text();
      return new Response(JSON.stringify({ error: `Calendar insert failed: ${eventRes.status} ${errText}` }), { status: 502 });
    }
    const event = await eventRes.json();

    await sbPatch(`estate_tours?id=eq.${encodeURIComponent(id)}`, { gcal_event_id: event.id });

    // Refresh the cache immediately so this booking shows up right away
    // instead of waiting for the next scheduled poll -- fire-and-forget,
    // a stale cache for a few hours isn't worth failing this request over.
    fetch(`${SUPABASE_URL}/functions/v1/refresh-calendar-cache`, { method: "POST", headers: sbHeaders() }).catch(() => {});

    return new Response(JSON.stringify({ ok: true, eventId: event.id, organizer: event.organizer, creator: event.creator }), { headers: { "Content-Type": "application/json" } });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
