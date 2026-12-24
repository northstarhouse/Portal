// Brings emails starred in the staff Gmail into the Portal: each one becomes an item on Haley's Overview checklist (media_checklist) and a message
// in media_messages, which the Portal's Starred Emails page shows so it can be read and answered there.
// Reads the mailbox through the same Google service account the venue inbox sync uses (domain-wide delegation,
// gmail.readonly), acting as the mailbox below. Each starred email is added once (gmail_id is unique), so ticking an item
// off in the Portal is final: it is not added again while the email stays starred.
// Emails sent from the mailbox itself (notes to self) get no checklist item, and items have no due date.
// Called by the Portal when the to-do list or the Starred Emails page opens, and every few minutes while it stays open.

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const GOOGLE_SERVICE_ACCOUNT_KEY = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_KEY')
const MAILBOX = Deno.env.get('STARRED_MAILBOX') || 'media@thenorthstarhouse.org'
const RECENT = 'newer_than:30d' // only starred emails from the last 30 days, so an old pile does not flood the list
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
type Part = any
const header = (m: Part, name: string) => (m.payload?.headers || []).find((h: { name: string }) => h.name.toLowerCase() === name.toLowerCase())?.value || ''
function decode(data: string): string {
  const bin = atob(data.replace(/-/g, '+').replace(/_/g, '/'))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}
function findBody(part: Part, mime: string): string {
  if (!part) return ''
  if (part.mimeType === mime && part.body?.data) return decode(part.body.data)
  for (const p of part.parts || []) { const t = findBody(p, mime); if (t) return t }
  return ''
}
function htmlToText(h: string) {
  return h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}
// Just what the person wrote: drop the quoted copy of the earlier email.
function newTextOnly(t: string) {
  const cut = t.search(/^\s*(On .{5,200}wrote:|-{2,}\s*Original Message\s*-{2,}|From:\s.+\nSent:\s)/m)
  let out = cut > 0 ? t.slice(0, cut) : t
  out = out.split('\n').filter((l) => !/^\s*>/.test(l)).join('\n')
  return out.replace(/\n{3,}/g, '\n\n').trim().slice(0, 6000)
}
function fromParts(v: string) {
  const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/)
  return m ? { name: m[1].trim(), email: m[2].trim().toLowerCase() } : { name: '', email: v.trim().toLowerCase() }
}
const inList = (ids: string[]) => ids.map((i) => `"${i}"`).join(',')

