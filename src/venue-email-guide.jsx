// Venue Rentals > Policies & Resources > Client emails: every email the system sends to venue clients, in the order a client meets them,
// with the whole message wording. Haley, Derek and Jen suggest edits and thumbs-up; only Haley accepts or declines (the database enforces it,
// supabase/migrations_manual/venue_email_guide.sql). Accepting changes this reference list only, never what the system actually sends.
import { Suggestion, LineEditor, Diff, PEOPLE, btn, btnGold, firstName, day } from './venue-contract-page.jsx';
const RV_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', RV_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const GOLD = '#886c44', MAROON = '#5a1f2b', LINE = '#c9ad66';
const rpc = (fn, args) => fetch(RV_URL + '/rest/v1/rpc/venue_email_guide_' + fn, { method: 'POST', headers: { apikey: RV_KEY, Authorization: 'Bearer ' + RV_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) })
  .then(async r => { const t = await r.text(); const d = t ? JSON.parse(t) : null; if (!r.ok) throw new Error((d && d.message) || 'Something went wrong. Please try again.'); return d; });
export const loadEmailGuide = () => rpc('load');

const SERIF = "'Cardo', Georgia, serif";
// One line of an email, drawn the way the client sees it: buttons, cards, bullets, bold subject.
function LineView({ line }) {
  const t = line.trim();
  if (/^\[Button: .*\]$/.test(t)) return <span style={{ display: 'inline-block', background: GOLD, color: '#fff', borderRadius: 6, padding: '7px 16px', fontSize: 13, fontWeight: 700, fontFamily: 'system-ui, sans-serif' }}>{t.slice(9, -1)}</span>;
  if (/^\[Headline: .*\]$/.test(t)) return <div style={{ fontFamily: SERIF, fontSize: 19, fontWeight: 700, color: GOLD }}>{t.slice(11, -1)}</div>;
  if (/^\[Card2?\] /.test(t)) {
    const two = /^\[Card2\]/.test(t), p = t.replace(/^\[Card2?\] /, '').split('|');
    if (two) return <div style={{ background: '#f7f3ea', borderLeft: '3px solid ' + GOLD, borderRadius: 6, padding: '10px 14px', fontSize: 14, lineHeight: 1.6 }}><div style={{ fontWeight: 700, color: GOLD, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 2 }}>{p[0]}</div>{p.slice(1).map((x, i) => <div key={i}>{x}</div>)}</div>;
    const held = p[3] === 'held';
    return <div style={{ background: '#f7f3ea', borderLeft: '3px solid ' + GOLD, borderRadius: 6, padding: '10px 14px' }}><div style={{ fontSize: 11, fontWeight: 700, color: GOLD, letterSpacing: 0.8 }}>{p[0]}</div><div style={{ fontFamily: SERIF, fontSize: 20, fontWeight: 700 }}>{p[1]}</div><div style={{ fontSize: 13, fontWeight: 700, color: held ? '#9a6a00' : '#2a7230' }}>{p[2].replace('&#10003;', '✓')}</div></div>;
  }
  if (/^- /.test(line)) return <span>• {line.slice(2)}</span>;
  if (/^Subject: /.test(line)) return <span><b>Subject:</b> {line.slice(9)}</span>;
  if (/^(When|From): /.test(line)) { const i = line.indexOf(': '); return <span><b>{line.slice(0, i + 1)}</b> {line.slice(i + 2)}</span>; }
  if (/^[A-Z][A-Z &,'()-]{6,}$/.test(t)) return <b>{t}</b>;
  return <span>{line}</span>;
}

function Entry({ e, sugs, me, busy, act, marked, editing, setEditing, onSave, isEditor }) {
  const lines = e.body.split('\n'), cut = lines.indexOf('---');
  const render = (from, to) => {
    const out = [];
    for (let i = from; i < to; i++) {
      const line = lines[i];
      if (!line.trim()) { out.push(<div key={i} style={{ height: 8 }} />); continue; }
      const here = marked ? sugs.filter(s => s.line_no === i) : [], k = e.id + ':' + i;
      const view = <LineView line={line} />;
      out.push(<div key={i} style={{ margin: '0 0 2px' }}>
        {marked && editing === k ? <LineEditor text={line} busy={busy} onCancel={() => setEditing(null)} onSave={(v, note) => onSave(e.id, i, line, v, note)} />
          : marked && here.length === 0 && isEditor ? <button type="button" className="vc-line" onClick={() => setEditing(k)} aria-label={'Suggest an edit: ' + line.slice(0, 60)}>{view}</button>
          : <div style={{ padding: '4px 0' }}>{view}</div>}
        {here.map(s => <Suggestion key={s.id} s={s} me={me} busy={busy} {...act} />)}
        {here.length > 0 && isEditor && editing !== k && <button type="button" onClick={() => setEditing(k)} style={{ ...btn, border: 'none', background: 'none', padding: '0 0 12px' }}>Suggest different wording</button>}
      </div>);
    }
    return out;
  };
  return <section id={'email-' + e.id} style={{ background: '#fff', border: '1px solid #ebe3d6', borderRadius: 12, padding: '16px 18px', marginBottom: 16, scrollMarginTop: 120 }}>
    <div style={{ display: 'flex', gap: 10, alignItems: 'baseline', flexWrap: 'wrap', marginBottom: 6 }}>
      <h3 style={{ fontFamily: SERIF, fontSize: 17, fontWeight: 700, color: '#2a2420', margin: 0 }}>{lines[0]}</h3>
      <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase', color: GOLD, fontFamily: 'system-ui, sans-serif' }}>{e.mode}</span>
    </div>
    <div style={{ fontSize: 13, lineHeight: 1.55, color: '#4a3f31', fontFamily: 'system-ui, sans-serif' }}>{render(1, cut < 0 ? lines.length : cut)}</div>
    {cut >= 0 && <>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: GOLD, margin: '14px 0 6px', fontFamily: 'system-ui, sans-serif' }}>Message wording:</div>
      <div style={{ border: '1px solid ' + LINE, borderRadius: 8, padding: '14px 16px', background: '#fff', fontSize: 14, lineHeight: 1.6, color: '#2a2420', fontFamily: 'system-ui, sans-serif' }}>{render(cut + 1, lines.length)}</div>
    </>}
  </section>;
}

