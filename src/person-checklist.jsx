// Everyone's own checklist on the Overview: things they type, action items assigned to them, @mentions of them, replies to their comments,
// and every open Board / Dev discussion for the people it belongs to. Backed by the database function portal_my_tasks (it works out who is
// signed in from the session, so nobody sees anyone else's list). Ticking an item off only hides it for that person; an action item also
// shows as done on the thread it came from.
const URL_ = 'https://uvzwhhwzelaelfhfkvdb.supabase.co';
const KEY_ = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const GOLD = '#886c44', MUTED = '#8a7e6b', TEXT = '#2a2a2a', LINE = '#efe9dd', FONT = "'Calibri', 'Segoe UI', sans-serif";

export function callTasks(action, args) {
  return fetch(URL_ + '/rest/v1/rpc/portal_my_tasks', {
    method: 'POST',
    headers: { apikey: KEY_, Authorization: 'Bearer ' + KEY_, 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ p_action: action }, args || {})),
  }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error((d && d.message) || 'Request failed'); return Array.isArray(d) ? d : []; });
}

const plain = h => { const d = document.createElement('div'); d.innerHTML = String(h || '').replace(/<br\s*\/?>|<\/(div|p|li)>/gi, ' '); return (d.textContent || '').replace(/\s+/g, ' ').trim(); };
const clip = (t, n) => t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t;
const fmtShort = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
const SRC = { idea: 'Ideas & Initiatives', board: 'Board Communication', dev: 'Dev Communication', venuecomm: 'Venue Communication', eventscomm: 'Events Communication' };

// What a task row shows: a one-line title and a small line under it.
export function taskView(t) {
  const where = t.title || '';
  if (t.kind === 'action') return { title: clip(plain(t.text), 140), sub: ['Action item', t.who ? 'from ' + t.who : '', where].filter(Boolean).join(' · ') };
  if (t.kind === 'mention') return { title: (t.who || 'Someone') + ' mentioned you', sub: [where, clip(plain(t.text), 110)].filter(Boolean).join(' · ') };
  if (t.kind === 'reply') return { title: (t.who || 'Someone') + ' replied to you', sub: [where, clip(plain(t.text), 110)].filter(Boolean).join(' · ') };
  if (t.kind === 'form') return { title: where, sub: 'Pre-booking form submitted' };
  if (t.kind === 'board') return { title: where, sub: 'Open Board discussion · stays until it is closed' };
  if (t.kind === 'dev') return { title: where, sub: 'Open Dev discussion · stays until it is closed' };
  if (t.kind === 'venuecomm') return { title: where, sub: 'Open Venue discussion · stays until it is closed' };
  if (t.kind === 'eventscomm') return { title: where, sub: 'Open Events discussion · stays until it is closed' };
  return { title: plain(t.text), sub: '' };
}

// Opens the page the task came from, and asks that page to open the thread.
export function openTask(t) {
  if (!t.source) return;
  if (t.source === 'venue') { try { window.__nshOpenClient = String(t.source_key); sessionStorage.setItem('nsh-venue-tab', 'clients'); } catch (e) {} window.location.hash = 'venue'; return; }
  try { if (t.source === 'idea') sessionStorage.setItem('nsh-open-idea', String(t.source_key)); else sessionStorage.setItem('nsh-open-thread', JSON.stringify({ source: t.source, key: t.source_key })); } catch (e) {}
  window.location.hash = t.source === 'idea' ? 'ideas' : t.source === 'board' ? 'board' : t.source === 'venuecomm' ? 'venue-comm' : t.source === 'eventscomm' ? 'events-comm' : 'dev-comm';
}