// An email answered or marked handled on the Starred Emails page ticks off its checklist item.
async function syncHandled() {
  try {
    const handled = await sb('/rest/v1/media_messages?select=gmail_id&direction=eq.incoming&handled_at=not.is.null&gmail_id=not.is.null&limit=500').then((r) => r.json())
    const ids = (Array.isArray(handled) ? handled : []).map((h: { gmail_id: string }) => h.gmail_id)
    if (!ids.length) return { ticked: 0 }
    const res = await sb(`/rest/v1/media_checklist?source=eq.email&done=eq.false&source_ref=in.(${inList(ids)})`, {
      method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ done: true, done_at: new Date().toISOString() }),
    }).then((r) => r.json())
    return { ticked: Array.isArray(res) ? res.length : 0 }
  } catch { return { ticked: 0 } }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    if (!GOOGLE_SERVICE_ACCOUNT_KEY) return json({ error: 'Google service account is not configured' }, 503)
    const body = await req.json().catch(() => ({}))
    const days = Math.min(Math.max(parseInt(body.days, 10) || 30, 1), 365)
    const token = await gmailToken()
    const auth = { Authorization: `Bearer ${token}` }
    const q = `is:starred -in:trash -in:spam -from:${MAILBOX} newer_than:${days}d` // notes you emailed to yourself are left out
    const list = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=40&q=${encodeURIComponent(q)}`, { headers: auth }).then((r) => r.json())
    if (list.error) throw new Error(`Gmail: ${list.error.message || JSON.stringify(list.error)}`)
    const starredIds: string[] = (list.messages || []).map((m: { id: string }) => m.id)
    // A lead's reply to a "Following up: <name> (volunteer interest)" email from the Portal's to-do list also becomes a to-do item, starred or not.
    const fq = `subject:"Following up:" subject:"volunteer interest" -in:trash -in:spam -from:${MAILBOX} -from:info@northstarhouse.org newer_than:${days}d`
    const flist = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=20&q=${encodeURIComponent(fq)}`, { headers: auth }).then((r) => r.json()).catch(() => ({}))
    const followIds = new Set<string>((flist.messages || []).map((m: { id: string }) => m.id))
    const ids: string[] = Array.from(new Set([...starredIds, ...followIds]))
    if (!ids.length) {
      await syncHandled()
      // nothing in the window: say how many starred emails exist at all, so an empty result can be told apart from a wrong mailbox
      const any = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=1&q=' + encodeURIComponent('is:starred'), { headers: auth }).then((r) => r.json())
      return json({ added: 0, found: 0, mailbox: MAILBOX, starredAnyAge: any.resultSizeEstimate ?? 0, days })
    }
    const [todoRows, msgRows] = await Promise.all([
      sb(`/rest/v1/media_checklist?select=source_ref&source=eq.email&source_ref=in.(${inList(ids)})`).then((r) => r.json()).catch(() => []),
      sb(`/rest/v1/media_messages?select=gmail_id,from_email&gmail_id=in.(${inList(ids)})`).then((r) => r.json()).catch(() => []),
    ])
    const todoSeen = new Set((Array.isArray(todoRows) ? todoRows : []).map((r: { source_ref: string }) => r.source_ref))
    const msgSeen = new Set((Array.isArray(msgRows) ? msgRows : []).map((r: { gmail_id: string }) => r.gmail_id))
    const fresh = ids.filter((i) => !todoSeen.has(i) || !msgSeen.has(i)).slice(0, 25)
    let added = 0
    for (const id of fresh) {
      const m = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`, { headers: auth }).then((r) => r.json())
      if (m.error) continue
      const subject = header(m, 'Subject').trim() || '(no subject)'
      const f = fromParts(header(m, 'From'))
      const text = findBody(m.payload, 'text/plain') || htmlToText(findBody(m.payload, 'text/html'))
      if (f.email === MAILBOX.toLowerCase() || f.email === 'info@northstarhouse.org') continue // notes to yourself are not mail to answer: neither a message nor a to-do
      if (!msgSeen.has(id)) {
        await sb('/rest/v1/media_messages?on_conflict=gmail_id', {
          method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
          body: JSON.stringify({
            gmail_id: id, thread_id: m.threadId || null, direction: 'incoming', subject,
            from_name: f.name || null, from_email: f.email || null, to_email: header(m, 'To') || null,
            body: newTextOnly(text), received_at: new Date(Number(m.internalDate) || Date.now()).toISOString(),
          }),
        })
      }
      if (!todoSeen.has(id)) {
        const who = (f.name || f.email).slice(0, 60)
        const res = await sb('/rest/v1/media_checklist', {
          method: 'POST', headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            text: (followIds.has(id)
              ? `Update from ${who || 'the lead'}: ${subject.replace(/^((re|fwd?):\s*)+/i, '').replace(/^Following up:\s*/i, '').replace(/\s*\(volunteer interest\)\s*$/i, '')}`
              : `Reply: ${subject}${who ? ' (from ' + who + ')' : ''}`).slice(0, 300),
            source: 'email', source_ref: id,
            details: { gmail_link: `https://mail.google.com/mail/u/0/#all/${m.threadId || id}`, from: who, subject },
          }),
        })
        if (res.ok) added++
      }
    }
    return json({ added, found: ids.length, mailbox: MAILBOX, days, ...(await syncHandled()) })
  } catch (e) {
    return json({ error: (e as Error).message || 'Sync failed' }, 500)
  }
})
