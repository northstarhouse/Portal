// Haley's "My Checklist" on the Portal Overview. Same list as the media@ card in the Volunteer Hub (media_checklist):
// hand-typed items plus the automatic marketing tasks (event countdowns, monthly posts, quarterly area posts).
// Shown only when the signed-in Portal account is media@thenorthstarhouse.org and no "View as" preview is on;
// the database function portal_my_checklist also refuses every other session.
// The layout, sizes and colors follow the Volunteer Hub's MediaChecklistCard (the Hub's CSS variables are written out below),
// so the two read the same. Keep the two in step.
import { callTasks, TaskRow } from './person-checklist.jsx';
const MC_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co';
const MC_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const GOLD = '#886c44';
const BORDER = '#e0d8cc', BORDER_LIGHT = '#ede8df', TEXT = '#2a2a2a', MUTED = '#888888', BG = '#f7f3ec', CREAM = '#faf8f4';
const FONT = "'Calibri', 'Segoe UI', sans-serif";
const OWNER = 'media@thenorthstarhouse.org';
const SOURCES = { event: 'Event', monthly: 'Monthly', quarterly: 'Quarterly', email: 'Starred email', form: 'Form', weekly: 'Repeating', thanks: 'Thank-you' };
// Small line icon at the left of each item: tells email, thank-you, form, event... apart at a glance.
function SrcIcon({ source }) {
  const c = source === 'thanks' ? '#a8324a' : ((KIND[source] || [])[1] || '#8a7e6b');
  let g;
  if (source === 'email') g = <><rect x="3" y="5" width="18" height="14" rx="2" /><polyline points="3 7 12 13 21 7" /></>;
  else if (source === 'thanks') g = <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z" />;
  else if (source === 'form') g = <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><polyline points="14 3 14 8 19 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="15" y2="17" /></>;
  else if (source === 'event' || source === 'monthly') g = <><rect x="3" y="5" width="18" height="16" rx="2" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="8" y1="3" x2="8" y2="7" /><line x1="16" y1="3" x2="16" y2="7" /></>;
  else if (source === 'quarterly') g = <><line x1="6" y1="20" x2="6" y2="12" /><line x1="12" y1="20" x2="12" y2="5" /><line x1="18" y1="20" x2="18" y2="9" /></>;
  else if (source === 'weekly') g = <><polyline points="17 2 21 6 17 10" /><path d="M3 11V9a3 3 0 0 1 3-3h15" /><polyline points="7 22 3 18 7 14" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></>;
  else g = <><polyline points="4 7 6 9 9 5" /><line x1="12" y1="7" x2="20" y2="7" /><polyline points="4 17 6 19 9 15" /><line x1="12" y1="17" x2="20" y2="17" /></>;
  return <span aria-hidden="true" style={{ display: 'inline-flex', width: 20, flexShrink: 0, justifyContent: 'center', alignSelf: 'center', color: c }}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{g}</svg></span>;
}
const GmailIcon = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#c0392b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 18V7l9 7 9-7v11" /><path d="M3 7l9 7 9-7" /></svg>;
const KIND = { event: ['#f4e4de', '#8a5a4a'], monthly: ['#e6edf4', '#566a7c'], quarterly: ['#efe6ef', '#6b5670'], email: ['#f5ebd9', '#8a6d3b'], form: ['#e8efe2', '#5b6e4f'], weekly: ['#e3eeee', '#4a6b6b'], thanks: ['#f6e8ee', '#8a4a63'] };
// Short facts shown under a form item: friendly labels for the fields that matter, else the first few answers.
const FACT_LABELS = { v_interest: 'Interested in', wv_event: 'Event', wv_org: 'Organization', whm_title: 'Event name', whm_what: 'Event', whm_org: 'Organization', whm_date1: 'Preferred date' };
const clip = (t, n) => { t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const ansText = v => Array.isArray(v) ? v.join(', ') : (v && typeof v === 'object') ? Object.values(v).filter(Boolean).join(' · ') : String(v == null ? '' : v);
function summarize(fields, answers) {
  const a = answers || {}, list = (fields || []).filter(f => f && f.type !== 'group' && f.type !== 'section' && ansText(a[f.id]).trim());
  const find = re => list.find(f => re.test(f.label || '') || re.test(f.id || ''));
  const email = find(/e-?mail/i), phone = find(/phone/i);
  const facts = [];
  list.filter(f => FACT_LABELS[f.id]).forEach(f => facts.push([FACT_LABELS[f.id], clip(ansText(a[f.id]), 70)]));
  if (!facts.length) list.filter(f => !/name|e-?mail|phone|notes|anything|tell us|about yourself|message|comment|signature/i.test((f.label || '') + ' ' + f.id)).slice(0, 3).forEach(f => facts.push([clip(f.label, 28), clip(ansText(a[f.id]), 60)]));
  return { facts, contact: [email && clip(ansText(a[email.id]), 50), phone && clip(ansText(a[phone.id]), 30)].filter(Boolean) };
}
const STATUS_COLOR = { Complete: '#5a7a4a', 'On Track': GOLD, Behind: '#c0392b', 'At Risk': '#c0392b' };

export function isChecklistOwner() {
  try {
    if (sessionStorage.getItem('nsh-view-as')) return false;
    return (localStorage.getItem('nsh-app-email') || '').trim().toLowerCase() === OWNER;
  } catch (e) { return false; }
}

function call(action, args) {
  return fetch(MC_URL + '/rest/v1/rpc/portal_my_checklist', {
    method: 'POST',
    headers: { apikey: MC_KEY, Authorization: 'Bearer ' + MC_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ p_action: action }, args || {})),
  }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error((d && d.message) || 'Request failed'); return Array.isArray(d) ? d : []; });
}

function callRepeats(action, args) {
  return fetch(MC_URL + '/rest/v1/rpc/portal_my_repeats', {
    method: 'POST',
    headers: { apikey: MC_KEY, Authorization: 'Bearer ' + MC_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ p_action: action }, args || {})),
  }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error((d && d.message) || 'Request failed'); return Array.isArray(d) ? d : []; });
}
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']];
const dayList = ds => (ds || []).slice().sort((a, b) => a - b).map(d => (DAYS.find(x => x[0] === d) || [0, '?'])[1]).join(' · ');

