// Drives the wedding-inquiry pipeline: staged follow-up emails, tour
// confirmations/reminders, and post-tour docs. Invoked on a schedule by
// pg_cron (see supabase-venue-pipeline-cron.sql). Every step is guarded by
// a *_sent_at / status column so re-running this is always safe.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SCHEDULING_BASE_URL = 'https://northstarhouse.github.io/venue/';
const LOGO_URL = 'https://northstarhouse.github.io/venue/assets/logo.png';
// Weddings and everything else (Private/Public Events, Non-Profit, Memorials)
// have separate pre-booking forms -- weddings' asks for a partner's name,
// the others don't. event_type is null for inquiries from before this split.
const PREBOOKING_FORM_URL_WEDDING = 'https://northstarhouse.github.io/NSH-forms/?view=form&id=a3a383f7-e1db-4344-9dec-ea879ad3406d';
const PREBOOKING_FORM_URL_EVENT = 'https://northstarhouse.github.io/NSH-forms/?view=form&id=668f27d4-7e2d-4ce6-ba0c-bac5ddf9d8f8';
function prebookingFormUrlFor(eventType?: string | null) {
  return eventType && eventType !== 'Wedding' ? PREBOOKING_FORM_URL_EVENT : PREBOOKING_FORM_URL_WEDDING;
}
// Mirrors tourCategoryLabel() in the Portal's src/app.jsx -- keep in sync if
// that logic ever changes (manual category override, then the wedding
// inquiry form id, then the "what kind of event" answer on the shared
// inquiry forms).
const TOUR_EVENT_TYPE_FIELD_ID = '0uj9rtfk';
const TOUR_WEDDING_FORM_ID = '1eea2137-f94d-414b-a977-4ed622214580';
function estateTourCategory(tour: { category?: string | null; inquiry_form_id?: string | null; inquiry_answers?: Record<string, unknown> | null }) {
  if (tour.category) return tour.category;
  if (tour.inquiry_form_id === TOUR_WEDDING_FORM_ID) return 'Wedding';
  const eventType = tour.inquiry_answers?.[TOUR_EVENT_TYPE_FIELD_ID];
  if (eventType === 'Non-Profit Event') return 'Non-Profit';
  if (eventType === 'Memorial') return 'Memorials';
  if (eventType === 'Private Event' || eventType === 'Public Event') return 'Event';
  return 'Tour';
}
// Public, no-login Client Guidebook, published from the venue-portal repo at venue.northstarhouse.org.
const GUIDEBOOK_URL = 'https://venue.northstarhouse.org/guidebook/';
const AVAILABILITY_CALENDAR_URL = 'https://northstarhouse.github.io/venue/?availability=1';
// The after-tour email (toured_docs) includes the Client Guidebook for weddings only: a line with the link above the
// pre-booking form, and a "View Guidebook" button next to the form button. Other event types get just the form button.
function touredDocsFor(tpl: { subject: string; body: string; html_body: string }, eventType?: string | null) {
  const wedding = eventType === 'Wedding';
  const formLine = "If you'd like to move forward with booking, please complete our pre-booking form";
  const body = !wedding ? tpl.body : tpl.body.includes(formLine)
    ? tpl.body.replace(formLine, 'Here is our Client Guidebook, which your Venue Coordinator reviewed with you: {{guidebook_link}}\n\n' + formLine)
    : tpl.body + '\n\nClient Guidebook: {{guidebook_link}}';
  let html = tpl.html_body || '';
  if (wedding) html = html.replace(formLine + '.', "Here is our Client Guidebook, which your Venue Coordinator reviewed with you, along with our pre-booking form if you'd like to move forward with booking.");
  // The button row spans the full width of the email: two half-width buttons for weddings, one full-width otherwise.
  const btn = 'display:block;text-align:center;text-decoration:none;font-size:15px;font-weight:600;padding:14px 12px;border-radius:8px;';
  const guideBtn = `<td width="50%" style="padding:0 6px 0 0;"><a href="{{guidebook_link}}" style="${btn}background:#886c44;color:#ffffff;border:1.5px solid #886c44;">View Guidebook</a></td>`;
  const formBtn = `<td width="${wedding ? '50%' : '100%'}" style="padding:0 0 0 ${wedding ? '6px' : '0'};"><a href="{{prebooking_link}}" style="${btn}background:${wedding ? 'transparent' : '#886c44'};color:${wedding ? '#886c44' : '#ffffff'};border:1.5px solid #886c44;">Pre-Booking Form</a></td>`;
  const row = /<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 20px;">[\s\S]*?Pre-Booking Form<\/a><\/td>\s*<\/tr>\s*<\/table>/;
  if (row.test(html)) {
    html = html.replace(row, `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;"><tr>${wedding ? guideBtn : ''}${formBtn}</tr></table>`);
  } else if (wedding) {
    html = html.replace('<td style="padding:0 0 0 8px;"><a href="{{prebooking_link}}"', guideBtn + '\n    <td style="padding:0 0 0 8px;"><a href="{{prebooking_link}}"');
  }
  return { ...tpl, body, html_body: html };
}
// Clients' event page (payments, insurance, questionnaire, brick wording), unlocked by their venue code.
const CLIENT_PAGE_URL = 'https://venue.northstarhouse.org/';
// Venue code = wedding date written like DEC-28-2026.
const venueCode = (d: unknown) => {
  const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][+m[2] - 1]}-${m[3]}-${m[1]}` : '';
};
const FEEDBACK_FORM_URL = 'https://northstarhouse.github.io/NSH-forms/?view=form&id=5ebe4961-d50e-47f1-9071-e81c2ada6233';
const TZ = 'America/Los_Angeles';

const headers = (extra?: Record<string, string>) => ({
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  'Content-Type': 'application/json',
  ...extra,
});

async function rest(path: string, init: RequestInit = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...headers(), ...(init.headers || {}) } });
  if (!res.ok) throw new Error(`${path} -> HTTP ${res.status}: ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