function Box({ on, onClick }) {
  return <button type="button" onClick={onClick} aria-label={on ? 'Mark not done' : 'Mark done'} style={{ width: 16, height: 16, flexShrink: 0, marginTop: 1, borderRadius: 4, border: '1.5px solid ' + (on ? '#7d6039' : '#b9ad95'), background: on ? '#7d6039' : '#fff', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    {on && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>}
  </button>;
}

// Small line icon at the left of each item, by kind.
function KindIcon({ kind }) {
  let g;
  if (kind === 'mention') g = <><circle cx="12" cy="12" r="4" /><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8" /></>;
  else if (kind === 'reply') g = <><polyline points="9 14 4 9 9 4" /><path d="M20 20v-7a4 4 0 0 0-4-4H4" /></>;
  else if (kind === 'form') g = <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><polyline points="14 3 14 8 19 8" /><line x1="9" y1="13" x2="15" y2="13" /><line x1="9" y1="17" x2="15" y2="17" /></>;
  else if (kind === 'board' || kind === 'dev' || kind === 'venuecomm' || kind === 'eventscomm') g = <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />;
  else g = <><polyline points="4 7 6 9 9 5" /><line x1="12" y1="7" x2="20" y2="7" /><polyline points="4 17 6 19 9 15" /><line x1="12" y1="17" x2="20" y2="17" /></>;
  return <span aria-hidden="true" style={{ display: 'inline-flex', width: 20, flexShrink: 0, justifyContent: 'center', alignSelf: 'center', color: '#8a7e6b' }}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{g}</svg></span>;
}

// One row, used by this card and by the owner's checklist.
export function TaskRow({ t, first, onToggle, onRemove }) {
  const v = taskView(t), today = new Date().toLocaleDateString('en-CA');
  const od = t.due && !t.done && t.due < today;
  const link = !!t.source;
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '10px 2px', borderTop: first ? 'none' : '1px solid ' + LINE }}>
      <Box on={t.done} onClick={onToggle} />
      <KindIcon kind={t.kind} />
      <div style={{ flex: 1, minWidth: 0, wordBreak: 'break-word' }}>
        <div onClick={link ? () => openTask(t) : undefined} style={{ fontSize: 13, fontWeight: 600, color: t.done ? MUTED : '#1f1b16', textDecoration: t.done ? 'line-through' : 'none', cursor: link ? 'pointer' : 'default', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <span>{v.title}</span>
          {od && <span style={{ fontSize: 10, fontWeight: 600, color: '#b3261e', background: '#fbe9e6', borderRadius: 999, padding: '2px 9px' }}>{'Overdue since ' + fmtShort(t.due)}</span>}
        </div>
        {(v.sub || (t.due && !od)) && <div style={{ fontSize: 11, color: MUTED, marginTop: 2 }}>{[v.sub, t.due && !od ? (t.due === today ? 'Due today' : 'Due ' + fmtShort(t.due)) : ''].filter(Boolean).join(' · ')}</div>}
      </div>
      {link && !t.done && <button type="button" onClick={() => openTask(t)} style={{ background: '#fff', color: '#7a5f38', border: '1px solid #e0d8cc', borderRadius: 10, padding: '4px 12px', fontSize: 11, fontWeight: 600, cursor: 'pointer', fontFamily: FONT, whiteSpace: 'nowrap', alignSelf: 'center' }}>Open</button>}
      {onRemove && <button type="button" onClick={onRemove} title="Delete" aria-label="Delete" style={{ background: 'none', border: 'none', color: '#c9bfae', cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: '0 2px', alignSelf: 'center' }}>×</button>}
    </div>
  );
}

// Everyone else's checklist card (the owner's richer card merges these same tasks into its own list).
export function PersonChecklistCard({ title }) {
  const [items, setItems] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [text, setText] = React.useState('');
  const [due, setDue] = React.useState('');
  const [open, setOpen] = React.useState(true);
  const [showDone, setShowDone] = React.useState(false);
  const run = React.useCallback((action, args, optimistic) => {
    setErr('');
    if (optimistic) setItems(prev => optimistic(prev || []));
    return callTasks(action, args).then(setItems).catch(() => { setErr('Could not update your checklist.'); callTasks('list').then(setItems).catch(() => setItems(prev => prev || [])); });
  }, []);
  React.useEffect(() => { run('list'); }, [run]);
  React.useEffect(() => { const on = () => { if (document.visibilityState === 'visible') callTasks('list').then(setItems).catch(() => {}); }; document.addEventListener('visibilitychange', on); window.addEventListener('focus', on); return () => { document.removeEventListener('visibilitychange', on); window.removeEventListener('focus', on); }; }, []);
  const all = items || [];
  const todo = all.filter(i => !i.done), done = all.filter(i => i.done);
  const rank = i => (i.due ? 0 : i.kind === 'action' ? 1 : i.kind === 'mention' || i.kind === 'reply' ? 2 : 3);
  const sorted = todo.slice().sort((a, b) => (a.due && b.due ? a.due.localeCompare(b.due) : rank(a) - rank(b)));
  const toggle = t => run('toggle', { p_key: t.key }, prev => prev.map(x => x.key === t.key ? Object.assign({}, x, { done: !x.done }) : x));
  const remove = t => run('remove', { p_key: t.key }, prev => prev.filter(x => x.key !== t.key));
  const add = e => { e.preventDefault(); if (!text.trim()) return; run('add', { p_text: text.trim(), p_due: due || null }); setText(''); setDue(''); };
  const field = { border: '1px solid #e3dccd', borderRadius: 10, padding: '8px 12px', fontSize: 12, background: '#fff', color: TEXT, outline: 'none', fontFamily: FONT, boxSizing: 'border-box' };
  if (items === null && !err) return null;
  return (
    <div style={{ background: '#fff', border: '1px solid #e6dfd3', borderRadius: 14, boxShadow: '0 1px 3px rgba(60,45,20,0.04)', padding: open ? '14px 16px 8px' : '12px 16px', marginBottom: 16, fontFamily: FONT, color: TEXT, boxSizing: 'border-box' }}>
      <div onClick={() => setOpen(x => !x)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none', marginBottom: open ? 10 : 0 }}>
        <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.9, color: GOLD, textTransform: 'uppercase' }}><span style={{ display: 'inline-block', width: 14, fontSize: 9 }}>{open ? '▼' : '▶'}</span>{title || 'My Checklist'}</span>
        <span style={{ fontSize: 11, color: MUTED }}>{todo.length} to do</span>
      </div>
      {open && <>
        <form onSubmit={add} style={{ display: 'flex', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
          <input value={text} onChange={e => setText(e.target.value)} placeholder="+ Add something to do…" style={Object.assign({}, field, { flex: '1 1 200px', width: '100%' })} />
          <input type="date" value={due} onChange={e => setDue(e.target.value)} title="Due date (optional)" style={Object.assign({}, field, { flex: '0 0 auto', width: 'auto', color: '#6b6152' })} />
          <button type="submit" style={{ background: '#f3efe6', color: '#7a6f5d', border: 'none', borderRadius: 10, padding: '0 18px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: FONT }}>Add</button>
        </form>
        {err && <div style={{ color: '#c0392b', fontSize: 12, margin: '6px 0' }}>{err}</div>}
        {sorted.length === 0 && <div style={{ fontSize: 12, color: MUTED, fontStyle: 'italic', padding: '10px 2px' }}>Nothing on your list. Nice.</div>}
        {sorted.map((t, i) => <TaskRow key={t.key} t={t} first={i === 0} onToggle={() => toggle(t)} onRemove={t.kind === 'mine' ? () => remove(t) : null} />)}
        {done.length > 0 && <div style={{ borderTop: '1px solid ' + LINE, marginTop: 4 }}>
          <button type="button" onClick={() => setShowDone(x => !x)} style={{ background: 'none', border: 'none', color: MUTED, fontSize: 12, cursor: 'pointer', padding: '10px 2px', fontFamily: FONT }}>{showDone ? '▼' : '▶'} Completed ({done.length})</button>
          {showDone && done.map((t, i) => <TaskRow key={t.key} t={t} first={i === 0} onToggle={() => toggle(t)} />)}
        </div>}
      </>}
    </div>
  );
}
