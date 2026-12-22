// Sponsor expiry for ONE sponsor, run by that sponsor's own one-time cron job (see migrations_manual/sponsor_expiry.sql):
// entering a gift sets the sponsor's expiry date (latest gift + 1 year) and schedules a job for that day. Nothing runs daily.
// A sponsor's year runs from their most recent gift. On the day it ends the sponsor is moved to Past
// (all their info is kept, for renewal), taken off the public website's Sponsors page, and development@ gets an email.
// Renewing (a new gift entered in the Portal) puts them back to Current and back on the website.
// POST { sponsor_id }  ·  add dry_run: true to list what would happen without changing or sending anything.
const pacificToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const longDate = (date: string) => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const GOLD = '#886c44';
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string));
function brandedEmail(title: string, paragraphsHtml: string, button?: { text: string; url: string }) {
  return `<div style="background:#e6ded0;padding:32px 16px;font-family:Georgia,'Times New Roman',serif;"><div style="max-width:560px;margin:0 auto;background:#fdfbf7;overflow:hidden;"><div style="height:6px;background:${GOLD};"></div><div style="padding:40px 36px;text-align:center;">`
    + `<div style="font-family:Helvetica,Arial,sans-serif;font-size:12px;letter-spacing:1px;color:${GOLD};font-weight:bold;margin-bottom:14px;">North Star House</div>`
    + `<h1 style="margin:0 0 24px;font-size:28px;font-weight:400;color:#2a2420;">${esc(title)}</h1><div style="border-top:1px solid #e5ddcf;width:60%;margin:0 auto 24px;"></div>`
    + `<div style="text-align:left;font-family:Helvetica,Arial,sans-serif;font-size:15px;color:#444;line-height:1.65;">${paragraphsHtml}</div>`
    + (button ? `<div style="margin-top:28px;"><a href="${button.url}" style="display:inline-block;background:${GOLD};color:#fff;text-decoration:none;font-family:Helvetica,Arial,sans-serif;font-weight:bold;font-size:15px;padding:15px 30px;">${esc(button.text)}</a></div>` : '')
    + `</div></div></div>`;
}


const URL_ = Deno.env.get('SUPABASE_URL')!, KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,apikey,content-type', 'Access-Control-Allow-Methods': 'POST,OPTIONS' };
const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const TO = 'development@thenorthstarhouse.org';
const PORTAL = 'https://northstarhouse.github.io/Portal/#sponsors';

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) } });
  const t = await r.text(); const d = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error((d && (d.message || d.error)) || `Request failed (${r.status})`);
  return d;
}
// one year after a date (Feb 29 -> Mar 1)
function plusYear(date: string) { const d = new Date(date + 'T12:00:00Z'); d.setUTCFullYear(d.getUTCFullYear() + 1); return d.toISOString().slice(0, 10); }
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();
const money = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const body = await req.json().catch(() => ({}));
  const dry = !!body.dry_run;
  const today = pacificToday();
  const out: any[] = [];
  try {
    const sid = Number(body.sponsor_id);
    if (!sid) return json({ error: 'sponsor_id is required' }, 400);
    const sponsors = await rest(`Sponsors?select=*&id=eq.${sid}&or=(sponsor_status.is.null,sponsor_status.eq.current)`);
    // a sponsor that is already Past (or gone) has nothing left to do: drop this job
    if (!(sponsors || []).length) { if (!dry) await rest('rpc/unschedule_sponsor_expiry', { method: 'POST', body: JSON.stringify({ p_id: sid }) }).catch(() => {}); return json({ ok: true, today, skipped: 'sponsor is not current' }); }
    const gifts = await rest(encodeURIComponent('Sponsor In-Kind') + '?select=sponsor_id,date,value,description&sponsor_id=eq.' + sid + '&order=date.desc');
    const due = [];
    for (const s of sponsors || []) {
      const mine = (gifts || []).filter((g: any) => g.sponsor_id === s.id && g.date);
      if (!mine.length) { out.push({ sponsor: s['Business Name'], skipped: 'no gifts on file' }); continue; }
      const last = mine.map((g: any) => g.date).sort().pop() as string;
      const expires = plusYear(last);
      if (today < expires) continue;
      due.push({ s, last, expires, lastGifts: mine.filter((g: any) => g.date === last) });
    }
    if (due.length) {
      const siteRows = await rest('site_content?page_key=eq.sponsors&select=content');
      let content = siteRows && siteRows[0] ? siteRows[0].content || {} : null;
      let list: any[] = content && Array.isArray(content.sponsors) ? content.sponsors.slice() : [];
      let siteChanged = false;
      for (const x of due) {
        const s = x.s, name = String(s['Business Name'] || '').trim();
        const onSite = list.some((w) => w.sponsor_id === s.id || norm(w.name) === norm(name));
        out.push({ sponsor: name, last_gift: x.last, expired: x.expires, removed_from_website: onSite });
        if (dry) continue;
        await rest(`Sponsors?id=eq.${s.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ sponsor_status: 'past', sponsor_expired_on: today, sponsor_followup_done_on: null }) });
        if (onSite) { list = list.filter((w) => !(w.sponsor_id === s.id || norm(w.name) === norm(name))); siteChanged = true; }
        const amt = x.lastGifts.reduce((t: number, g: any) => t + (parseFloat(g.value) || 0), 0);
        const rows = [
          ['Last gift', longDate(x.last) + (amt ? ' (' + money(amt) + ')' : '')],
          ['Contact', s['Main Contact']], ['Email', s['Email Address']], ['Phone', s['Phone Number']], ['NSH contact', s['NSH Contact']],
        ].filter((r) => r[1]);
        const text = `${name}'s sponsorship year has ended, so they were moved to Past Sponsors and taken off the website. Their information is kept for renewal.\n\n` + rows.map((r) => `${r[0]}: ${r[1]}`).join('\n') + `\n\nFollow up about renewing: ${PORTAL}`;
        const html = brandedEmail('Sponsor Year Ended',
          `<p style="margin:0 0 16px;"><b>${esc(name)}</b>'s sponsorship year has ended, so they were moved to Past Sponsors and taken off the website. Their information is kept for renewal.</p>`
          + `<div style="background:#f6f1e7;border-left:3px solid #886c44;padding:14px 18px;margin:0 0 8px;">` + rows.map((r) => `<div>${esc(r[0])}: <b>${esc(r[1])}</b></div>`).join('') + `</div>`
          + `<p style="margin:16px 0 0;">Please follow up with them about renewing.</p>`, { text: 'Open Sponsors', url: PORTAL });
        const r = await fetch(`${URL_}/functions/v1/send-email`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ to: [TO], subject: `Sponsor Year Ended: ${name}`, body: text, html }) });
        await rest('activity_log', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ action: r.ok ? 'sponsor_expired' : 'sponsor_expired_email_failed', tag: 'Sponsors', description: `Sponsor year ended: ${name} moved to Past and removed from the website${r.ok ? '' : ' (the email to development@ could NOT be sent)'}`, detail: { sponsor_id: s.id, last_gift: x.last } }) }).catch(() => {});
      }
      if (!dry && siteChanged && content) {
        await rest('site_content?page_key=eq.sponsors', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ content: { ...content, sponsors: list } }) });
      }
    }
    // the job has done its work; a newer gift would have rescheduled it already, so only remove it when it fired for real
    if (!dry && due.length) await rest('rpc/unschedule_sponsor_expiry', { method: 'POST', body: JSON.stringify({ p_id: sid }) }).catch(() => {});
    return json({ ok: true, today, dry_run: dry, results: out });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
