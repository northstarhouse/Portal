// Sends the 24h-before and 1h-before reminder emails for booked estate tours.
// Invoked on a schedule (pg_cron -> pg_net, every 15 min — see the
// 20260904c_estate_tours_reminders.sql migration in nsh-bcopy). Idempotent:
// only ever touches rows whose reminder_*_sent_at is still null, and marks a
// row sent right after a successful send, so overlapping cron runs can never
// double-send to the same visitor.
//
// "Due" is computed in Postgres (tours_due_for_24h_reminder / _1h_reminder
// RPCs), which does the America/Los_Angeles wall-clock -> UTC conversion —
// estate_tours.date/start_time are stored as plain local values with no
// timezone, same as everywhere else this data is displayed.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')!
const WEBSITE_URL = 'https://www.northstarhouse.org'
const GOLD = '#886c44'
const TOUR_ADDRESS = '12075 Auburn Rd. Grass Valley, CA 95949'

// <br>-separated (not <p>) — gets embedded inside buildBrandedEmailHtml's own
// single <p> wrapper, so nested block tags would be invalid HTML.
const TOUR_DIRECTIONS_HTML_INLINE =
  `When you arrive, please enter through the main gate on Auburn Road and disregard any event parking signs. You're welcome to park directly in front of the house for your tour.<br><br>` +
  `<strong>Apple Maps users:</strong> Make sure your directions are taking you to Auburn Road, not Allison Ranch Road — that route is incorrect and won't lead to the proper entrance. We have been working with Maps to correct this.<br><br>` +
  `Enter through the courtyard to arrive at the front door of the estate — your coordinator will meet you in this general area.`

const TOUR_DIRECTIONS_TEXT = `When you arrive, please enter through the main gate on Auburn Road and disregard any event parking signs. You're welcome to park directly in front of the house for your tour.

Apple Maps users: Make sure your directions are taking you to Auburn Road, not Allison Ranch Road — that route is incorrect and won't lead to the proper entrance. We have been working with Maps to correct this.

Enter through the courtyard to arrive at the front door of the estate — your coordinator will meet you in this general area.`

const TOUR_EMAIL_FOOTER_LINKS = [
  { label: 'Website', url: `${WEBSITE_URL}/` },
  { label: 'Reschedule', url: 'mailto:venue@thenorthstarhouse.org?subject=Reschedule%20My%20Estate%20Tour' },
  { label: 'Directions', url: `${WEBSITE_URL}/directions-parking` },
]

// Email headlines: capitalise each word, keeping small words (a, of, the, for...) lowercase unless first or last.
const SMALL_WORDS = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'of', 'in', 'on', 'at', 'to', 'by', 'up', 'as', 'vs'])
function titleCase(t: string): string {
  if (/[<&]/.test(t)) return t
  const w = String(t).split(' ')
  return w.map((x, i) => (!x || (i > 0 && i < w.length - 1 && SMALL_WORDS.has(x.toLowerCase())) ? x : x.charAt(0).toUpperCase() + x.slice(1))).join(' ')
}

// Branded HTML shell matching north-star-portal's own template (gold top bar,
// serif headline, gold CTA button, footer links) — ported from
// buildBoardNotificationEmailHtml in src/app.jsx so every email the org sends
// looks the same regardless of which app sent it.
function buildBrandedEmailHtml(opts: { headline: string; subtext: string; buttonText?: string; buttonUrl?: string; note?: string }) {
  const { headline, subtext, buttonText, buttonUrl, note } = opts
  const links = TOUR_EMAIL_FOOTER_LINKS
  const footerCells = links
    .map((l, i) => {
      const border = i < links.length - 1 ? 'border-right:1px solid #e5ddcf;' : ''
      return `<td style="width:${(100 / links.length).toFixed(2)}%;text-align:center;padding:14px 8px;${border}"><a href="${l.url}" style="color:${GOLD};text-decoration:none;font-family:Helvetica,Arial,sans-serif;font-weight:bold;font-size:13px;">${l.label}</a></td>`
    })
    .join('')
  return (
    `<div style="background:#e6ded0;padding:32px 16px;font-family:Georgia,'Times New Roman',serif;">` +
    `<div style="max-width:560px;margin:0 auto;background:#fdfbf7;border-radius:2px;overflow:hidden;">` +
    `<div style="height:14px;background:${GOLD};"></div>` +
    `<div style="padding:48px 40px 32px;text-align:center;">` +
    `<h1 style="margin:0 0 24px;font-size:30px;font-weight:400;color:#2a2420;">${titleCase(headline)}</h1>` +
    `<div style="border-top:1px solid #e5ddcf;width:60%;margin:0 auto 24px;"></div>` +
    `<p style="margin:0 0 32px;font-family:Helvetica,Arial,sans-serif;font-size:15px;color:#555;line-height:1.5;text-align:left;">${subtext}</p>` +
    (buttonUrl ? `<a href="${buttonUrl}" style="display:inline-block;background:${GOLD};color:#fff;text-decoration:none;font-family:Helvetica,Arial,sans-serif;font-weight:bold;font-size:16px;padding:16px 32px;border-radius:6px;margin-bottom:8px;">${buttonText}</a>` : '') +
    (note ? `<p style="margin:20px 0 0;font-family:Georgia,serif;font-size:14px;color:#444;"><i>${note}</i></p>` : '') +
    `</div>` +
    `<table role="presentation" width="100%" style="border-collapse:collapse;border-top:1px solid #e5ddcf;">` +
    `<tr>${footerCells}</tr>` +
    `</table>` +
    `</div>` +
    `</div>`
  )
}