export function EmailGuidePage({ data, error, reload }) {
  const [marked, setMarked] = React.useState(false);
  const [editing, setEditing] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const at = React.useRef(0);
  if (!data) return <div style={{ color: error ? '#b3261e' : '#7a6c58', fontSize: 14 }}>{error || 'Loading the client emails…'}</div>;
  const me = data.me, entries = (data.entries || []).slice().sort((a, b) => a.position - b.position), all = data.suggestions || [];
  const isEditor = !!PEOPLE[String(me || '').toLowerCase()];
  const open = all.filter(s => s.status === 'open'), past = all.filter(s => s.status !== 'open').sort((a, b) => String(b.decided_at).localeCompare(String(a.decided_at)));
  const titleOf = (id) => { const e = entries.find(x => x.id === id); return e ? e.body.split('\n')[0] : 'An email'; };
  async function run(fn) { if (busy) return false; setBusy(true); setErr(''); let ok = true; try { await fn(); } catch (x) { ok = false; setErr(x.message); } await reload(); setBusy(false); return ok; }
  const act = {
    onThumb: (s) => run(() => rpc('thumb', { p_id: s.id })),
    onWithdraw: (s) => { if (window.confirm('Take back this suggestion?')) run(() => rpc('withdraw', { p_id: s.id })); },
    onDecide: (s, yes) => { if (window.confirm(yes ? 'Accept this change? It updates this list only. It does not change what the system sends.' : 'Decline this suggestion? The wording stays as it is.')) run(() => rpc('decide', { p_id: s.id, p_accept: yes })); },
  };
  const save = async (entry, line, old, v, note) => { if (await run(() => rpc('suggest', { p_entry: entry, p_line: line, p_old: old, p_new: v, p_note: note }))) setEditing(null); };
  const next = () => { const s = open.slice().sort((a, b) => entries.findIndex(e => e.id === a.entry_id) - entries.findIndex(e => e.id === b.entry_id) || a.line_no - b.line_no); const el = document.getElementById('sug-' + s[at.current++ % s.length].id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const groups = []; entries.forEach(e => { const g = groups[groups.length - 1]; if (g && g.stage === e.stage) g.list.push(e); else groups.push({ stage: e.stage, list: [e] }); });
  return (
    <div style={{ maxWidth: 820 }}>
      <style>{`.vc-line{display:block;width:100%;text-align:left;background:none;border:0;border-radius:6px;padding:4px 6px;margin:0 -6px;font:inherit;color:inherit;cursor:text}.vc-line:hover{background:#faf4e8}.vc-line:focus-visible{outline:2px solid #886c44}`}</style>
      <div style={{ fontSize: 13, color: '#6b5d4a', lineHeight: 1.55, marginBottom: 12 }}>Every email the system sends to venue clients, in the order a client meets them, with the whole message. Changes suggested here update this list only. They do not change what the system sends.</div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
        <button type="button" onClick={() => { setMarked(!marked); setEditing(null); setErr(''); }} style={marked ? btn : btnGold}>{marked ? 'Done' : open.length ? 'Review ' + open.length + (open.length === 1 ? ' suggestion' : ' suggestions') : isEditor ? 'Suggest edits' : 'See suggestions'}</button>
        {marked && open.length > 1 && <button type="button" onClick={next} style={btn}>Next suggestion</button>}
        {marked && <span style={{ fontSize: 13, color: '#6b5d4a', flex: '1 1 240px' }}>{isEditor ? 'Tap any line to suggest a change. Nothing is official until Haley accepts it.' : 'Haley, Derek and Jen can suggest changes here.'}</span>}
      </div>
      {err && <div role="alert" style={{ color: '#b3261e', background: '#fdecea', borderRadius: 8, padding: '10px 12px', fontSize: 14, marginBottom: 12, position: 'sticky', top: 90, zIndex: 5 }}>{err}</div>}
      {groups.map(g => <div key={g.stage} style={{ marginBottom: 26 }}>
        <h2 style={{ fontFamily: SERIF, fontSize: 19, fontWeight: 700, color: '#fff', background: MAROON, margin: '0 0 12px', padding: '10px 16px', borderRadius: 12 }}>{g.stage}</h2>
        {g.list.map(e => <Entry key={e.id} e={e} sugs={open.filter(s => s.entry_id === e.id)} me={me} busy={busy} act={act} marked={marked} editing={editing} setEditing={setEditing} onSave={save} isEditor={isEditor} />)}
      </div>)}
      {past.length > 0 && <details style={{ marginTop: 6 }}><summary style={{ cursor: 'pointer', color: GOLD, fontWeight: 600, fontSize: 14 }}>Past suggestions ({past.length})</summary>
        {past.map(s => <div key={s.id} style={{ background: '#fff', border: '1px solid #ebe3d6', borderRadius: 10, padding: '12px 14px', marginTop: 10, fontSize: 14, lineHeight: 1.55 }}>
          <div style={{ fontSize: 13, color: '#6b5d4a', marginBottom: 6 }}><b style={{ color: s.status === 'accepted' ? '#2a7230' : '#8a3a3a' }}>{s.status === 'accepted' ? 'Accepted' : 'Declined'}</b> {day(s.decided_at)}, suggested by {firstName(s.author)} on “{titleOf(s.entry_id)}”</div><Diff s={s} />{s.note && <div style={{ fontSize: 13, color: '#6b5d4a', marginTop: 6 }}>{s.note}</div>}</div>)}
      </details>}
    </div>
  );
}