const plus = (ymd, n) => { const d = new Date(ymd + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
const fmt = d => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const fmtShort = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
// "30 days before" for an event step (the gap between the step's own date and the event date); "As soon as possible" for the steps due when an event is posted.
function timeframe(it) {
  const ev = it.details && it.details.event_date, due = it.generated_due;
  if (it.source === 'event' && it.details && it.details.asap) return 'As soon as possible';
  if (it.source !== 'event' || !ev || !due) return '';
  const n = Math.round((new Date(ev + 'T12:00:00') - new Date(String(due).slice(0, 10) + 'T12:00:00')) / 86400000);
  return n > 0 ? n + (n === 1 ? ' day' : ' days') + ' before' : n < 0 ? Math.abs(n) + (n === -1 ? ' day' : ' days') + ' after' : 'event day';
}

export function MyChecklistCard({ full }) {
  const [items, setItems] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [text, setText] = React.useState('');
  const [due, setDue] = React.useState('');
  const [filter, setFilter] = React.useState('all');
  const [openId, setOpenId] = React.useState(null);
  const [showLater, setShowLater] = React.useState(false);
  const [showDone, setShowDone] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState({}); // which thank-you cards show all their notes
  const [busy, setBusy] = React.useState(false);
  const [viewing, setViewing] = React.useState(null); // the form item whose response is open in the side panel
  const [mail, setMail] = React.useState(null); // follow-up email draft for a "Follow up with <lead> about <volunteer>" item
  const [sums, setSums] = React.useState({}); // response id -> { facts, contact } for the form items
  const [rec, setRec] = React.useState(null);        // { form, resp } for that item
  React.useEffect(() => {
    setRec(null);
    if (!viewing) return;
    const d = viewing.details || {};
    const h = { apikey: MC_KEY, Authorization: 'Bearer ' + MC_KEY };
    Promise.all([
      fetch(MC_URL + '/rest/v1/nsh_forms?id=eq.' + d.form_id + '&select=id,title,fields', { headers: h }).then(r => r.json()),
      fetch(MC_URL + '/rest/v1/nsh_form_responses?id=eq.' + d.response_id + '&select=*', { headers: h }).then(r => r.json()),
    ]).then(([f, r]) => setRec({ form: (Array.isArray(f) && f[0]) || null, resp: (Array.isArray(r) && r[0]) || null })).catch(() => setRec({ form: null, resp: null }));
  }, [viewing]);
  React.useEffect(() => {
    const fi = (items || []).filter(i => i.source === 'form' && i.details && i.details.response_id && !i.done);
    if (!fi.length) return;
    const rids = fi.map(i => i.details.response_id).join(','), fids = Array.from(new Set(fi.map(i => i.details.form_id))).join(',');
    const h = { apikey: MC_KEY, Authorization: 'Bearer ' + MC_KEY };
    Promise.all([
      fetch(MC_URL + '/rest/v1/nsh_form_responses?id=in.(' + rids + ')&select=id,form_id,answers', { headers: h }).then(r => r.json()),
      fetch(MC_URL + '/rest/v1/nsh_forms?id=in.(' + fids + ')&select=id,fields', { headers: h }).then(r => r.json()),
    ]).then(([rs, fs]) => {
      if (!Array.isArray(rs) || !Array.isArray(fs)) return;
      const byForm = {}; fs.forEach(f => { byForm[f.id] = f.fields; });
      const out = {}; rs.forEach(r => { out[r.id] = summarize(byForm[r.form_id], r.answers); });
      setSums(out);
    }).catch(() => {});
  }, [items]);
  // Closing the panel re-reads the list, since handling a response ticks its item.
  function closeView() { setViewing(null); call('list').then(setItems).catch(() => {}); }
  const [reps, setReps] = React.useState(null);   // repeating rules
  const [repsOpen, setRepsOpen] = React.useState(false);
  const [repText, setRepText] = React.useState('');
  const [repDays, setRepDays] = React.useState([2, 4]);
  React.useEffect(() => { callRepeats('list').then(setReps).catch(() => setReps([])); }, []);
  function repAct(action, args) {
    setErr('');
    return callRepeats(action, args).then(r => { setReps(r); call('list').then(setItems).catch(() => {}); }).catch(() => setErr('Could not update the repeating items.'));
  }
  function addRepeat(e) {
    e.preventDefault();
    if (!repText.trim() || !repDays.length) return;
    repAct('add', { p_text: repText.trim(), p_days: repDays });
    setRepText(''); setRepDays([2, 4]);
  }
  const [tasks, setTasks] = React.useState([]); // action items, @mentions, replies and open Board / Dev discussions for whoever is signed in
  React.useEffect(() => {
    const ld = () => callTasks('list').then(r => setTasks(r.filter(x => x.kind !== 'mine'))).catch(() => {});
    ld();
    const on = () => { if (document.visibilityState === 'visible') ld(); };
    document.addEventListener('visibilitychange', on); window.addEventListener('focus', on);
    return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('focus', on); };
  }, []);
  const toggleTask = t => { setTasks(prev => prev.map(x => x.key === t.key ? Object.assign({}, x, { done: !x.done }) : x)); callTasks('toggle', { p_key: t.key }).then(r => setTasks(r.filter(x => x.kind !== 'mine'))).catch(() => {}); };
  const [expanded, setExpanded] = React.useState(!!full); // starts closed; click the header to pop it open
  const dueRef = React.useRef(null);

  const run = React.useCallback((action, args, optimistic) => {
    setErr('');
    if (optimistic) setItems(prev => optimistic(prev || []));
    return call(action, args).then(setItems).catch(() => { setErr('Could not update your checklist.'); call('list').then(setItems).catch(() => setItems(prev => prev || [])); });
  }, []);
  React.useEffect(() => { run('list'); }, [run]);
  // Emails starred in the media Gmail land on this list: check when it opens, every minute after, and whenever the tab is brought back; reload the list if any were added or ticked off.
  React.useEffect(() => {
    const sync = () => fetch(MC_URL + '/functions/v1/sync-starred-emails', { method: 'POST', headers: { apikey: MC_KEY, Authorization: 'Bearer ' + MC_KEY, 'Content-Type': 'application/json' }, body: '{}' })
      .then(r => r.json()).then(d => { if (d && (d.added || d.ticked)) call('list').then(setItems).catch(() => {}); }).catch(() => {});
    sync();
    const iv = setInterval(sync, 60000);
    // coming back to the tab checks right away, so a just-starred email shows without waiting
    const onVis = () => { if (document.visibilityState === 'visible') sync(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', sync);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', sync); };
  }, []);

  const today = new Date().toLocaleDateString('en-CA');
  const weekEnd = plus(today, 7), laterStart = plus(today, 30);
  const all = items || [];
  const shown = all.filter(i => filter === 'all' || (filter === 'mine' ? !i.source : i.source === filter));
  const open = shown.filter(i => !i.done).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  const done = shown.filter(i => i.done).sort((a, b) => String(b.done_at).localeCompare(String(a.done_at)));
  // Order of the list: starred emails first (even ahead of overdue), then anything with no date, then overdue, this week, coming up, later.
  const notEmail = open.filter(i => i.source !== 'email' && i.source !== 'form');
  const groups = [
    ['Emails to answer', open.filter(i => i.source === 'email')],
    ['Forms to review', open.filter(i => i.source === 'form')],
    ['No date', notEmail.filter(i => !i.due_date)],
    ['Overdue', notEmail.filter(i => i.due_date && i.due_date < today)],
    ['This week', notEmail.filter(i => i.due_date && i.due_date >= today && i.due_date <= weekEnd)],
    ['Coming up', notEmail.filter(i => i.due_date && i.due_date > weekEnd && i.due_date < laterStart)],
  ];
  // Fixed card size: only the most urgent few show, so the card never grows or scrolls; the full list is in the Volunteer Hub.
  const LIMIT = full ? 100000 : 8;
  const totalNow = groups.reduce((t, g) => t + g[1].length, 0);
  const isUrgent = () => true;
  // Tasks due 30+ days out ("later") are left off the list and the count.
  const tasksOpen = tasks.filter(t => !t.done), tasksDone = tasks.filter(t => t.done);
  const todoNow = all.filter(i => !i.done && !(i.due_date && i.due_date >= laterStart)).length + tasksOpen.length;
  let budget = LIMIT;
  const visibleGroups = groups.filter(g => isUrgent(g[0])).map(([label, list]) => { const take = list.slice(0, Math.max(0, budget)); budget -= take.length; return [label, list, take]; });

  // Ticking a thank-you item also marks that gift as thanked on the Donations page (same as "Mark selected as done" there).
  async function markDonationThanked(donationId) {
    const h = { apikey: MC_KEY, Authorization: 'Bearer ' + MC_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' };
    const base = MC_URL + '/rest/v1/donations?id=eq.' + encodeURIComponent(donationId);
    try {
      const a = await fetch(base, { method: 'PATCH', headers: h, body: JSON.stringify({ acknowledged: true }) });
      // Only move the status to done when a letter has not already been emailed, printed or mailed.
      const b = await fetch(base + '&or=(acknowledgment_status.is.null,acknowledgment_status.not.in.(mailed,email_sent,printed,done))', { method: 'PATCH', headers: h, body: JSON.stringify({ acknowledgment_status: 'done' }) });
      if (!a.ok || !b.ok) setErr('The item is ticked, but the gift could not be marked as thanked on Donations.');
    } catch (e) { setErr('The item is ticked, but the gift could not be marked as thanked on Donations.'); }
  }
  // Open the donor's record on Donations (the donation is in its list): look up whose gift it is, then hand the donor to the Donations page.
  async function openDonation(d) {
    try {
      const r = await fetch(MC_URL + '/rest/v1/donations?id=eq.' + encodeURIComponent(d.donation_id) + '&select=donor_id&limit=1', { headers: { apikey: MC_KEY, Authorization: 'Bearer ' + MC_KEY } });
      const rows = await r.json();
      const donorId = Array.isArray(rows) && rows[0] && rows[0].donor_id;
      if (donorId) window.__nshOpenDonorId = donorId; else sessionStorage.setItem('nsh-donor-search', d.donor || '');
    } catch (e) { try { sessionStorage.setItem('nsh-donor-search', d.donor || ''); } catch (e2) {} }
    window.location.hash = 'donors';
  }
  // "Follow up with <lead> about <volunteer>" items (made when a volunteer request goes to an area lead) get a Send email button.
  const followUp = it => { if (!it || it.source || it.done) return null; const m = /^Follow up with (.+?) about (.+)$/.exec(String(it.text || '').trim()); return m ? { lead: m[1], who: m[2] } : null; };
  async function openMail(it) {
    const f = followUp(it); if (!f) return;
    const leads = f.lead.split(/\s+and\s+/i).map(x => x.trim()).filter(Boolean);
    const firsts = leads.map(n => n.split(/\s+/)[0]);
    const hi = firsts.length > 1 ? firsts.slice(0, -1).join(', ') + ' and ' + firsts[firsts.length - 1] : (firsts[0] && !/^the$/i.test(firsts[0]) ? firsts[0] : 'there');
    const text = 'Hi ' + hi + ',\n\nWe are following up on ' + f.who + ', who recently expressed interest in volunteering with North Star House. Have you had a chance to connect with them?\n\nPlease reply to this email with a quick update, such as whether you have spoken, what they will be helping with, and a start date if there is one, so we can add it to their onboarding record.\n\nThank you,\nThe North Star House Team';
    setMail({ item: it, to: '', subject: 'Following up: ' + f.who + ' (volunteer interest)', text, busy: false, err: '', looking: true });
    try {
      const r = await fetch(MC_URL + '/rest/v1/operational_area_budgets?select=lead,lead_email', { headers: { apikey: MC_KEY, Authorization: 'Bearer ' + MC_KEY } });
      const rows = await r.json();
      const emails = leads.map(n => ((Array.isArray(rows) ? rows : []).find(x => String(x.lead || '').trim().toLowerCase() === n.toLowerCase()) || {}).lead_email).filter(Boolean);
      setMail(m => m && m.item.id === it.id ? Object.assign({}, m, { to: Array.from(new Set(emails)).join(', '), looking: false }) : m);
    } catch (e) { setMail(m => m ? Object.assign({}, m, { looking: false }) : m); }
  }
  async function sendMail() {
    const m = mail; if (!m || m.busy) return;
    const list = m.to.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
    if (!list.length) { setMail(Object.assign({}, m, { err: 'Add the lead\u2019s email address (no address is saved for them in Admin \u2192 Operational Budgets).' })); return; }
    if (list.some(x => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x))) { setMail(Object.assign({}, m, { err: 'One of the email addresses is not valid.' })); return; }
    const esc = x => String(x || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const paras = '<div style="text-align:left;font-family:Helvetica,Arial,sans-serif;font-size:14px;line-height:1.7;color:#3a332a">' + m.text.split(/\n{2,}/).map(q => '<p style="margin:0 0 14px">' + esc(q.trim()).replace(/\n/g, '<br/>') + '</p>').join('') + '</div>';
    const html = window.__nshBrandedEmail ? window.__nshBrandedEmail({ headline: 'Following Up on a New Volunteer', subtext: paras }) : paras;
    setMail(Object.assign({}, m, { busy: true, err: '' }));
    try {
      const r = await fetch(MC_URL + '/functions/v1/send-email', { method: 'POST', headers: { apikey: MC_KEY, Authorization: 'Bearer ' + MC_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ to: list, bcc: [OWNER], subject: m.subject, body: m.text, html, sender: 'North Star House', replyTo: 'info@northstarhouse.org' }) });
      if (!r.ok) throw new Error('send failed');
      toggleItem(m.item);
      setMail(null);
    } catch (e) { setMail(Object.assign({}, m, { busy: false, err: 'The email could not be sent. Please try again.' })); }
  }
  const mailBtn = it => followUp(it) ? <button type="button" onClick={() => openMail(it)} title="Email the lead about this" style={{ color: '#7a5f38', background: '#fff', fontWeight: 600, border: '1px solid #c9b48c', cursor: 'pointer', fontFamily: FONT, fontSize: 12.5, borderRadius: 999, padding: '4px 12px', alignSelf: 'center', flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><polyline points="3 7 12 13 21 7" /></svg>Send email</button> : null;
  const toggle = it => {
    if (it.source === 'thanks' && !it.done && it.details && it.details.donation_id) markDonationThanked(it.details.donation_id);
    return toggleItem(it);
  };
  const toggleItem = it => run('toggle', { p_id: it.id }, prev => prev.map(x => x.id === it.id ? Object.assign({}, x, { done: !x.done, done_at: x.done ? null : new Date().toISOString() }) : x));
  const remove = it => run('remove', { p_id: it.id }, prev => prev.filter(x => x.id !== it.id));
  function add(e) {
    e.preventDefault();
    if (!text.trim()) return;
    run('add', { p_text: text.trim(), p_due: due || null });
    setText(''); setDue('');
  }
  function refresh() { setBusy(true); run('refresh').then(() => setBusy(false)); }

  const tag = (label, color, bg) => <span style={{ fontSize: 11.5, fontWeight: 600, color: color || GOLD, background: bg || '#f1ebdf', borderRadius: 999, padding: '2px 10px', marginRight: 6, whiteSpace: 'nowrap' }}>{label}</span>;
  const field = { border: '1px solid #e3dccd', borderRadius: 12, padding: '12px 16px', fontSize: 15, background: '#fff', color: TEXT, outline: 'none', fontFamily: FONT, boxSizing: 'border-box' };
  const circle = (on, onClick) => <button type="button" onClick={onClick} aria-label={on ? 'Mark not done' : 'Mark done'} style={{ width: 18, height: 18, borderRadius: 4, border: '1.5px solid ' + (on ? '#7d6039' : '#b9ad95'), background: on ? '#7d6039' : '#fff', color: '#fff', cursor: 'pointer', padding: 0, flexShrink: 0, marginTop: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{on && <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><polyline points="5 12.5 10 17.5 19 7"/></svg>}</button>;
  const xBtn = (it) => <button onClick={() => remove(it)} title={it.source ? 'Dismiss' : 'Delete'} aria-label={it.source ? 'Dismiss' : 'Delete'} style={{ background: 'none', border: 'none', color: '#c9bfae', cursor: 'pointer', fontSize: 20, lineHeight: 1, padding: '0 4px' }}>×</button>;

  function Goals({ d }) {
    return (
      <div style={{ marginTop: 8, padding: '10px 12px', background: CREAM, borderRadius: 8, fontSize: 12.5, lineHeight: 1.45, color: TEXT }}>
        {d.stale && <div style={{ color: '#c0392b', fontWeight: 600, marginBottom: 6 }}>{d.goals_quarter ? 'Last updated ' + d.goals_quarter : 'No goals on file yet'}. Check in before posting.</div>}
        {!d.stale && d.goals_quarter && <div style={{ color: MUTED, marginBottom: 6 }}>{d.goals_quarter} goals</div>}
        {d.primary_focus && <div style={{ marginBottom: 8 }}><span style={{ fontWeight: 600 }}>Focus: </span>{d.primary_focus}</div>}
        {(d.goals || []).filter(g => g && g.text).map((g, i) => (
          <div key={i} style={{ marginBottom: 6 }}>
            <div>{i + 1}. {g.text}{g.status && <span style={{ marginLeft: 6, fontWeight: 600, color: STATUS_COLOR[g.status] || MUTED }}>{g.status}</span>}</div>
            {g.summary && <div style={{ color: MUTED, marginTop: 2 }}>{g.summary}</div>}
          </div>
        ))}
        {(d.extra_goals || []).length > 0 && <div style={{ marginTop: 4 }}><div style={{ fontWeight: 600, marginBottom: 2 }}>Also working on</div>{d.extra_goals.map((x, i) => <div key={i} style={{ color: MUTED }}>• {x}</div>)}</div>}
        {d.successes && <div style={{ marginTop: 8 }}><div style={{ fontWeight: 600, marginBottom: 2 }}>Wins they reported</div><div style={{ color: MUTED, whiteSpace: 'pre-wrap' }}>{d.successes}</div></div>}
      </div>
    );
  }

  function Row({ it }) {
    const d = it.details || {};
    const noDue = it.source === 'form'; // form responses are just "to review": no due date shown
    const overdue = !noDue && it.due_date && it.due_date < today;
    const dueToday = !noDue && it.due_date === today;
    const expandable = it.source === 'quarterly';
    const tf = timeframe(it);
    const k = KIND[it.source] || ['#f1ebdf', GOLD];
    return (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, padding: '14px 14px', borderTop: '1px solid #f0ebe2', borderLeft: '4px solid ' + (overdue ? '#c0392b' : it.source ? k[1] : '#e3dccd'), background: '#fff' }}>
        {circle(false, () => toggle(it))}
        <SrcIcon source={it.source} />
        <div style={{ flex: 1, minWidth: 0, color: TEXT, wordBreak: 'break-word' }}>
          <div onClick={expandable ? () => setOpenId(openId === it.id ? null : it.id) : undefined} style={{ cursor: expandable ? 'pointer' : 'default', fontSize: 16, fontWeight: 600, lineHeight: 1.35, color: '#1f1b16' }}>
            {it.text}
            {expandable && <span style={{ color: GOLD, fontSize: 12.5, fontWeight: 500, marginLeft: 8 }}>{openId === it.id ? 'Hide goals' : 'See goals'}</span>}
          </div>
          {it.source === 'form' && sums[d.response_id] && (sums[d.response_id].facts.length > 0 || sums[d.response_id].contact.length > 0) && <div style={{ marginTop: 4 }}>
            {sums[d.response_id].facts.length > 0 && <div style={{ fontSize: 14, color: '#4a4236', lineHeight: 1.45 }}>{sums[d.response_id].facts.map(([l, v], i) => <span key={i}>{i > 0 && <span style={{ color: '#c9bfae' }}> · </span>}<span style={{ color: '#8a7e6b' }}>{l}: </span><span style={{ fontWeight: 600 }}>{v}</span></span>)}</div>}
            {sums[d.response_id].contact.length > 0 && <div style={{ fontSize: 13, color: '#8a7e6b', marginTop: 2 }}>{sums[d.response_id].contact.join(' · ')}</div>}
          </div>}
          {it.source === 'event' && d.event_title && <div style={{ fontSize: 13.5, color: '#6b6152', marginTop: 3 }}>{d.event_title} · {fmtShort(d.event_date)}</div>}
          <div style={{ fontSize: 12.5, marginTop: 8, display: 'flex', flexWrap: 'wrap', alignItems: 'center', rowGap: 6 }}>
            {it.catch_up && tag('Catch up', '#a06a2c', '#f9ecd8')}
            {expandable && d.stale && tag('Goals ' + (d.goals_quarter || 'missing'), '#c0392b', '#fbe9e6')}
            {tf && <span style={{ color: GOLD, fontWeight: 600, marginRight: 8 }}>{tf}</span>}
            {!noDue && it.due_date && (overdue
              ? <span style={{ color: '#b3261e', background: '#fbe9e6', borderRadius: 999, padding: '2px 10px', fontWeight: 700 }}>{'Overdue · ' + fmt(it.due_date)}</span>
              : <span style={{ color: dueToday ? '#8a6d3b' : '#7a7060', background: dueToday ? '#f5ebd9' : '#f3f0e9', borderRadius: 999, padding: '2px 10px', fontWeight: dueToday ? 700 : 500 }}>{dueToday ? 'Due today' : 'Due ' + fmt(it.due_date)}</span>)}
          </div>
          {expandable && openId === it.id && <Goals d={d} />}
        </div>

        {it.source === 'email' && <div style={{ fontSize: 13.5, display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'flex-end', alignSelf: 'center', flexShrink: 0 }}>
            <a href="#starred-emails" onClick={e => { e.preventDefault(); window.location.hash = 'starred-emails'; }} style={{ color: '#7a5f38', border: '1px solid #c9b48c', background: '#fff', fontWeight: 600, textDecoration: 'none', borderRadius: 999, padding: '4px 14px' }}>Reply in Portal</a>
            {d.gmail_link && <a href={d.gmail_link} target="_blank" rel="noreferrer" style={{ color: '#7a5f38', border: '1px solid #c9b48c', background: '#fff', fontWeight: 600, textDecoration: 'none', borderRadius: 999, padding: '4px 14px' }}>Open in Gmail</a>}
          </div>}
        {it.source === 'form' && <button onClick={() => setViewing(it)} style={{ color: '#7a5f38', background: '#fff', fontWeight: 600, border: '1px solid #c9b48c', cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, borderRadius: 999, padding: '5px 22px', alignSelf: 'center', flexShrink: 0 }}>View</button>}
        {mailBtn(it)}
        {xBtn(it)}
      </div>
    );
  }

  function DoneRow({ it }) {
    return (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, padding: '10px 14px', borderTop: '1px solid #f0ebe2' }}>
        {circle(true, () => toggle(it))}
        <div style={{ flex: 1, fontSize: 14.5, color: MUTED, wordBreak: 'break-word' }}>
          <span style={{ textDecoration: 'line-through' }}>{it.text}</span>
          <div style={{ fontSize: 12.5, marginTop: 2 }}>Finished {fmt(it.done_at)}{it.due_date ? ' · was due ' + fmt(it.due_date) : ''}</div>
        </div>
        {xBtn(it)}
      </div>
    );
  }

  const linkBtn = { background: 'none', border: 'none', color: GOLD, cursor: 'pointer', fontSize: 12, padding: 0, fontFamily: FONT };
  const chips = [['all', 'All'], ['thanks', 'Thank-yous'], ['weekly', 'Repeating'], ['email', 'Emails'], ['form', 'Forms'], ['mine', 'Mine']];
  const groupStyle = { Overdue: ['#b3261e', '#fbe9e6'], 'Emails to answer': ['#8a6d3b', '#f5ebd9'], 'Forms to review': ['#5b6e4f', '#e8efe2'], 'This week': ['#5b6e4f', '#e8efe2'] };
  const viewPanel = <>
      {mail && (
        <div onClick={() => { if (!mail.busy) setMail(null); }} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ width: 'min(560px, 100%)', maxHeight: '92vh', overflowY: 'auto', background: '#fff', borderRadius: 14, boxShadow: '0 12px 40px rgba(0,0,0,0.25)', padding: 22, fontFamily: FONT }}>
            <div style={{ fontFamily: "'Cardo', Georgia, serif", fontSize: 18, fontWeight: 700, color: '#2c2418', marginBottom: 14 }}>Follow-up email</div>
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 }}>To{mail.looking ? ' (looking up…)' : ''}</label>
            <input value={mail.to} onChange={e => setMail(Object.assign({}, mail, { to: e.target.value, err: '' }))} placeholder="lead@example.org" style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #e0d8cc', borderRadius: 8, fontSize: 13, fontFamily: 'inherit', marginBottom: 12 }} />
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 }}>Subject</label>
            <input value={mail.subject} onChange={e => setMail(Object.assign({}, mail, { subject: e.target.value }))} style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #e0d8cc', borderRadius: 8, fontSize: 13, fontFamily: 'inherit', marginBottom: 12 }} />
            <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 }}>Message</label>
            <textarea value={mail.text} onChange={e => setMail(Object.assign({}, mail, { text: e.target.value }))} rows={9} style={{ width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #e0d8cc', borderRadius: 8, fontSize: 13, fontFamily: 'inherit', lineHeight: 1.55, resize: 'vertical' }} />
            {mail.err && <div role="status" style={{ color: '#b3261e', fontSize: 12, marginTop: 8 }}>{mail.err}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button type="button" onClick={() => setMail(null)} disabled={mail.busy} style={{ background: '#f0ece6', color: '#666', border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: FONT }}>Cancel</button>
              <button type="button" onClick={sendMail} disabled={mail.busy} style={{ background: 'linear-gradient(180deg, #8a6d3b 0%, #6b5230 100%)', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 18px', fontSize: 13, fontWeight: 700, cursor: mail.busy ? 'default' : 'pointer', opacity: mail.busy ? 0.6 : 1, fontFamily: FONT }}>{mail.busy ? 'Sending…' : 'Send email'}</button>
            </div>
            <div style={{ fontSize: 11, color: '#999', marginTop: 10 }}>Sent from info@northstarhouse.org with the North Star House look. Replies go to info@. Sending marks this item done, and a copy goes to your inbox.</div>
          </div>
        </div>
      )}
      {viewing && (() => {
        const vd = viewing.details || {};
        return (
          <div onClick={closeView} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)', zIndex: 1000 }}>
            <div onClick={e => e.stopPropagation()} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(680px, 100vw)', background: '#faf8f4', boxShadow: '-8px 0 30px rgba(0,0,0,0.2)', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '18px 22px', borderBottom: '3px solid #c9aa71', background: '#fff' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#8a6d3b', textTransform: 'uppercase', letterSpacing: 1 }}>Form response</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: '#2c2418', fontFamily: "'Cardo', Georgia, serif", overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{vd.form_title || 'Form response'}</div>
                </div>
                <button onClick={closeView} aria-label="Close" style={{ background: 'none', border: 'none', fontSize: 28, cursor: 'pointer', color: '#999', lineHeight: 1, padding: '0 4px' }}>×</button>
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
                {rec === null && <div style={{ color: MUTED, fontSize: 14 }}>Loading…</div>}
                {rec && !rec.form && <div style={{ color: MUTED, fontSize: 14 }}>Could not load this response.</div>}
                {rec && rec.form && (window.__nshFormResponse ? window.__nshFormResponse(rec.form, vd.response_id) : <div style={{ color: MUTED, fontSize: 14 }}>Open the Forms page to see this response.</div>)}
              </div>
            </div>
          </div>
        );
      })()}
  </>;
  {
    const money = n => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const sentence = t => { const x = String(t || '').toLowerCase(); return x.charAt(0).toUpperCase() + x.slice(1); };
    // One flat list: starred emails and forms first, then dated items soonest first, then undated ones; thread tasks mixed in by the same rules.
    const flat = [].concat(
      groups.reduce((acc, g) => acc.concat(g[1]), []).map(it => ({ k: 'm', it, due: it.due_date || '', pri: it.source === 'email' || it.source === 'form' ? 0 : it.due_date ? 1 : 2 })),
      tasksOpen.map(t => ({ k: 't', t, due: t.due || '', pri: t.due ? 1 : 2 }))
    ).sort((x, y) => x.pri - y.pri || (x.due || '9999').localeCompare(y.due || '9999'));
    const flatT = flat.slice(0, full ? 1e9 : LIMIT);
    const hiddenCount = flat.length - flatT.length;
    const card = { background: '#fff', border: '1px solid #e6dfd3', borderRadius: 14, overflow: 'hidden', boxShadow: '0 1px 3px rgba(60,45,20,0.04)' };
    const primary = { background: GOLD, color: '#fff', border: 'none', borderRadius: 10, padding: '7px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: FONT, textDecoration: 'none', whiteSpace: 'nowrap' };
    const outline = { background: '#fff', color: '#7a5f38', border: '1px solid #e0d8cc', borderRadius: 10, padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: FONT, textDecoration: 'none', whiteSpace: 'nowrap' };
    const headSerif = "'Cardo', Georgia, serif";
    const nrow = (it, i) => {
      const d = it.details || {};
      const od = it.due_date && it.due_date < today && it.source !== 'form';
      let title = it.text, sub = SOURCES[it.source] || '';
      if (it.source === 'thanks') { title = d.donor || it.text; sub = [d.amount != null ? money(d.amount) : '', String(d.gift_type || 'donation').toLowerCase()].filter(Boolean).join(' ') + (d.gift_date ? ' · received ' + fmtShort(d.gift_date) : ''); }
      else if (it.source === 'email') { title = 'Reply to ' + (d.from || 'sender'); sub = 'Email' + (d.subject ? ' · ' + sentence(d.subject) : ''); }
      else if (it.source === 'form') { const sm = sums[d.response_id]; sub = sm && sm.facts.length ? sm.facts.map(([l, v]) => l + ': ' + v).join(' · ') : 'Form response'; }
      else if (it.source === 'event') { sub = (d.event_title ? d.event_title + (d.event_date ? ' · ' + fmtShort(d.event_date) : '') : 'Event'); const tf = timeframe(it); if (tf) sub += ' · ' + tf; }
      else if (!it.source) sub = 'Added by you';
      if (it.due_date && !od && it.source !== 'form' && it.source !== 'thanks') sub += (sub ? ' · ' : '') + (it.due_date === today ? 'Due today' : 'Due ' + fmtShort(it.due_date));
      const expandable = it.source === 'quarterly';
      return (
        <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 16px', borderTop: i ? '1px solid #f0ebe2' : 'none' }}>
          {circle(false, () => toggle(it))}
          <SrcIcon source={it.source} />
          <div style={{ flex: 1, minWidth: 0, wordBreak: 'break-word' }}>
            <div onClick={expandable ? () => setOpenId(openId === it.id ? null : it.id) : undefined} style={{ fontSize: 13, fontWeight: 600, color: '#1f1b16', cursor: expandable ? 'pointer' : 'default', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span>{title}</span>
              {od && <span style={{ fontSize: 10, fontWeight: 600, color: '#b3261e', background: '#fbe9e6', borderRadius: 999, padding: '2px 9px' }}>{'Overdue since ' + fmtShort(it.due_date)}</span>}
              {it.catch_up && <span style={{ fontSize: 10, fontWeight: 600, color: '#a06a2c', background: '#f9ecd8', borderRadius: 999, padding: '2px 9px' }}>Catch up</span>}
              {expandable && <span style={{ color: GOLD, fontSize: 11, fontWeight: 500 }}>{openId === it.id ? 'Hide goals' : 'See goals'}</span>}
            </div>
            {sub && <div style={{ fontSize: 11, color: '#8a7e6b', marginTop: 2 }}>{sub}</div>}
            {expandable && openId === it.id && <Goals d={d} />}
          </div>
          {it.source === 'email' && <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <a href="#starred-emails" onClick={e => { e.preventDefault(); window.location.hash = 'starred-emails'; }} style={outline}>Reply in Portal</a>
            {d.gmail_link && <a href={d.gmail_link} target="_blank" rel="noreferrer" title="Open in Gmail" aria-label="Open in Gmail" style={Object.assign({}, outline, { padding: '5px 9px', display: 'inline-flex', alignItems: 'center' })}><GmailIcon /></a>}
          </div>}
          {it.source === 'form' && <button type="button" onClick={() => setViewing(it)} style={outline}>View</button>}
          {it.source === 'thanks' && d.donation_id && <button type="button" onClick={() => openDonation(d)} style={outline}>Open donation</button>}
          {mailBtn(it)}
          {xBtn(it)}
        </div>
      );
    };
    const renderList = (list, key) => {
      const th = list.filter(i => i.source === 'thanks'), rest = list.filter(i => i.source !== 'thanks');
      const shownTh = moreOpen[key] ? th : th.slice(0, 2);
      const thDue = th.some(i => i.due_date && i.due_date < today) ? 'Overdue' : th.some(i => i.due_date === today) ? 'Due today' : '';
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {rest.length > 0 && <div style={card}>{rest.map((it, i) => nrow(it, i))}</div>}
          {th.length > 0 && <div style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 16px', background: '#f7f1e6', borderBottom: '1px solid #eee3cf' }}>
              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 0.9, color: '#6b5a3a', textTransform: 'uppercase' }}>Thank-you notes · catching up</span>
              {thDue && <span style={{ fontSize: 11, fontWeight: 600, color: '#6b5a3a' }}>{thDue}</span>}
            </div>
            {shownTh.map((it, i) => nrow(it, i))}
            {th.length > 2 && <button type="button" onClick={() => setMoreOpen(o => Object.assign({}, o, { [key]: !o[key] }))} style={{ display: 'block', width: '100%', background: '#fff', border: 'none', borderTop: '1px solid #f0ebe2', padding: '10px', fontSize: 12, fontWeight: 600, color: '#6b5a3a', cursor: 'pointer', fontFamily: FONT }}>{moreOpen[key] ? 'Show fewer' : 'Show ' + (th.length - 2) + ' more'} <span style={{ fontSize: 10 }}>{moreOpen[key] ? '▲' : '▼'}</span></button>}
          </div>}
        </div>
      );
    };
    const heading = (label, count, right, dot) => (
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', margin: '22px 0 10px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          {dot && <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#b3261e', display: 'inline-block', alignSelf: 'center' }} />}
          <span style={{ fontFamily: headSerif, fontSize: 15, fontWeight: 700, color: '#2a2420' }}>{label}</span>
          {count != null && <span style={{ fontSize: 11, color: '#8a7e6b' }}>{count}</span>}
        </div>
        {right && <span style={{ fontSize: 11, color: '#8a7e6b' }}>{right}</span>}
      </div>
    );
    const inner = (
      <div style={{ fontFamily: FONT, color: TEXT }}>
        {full && <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 14 }}>
          <svg width="24" height="24" viewBox="0 0 40 40" fill="none" stroke="#8a6d3b" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M20 3 L22 18 L37 20 L22 22 L20 37 L18 22 L3 20 L18 18 Z" fill="#8a6d3b" strokeWidth="1.3" /><path d="M9 9 L16.5 16.5 M31 9 L23.5 16.5 M9 31 L16.5 23.5 M31 31 L23.5 23.5" strokeWidth="1" /></svg>
          <span style={{ fontFamily: headSerif, fontSize: 15, fontWeight: 700, color: '#2a2420', whiteSpace: 'nowrap' }}>My Checklist</span>
          <span style={{ flex: 1, height: 1, background: '#a8864f', minWidth: 20 }} />
          <span style={{ fontFamily: headSerif, fontStyle: 'italic', fontSize: 11, color: '#3a332a', whiteSpace: 'nowrap' }}>{todoNow} remaining</span>
        </div>}
        <form onSubmit={add} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, background: '#fff', border: '1px solid #b8935a', borderRadius: 12, padding: '3px 6px 3px 14px', marginBottom: 14, boxShadow: '0 1px 4px rgba(60,45,20,0.06)', flexWrap: 'wrap' }}>
          <input value={text} onChange={e => setText(e.target.value)} placeholder="What needs to be done?" style={{ flex: '1 1 200px', minWidth: 0, border: 'none', outline: 'none', fontSize: 13, fontFamily: headSerif, fontStyle: 'normal', color: TEXT, background: 'transparent', padding: '7px 0' }} />
          <span style={{ width: 1, alignSelf: 'stretch', background: '#e6dfd3' }} />
          <span style={{ position: 'relative', display: 'inline-flex' }}>
            <button type="button" onClick={() => { const el = dueRef.current; if (el && el.showPicker) { try { el.showPicker(); } catch (e) { el.focus(); } } else if (el) el.focus(); }} title="Due date (optional)" style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 3px', fontFamily: headSerif, fontSize: 12, color: '#3a332a', whiteSpace: 'nowrap' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6b5230" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2" /><line x1="3" y1="10" x2="21" y2="10" /><line x1="8" y1="3" x2="8" y2="7" /><line x1="16" y1="3" x2="16" y2="7" /></svg>
              <span style={{ color: due ? TEXT : '#6b6152' }}>{due ? fmtShort(due) : 'Due date'}</span>
            </button>
            <input ref={dueRef} type="date" value={due} onChange={e => setDue(e.target.value)} tabIndex={-1} aria-hidden="true" style={{ position: 'absolute', left: 0, bottom: 0, width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />
          </span>
          <button type="button" onClick={() => { setRepsOpen(o => !o); setFilter('weekly'); }} title="Set up a task that comes back on chosen days every week" style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 3px', fontFamily: headSerif, fontSize: 12, color: '#3a332a', whiteSpace: 'nowrap' }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#6b5230" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><polyline points="17 2 21 6 17 10" /><path d="M3 11V9a3 3 0 0 1 3-3h15" /><polyline points="7 22 3 18 7 14" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></svg>
            <span>Repeat <span style={{ fontSize: 10 }}>▼</span></span>
          </button>
          <button type="submit" style={{ background: 'linear-gradient(180deg, #8a6d3b 0%, #6b5230 100%)', color: '#fff', border: 'none', borderRadius: 9, padding: '6px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: FONT, whiteSpace: 'nowrap', boxShadow: '0 1px 4px rgba(107,82,48,0.3)' }}>+ Add Task</button>
        </form>
        {<div style={{ margin: '12px 0 0' }}>
          {repsOpen && <div style={{ marginTop: 10, border: '1px solid #ece6da', borderRadius: 14, padding: '14px 16px', background: '#fff' }}>
            {reps === null && <div style={{ fontSize: 12, color: MUTED }}>Loading…</div>}
            {reps && reps.length === 0 && <div style={{ fontSize: 12, color: MUTED, fontStyle: 'italic', marginBottom: 10 }}>No repeating items yet.</div>}
            {(reps || []).map(r => (
              <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid #f1ebdf' }}>
                <span style={{ flex: 1, fontSize: 12, color: TEXT }}>{r.text}</span>
                <span style={{ fontSize: 11, fontWeight: 600, color: '#4a6b6b', background: '#e3eeee', borderRadius: 999, padding: '2px 10px', whiteSpace: 'nowrap' }}>{dayList(r.weekdays)}</span>
                <button type="button" onClick={() => repAct('remove', { p_id: r.id })} title="Stop repeating" aria-label="Stop repeating" style={{ background: 'none', border: 'none', color: '#c9bfae', cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: '0 4px' }}>×</button>
              </div>
            ))}
            <form onSubmit={addRepeat} style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <input value={repText} onChange={e => setRepText(e.target.value)} placeholder="Repeating item, e.g. Post this week's tour times…" style={Object.assign({}, field, { flex: '1 1 260px', width: '100%', fontSize: 12, padding: '9px 12px' })} />
              <div style={{ display: 'inline-flex', gap: 4 }}>
                {DAYS.map(([n, l]) => { const on = repDays.includes(n); return <button key={n} type="button" onClick={() => setRepDays(on ? repDays.filter(x => x !== n) : repDays.concat(n))} style={{ fontSize: 11, fontWeight: 600, padding: '5px 9px', borderRadius: 8, cursor: 'pointer', fontFamily: FONT, border: '1px solid ' + (on ? GOLD : '#e0d8cc'), background: on ? GOLD : '#fff', color: on ? '#fff' : '#7a5f38' }}>{l}</button>; })}
              </div>
              <button type="submit" disabled={!repText.trim() || !repDays.length} style={Object.assign({}, primary, { opacity: !repText.trim() || !repDays.length ? 0.5 : 1 })}>Add repeating</button>
            </form>
            <div style={{ fontSize: 11, color: MUTED, marginTop: 8 }}>A fresh copy shows up on your list each of those mornings. If one isn't ticked off by the next day it drops off, so the list never piles up.</div>
          </div>}
        </div>}
        {err && <div style={{ color: '#c0392b', fontSize: 12, marginTop: 10 }}>{err}</div>}
        {items === null && <div style={{ fontSize: 12, color: MUTED, marginTop: 14 }}>Loading…</div>}
        {items !== null && flat.length === 0 && <div style={{ fontSize: 12, color: MUTED, fontStyle: 'italic', marginTop: 14 }}>Nothing on your list. Nice.</div>}
        {flatT.length > 0 && <div style={Object.assign({}, card, { marginTop: 14 })}>{flatT.map((x, i) => x.k === 'm' ? nrow(x.it, i) : <div key={x.t.key} style={{ padding: '0 16px', borderTop: i ? '1px solid #f0ebe2' : 'none' }}><TaskRow t={x.t} first onToggle={() => toggleTask(x.t)} /></div>)}</div>}
        {(done.length + tasksDone.length > 0) && <div style={{ marginTop: 22 }}>
          <button type="button" onClick={() => setShowDone(x => !x)} style={linkBtn}>{showDone ? '▼' : '▶'} Completed ({done.length + tasksDone.length})</button>
          {showDone && <div style={Object.assign({}, card, { marginTop: 8 })}>{done.slice(0, 100).map(it => <DoneRow key={it.id} it={it} />)}{tasksDone.map(t => <div key={t.key} style={{ padding: '0 16px', borderTop: '1px solid #f0ebe2' }}><TaskRow t={t} first onToggle={() => toggleTask(t)} /></div>)}</div>}
        </div>}
        {!full && <div style={{ marginTop: 14, fontSize: 12 }}><a href="#my-checklist" onClick={e => { e.preventDefault(); window.location.hash = 'my-checklist'; }} style={{ color: GOLD, fontWeight: 600, textDecoration: 'none' }}>See the whole checklist</a>{hiddenCount > 0 && <span style={{ color: MUTED }}> · {hiddenCount} more</span>}</div>}
        {ReactDOM.createPortal(viewPanel, document.body)}
      </div>
    );
    if (full) return inner;
    return (
      <div style={{ background: '#fff', border: '1px solid #e6dfd3', borderRadius: 14, boxShadow: '0 1px 3px rgba(60,45,20,0.04)', padding: expanded ? '14px 16px 16px' : '12px 16px', marginBottom: 16, fontFamily: FONT, color: TEXT, boxSizing: 'border-box' }}>
        <div onClick={() => setExpanded(x => !x)} style={{ display: 'flex', alignItems: 'center', gap: 16, cursor: 'pointer', userSelect: 'none', marginBottom: expanded ? 14 : 0 }}>
          <svg width="24" height="24" viewBox="0 0 40 40" fill="none" stroke="#8a6d3b" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M20 3 L22 18 L37 20 L22 22 L20 37 L18 22 L3 20 L18 18 Z" fill="#8a6d3b" strokeWidth="1.3" /><path d="M9 9 L16.5 16.5 M31 9 L23.5 16.5 M9 31 L16.5 23.5 M31 31 L23.5 23.5" strokeWidth="1" /></svg>
          <span style={{ fontFamily: headSerif, fontSize: 15, fontWeight: 700, color: '#2a2420', whiteSpace: 'nowrap' }}>My Checklist</span>
          <span style={{ flex: 1, height: 1, background: '#a8864f', minWidth: 20 }} />
          <span style={{ fontFamily: headSerif, fontStyle: 'italic', fontSize: 11, color: '#3a332a', whiteSpace: 'nowrap' }}>{todoNow} remaining</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b5230" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>{expanded ? <polyline points="6 15 12 9 18 15" /> : <polyline points="6 9 12 15 18 9" />}</svg>
        </div>
        {expanded && inner}
      </div>
    );
  }
  return (
    <div style={{ background: '#fff', border: '0.5px solid #e6dfd3', borderRadius: 16, boxShadow: '0 1px 4px rgba(60,45,20,0.05)', padding: full ? '22px 24px' : '16px 18px', marginBottom: 16, fontFamily: FONT, color: TEXT, minHeight: expanded && !full ? 400 : 0, boxSizing: 'border-box' }}>
      <div style={{ marginBottom: expanded ? 14 : 0, display: full ? 'none' : 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, cursor: full ? 'default' : 'pointer', userSelect: 'none' }} onClick={() => { if (!full) setExpanded(x => !x); }}>
        <span style={{ fontSize: full ? 15 : 12, fontWeight: 600, color: GOLD, textTransform: full ? 'none' : 'uppercase', letterSpacing: full ? 0 : 0.8 }}>{!full && <span style={{ display: 'inline-block', width: 14, fontSize: 10 }}>{expanded ? '▼' : '▶'}</span>}{full ? null : 'My Checklist'}</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 500 }}>
          {!full && items && <span style={{ color: MUTED, fontSize: 12 }}>{todoNow} to do</span>}
          {expanded && <button onClick={e => { e.stopPropagation(); refresh(); }} disabled={busy} style={{ background: '#fff', border: '1px solid #e3dccd', borderRadius: 999, padding: '6px 16px', fontSize: 13, color: '#7a5f38', fontWeight: 600, cursor: 'pointer', fontFamily: FONT }}>{busy ? 'Refreshing…' : 'Refresh'}</button>}
        </span>
      </div>
      {expanded && <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
      <div style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap', padding: 4, background: '#f1ebdf', borderRadius: 999 }}>
        {chips.map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} style={{ fontSize: 13, fontWeight: 600, padding: '6px 16px', borderRadius: 999, cursor: 'pointer', fontFamily: FONT, border: 'none', background: filter === k ? 'linear-gradient(180deg, #9a7b4e 0%, #7d6039 100%)' : 'transparent', color: filter === k ? '#fff' : '#7a5f38', boxShadow: filter === k ? '0 1px 4px rgba(125,96,57,0.3)' : 'none' }}>{l}</button>
        ))}
      </div>
      {full && <button onClick={refresh} disabled={busy} style={{ background: '#fff', border: '1px solid #e3dccd', borderRadius: 999, padding: '7px 18px', fontSize: 13, color: '#7a5f38', fontWeight: 600, cursor: 'pointer', fontFamily: FONT }}>{busy ? 'Refreshing…' : 'Refresh'}</button>}
      </div>
      <form onSubmit={add} style={{ display: 'flex', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Add something to do…" style={Object.assign({}, field, { flex: '1 1 220px', width: '100%' })} />
        <input type="date" value={due} onChange={e => setDue(e.target.value)} title="Due date (optional)" style={Object.assign({}, field, { flex: '0 0 auto', width: 'auto' })} />
        <button type="submit" style={{ background: 'linear-gradient(180deg, #9a7b4e 0%, #7d6039 100%)', color: '#fff', border: 'none', borderRadius: 12, padding: '0 26px', fontSize: 15, fontWeight: 700, cursor: 'pointer', flexShrink: 0, fontFamily: FONT, boxShadow: '0 2px 6px rgba(125,96,57,0.25)' }}>Add</button>
      </form>
      {full && <div style={{ marginBottom: 18 }}>
        {repsOpen && <div style={{ marginTop: 10, border: '1px solid #ece6da', borderRadius: 14, padding: '14px 16px', background: '#fffdf9' }}>
          {reps === null && <div style={{ fontSize: 13, color: MUTED }}>Loading…</div>}
          {reps && reps.length === 0 && <div style={{ fontSize: 13, color: MUTED, fontStyle: 'italic', marginBottom: 10 }}>No repeating items yet.</div>}
          {(reps || []).map(r => (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', borderBottom: '1px solid #f1ebdf' }}>
              <span style={{ flex: 1, fontSize: 14, color: TEXT }}>{r.text}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#4a6b6b', background: '#e3eeee', borderRadius: 999, padding: '2px 10px', whiteSpace: 'nowrap' }}>{dayList(r.weekdays)}</span>
              <button type="button" onClick={() => repAct('remove', { p_id: r.id })} title="Stop repeating" aria-label="Stop repeating" style={{ background: 'none', border: 'none', color: '#c9bfae', cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: '0 4px' }}>×</button>
            </div>
          ))}
          <form onSubmit={addRepeat} style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <input value={repText} onChange={e => setRepText(e.target.value)} placeholder="Repeating item, e.g. Post this week's tour times…" style={Object.assign({}, field, { flex: '1 1 260px', width: '100%' })} />
            <div style={{ display: 'inline-flex', gap: 4 }}>
              {DAYS.map(([n, l]) => { const on = repDays.includes(n); return <button key={n} type="button" onClick={() => setRepDays(on ? repDays.filter(x => x !== n) : repDays.concat(n))} style={{ fontSize: 12.5, fontWeight: 600, padding: '7px 10px', borderRadius: 10, cursor: 'pointer', fontFamily: FONT, border: '1px solid ' + (on ? '#7d6039' : '#e3dccd'), background: on ? '#7d6039' : '#fff', color: on ? '#fff' : '#7a5f38' }}>{l}</button>; })}
            </div>
            <button type="submit" disabled={!repText.trim() || !repDays.length} style={{ background: 'linear-gradient(180deg, #9a7b4e 0%, #7d6039 100%)', color: '#fff', border: 'none', borderRadius: 12, padding: '10px 22px', fontSize: 14, fontWeight: 700, cursor: 'pointer', fontFamily: FONT, opacity: !repText.trim() || !repDays.length ? 0.5 : 1 }}>Add repeat</button>
          </form>
          <div style={{ fontSize: 12, color: MUTED, marginTop: 8 }}>A fresh copy shows up on your list each of those mornings. If one isn't ticked off by the next day it drops off, so the list never piles up.</div>
        </div>}
      </div>}
      {err && <div style={{ color: '#c0392b', fontSize: 13, marginBottom: 8 }}>{err}</div>}
      {items === null && <div style={{ fontSize: 14, color: MUTED }}>Loading…</div>}
      {items !== null && totalNow === 0 && <div style={{ fontSize: 14, color: MUTED, fontStyle: 'italic' }}>Nothing on your list. Nice.</div>}
      {visibleGroups.filter(([, list, take]) => take.length).map(([label, list, take]) => {
        const gs = groupStyle[label] || ['#6b6152', '#f3f0e9'];
        return (
        <div key={label} style={{ marginBottom: 18, border: '1px solid #ece6da', borderRadius: 14, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', background: gs[1] }}>
            <span style={{ fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, color: gs[0] }}>{label}</span>
            <span style={{ fontSize: 12, fontWeight: 700, color: gs[0], background: 'rgba(255,255,255,0.7)', borderRadius: 999, padding: '1px 9px' }}>{list.length}</span>
          </div>
          {take.map((it, i) => <div key={it.id} style={i === 0 ? { marginTop: -1 } : null}><Row it={it} /></div>)}
        </div>
        );
      })}
      {!full && <div style={{ marginTop: 6, fontSize: 13 }}><a href="#my-checklist" onClick={e => { e.preventDefault(); window.location.hash = 'my-checklist'; }} style={{ color: GOLD, fontWeight: 600, textDecoration: 'none' }}>See the whole checklist in the Portal</a></div>}
      {!full && totalNow > LIMIT && <div style={{ marginTop: 6, fontSize: 12, color: MUTED }}>{totalNow - LIMIT} more due now · <a href="https://volunteerhub.northstarhouse.org/" target="_blank" rel="noreferrer" style={{ color: GOLD, fontWeight: 600, textDecoration: 'none' }}>Open the full list in the Volunteer Hub</a></div>}
      {full && done.length > 0 && <div style={{ marginTop: 14 }}>
        <button onClick={() => setShowDone(x => !x)} style={linkBtn}>{showDone ? 'Hide' : 'Show'} finished ({done.length})</button>
        {showDone && done.slice(0, 100).map(it => <DoneRow key={it.id} it={it} />)}
      </div>}
      </>}
      {ReactDOM.createPortal(viewPanel, document.body)}
    </div>
  );
}
