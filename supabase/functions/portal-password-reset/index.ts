// Portal password reset and one-tap sign-in link: emails a one-time link that opens the Portal itself
// ("choose a new password" or "tap to sign in"), so leaders don't detour through the Volunteer Hub.
// Body: { email, mode: 'reset' (default) | 'login' }.
// Always answers { ok: true } so nobody can use it to find out which addresses have accounts.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-app-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const PORTAL_URL = 'https://northstarhouse.github.io/Portal/'
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const RESEND_KEY = Deno.env.get('RESEND_API_KEY')

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

function emailHtml(link: string, login: boolean) {
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f7f4ee;font-family:Georgia,'Times New Roman',serif;color:#2a2a2a">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4ee;padding:28px 12px"><tr><td align="center">
<table width="520" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #e6d9bd;border-radius:10px">
<tr><td style="height:6px;background:#b5a185;border-radius:10px 10px 0 0;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:30px 34px 8px;font-size:20px;font-weight:bold">${login ? 'Your Portal Sign-In Link' : 'Reset Your Portal Password'}</td></tr>
<tr><td style="padding:6px 34px 18px;font-size:14px;line-height:1.6;color:#444">Hello,<br><br>${login ? 'Tap the button below to sign in to the North Star House Portal. No password needed.' : 'Someone asked to reset the password for this North Star House Portal account. Tap the button below to choose a new password. You will be signed in right after.'}</td></tr>
<tr><td align="center" style="padding:6px 34px 22px"><a href="${link}" style="display:inline-block;background:#b5a185;color:#ffffff;text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;padding:12px 26px;border-radius:8px">${login ? 'Sign In to the Portal' : 'Choose a New Password'}</a></td></tr>
<tr><td style="padding:0 34px 26px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#888">This link works once and expires in about an hour. If you did not ask for this, you can ignore this email${login ? '.' : ' and your password stays the same.'}</td></tr>
</table></td></tr></table></body></html>`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  let email = ''
  let login = false
  try { const b = await req.json(); email = String(b?.email || '').trim().toLowerCase(); login = b?.mode === 'login' } catch (_) { /* fall through */ }
  const ACTION = login ? 'portal_login_link' : 'portal_password_reset'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return json({ ok: true })

  try {
    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } })

    // Throttle: at most 3 requests per address in 15 minutes (silently ignored beyond that).
    const since = new Date(Date.now() - 15 * 60 * 1000).toISOString()
    const { count } = await admin.from('activity_log').select('id', { count: 'exact', head: true })
      .eq('action', ACTION).eq('detail->>email', email).gte('created_at', since)
    if ((count || 0) >= 3) return json({ ok: true })

    // Name the person in the Activity Log when the address belongs to a volunteer.
    let who = ''
    try {
      const { data: vols } = await admin.from('2026 Volunteers').select('First Name, Last Name')
        .or(`Email.ilike.${email},"Work Email".ilike.${email}`).limit(1)
      const v = vols && vols[0]
      who = v ? `${v['First Name'] || ''} ${v['Last Name'] || ''}`.replace(/\s+/g, ' ').trim() : ''
    } catch (_) { /* leave unnamed */ }
    await admin.from('activity_log').insert({
      action: ACTION, tag: 'General',
      description: (who || `Someone (${email})`) + (login ? ' requested a Portal sign-in link' : ' requested a Portal password reset'), detail: { email },
    })

    // Recovery token for this address; fails quietly when no account exists.
    const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
      method: 'POST',
      headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'recovery', email }),
    })
    if (!r.ok) return json({ ok: true })
    const d = await r.json()
    const token = d?.hashed_token || d?.properties?.hashed_token
    if (!token || !RESEND_KEY) return json({ ok: true })

    const link = `${PORTAL_URL}?${login ? 'login' : 'reset'}=${encodeURIComponent(token)}`
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'North Star House <info@northstarhouse.org>',
        to: [email],
        subject: login ? 'Your North Star House Portal Sign-In Link' : 'Reset Your North Star House Portal Password',
        html: emailHtml(link, login),
        text: `${login ? 'Sign in to the North Star House Portal' : 'Reset your North Star House Portal password'}: ${link}\n\nThis link works once and expires in about an hour. If you did not ask for this, ignore this email.`,
      }),
    })
  } catch (_) { /* never reveal anything */ }
  return json({ ok: true })
})
