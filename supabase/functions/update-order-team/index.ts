// Edit the team name and captain on a quiz/trivia night order, from the Portal's Event Overview guest list.
// Website orders live in public.ticket_orders, which the Portal's key can only read and insert, so the edit goes through this
// function (service key). Only a signed-in Portal session or a signed-in Volunteer Hub volunteer (listed in 2026 Volunteers) may
// call it, only for orders of a team event (quiz/trivia night), and only the two team keys inside `answers` change: anything
// else already in answers is kept.
//
// POST body: { id, team_name, captain }   (blank is allowed and means "still needed")
// Returns:   { ok: true, answers }

const URL_ = Deno.env.get('SUPABASE_URL')!
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-app-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const sb = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', ...(init.headers || {}) } })

// A Volunteer Hub volunteer: the caller's Supabase sign-in token must belong to someone in the 2026 Volunteers list.
async function hubVolunteer(req: Request): Promise<boolean> {
  const bearer = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!bearer || bearer === KEY) return false
  const u = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: `Bearer ${bearer}` } })
  if (!u.ok) return false
  const email = String((await u.json().catch(() => ({}))).email || '').trim().toLowerCase()
  if (!email) return false
  const v = await sb(`${encodeURIComponent('2026 Volunteers')}?select=Email&Email=ilike.${encodeURIComponent(email)}&limit=1`).then((r) => r.json()).catch(() => [])
  return Array.isArray(v) && v.length > 0
}

// Same rule the website and the Portal use for "this event signs up by team".
const isTeamEvent = (title: unknown) => /\b(trivia|quiz) night\b/i.test(String(title || ''))

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'POST required.' }, 405)
  try {
    const token = req.headers.get('x-app-token') || ''
    const ok = token
      ? await sb('rpc/has_valid_app_session', { method: 'POST', headers: { 'x-app-token': token }, body: '{}' }).then((r) => r.json()).catch(() => false)
      : false
    if (ok !== true && !(await hubVolunteer(req))) return json({ error: token ? 'Staff session expired. Sign in again.' : 'Staff sign-in required.' }, 403)

    const body = await req.json().catch(() => ({}))
    const id = String(body.id || '').trim()
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'A valid order id is required.' }, 400)
    const team_name = String(body.team_name ?? '').trim().slice(0, 100)
    const captain = String(body.captain ?? '').trim().slice(0, 100)

    const rows = await sb(`ticket_orders?id=eq.${id}&select=id,event_title,answers&limit=1`).then((r) => r.json())
    const row = Array.isArray(rows) ? rows[0] : null
    if (!row) return json({ error: 'Order not found.' }, 404)
    if (!isTeamEvent(row.event_title)) return json({ error: 'Team name and captain only apply to quiz or trivia night orders.' }, 400)

    const prev = row.answers && typeof row.answers === 'object' && !Array.isArray(row.answers) ? row.answers : {}
    const answers = { ...prev, team_name, captain }
    const res = await sb(`ticket_orders?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ answers }) })
    if (!res.ok) return json({ error: `Could not save (${res.status}).` }, 500)
    return json({ ok: true, answers })
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500)
  }
})