function esc(s: string) {
  return String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] as string))
}

function fmtWhen(date: string, time: string) {
  const d = new Date(`${date}T${time}`)
  const day = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
  const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
  return `${day} at ${t}`
}

async function sb(path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  })
}

async function sendMail(to: string, subject: string, text: string, html: string) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: 'Estate Tours · North Star House <venue@northstarhouse.org>', to: [to], reply_to: 'venue@thenorthstarhouse.org', bcc: ['media@thenorthstarhouse.org', 'venue@thenorthstarhouse.org'], subject, text, html }),
  })
  return res.ok
}

type Tour = { id: string; visitor_name: string; visitor_email: string; date: string; start_time: string; guide_name?: string | null; confirm_token?: string | null; category?: string | null }

// Women's History Month tours are named in full ("Women's History Month - Venue Tour"); every other tour keeps the usual wording.
const isWhmTour = (category?: string | null) => /women'?s history month/i.test(String(category || ''))
const tourNoun = (category?: string | null) => (isWhmTour(category) ? String(category) : 'estate tour')

// Who leads a tour: a guide assigned to that slot in the Portal wins;
// otherwise Jen leads every Monday, Tuesday and Thursday tour. "" = no one to
// name. Same rule as the booking confirmation in the website's worker.
const DEFAULT_GUIDES_BY_WEEKDAY: Record<number, string> = { 1: 'Jen', 2: 'Jen', 4: 'Jen' } // 0 = Sunday
function tourGuideFor(date: string, guideName?: string | null) {
  const assigned = String(guideName || '').trim()
  if (assigned && assigned.toLowerCase() !== 'default') return assigned
  const d = new Date(`${date}T12:00:00`)
  return Number.isNaN(d.getTime()) ? '' : DEFAULT_GUIDES_BY_WEEKDAY[d.getDay()] || ''
}

// Where a visitor can text their guide if they are lost or running late.
const GUIDE_PHONES: Record<string, string> = { Jen: '530-575-2451', Derek: '650-339-2173' }
const TEXT_INTRO = 'Please text this number if you have any trouble finding the house or are running late:'
// The assigned guide's number; if the guide isn't known, both.
function guideTextNumbers(guide: string): string {
  const key = Object.keys(GUIDE_PHONES).find((k) => k.toLowerCase() === String(guide || '').toLowerCase())
  return key ? `${GUIDE_PHONES[key]} (${key})` : Object.entries(GUIDE_PHONES).map(([n, p]) => `${n}: ${p}`).join('  ')
}
const guideTextLine = (guide: string) => `${TEXT_INTRO} ${guideTextNumbers(guide)}\n`
const guideTextLineHtml = (guide: string) => `${esc(TEXT_INTRO)} <strong>${esc(guideTextNumbers(guide))}</strong><br>`

// One tour at a time: each booked tour has its own scheduled sends (see schedule_tour_reminders.sql). tour_for_reminder only returns the
// tour if it is still booked, the reminder has not gone out, and the tour has not been moved far from the time it was scheduled for.
async function dueFor(kind: '24h' | '1h', only?: string): Promise<Tour[]> {
  if (only) return sb('/rest/v1/rpc/tour_for_reminder', { method: 'POST', body: JSON.stringify({ p_id: only, p_kind: kind }) }).then((r) => r.json())
  return sb(`/rest/v1/rpc/tours_due_for_${kind}_reminder`, { method: 'POST', body: '{}' }).then((r) => r.json())
}

