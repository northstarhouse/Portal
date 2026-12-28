// Answers an email from the Starred Emails page as a real reply, not a new message.
// 1) Preferred: sends through the staff Gmail itself (media@thenorthstarhouse.org) into the same conversation, with the
//    In-Reply-To / References headers, so it threads for the person and lands in Gmail's Sent folder. This needs the Google
//    service account's domain-wide delegation to include the gmail.send scope.
// 2) If Google refuses that scope, it falls back to the old Resend route, but now with the original message's In-Reply-To /
//    References headers so the email is a proper reply instead of an unthreaded "Re:" from a stranger.
// Any signed-in Portal session may use it (same session check as the other Portal functions).

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const GOOGLE_SERVICE_ACCOUNT_KEY = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_KEY')
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const MAILBOX = Deno.env.get('STARRED_MAILBOX') || 'media@thenorthstarhouse.org'
const FALLBACK_FROM = 'media@northstarhouse.org'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-app-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

function b64url(bytes: ArrayBuffer | Uint8Array) {
  const a = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let s = ''
  for (const b of a) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
async function gmailToken(scope: string): Promise<string> {
  const sa = JSON.parse(GOOGLE_SERVICE_ACCOUNT_KEY!)
  const now = Math.floor(Date.now() / 1000)
  const enc = new TextEncoder()
  const input = `${b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })))}.${b64url(enc.encode(JSON.stringify({
    iss: sa.client_email, sub: MAILBOX, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  })))}`
  const der = Uint8Array.from(atob(sa.private_key.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(input))
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${input}.${b64url(sig)}`,
  })
  const d = await r.json()
  if (!r.ok) throw new Error(`token ${r.status}: ${d.error_description || d.error || ''}`)
  return d.access_token
}
async function signedIn(req: Request) {
  const token = req.headers.get('x-app-token') || ''
  if (!token) return false
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/has_valid_app_session`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, 'Content-Type': 'application/json', 'x-app-token': token },
    body: '{}',
  })
  return r.ok && (await r.json()) === true
}
const clean = (s: unknown) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim()
// deno-lint-ignore no-explicit-any
const hdr = (m: any, name: string) => (m?.payload?.headers || []).find((h: { name: string }) => h.name.toLowerCase() === name.toLowerCase())?.value || ''
const b64 = (s: string) => { const bytes = new TextEncoder().encode(s); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b); return btoa(bin) }
const encSubject = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  try {
    if (!(await signedIn(req))) return json({ ok: false, error: 'Please sign in to the Portal again.' }, 401)
    const body = await req.json().catch(() => ({}))
    const to = clean(body.to)
    const subject = clean(body.subject) || '(no subject)'
    const text = String(body.body || '')
    const threadId = clean(body.thread_id)
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to)) return json({ ok: false, error: 'Add a valid email address to send to.' }, 400)
    if (!text.trim()) return json({ ok: false, error: 'Write your reply first.' }, 400)

    // The conversation's last message gives the headers that make this a true reply.
    let inReplyTo = '', references = ''
    let readToken = ''
    try {
      readToken = await gmailToken('https://www.googleapis.com/auth/gmail.readonly')
      if (threadId) {
        const t = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(threadId)}?format=metadata&metadataHeaders=Message-ID&metadataHeaders=References&metadataHeaders=From`, { headers: { Authorization: `Bearer ${readToken}` } }).then((r) => r.json())
        const msgs = Array.isArray(t.messages) ? t.messages : []
        // reply to the newest message that did not come from us
        const theirs = msgs.filter((m: unknown) => !/media@thenorthstarhouse\.org/i.test(hdr(m, 'From')))
        const last = (theirs.length ? theirs : msgs).slice(-1)[0] || msgs.slice(-1)[0]
        inReplyTo = clean(hdr(last, 'Message-ID'))
        references = (clean(hdr(last, 'References')) + ' ' + inReplyTo).trim()
      }
    } catch (_) { /* send anyway, just without thread headers */ }

    // 1) through Gmail itself, in the same conversation
    try {
      const sendToken = await gmailToken('https://www.googleapis.com/auth/gmail.send')
      const mime = [
        `From: North Star House <${MAILBOX}>`,
        `To: ${to}`,
        `Subject: ${encSubject(subject)}`,
        ...(inReplyTo ? [`In-Reply-To: ${inReplyTo}`, `References: ${references}`] : []),
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        (b64(text).match(/.{1,76}/g) || []).join('\r\n'),
      ].join('\r\n')
      const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sendToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: b64url(new TextEncoder().encode(mime)), ...(threadId ? { threadId } : {}) }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.ok) return json({ ok: true, via: 'gmail', id: d.id })
      console.error('reply-in-gmail: gmail send refused', r.status, JSON.stringify(d).slice(0, 300))
    } catch (e) {
      console.error('reply-in-gmail: gmail send not available', String(e).slice(0, 300))
    }

    // 2) fallback: the old route, but as a proper reply
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: `North Star House <${FALLBACK_FROM}>`,
        to: [to],
        bcc: [MAILBOX],
        reply_to: MAILBOX,
        subject,
        text,
        ...(inReplyTo ? { headers: { 'In-Reply-To': inReplyTo, References: references } } : {}),
      }),
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) return json({ ok: false, error: 'The email did not send: ' + JSON.stringify(d).slice(0, 200) }, 502)
    return json({ ok: true, via: 'resend', threaded: !!inReplyTo, id: d.id })
  } catch (e) {
    return json({ ok: false, error: (e as Error).message || String(e) }, 500)
  }
})
