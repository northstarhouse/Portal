// Puts emails starred in the staff Gmail onto the Portal's to-do list ("Marketing Todo"), one item per starred email.
// Reads the mailbox through the same Google service account the venue inbox sync uses (domain-wide delegation,
// gmail.readonly), acting as the mailbox below. Each starred email is added once (Marketing Todo.gmail_id is unique), so
// ticking an item off in the Portal is final: it is not added again while the email stays starred.
// Called by the Portal when the to-do list opens, and every few minutes while it stays open.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const GOOGLE_SERVICE_ACCOUNT_KEY = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_KEY')
const MAILBOX = Deno.env.get('STARRED_MAILBOX') || 'media@thenorthstarhouse.org'
const RECENT = 'newer_than:30d' // the first run only brings in starred emails from the last 30 days, so an old pile does not flood the list
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

async function sb(path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}${path}`, { ...init, headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json', ...(init.headers || {}) } })
}
function b64url(bytes: ArrayBuffer | Uint8Array) {
  const a = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (const b of a) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
async function gmailToken(): Promise<string> {
  const sa = JSON.parse(GOOGLE_SERVICE_ACCOUNT_KEY!)
  const now = Math.floor(Date.now() / 1000)
  const enc = new TextEncoder()
  const input = `${b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })))}.${b64url(enc.encode(JSON.stringify({
    iss: sa.client_email, sub: MAILBOX, scope: 'https://www.googleapis.com/auth/gmail.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  })))}`
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(input))
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${input}.${b64url(sig)}`,
  })
  const d = await r.json()
  if (!r.ok) throw new Error(`Google sign-in failed (${r.status}): ${d.error_description || d.error || ''}`)
  return d.access_token
}
// deno-lint-ignore no-explicit-any
const header = (m: any, name: string) => (m.payload?.headers || []).find((h: { name: string }) => h.name.toLowerCase() === name.toLowerCase())?.value || ''
function senderName(v: string) {
  const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/)
  return (m ? (m[1].trim() || m[2].trim()) : v.trim()).slice(0, 60)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    if (!GOOGLE_SERVICE_ACCOUNT_KEY) return json({ error: 'Google service account is not configured' }, 503)
    const token = await gmailToken()
    const auth = { Authorization: `Bearer ${token}` }
    const list = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=40&q=${encodeURIComponent(`is:starred -in:trash -in:spam ${RECENT}`)}`, { headers: auth }).then((r) => r.json())
    if (list.error) throw new Error(`Gmail: ${list.error.message || JSON.stringify(list.error)}`)
    const ids: string[] = (list.messages || []).map((m: { id: string }) => m.id)
    if (!ids.length) return json({ added: 0 })
    const seenRows = await sb(`/rest/v1/${encodeURIComponent('Marketing Todo')}?select=gmail_id&gmail_id=in.(${ids.map((i) => `"${i}"`).join(',')})`).then((r) => r.json())
    const seen = new Set((Array.isArray(seenRows) ? seenRows : []).map((r: { gmail_id: string }) => r.gmail_id))
    const fresh = ids.filter((i) => !seen.has(i)).slice(0, 25)
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })
    const nowTime = new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit' })
    let added = 0
    for (const id of fresh) {
      const m = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`, { headers: auth }).then((r) => r.json())
      if (m.error) continue
      const subject = header(m, 'Subject').trim() || '(no subject)'
      const from = senderName(header(m, 'From'))
      const res = await sb(`/rest/v1/${encodeURIComponent('Marketing Todo')}?on_conflict=gmail_id`, {
        method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify({
          item: `Email: ${subject}${from ? ' (from ' + from + ')' : ''}`.slice(0, 300),
          date_submitted: `${today}T${nowTime}`, done: false, date_done: null, hours: null,
          gmail_id: id, gmail_link: `https://mail.google.com/mail/u/0/#all/${m.threadId || id}`,
        }),
      })
      if (res.ok) added++
    }
    return json({ added })
  } catch (e) {
    return json({ error: (e as Error).message || 'Sync failed' }, 500)
  }
})