// testTo: send one sample 24h reminder (made-up tour, placeholder confirm link) to that address only. Nothing is marked sent.
async function run24h(only?: string, testTo?: string): Promise<number> {
  const sample: Tour = { id: 'test', visitor_name: 'Test Visitor', visitor_email: testTo || '', date: new Date(Date.now() + 86400000).toISOString().slice(0, 10), start_time: '10:00', guide_name: 'Jen', confirm_token: 'TEST-TOKEN' }
  const rows: Tour[] = testTo ? [sample] : await dueFor('24h', only)
  let sent = 0
  for (const t of rows || []) {
    const when = fmtWhen(t.date, t.start_time)
    const guide = tourGuideFor(t.date, t.guide_name)
    const ok = await sendMail(
      t.visitor_email,
      `Reminder: your ${isWhmTour(t.category) ? t.category : 'North Star House tour'} is tomorrow — ${when}`,
      `Hi ${t.visitor_name},\n\nJust a reminder — your ${tourNoun(t.category)} is tomorrow.\n\nTour Date & Time: ${when}\n${guide ? `Your tour guide: ${guide}\n` : ''}${guideTextLine(guide)}Address: ${TOUR_ADDRESS}\n\n${t.confirm_token ? `Please confirm your tour: ${WEBSITE_URL}/api/tours/confirm?t=${t.confirm_token}\n\n` : ''}${TOUR_DIRECTIONS_TEXT}\n\nSee you then!\nNorth Star House`,
      buildBrandedEmailHtml({
        headline: 'Your Tour is Tomorrow',
        ...(t.confirm_token ? { buttonText: 'Confirm My Tour', buttonUrl: `${WEBSITE_URL}/api/tours/confirm?t=${t.confirm_token}` } : {}),
        subtext:
          `Hi ${esc(t.visitor_name)}, just a reminder — your ${esc(tourNoun(t.category))} is tomorrow:<br><br>` +
          `Tour Date &amp; Time: <strong>${esc(when)}</strong><br>` +
          (guide ? `Your tour guide: <strong>${esc(guide)}</strong><br>` : '') +
          guideTextLineHtml(guide) +
          `Address: <strong>${esc(TOUR_ADDRESS)}</strong><br><br>` +
          TOUR_DIRECTIONS_HTML_INLINE,
      })
    )
    if (ok && testTo) { sent++; continue }
    if (ok) {
      await sb(`/rest/v1/estate_tours?id=eq.${t.id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ reminder_24h_sent_at: new Date().toISOString() }),
      })
      sent++
    }
  }
  return sent
}

async function run1h(only?: string): Promise<number> {
  const rows: Tour[] = await dueFor('1h', only)
  let sent = 0
  for (const t of rows || []) {
    const when = fmtWhen(t.date, t.start_time)
    const guide = tourGuideFor(t.date, t.guide_name)
    const ok = await sendMail(
      t.visitor_email,
      `Your ${isWhmTour(t.category) ? t.category : 'North Star House tour'} is in about an hour`,
      `Hi ${t.visitor_name},\n\nYour ${tourNoun(t.category)} is coming up shortly.\n\nTour Date & Time: ${when}\n${guide ? `Your tour guide: ${guide}\n` : ''}${guideTextLine(guide)}Address: ${TOUR_ADDRESS}\n\n${TOUR_DIRECTIONS_TEXT}\n\nSee you soon!\nNorth Star House`,
      buildBrandedEmailHtml({
        headline: 'See You Soon!',
        subtext:
          `Hi ${esc(t.visitor_name)}, your ${esc(tourNoun(t.category))} is coming up shortly:<br><br>` +
          `Tour Date &amp; Time: <strong>${esc(when)}</strong><br>` +
          (guide ? `Your tour guide: <strong>${esc(guide)}</strong><br>` : '') +
          guideTextLineHtml(guide) +
          `Address: <strong>${esc(TOUR_ADDRESS)}</strong><br><br>` +
          TOUR_DIRECTIONS_HTML_INLINE,
      })
    )
    if (ok) {
      await sb(`/rest/v1/estate_tours?id=eq.${t.id}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ reminder_1h_sent_at: new Date().toISOString() }),
      })
      sent++
    }
  }
  return sent
}

Deno.serve(async (req) => {
  try {
    // { tour_id, kind } sends one tour's reminder (called at the scheduled time); no body scans for anything due.
    const body = await req.json().catch(() => ({}))
    const only = body && body.tour_id ? String(body.tour_id) : undefined
    // Test: { test_to: 'you@thenorthstarhouse.org' } sends one sample 24h reminder to that address. Only our own addresses are allowed.
    if (body && body.test_to) {
      const to = String(body.test_to).trim().toLowerCase()
      if (!/^[^\s@<>,;]+@(the)?northstarhouse\.org$/.test(to)) return new Response(JSON.stringify({ error: 'Test emails can only go to a North Star House address.' }), { status: 400, headers: { 'Content-Type': 'application/json' } })
      return new Response(JSON.stringify({ ok: true, test_sent: await run24h(undefined, to) }), { headers: { 'Content-Type': 'application/json' } })
    }
    const kind = body && body.kind
    const [sent24, sent1] = await Promise.all([only && kind !== '24h' ? 0 : run24h(only), only && kind !== '1h' ? 0 : run1h(only)])
    return new Response(JSON.stringify({ ok: true, sent24, sent1 }), { headers: { 'Content-Type': 'application/json' } })
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  }
})