// Alternate-time requests await staff coordination. Do not chase them with
// generic scheduling emails or archive them for not choosing an open slot.
async function hasPendingTourRequest(email: string) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  const literal = normalized.replace(/[\\%_*]/g, '\\$&');
  const rows = await rest(`estate_tours?select=id&status=eq.requested&visitor_email=ilike.${encodeURIComponent(literal)}&limit=1`);
  return rows.length > 0;
}

function tourRequestHasExpired(tour: { requested_slots?: { date?: string }[] }, today: string) {
  const slots = tour.requested_slots;
  // Missing or malformed dates require staff review, never automatic deletion.
  return Array.isArray(slots) && slots.length > 0 && slots.every((slot) => {
    const date = slot?.date;
    return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
      && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date && date < today;
  });
}

let templateCache: Record<string, { subject: string; body: string; html_body: string }> | null = null;
async function getTemplates() {
  if (templateCache) return templateCache;
  const rows = await rest('venue_email_templates?select=key,subject,body,html_body');
  templateCache = {};
  for (const r of rows) templateCache[r.key] = { subject: r.subject, body: r.body, html_body: r.html_body || '' };
  return templateCache;
}

function fmtDate(d: string | Date) {
  return new Date(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: TZ });
}
function fmtTime(d: string | Date) {
  return new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
}

function escapeHtml(s: unknown) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

function fillTemplate(tpl: string, vars: Record<string, string>) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
}

// ── Branded HTML email shell ────────────────────────────────────────────────
function renderShell(innerHtml: string) {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      @import url('https://fonts.googleapis.com/css2?family=Cardo:ital,wght@0,400;0,700;1,400&display=swap');
    </style>
  </head>
  <body style="margin:0;padding:0;background:#f7f3ec;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f3ec;padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e8e0d5;">
          <tr><td bgcolor="#886c44" style="background-color:#886c44;background-image:linear-gradient(135deg,#a3845a 0%,#886c44 55%,#6f5534 100%);padding:24px;text-align:center;border-bottom:3px solid #c9ad7a;">
            <img src="${LOGO_URL}" alt="North Star House" width="180" style="display:block;margin:0 auto;max-width:180px;height:auto;" />
          </td></tr>
          <tr><td style="padding:32px 36px;font-family:Helvetica,Arial,sans-serif;">
            ${innerHtml}
          </td></tr>
          <tr><td style="background:#f7f3ec;padding:20px 36px;border-top:1px solid #e8e0d5;text-align:center;font-family:Helvetica,Arial,sans-serif;">
            <div style="font-size:11px;color:#999;">North Star House</div>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

// ── Self-scheduling widget: clickable open tour times ───────────────────────
async function fetchOpenSlots(limit = 5) {
  const nowIso = new Date().toISOString();
  const rows = await rest(`venue_tour_availability?select=id,slot_start,venue_tour_hosts(name)&is_booked=eq.false&slot_start=gt.${encodeURIComponent(nowIso)}&order=slot_start.asc&limit=${limit}`);
  return (rows || []).map((r: any) => ({ id: r.id, slot_start: r.slot_start, hostName: r.venue_tour_hosts?.name }));
}

function renderSlotsWidget(inquiryId: number, slots: { id: number; slot_start: string; hostName?: string }[]) {
  const seeAllLink = `${SCHEDULING_BASE_URL}?schedule=${inquiryId}`;
  if (!slots.length) {
    return `<p style="font-size:13px;color:#999;">No open tour times right now — reply to this email and we'll find a time together.</p>`;
  }
  const rows = slots.map((s) => {
    const link = `${SCHEDULING_BASE_URL}?schedule=${inquiryId}&slot=${s.id}`;
    return `<tr><td style="padding:0 0 8px;">
      <a href="${link}" style="display:block;background:#f7f3ec;border:1px solid #e0d8cc;border-radius:10px;padding:12px 16px;text-decoration:none;">
        <span style="font-size:13px;font-weight:700;color:#2a2a2a;">${escapeHtml(fmtDate(s.slot_start))}</span><br/>
        <span style="font-size:12px;color:#666;">${escapeHtml(fmtTime(s.slot_start))} with ${escapeHtml(s.hostName || 'our team')}</span>
      </a>
    </td></tr>`;
  }).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
    <p style="margin:14px 0 0;text-align:center;"><a href="${seeAllLink}" style="font-size:12px;color:#886c44;">See all available times →</a></p>`;
}

async function sendEmail(to: string, subject: string, body: string, html?: string) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/send-email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SERVICE_KEY}` },
    body: JSON.stringify({ to, subject, body, ...(html ? { html } : {}), sender: 'Venue Team', fromEmail: 'venue@northstarhouse.org' }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `send-email HTTP ${res.status}`);
  return data;
}

