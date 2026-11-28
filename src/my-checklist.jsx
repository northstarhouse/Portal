// Haley's "My Checklist" on the Portal Overview. Same list as the media@ card in the Volunteer Hub (media_checklist):
// hand-typed items plus the automatic marketing tasks (event countdowns, monthly posts, quarterly area posts).
// Shown only when the signed-in Portal account is media@thenorthstarhouse.org and no "View as" preview is on;
// the database function portal_my_checklist also refuses every other session.
const MC_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co';
const MC_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const GOLD = '#886c44';
const OWNER = 'media@thenorthstarhouse.org';
const SOURCES = { event: 'Event', monthly: 'Monthly', quarterly: 'Quarterly' };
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

const plus = (ymd, n) => { const d = new Date(ymd + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
const fmt = d => d ? new Date(d.length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';

export function MyChecklistCard() {
  const [items, setItems] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [text, setText] = React.useState('');
  const [due, setDue] = React.useState('');
  const [filter, setFilter] = React.useState('all');
  const [openId, setOpenId] = React.useState(null);
  const [showLater, setShowLater] = React.useState(false);
  const [showDone, setShowDone] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const run = React.useCallback((action, args, optimistic) => {
    setErr('');
    if (optimistic) setItems(prev => optimistic(prev || []));
    return call(action, args).then(setItems).catch(() => { setErr('Could not update your checklist.'); call('list').then(setItems).catch(() => setItems(prev => prev || [])); });
  }, []);
  React.useEffect(() => { run('list'); }, [run]);

  const today = new Date().toLocaleDateString('en-CA');
  const weekEnd = plus(today, 7), laterStart = plus(today, 30);
  const all = items || [];
  const shown = all.filter(i => filter === 'all' || (filter === 'mine' ? !i.source : i.source === filter));
  const open = shown.filter(i => !i.done).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  const done = shown.filter(i => i.done).sort((a, b) => String(b.done_at).localeCompare(String(a.done_at)));
  const groups = [
    ['Overdue', open.filter(i => i.due_date && i.due_date < today)],
    ['This week', open.filter(i => i.due_date && i.due_date >= today && i.due_date <= weekEnd)],
    ['Coming up', open.filter(i => !i.due_date || (i.due_date > weekEnd && i.due_date < laterStart))],
  ];
  const later = open.filter(i => i.due_date && i.due_date >= laterStart);

  const toggle = it => run('toggle', { p_id: it.id }, prev => prev.map(x => x.id === it.id ? Object.assign({}, x, { done: !x.done, done_at: x.done ? null : new Date().toISOString() }) : x));
  const remove = it => run('remove', { p_id: it.id }, prev => prev.filter(x => x.id !== it.id));
  function add(e) {
    e.preventDefault();
    if (!text.trim()) return;
    run('add', { p_text: text.trim(), p_due: due || null });
    setText(''); setDue('');
  }
  function refresh() { setBusy(true); run('refresh').then(() => setBusy(false)); }

  const tag = (label, color) => <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: 0.4, textTransform: 'uppercase', color: color || GOLD, border: '0.5px solid currentColor', borderRadius: 4, padding: '1px 5px', marginRight: 6, whiteSpace: 'nowrap' }}>{label}</span>;

  function Goals({ d }) {
    return (
      <div style={{ marginTop: 8, padding: '10px 12px', background: '#faf8f4', borderRadius: 8, fontSize: 12, lineHeight: 1.45, color: '#2a2a2a' }}>
        {d.stale && <div style={{ color: '#c0392b', fontWeight: 600, marginBottom: 6 }}>{d.goals_quarter ? 'Last updated ' + d.goals_quarter : 'No goals on file yet'}. Check in before posting.</div>}
        {!d.stale && d.goals_quarter && <div style={{ color: '#999', marginBottom: 6 }}>{d.goals_quarter} goals</div>}
        {d.primary_focus && <div style={{ marginBottom: 8 }}><b>Focus: </b>{d.primary_focus}</div>}
        {(d.goals || []).filter(g => g && g.text).map((g, i) => (
          <div key={i} style={{ marginBottom: 6 }}>
            <div>{i + 1}. {g.text}{g.status && <span style={{ marginLeft: 6, fontWeight: 600, color: STATUS_COLOR[g.status] || '#999' }}>{g.status}</span>}</div>
            {g.summary && <div style={{ color: '#888', marginTop: 2 }}>{g.summary}</div>}
          </div>
        ))}
        {(d.extra_goals || []).length > 0 && <div style={{ marginTop: 4 }}><b>Also working on</b>{d.extra_goals.map((x, i) => <div key={i} style={{ color: '#888' }}>• {x}</div>)}</div>}
        {d.successes && <div style={{ marginTop: 8 }}><b>Wins they reported</b><div style={{ color: '#888', whiteSpace: 'pre-wrap' }}>{d.successes}</div></div>}
      </div>
    );
  }

  function Row({ it }) {
    const d = it.details || {};
    const overdue = it.due_date && it.due_date < today;
    const q = it.source === 'quarterly';
    return (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0', borderTop: '0.5px solid #f0ebe2' }}>
        <input type="checkbox" checked={!!it.done} onChange={() => toggle(it)} style={{ marginTop: 3, accentColor: GOLD, cursor: 'pointer' }} />
        <div style={{ flex: 1, minWidth: 0, fontSize: 13, color: it.done ? '#999' : '#2a2a2a', lineHeight: 1.4, wordBreak: 'break-word' }}>
          <div onClick={q ? () => setOpenId(openId === it.id ? null : it.id) : undefined} style={{ cursor: q ? 'pointer' : 'default', textDecoration: it.done ? 'line-through' : 'none' }}>
            {it.text}{q && !it.done && <span style={{ color: GOLD, fontSize: 11.5, marginLeft: 6 }}>{openId === it.id ? 'Hide goals' : 'See goals'}</span>}
          </div>
          {it.source === 'event' && d.event_title && <div style={{ fontSize: 11.5, color: '#999', marginTop: 2 }}>{d.event_title} · {fmt(d.event_date)}</div>}
          <div style={{ fontSize: 11, marginTop: 3, display: 'flex', flexWrap: 'wrap', alignItems: 'center', rowGap: 4 }}>
            {it.source && tag(SOURCES[it.source] || it.source)}
            {it.catch_up && !it.done && tag('Catch up', '#a06a2c')}
            {q && d.stale && !it.done && tag('Goals ' + (d.goals_quarter || 'missing'), '#c0392b')}
            {it.done ? <span style={{ color: '#aaa' }}>Finished {fmt(it.done_at)}</span>
              : it.due_date && <span style={{ color: overdue ? '#c0392b' : '#999', fontWeight: overdue ? 600 : 400 }}>{overdue ? 'Overdue · ' : 'Due '}{fmt(it.due_date)}</span>}
          </div>
          {q && openId === it.id && <Goals d={d} />}
        </div>
        <button onClick={() => remove(it)} title={it.source ? 'Dismiss' : 'Delete'} style={{ background: 'none', border: 'none', color: '#bbb', cursor: 'pointer', fontSize: 16, lineHeight: 1, padding: '0 2px' }}>×</button>
      </div>
    );
  }

  const linkBtn = { background: 'none', border: 'none', color: GOLD, cursor: 'pointer', fontSize: 12, padding: 0 };
  return (
    <div style={{ background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 12, padding: '14px 16px', marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: GOLD, textTransform: 'uppercase', letterSpacing: 0.8 }}>My Checklist</span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {items && <span style={{ fontSize: 12, color: '#999' }}>{all.filter(i => !i.done).length} to do</span>}
          <button onClick={refresh} disabled={busy} style={{ background: 'none', border: '0.5px solid #e0d8cc', borderRadius: 6, padding: '3px 8px', fontSize: 11.5, color: GOLD, cursor: 'pointer' }}>{busy ? 'Refreshing…' : 'Refresh'}</button>
        </span>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {[['all', 'All'], ['event', 'Event'], ['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['mine', 'Mine']].map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} style={{ fontSize: 11.5, padding: '3px 10px', borderRadius: 999, cursor: 'pointer', border: '0.5px solid ' + (filter === k ? GOLD : '#e0d8cc'), background: filter === k ? GOLD : 'transparent', color: filter === k ? '#fff' : '#888' }}>{l}</button>
        ))}
      </div>
      <form onSubmit={add} style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Add something to do…" style={{ flex: '1 1 180px', padding: '7px 10px', border: '0.5px solid #e0d8cc', borderRadius: 7, fontSize: 13, background: '#faf8f4' }} />
        <input type="date" value={due} onChange={e => setDue(e.target.value)} title="Due date (optional)" style={{ padding: '6px 8px', border: '0.5px solid #e0d8cc', borderRadius: 7, fontSize: 12, background: '#faf8f4' }} />
        <button type="submit" style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 7, padding: '7px 16px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Add</button>
      </form>
      {err && <div style={{ color: '#c0392b', fontSize: 12, marginBottom: 8 }}>{err}</div>}
      {items === null && <div style={{ fontSize: 13, color: '#bbb' }}>Loading…</div>}
      {items !== null && open.length === 0 && <div style={{ fontSize: 13, color: '#aaa', fontStyle: 'italic' }}>Nothing on your list. Nice.</div>}
      {groups.filter(([, l]) => l.length).map(([label, list]) => (
        <div key={label} style={{ marginBottom: 6 }}>
          <div style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, color: label === 'Overdue' ? '#c0392b' : '#999', margin: '8px 0 2px' }}>{label} · {list.length}</div>
          {list.map(it => <Row key={it.id} it={it} />)}
        </div>
      ))}
      {later.length > 0 && <div style={{ marginTop: 6 }}><button onClick={() => setShowLater(s => !s)} style={linkBtn}>{showLater ? 'Hide' : 'Show'} later ({later.length})</button>{showLater && later.map(it => <Row key={it.id} it={it} />)}</div>}
      {done.length > 0 && <div style={{ marginTop: 10 }}><button onClick={() => setShowDone(s => !s)} style={linkBtn}>{showDone ? 'Hide' : 'Show'} completed ({done.length})</button>{showDone && done.map(it => <Row key={it.id} it={it} />)}</div>}
    </div>
  );
}