// Renders both the plain-text and HTML versions of a template. `textVars` are
// substituted as-is into the text body; `htmlVars` are substituted into the
// HTML body (caller is responsible for escaping any free-text values, e.g.
// inquiry name, before passing them here — links/dates built by us are safe raw).
// Safety net: the same subject is never emailed to the same address twice within 7 days by the automatic jobs, whatever else
// goes wrong (a flag that cannot be saved, a retry, a second run). Sends started by hand (manual: true) are never blocked.
async function sendTemplated(tpl: { subject: string; body: string; html_body: string }, to: string, textVars: Record<string, string>, htmlVars: Record<string, string>, opts: { manual?: boolean } = {}) {
  const subject = fillTemplate(tpl.subject, textVars);
  if (!opts.manual) {
    const addr = String(to || '').trim().toLowerCase();
    const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
    const recent = await rest(`pipeline_email_log?select=id&to_email=eq.${encodeURIComponent(addr)}&subject=eq.${encodeURIComponent(subject)}&sent_at=gte.${encodeURIComponent(since)}&limit=1`);
    if (Array.isArray(recent) && recent.length) { console.log('skipped duplicate automatic email', addr, subject); return null; }
    // Recorded before sending: if recording fails nothing is sent.
    await rest('pipeline_email_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ to_email: addr, subject }) });
  }
  const body = fillTemplate(tpl.body, textVars);
  const html = tpl.html_body ? renderShell(fillTemplate(tpl.html_body, htmlVars)) : undefined;
  return sendEmail(to, subject, body, html);
}

Deno.serve(async (req) => {
  // ── On-demand action: coordinator clicked "Reviewed - Send Proposal" ──
  if (req.method === 'POST') {
    let body: any = {};
    try { body = await req.clone().json(); } catch { /* no body / not JSON */ }
    if (body?.action === 'send_proposal' && body?.inquiryId) {
      try {
        const templates = await getTemplates();
        const rows = await rest(`venue_inquiries?select=*&id=eq.${body.inquiryId}`);
        const inq = rows?.[0];
        if (!inq) return new Response(JSON.stringify({ error: 'Inquiry not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
        if (!inq.email) return new Response(JSON.stringify({ error: 'Inquiry has no email address' }), { status: 400, headers: { 'Content-Type': 'application/json' } });

        await sendTemplated(templates.proposal_sent, inq.email,
          { name: inq.name },
          { name: escapeHtml(inq.name) }, { manual: true });

        const nowIso = new Date().toISOString();
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Proposal Sent', proposal_sent_at: nowIso }) });

        return new Response(JSON.stringify({ success: true }), { headers: { 'Content-Type': 'application/json' } });
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message || String(e) }), { status: 500, headers: { 'Content-Type': 'application/json' } });
      }
    }
  }

  // On-demand: send the after-tour pre-booking email for one estate tour that missed the automatic 1-2 hour window.
  // Sends once only (it records prebooking_form_sent_at, and refuses if that is already set).
  if (req.method === 'POST') {
    let b2: any = {};
    try { b2 = await req.clone().json(); } catch { /* no body */ }
    if (b2?.action === 'send_tour_prebooking' && b2?.estateTourId) {
      const jh = { 'Content-Type': 'application/json' };
      try {
        const rows = await rest(`estate_tours?select=*&id=eq.${encodeURIComponent(b2.estateTourId)}`);
        const tour = rows?.[0];
        if (!tour) return new Response(JSON.stringify({ error: 'Tour not found' }), { status: 404, headers: jh });
        if (!tour.visitor_email) return new Response(JSON.stringify({ error: 'This tour has no email address' }), { status: 400, headers: jh });
        if (tour.status !== 'booked') return new Response(JSON.stringify({ error: `This tour is ${tour.status}, so no email was sent` }), { status: 409, headers: jh });
        if (tour.prebooking_form_sent_at) return new Response(JSON.stringify({ error: 'The pre-booking email was already sent for this tour' }), { status: 409, headers: jh });
        const templates = await getTemplates();
        const category = estateTourCategory(tour);
        const prebookingLink = prebookingFormUrlFor(category);
        await sendTemplated(touredDocsFor(templates.toured_docs, category), tour.visitor_email,
          { name: tour.visitor_name || 'there', host_name: tour.guide_name || '', guidebook_link: GUIDEBOOK_URL, prebooking_link: prebookingLink, availability_calendar_link: AVAILABILITY_CALENDAR_URL },
          { name: escapeHtml(tour.visitor_name || 'there'), host_name: escapeHtml(tour.guide_name || ''), guidebook_link: GUIDEBOOK_URL, prebooking_link: prebookingLink, availability_calendar_link: AVAILABILITY_CALENDAR_URL });
        await rest(`estate_tours?id=eq.${tour.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ prebooking_form_sent_at: new Date().toISOString() }) });
        return new Response(JSON.stringify({ success: true, to: tour.visitor_email }), { headers: jh });
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message || String(e) }), { status: 500, headers: jh });
      }
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const templates = await getTemplates();
  const result: Record<string, number> = { expiredRequests: 0, initial: 0, followUp48h: 0, finalFollowUp30d: 0, archived: 0, tourConfirmation: 0, reminder24h: 0, reminder1h: 0, touredDocs: 0, estateTourPrebooking: 0, questionnaireReminder: 0, agreementExpiryReminder: 0, completed: 0, feedbackRequested: 0, feedbackArchived: 0, errors: 0 };

  // The existing 15-minute schedule also clears unbooked requests once ALL
  // preferred dates are past in Grass Valley. Today's dates remain available.
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
    const part = (type: string) => parts.find((p) => p.type === type)!.value;
    const today = `${part('year')}-${part('month')}-${part('day')}`;
    const rows = await rest('estate_tours?select=id,visitor_email,requested_slots&status=eq.requested');
    for (const tour of rows) {
      if (!tourRequestHasExpired(tour, today)) continue;
      try {
        // Do not restart old scheduling outreach when its suppression row is removed.
        const email = String(tour.visitor_email || '').trim().replace(/[\\%_*]/g, '\\$&');
        if (email) await rest(`venue_inquiries?email=ilike.${encodeURIComponent(email)}&status=in.(${encodeURIComponent('"New","Initial Inquiry Sent","Follow Up Sent","Final Follow Up Sent"')})`, {
          method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Archive' }),
        });
        // Recheck status and dates atomically so a newly booked or edited
        // request cannot be removed from a stale snapshot.
        const deleted = await rest(`estate_tours?id=eq.${encodeURIComponent(tour.id)}&status=eq.requested&requested_slots=eq.${encodeURIComponent(JSON.stringify(tour.requested_slots))}`, {
          method: 'DELETE', headers: { Prefer: 'return=representation' },
        });
        result.expiredRequests += (deleted || []).length;
      } catch (e) { console.error('expired request cleanup failed for', tour.id, e); result.errors++; }
    }
  } catch (e) { console.error('expired request query failed', e); result.errors++; }

  // ── Step 1: New wedding inquiries -> send initial guide + scheduling widget ──
  try {
    const rows = await rest(`venue_inquiries?select=*&status=eq.New&email=not.is.null`);
    for (const inq of rows) {
      try {
        if (await hasPendingTourRequest(inq.email)) continue;
        const link = `${SCHEDULING_BASE_URL}?schedule=${inq.id}`;
        const slots = await fetchOpenSlots();
        const widget = renderSlotsWidget(inq.id, slots);
        await sendTemplated(templates.initial_inquiry, inq.email,
          { name: inq.name, event_date: inq.event_date || '', scheduling_link: link },
          { name: escapeHtml(inq.name), event_date: escapeHtml(inq.event_date || ''), scheduling_link: link, slots_widget: widget });
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Initial Inquiry Sent', initial_sent_at: nowIso }) });
        result.initial++;
      } catch (e) { console.error('initial_inquiry failed for', inq.id, e); result.errors++; }
    }
  } catch (e) { console.error('step1 query failed', e); }

  // ── Step 2: No tour booked 48h after initial send -> follow-up ──
  try {
    const cutoff = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString();
    const rows = await rest(`venue_inquiries?select=*&status=eq.${encodeURIComponent('Initial Inquiry Sent')}&initial_sent_at=lte.${encodeURIComponent(cutoff)}&email=not.is.null`);
    for (const inq of rows) {
      try {
        if (await hasPendingTourRequest(inq.email)) continue;
        const link = `${SCHEDULING_BASE_URL}?schedule=${inq.id}`;
        const slots = await fetchOpenSlots();
        const widget = renderSlotsWidget(inq.id, slots);
        await sendTemplated(templates.follow_up_48h, inq.email,
          { name: inq.name, scheduling_link: link },
          { name: escapeHtml(inq.name), scheduling_link: link, slots_widget: widget });
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Follow Up Sent', follow_up_sent_at: nowIso }) });
        result.followUp48h++;
      } catch (e) { console.error('follow_up_48h failed for', inq.id, e); result.errors++; }
    }
  } catch (e) { console.error('step2 query failed', e); }

  // ── Step 3: No tour scheduled within 30 days of inquiry -> final follow-up ──
  try {
    const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const inList = encodeURIComponent('"Initial Inquiry Sent","Follow Up Sent"');
    const rows = await rest(`venue_inquiries?select=*&status=in.(${inList})&created_at=lte.${encodeURIComponent(cutoff)}&email=not.is.null`);
    for (const inq of rows) {
      try {
        if (await hasPendingTourRequest(inq.email)) continue;
        const link = `${SCHEDULING_BASE_URL}?schedule=${inq.id}`;
        const slots = await fetchOpenSlots();
        const widget = renderSlotsWidget(inq.id, slots);
        await sendTemplated(templates.final_follow_up_30d, inq.email,
          { name: inq.name, scheduling_link: link },
          { name: escapeHtml(inq.name), scheduling_link: link, slots_widget: widget });
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Final Follow Up Sent', final_follow_up_sent_at: nowIso }) });
        result.finalFollowUp30d++;
      } catch (e) { console.error('final_follow_up_30d failed for', inq.id, e); result.errors++; }
    }
  } catch (e) { console.error('step3 query failed', e); }

  // ── Step 4: Archive 5 days after final follow-up if still no tour ──
  try {
    const cutoff = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const rows = await rest(`venue_inquiries?select=id,email&status=eq.${encodeURIComponent('Final Follow Up Sent')}&final_follow_up_sent_at=lte.${encodeURIComponent(cutoff)}`);
    for (const inq of rows) {
      try {
        if (await hasPendingTourRequest(inq.email)) continue;
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Archive' }) });
        result.archived++;
      } catch (e) { console.error('archive failed for', inq.id, e); result.errors++; }
    }
  } catch (e) { console.error('step4 query failed', e); }

  // ── Step 5: Newly booked tours -> confirmation email ──
  try {
    const rows = await rest(`venue_tours?select=*,venue_inquiries(id,name,email),venue_tour_hosts(name)&status=eq.Scheduled&confirmation_sent_at=is.null`);
    for (const tour of rows) {
      const inq = tour.venue_inquiries;
      if (!inq?.email) continue;
      try {
        const hostName = tour.venue_tour_hosts?.name || '';
        await sendTemplated(templates.tour_confirmation, inq.email,
          { name: inq.name, host_name: hostName, tour_date: fmtDate(tour.slot_start), tour_time: fmtTime(tour.slot_start) },
          { name: escapeHtml(inq.name), host_name: escapeHtml(hostName), tour_date: escapeHtml(fmtDate(tour.slot_start)), tour_time: escapeHtml(fmtTime(tour.slot_start)) });
        await rest(`venue_tours?id=eq.${tour.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ confirmation_sent_at: nowIso }) });
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Tour Scheduled' }) });
        result.tourConfirmation++;
      } catch (e) { console.error('tour_confirmation failed for', tour.id, e); result.errors++; }
    }
  } catch (e) { console.error('step5 query failed', e); }

  // ── Step 6: 24h-before reminder ──
  try {
    const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    const rows = await rest(`venue_tours?select=*,venue_inquiries(id,name,email),venue_tour_hosts(name)&status=eq.Scheduled&reminder_24h_sent_at=is.null&slot_start=lte.${encodeURIComponent(in24h)}&slot_start=gt.${encodeURIComponent(nowIso)}`);
    for (const tour of rows) {
      const inq = tour.venue_inquiries;
      if (!inq?.email) continue;
      try {
        const hostName = tour.venue_tour_hosts?.name || '';
        await sendTemplated(templates.tour_reminder_24h, inq.email,
          { name: inq.name, host_name: hostName, tour_date: fmtDate(tour.slot_start), tour_time: fmtTime(tour.slot_start) },
          { name: escapeHtml(inq.name), host_name: escapeHtml(hostName), tour_date: escapeHtml(fmtDate(tour.slot_start)), tour_time: escapeHtml(fmtTime(tour.slot_start)) });
        await rest(`venue_tours?id=eq.${tour.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ reminder_24h_sent_at: nowIso }) });
        result.reminder24h++;
      } catch (e) { console.error('reminder_24h failed for', tour.id, e); result.errors++; }
    }
  } catch (e) { console.error('step6 query failed', e); }

  // ── Step 7: 1h-before reminder ──
  try {
    const in1h = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
    const rows = await rest(`venue_tours?select=*,venue_inquiries(id,name,email),venue_tour_hosts(name)&status=eq.Scheduled&reminder_1h_sent_at=is.null&slot_start=lte.${encodeURIComponent(in1h)}&slot_start=gt.${encodeURIComponent(nowIso)}`);
    for (const tour of rows) {
      const inq = tour.venue_inquiries;
      if (!inq?.email) continue;
      try {
        const hostName = tour.venue_tour_hosts?.name || '';
        await sendTemplated(templates.tour_reminder_1h, inq.email,
          { name: inq.name, host_name: hostName, tour_date: fmtDate(tour.slot_start), tour_time: fmtTime(tour.slot_start) },
          { name: escapeHtml(inq.name), host_name: escapeHtml(hostName), tour_date: escapeHtml(fmtDate(tour.slot_start)), tour_time: escapeHtml(fmtTime(tour.slot_start)) });
        await rest(`venue_tours?id=eq.${tour.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ reminder_1h_sent_at: nowIso }) });
        result.reminder1h++;
      } catch (e) { console.error('reminder_1h failed for', tour.id, e); result.errors++; }
    }
  } catch (e) { console.error('step7 query failed', e); }

  // ── Step 8: 1h after tour start -> docs + pre-booking form, mark completed ──
  try {
    const oneHourAgoStart = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
    const rows = await rest(`venue_tours?select=*,venue_inquiries(id,name,email,event_type),venue_tour_hosts(name)&status=eq.Scheduled&docs_sent_at=is.null&slot_start=lte.${encodeURIComponent(oneHourAgoStart)}`);
    for (const tour of rows) {
      const inq = tour.venue_inquiries;
      try {
        if (inq?.email) {
          const hostName = tour.venue_tour_hosts?.name || '';
          const prebookingLink = prebookingFormUrlFor(inq.event_type);
          await sendTemplated(touredDocsFor(templates.toured_docs, inq.event_type), inq.email,
            { name: inq.name, host_name: hostName, guidebook_link: GUIDEBOOK_URL, prebooking_link: prebookingLink, availability_calendar_link: AVAILABILITY_CALENDAR_URL },
            { name: escapeHtml(inq.name), host_name: escapeHtml(hostName), guidebook_link: GUIDEBOOK_URL, prebooking_link: prebookingLink, availability_calendar_link: AVAILABILITY_CALENDAR_URL });
        }
        await rest(`venue_tours?id=eq.${tour.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ docs_sent_at: nowIso, status: 'Completed' }) });
        if (inq?.id) await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Toured - Docs Sent' }) });
        result.touredDocs++;
      } catch (e) { console.error('toured_docs failed for', tour.id, e); result.errors++; }
    }
  } catch (e) { console.error('step8 query failed', e); }

  // ── Step 8b: 1h after an estate_tours tour -> pre-booking form email ──
  // Same intent as step 8, but for the real, currently-active tour-booking
  // system (estate_tours/TourBooker), which step 8's venue_tours/
  // venue_tour_hosts pair has been disconnected from since this pipeline's
  // earlier design (that pair saw its last tour back in August).
  try {
    const rows = await rest('rpc/tours_due_for_prebooking_email', { method: 'POST', body: '{}' });
    for (const tour of rows) {
      try {
        if (tour.visitor_email) {
          const category = estateTourCategory(tour);
          const prebookingLink = prebookingFormUrlFor(category);
          await sendTemplated(touredDocsFor(templates.toured_docs, category), tour.visitor_email,
            { name: tour.visitor_name || 'there', host_name: tour.guide_name || '', guidebook_link: GUIDEBOOK_URL, prebooking_link: prebookingLink, availability_calendar_link: AVAILABILITY_CALENDAR_URL },
            { name: escapeHtml(tour.visitor_name || 'there'), host_name: escapeHtml(tour.guide_name || ''), guidebook_link: GUIDEBOOK_URL, prebooking_link: prebookingLink, availability_calendar_link: AVAILABILITY_CALENDAR_URL });
        }
        await rest(`estate_tours?id=eq.${tour.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ prebooking_form_sent_at: nowIso }) });
        result.estateTourPrebooking++;
      } catch (e) { console.error('estate tour prebooking email failed for', tour.id, e); result.errors++; }
    }
  } catch (e) { console.error('step8b query failed', e); }

  // ── Step 8d: 2 days before a pending rental agreement's signing deadline -> remind each client who has not signed ──
  // The deadline (expires_at) is what keeps the date on a soft hold; after it the hold is released. Sent once per agreement.
  try {
    const in2Days = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString();
    const versions = await rest(`venue_agreement_versions?select=id,response_id,title,expires_at&status=eq.pending&expires_at=lte.${encodeURIComponent(in2Days)}&expiry_reminder_sent_at=is.null`);
    for (const v of versions || []) {
      try {
        // Never send the same agreement's reminder twice. (The sent flag on the agreement cannot always be saved, so the activity log is the record.)
        // ONE reminder per booking, ever: any earlier version of this agreement that was reminded counts too.
        const allVersionIds = ((await rest(`venue_agreement_versions?select=id&response_id=eq.${v.response_id}`)) || []).map((x: any) => x.id);
        const already = await rest(`activity_log?select=id&action=eq.contract_expiry_reminder_sent&detail->>version_id=in.(${allVersionIds.join(',')})&limit=1`);
        if (Array.isArray(already) && already.length) continue;
        // A booking with a payment in is already secured: it never gets the "hold is expiring" warning. If a signature is
        // still missing it gets a gentle note saying the date is confirmed and asking only for the remaining signature.
        const paid = (await rest('rpc/venue_response_paid', { method: 'POST', body: JSON.stringify({ p_rid: v.response_id }) })) === true;
        if (!paid && new Date(v.expires_at).getTime() <= now.getTime()) continue; // lapsed and unpaid: the expiry step handles it
        const signers = await rest(`venue_agreement_signers?select=name,email,role,status&version_id=eq.${v.id}`);
        const unsigned = (signers || []).filter((x: any) => x.role !== 'venue' && x.status !== 'signed' && x.email);
        const tpl = paid ? templates.agreement_signature_reminder : templates.agreement_expiry_reminder;
        if (unsigned.length && tpl) {
          const inq = (await rest(`venue_inquiries?select=event_date,name,event_type&limit=1&prebooking_form_response_id=eq.${v.response_id}`))?.[0];
          // The paid-booking note talks about "your wedding date": never send it to any other kind of event.
          if (paid && inq?.event_type !== 'Wedding') continue;
          const code = venueCode(inq?.event_date);
          const expires = fmtDate(v.expires_at);
          const expiresShort = new Date(v.expires_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: TZ });
          const sentTo: string[] = [];
          // Record it BEFORE sending, so a failure afterwards can never cause a second send. If it cannot be recorded, nothing is sent.
          await rest('activity_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({
            description: paid ? `Signature reminder sent to ${unsigned.map((x: any) => x.name || x.email).join(' and ')} (date already secured by payment)` : `Signing reminder sent to ${unsigned.map((x: any) => x.name || x.email).join(' and ')} (agreement expires ${expiresShort})`,
            action: 'contract_expiry_reminder_sent', tag: 'Venue', detail: { version_id: v.id, response_id: v.response_id, title: v.title },
          }) });
          for (const c of unsigned) {
            const first = String(c.name || '').trim().split(/\s+/)[0] || 'there';
            try {
              await sendTemplated(tpl, c.email,
                { name: first, expires, expires_short: expiresShort, venue_code: code, event_page_link: CLIENT_PAGE_URL },
                { name: escapeHtml(first), expires: escapeHtml(expires), expires_short: escapeHtml(expiresShort), venue_code: escapeHtml(code), event_page_link: CLIENT_PAGE_URL });
              sentTo.push(c.name || c.email);
              // File it in the client's email history (their Portal profile) so staff can see the notice went out.
              try {
                await rest('venue_messages', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ event_uid: 'client:' + v.response_id, event_title: inq?.name || c.name || '', subject: fillTemplate(tpl.subject, { name: first, expires, expires_short: expiresShort, venue_code: code, event_page_link: CLIENT_PAGE_URL }), body: fillTemplate(tpl.body, { name: first, expires, expires_short: expiresShort, venue_code: code, event_page_link: CLIENT_PAGE_URL }), from_name: 'North Star House', from_email: 'venue@northstarhouse.org', direction: 'outgoing', handled_at: nowIso, handled_by: 'Automatic' }) });
              } catch (_e) { /* history is a convenience; the email already went out */ }
            } catch (e) { console.error('agreement expiry reminder email failed for', v.id, c.email, e); result.errors++; }
          }
          if (!sentTo.length) continue; // nothing was delivered; it stays recorded as attempted and is not retried
        }
        await rest(`venue_agreement_versions?id=eq.${v.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ expiry_reminder_sent_at: nowIso }) });
        result.agreementExpiryReminder++;
      } catch (e) { console.error('agreement expiry reminder failed for', v.id, e); result.errors++; }
    }
  } catch (e) { console.error('step8d query failed', e); }

  // ── Step 9: 60 days before event_date -> questionnaire + insurance + brick reminder ──
  try {
    const in60Days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const todayStr = now.toISOString().slice(0, 10);
    // Clients booked in the Portal stay at "Booking"; they count as booked once their agreement is fully signed.
    const candidates = await rest(`venue_inquiries?select=*&status=in.(Booked,Booking)&questionnaire_sent_at=is.null&event_type=eq.Wedding&event_date=lte.${in60Days}&event_date=gte.${todayStr}&email=not.is.null`);
    const bookingIds = candidates.filter((r: any) => r.status === 'Booking' && r.prebooking_form_response_id).map((r: any) => r.prebooking_form_response_id);
    const signed = new Set<string>(bookingIds.length ? (await rest(`venue_agreement_versions?select=response_id&status=eq.completed&response_id=in.(${bookingIds.join(',')})`)).map((v: any) => v.response_id) : []);
    const rows = candidates.filter((r: any) => r.status === 'Booked' || signed.has(r.prebooking_form_response_id));
    for (const inq of rows) {
      try {
        // One page for everything now; both legacy variables point at it so older template copies still work.
        const code = venueCode(inq.event_date);
        await sendTemplated(templates.questionnaire_insurance_reminder, inq.email,
          { name: inq.name, venue_code: code, event_page_link: CLIENT_PAGE_URL, questionnaire_link: CLIENT_PAGE_URL, insurance_link: CLIENT_PAGE_URL },
          { name: escapeHtml(inq.name), venue_code: escapeHtml(code), event_page_link: CLIENT_PAGE_URL, questionnaire_link: CLIENT_PAGE_URL, insurance_link: CLIENT_PAGE_URL });
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Questionnaire Sent', questionnaire_sent_at: nowIso }) });
        result.questionnaireReminder++;
      } catch (e) { console.error('questionnaire_insurance_reminder failed for', inq.id, e); result.errors++; }
    }
  } catch (e) { console.error('step9 query failed', e); }

  // ── Step 9b: 30 days before event_date, questionnaire still not submitted -> second reminder ──
  // Needs the first reminder to be at least a week old so a late booking doesn't get both at once.
  try {
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const todayStr = now.toISOString().slice(0, 10);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const rows = await rest(`venue_inquiries?select=*&status=eq.${encodeURIComponent('Questionnaire Sent')}&questionnaire_form_response_id=is.null&questionnaire_reminder_2_sent_at=is.null&questionnaire_sent_at=lte.${encodeURIComponent(weekAgo)}&event_type=eq.Wedding&event_date=lte.${in30Days}&event_date=gte.${todayStr}&email=not.is.null`);
    for (const inq of rows) {
      try {
        const code = venueCode(inq.event_date);
        await sendTemplated(templates.questionnaire_reminder_30d, inq.email,
          { name: inq.name, venue_code: code, event_page_link: CLIENT_PAGE_URL },
          { name: escapeHtml(inq.name), venue_code: escapeHtml(code), event_page_link: CLIENT_PAGE_URL });
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ questionnaire_reminder_2_sent_at: nowIso }) });
        result.questionnaireReminder2 = (result.questionnaireReminder2 || 0) + 1;
      } catch (e) { console.error('questionnaire_reminder_30d failed for', inq.id, e); result.errors++; }
    }
  } catch (e) { console.error('step9b query failed', e); }

  // ── Step 10: project ends (day after event_date) -> Completed ──
  try {
    const todayStr = now.toISOString().slice(0, 10);
    const inList = encodeURIComponent('"New","Initial Inquiry Sent","Follow Up Sent","Final Follow Up Sent","Tour Scheduled","Toured - Docs Sent","Booking","Proposal Sent","Booked","Questionnaire Sent","Questionnaire Completed"');
    const rows = await rest(`venue_inquiries?select=id&status=in.(${inList})&event_date=lt.${todayStr}`);
    for (const inq of rows) {
      try {
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Completed', completed_at: nowIso }) });
        result.completed++;
      } catch (e) { console.error('mark-completed failed for', inq.id, e); result.errors++; }
    }
  } catch (e) { console.error('step10 query failed', e); }

  // ── Step 11: 7 days after Completed -> Final Feedback Questionnaire ──
  // Weddings get the wedding-worded email ("How Was Your Wedding Day?"); every other typed event gets the plain event one
  // (final_feedback_request_event). Memorials and records with no type are never emailed automatically.
  try {
    const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const rows = await rest(`venue_inquiries?select=*&status=eq.Completed&completed_at=lte.${encodeURIComponent(cutoff)}&feedback_sent_at=is.null&event_type=not.is.null&event_type=neq.Memorial&email=not.is.null`);
    for (const inq of rows) {
      try {
        const fbTpl = inq.event_type === 'Wedding' ? templates.final_feedback_request : templates.final_feedback_request_event;
        if (!fbTpl) continue;
        await sendTemplated(fbTpl, inq.email,
          { name: inq.name, feedback_link: FEEDBACK_FORM_URL },
          { name: escapeHtml(inq.name), feedback_link: FEEDBACK_FORM_URL });
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Feedback Questionnaire Sent', feedback_sent_at: nowIso }) });
        result.feedbackRequested++;
      } catch (e) { console.error('final_feedback_request failed for', inq.id, e); result.errors++; }
    }
  } catch (e) { console.error('step11 query failed', e); }

  // ── Step 12: 30 days after feedback request, no response -> Archive ──
  try {
    const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const rows = await rest(`venue_inquiries?select=id&status=eq.${encodeURIComponent('Feedback Questionnaire Sent')}&feedback_sent_at=lte.${encodeURIComponent(cutoff)}&feedback_form_response_id=is.null`);
    for (const inq of rows) {
      try {
        await rest(`venue_inquiries?id=eq.${inq.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'Archive' }) });
        result.feedbackArchived++;
      } catch (e) { console.error('feedback-archive failed for', inq.id, e); result.errors++; }
    }
  } catch (e) { console.error('step12 query failed', e); }

  return new Response(JSON.stringify(result), { headers: { 'Content-Type': 'application/json' } });
});
