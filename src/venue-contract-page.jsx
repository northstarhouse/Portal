// Venue Rentals > Policies & Resources > Contracts: the current contract wording, laid out as clients receive it, with suggested edits.
// Haley, Derek and Jen suggest and thumbs-up; only Haley accepts or declines. The database enforces all of that and stamps the names
// (supabase/migrations_manual/venue_contract_templates.sql). Accepting changes the wording new drafts start from, never an existing agreement.
import { ContractPreview, contractPreviewStyle, withoutDepositSection, prepareAgreementDraft } from './venue-contracts.jsx';
import { sampleClient } from './template-samples.jsx';
const RV_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', RV_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const GOLD = '#886c44';
const rpc = (fn, args) => fetch(RV_URL + '/rest/v1/rpc/venue_contract_' + fn, { method: 'POST', headers: { apikey: RV_KEY, Authorization: 'Bearer ' + RV_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) })
  .then(async r => { const t = await r.text(); const d = t ? JSON.parse(t) : null; if (!r.ok) throw new Error((d && d.message) || 'Something went wrong. Please try again.'); return d; });
export const loadContracts = () => rpc('load');

const PEOPLE = {
  'haley wright': { color: '#b81f6b', bg: '#fde8f2' },     // pink
  'derek cheeseman': { color: '#b85200', bg: '#ffeedd' },  // orange
  'jen mcguire': { color: '#2a7230', bg: '#e6f4e7' },      // green
};
const look = (name) => PEOPLE[String(name || '').toLowerCase()] || { color: '#555', bg: '#f0f0f0' };
const firstName = (n) => String(n || '').split(' ')[0];
const day = (iso) => iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const btn = { background: '#fff', color: GOLD, border: '1px solid #cdbd9f', borderRadius: 8, padding: '9px 14px', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'system-ui, sans-serif' };
const btnGold = { ...btn, background: GOLD, border: '1px solid ' + GOLD, color: '#fff' };
const CONTRACTS = [['wedding', 'Wedding contract'], ['event', 'Event contract']];

// Word-by-word difference as [kind, text] runs: '=' kept, '-' removed, '+' added.
export function wordDiff(a, b) {
  const A = a.match(/\s+|[^\s]+/g) || [], B = b.match(/\s+|[^\s]+/g) || [], w = B.length + 1;
  const T = new Uint16Array((A.length + 1) * w);
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) T[i * w + j] = A[i] === B[j] ? T[(i + 1) * w + j + 1] + 1 : Math.max(T[(i + 1) * w + j], T[i * w + j + 1]);
  const out = []; let i = 0, j = 0;
  const put = (k, t) => { const l = out[out.length - 1]; if (l && l[0] === k) l[1] += t; else out.push([k, t]); };
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) { put('=', A[i]); i++; j++; }
    else if (i < A.length && (j >= B.length || T[(i + 1) * w + j] >= T[i * w + j + 1])) put('-', A[i++]);
    else put('+', B[j++]);
  }
  return out;
}
function Diff({ s }) {
  const c = look(s.author);
  return <div style={{ whiteSpace: 'pre-wrap' }}>{wordDiff(s.old_text, s.new_text).map(([k, t], i) => k === '=' ? <span key={i}>{t}</span>
    : k === '-' ? <del key={i} style={{ color: c.color }}>{t}</del>
    : <ins key={i} style={{ color: c.color, background: c.bg, fontWeight: 700, textDecoration: 'none', borderRadius: 3 }}>{t}</ins>)}</div>;
}

function Suggestion({ s, me, busy, onThumb, onDecide, onWithdraw }) {
  const c = look(s.author), mine = s.author === me, isEditor = !!PEOPLE[String(me || '').toLowerCase()], isHaley = String(me || '').toLowerCase() === 'haley wright';
  const liked = (s.thumbs || []).includes(me), small = { ...btn, padding: '7px 12px' };
  return (
    <div id={'sug-' + s.id} style={{ background: '#fff', border: '1px solid ' + c.color, borderRadius: 10, padding: '12px 14px', margin: '0 0 12px', scrollMarginTop: 130 }}>
      <Diff s={s} />
      {s.new_text === '' && <div style={{ fontSize: 13, color: c.color, marginTop: 6 }}>Suggests removing this part.</div>}
      <div style={{ fontFamily: 'system-ui, sans-serif', fontSize: 13, color: '#5f5444', marginTop: 10 }}>
        <span style={{ background: c.bg, color: c.color, fontWeight: 700, borderRadius: 12, padding: '3px 10px', marginRight: 8 }}>{firstName(s.author)}</span>{day(s.created_at)}
        {s.note && <div style={{ marginTop: 8 }}>{s.note}</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 }}>
          <button type="button" disabled={busy || !isEditor} aria-pressed={liked} aria-label={(liked ? 'Remove your thumbs up' : 'Give a thumbs up') } onClick={() => onThumb(s)} style={{ ...small, background: liked ? '#f6efe2' : '#fff' }}>👍{(s.thumbs || []).length > 0 ? ' ' + s.thumbs.map(firstName).join(', ') : ''}</button>
          {isHaley && <><button type="button" disabled={busy} onClick={() => onDecide(s, true)} style={{ ...btnGold, padding: '7px 12px' }}>Accept</button>
            <button type="button" disabled={busy} onClick={() => onDecide(s, false)} style={small}>Decline</button></>}
          {mine && !isHaley && <button type="button" disabled={busy} onClick={() => onWithdraw(s)} style={small}>Take back</button>}
        </div>
      </div>
    </div>
  );
}

function LineEditor({ text, busy, onCancel, onSave }) {
  const [v, setV] = React.useState(text), [note, setNote] = React.useState('');
  const ref = React.useRef(null);
  React.useEffect(() => { const el = ref.current; if (el) { el.style.height = Math.min(el.scrollHeight + 4, 420) + 'px'; el.focus({ preventScroll: true }); } }, []);
  const inp = { width: '100%', boxSizing: 'border-box', border: '1px solid #cdbd9f', borderRadius: 8, padding: '10px 12px', background: '#fff', color: '#2a2420' };
  return (
    <div style={{ background: '#faf6ef', border: '1px solid #cdbd9f', borderRadius: 10, padding: 12, margin: '0 0 12px' }}>
      <textarea ref={ref} aria-label="Suggested wording" value={v} onChange={e => setV(e.target.value)} style={{ ...inp, font: "16px/1.55 Georgia, 'Times New Roman', serif", resize: 'vertical', minHeight: 90 }} />
      <input aria-label="Why (optional)" value={note} onChange={e => setNote(e.target.value)} placeholder="Why? (optional)" style={{ ...inp, fontSize: 16, fontFamily: 'system-ui, sans-serif', marginTop: 8 }} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
        <button type="button" disabled={busy || v.trim() === text} onClick={() => onSave(v, note)} style={{ ...btnGold, opacity: busy || v.trim() === text ? 0.5 : 1 }}>{busy ? 'Saving…' : 'Save suggestion'}</button>
        <button type="button" disabled={busy} onClick={onCancel} style={btn}>Cancel</button>
      </div>
    </div>
  );
}

// The terms with suggestions marked. Every line can be tapped to suggest a change (editors only).
function MarkedTerms({ body, sugs, me, busy, act, editing, setEditing, onSave }) {
  const isEditor = !!PEOPLE[String(me || '').toLowerCase()];
  return body.split('\n').map((line, i) => {
    if (!line.trim()) return null;
    const here = sugs.filter(s => s.line_no === i), bullet = /^- /.test(line), clause = line.match(/^(\d{1,2}\.\s+[^.]{2,80}\.)(\s.*)?$/);
    const text = bullet ? <span>• {line.slice(2)}</span> : clause ? <><strong>{clause[1]}</strong>{clause[2] || ''}</> : line;
    const open = () => setEditing(i);
    return <div key={i} style={{ marginLeft: bullet ? 16 : 0 }}>
      {editing === i ? <LineEditor text={line} busy={busy} onCancel={() => setEditing(null)} onSave={(v, note) => onSave(i, line, v, note)} />
        : here.length === 0 && (isEditor
          ? <button type="button" className="vc-line" onClick={open} aria-label={'Suggest an edit: ' + line.slice(0, 60)}>{text}</button>
          : <div style={{ margin: '0 0 10px' }}>{text}</div>)}
      {here.map(s => <Suggestion key={s.id} s={s} me={me} busy={busy} {...act} />)}
      {here.length > 0 && isEditor && editing !== i && <button type="button" onClick={open} style={{ ...btn, border: 'none', background: 'none', padding: '0 0 14px' }}>Suggest different wording</button>}
    </div>;
  });
}

export function ContractsPage({ data, error, reload }) {
  const [key, setKey] = React.useState('wedding');
  const [marked, setMarked] = React.useState(false);
  const [editing, setEditing] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const at = React.useRef(0);
  if (!data) return <div style={{ color: error ? '#b3261e' : '#7a6c58', fontSize: 14 }}>{error || 'Loading the contracts…'}</div>;
  const me = data.me, tpl = (data.templates || {})[key], all = data.suggestions || [];
  if (!tpl) return <div style={{ color: '#b3261e' }}>The contract wording could not be found.</div>;
  const openFor = (k) => all.filter(s => s.status === 'open' && s.template_key === k);
  const sugs = openFor(key), past = all.filter(s => s.status !== 'open' && s.template_key === key).sort((a, b) => String(b.decided_at).localeCompare(String(a.decided_at)));
  const isEditor = !!PEOPLE[String(me || '').toLowerCase()];
  async function run(fn) { if (busy) return false; setBusy(true); setErr(''); let ok = true; try { await fn(); } catch (e) { ok = false; setErr(e.message); } await reload(); setBusy(false); return ok; }
  const act = {
    onThumb: (s) => run(() => rpc('thumb', { p_id: s.id })),
    onWithdraw: (s) => { if (window.confirm('Take back this suggestion?')) run(() => rpc('withdraw', { p_id: s.id })); },
    onDecide: (s, yes) => {
      let msg = yes ? 'Accept this change? Every contract created from now on will use it. Contracts that already exist stay as they are.' : 'Decline this suggestion? The contract stays as it is.';
      if (yes && key === 'event') {
        // rentals with no deposit use these terms with the deposit wording taken out; an edit can stop that from working
        const L = tpl.body.split('\n'); L[s.line_no] = s.new_text;
        const mentions = (t) => (withoutDepositSection(t).match(/security deposit/gi) || []).length;
        if (mentions(L.join('\n')) > mentions(tpl.body)) msg += '\n\nNote: with this wording, rentals that have no deposit would still mention a security deposit. Check those contracts before sending them.';
      }
      if (window.confirm(msg)) run(() => rpc('decide', { p_id: s.id, p_accept: yes }));
    },
  };
  const save = async (i, old, v, note) => { if (await run(() => rpc('suggest', { p_key: key, p_line: i, p_old: old, p_new: v, p_note: note }))) setEditing(null); };
  // The same code that writes a real client's contract, filled in for a made-up booking.
  const client = sampleClient(key), sample = prepareAgreementDraft(client, { terms: { [key]: tpl.body }, guestCount: client.maxGuests }).body;
  const cut = sample.indexOf(tpl.body), head = sample.slice(0, cut).trimEnd(), foot = sample.slice(cut + tpl.body.length).trim();
  const tab = (on) => ({ background: on ? GOLD : '#fff', color: on ? '#fff' : '#5c4a30', border: '1px solid ' + (on ? GOLD : '#e0d6c5'), borderRadius: 18, padding: '9px 16px', fontSize: 14, fontWeight: 600, cursor: 'pointer' });
  const pick = (fn) => () => { fn(); setEditing(null); setErr(''); };
  const next = () => { const s = sugs.slice().sort((a, b) => a.line_no - b.line_no); const el = document.getElementById('sug-' + s[at.current++ % s.length].id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  return (
    <div style={{ maxWidth: 820 }}>
      <style>{contractPreviewStyle + `.vc-page .va-preview{max-height:none;overflow:visible;margin:0;padding:44px 52px;font-size:15px}
.vc-line{display:block;width:100%;text-align:left;background:none;border:0;border-radius:6px;padding:4px 6px;margin:0 -6px 6px;font:inherit;color:inherit;cursor:text}
.vc-line:hover{background:#faf4e8}.vc-line:focus-visible{outline:2px solid #886c44}
@media(max-width:600px){.vc-page .va-preview{padding:24px 18px}}`}</style>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {CONTRACTS.map(([k, l]) => <button key={k} type="button" aria-pressed={k === key} onClick={pick(() => setKey(k))} style={tab(k === key)}>{l}{openFor(k).length ? ' (' + openFor(k).length + ')' : ''}</button>)}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <button type="button" onClick={pick(() => setMarked(!marked))} style={marked ? btn : btnGold}>{marked ? 'Done' : sugs.length ? 'Review ' + sugs.length + (sugs.length === 1 ? ' suggestion' : ' suggestions') : isEditor ? 'Suggest edits' : 'See suggestions'}</button>
        {marked && sugs.length > 1 && <button type="button" onClick={next} style={btn}>Next suggestion</button>}
        <span style={{ fontSize: 13, color: '#6b5d4a', flex: '1 1 240px' }}>{marked ? (isEditor ? 'Tap any part of the terms to suggest a change. Nothing is official until Haley accepts it.' : 'Haley, Derek and Jen can suggest changes here.') : 'Shown with a made-up booking. ' + (key === 'wedding' ? 'Used for every new wedding.' : 'Used for every new rental that is not a wedding.')}</span>
      </div>
      {err && <div role="alert" style={{ color: '#b3261e', background: '#fdecea', borderRadius: 8, padding: '10px 12px', fontSize: 14, marginBottom: 12, position: 'sticky', top: 90, zIndex: 5 }}>{err}</div>}
      <div className="vc-page">
        {!marked ? <ContractPreview body={sample} /> : <article className="va-preview" aria-label="Contract with suggestions">
          <div style={{ opacity: 0.55 }}><StaticPart body={head} /></div>
          <h3>Terms</h3>
          <MarkedTerms key={key} body={tpl.body} sugs={sugs} me={me} busy={busy} act={act} editing={editing} setEditing={setEditing} onSave={save} />
          <div style={{ opacity: 0.55 }}><StaticPart body={'\n\n' + foot} /></div>
        </article>}
      </div>
      {past.length > 0 && <details style={{ marginTop: 18 }}><summary style={{ cursor: 'pointer', color: GOLD, fontWeight: 600, fontSize: 14 }}>Past suggestions ({past.length})</summary>
        {past.map(s => <div key={s.id} style={{ background: '#fff', border: '1px solid #ebe3d6', borderRadius: 10, padding: '12px 14px', marginTop: 10, fontSize: 14, lineHeight: 1.55 }}>
          <div style={{ fontSize: 13, color: '#6b5d4a', marginBottom: 6 }}><b style={{ color: s.status === 'accepted' ? '#2a7230' : '#8a3a3a' }}>{s.status === 'accepted' ? 'Accepted' : 'Declined'}</b> {day(s.decided_at)}, suggested by {firstName(s.author)}</div><Diff s={s} />{s.note && <div style={{ fontSize: 13, color: '#6b5d4a', marginTop: 6 }}>{s.note}</div>}</div>)}
      </details>}
    </div>
  );
}
// The booking details and signature lines, which fill in per client and are not editable here.
function StaticPart({ body }) { return <div className="vc-static"><style>{'.vc-static .va-preview{border:0;box-shadow:none;padding:0!important;margin:0}'}</style><ContractPreview body={body} /></div>; }
// Shared with the Client emails tab (venue-email-guide.jsx)
export { Suggestion, LineEditor, Diff, PEOPLE, btn, btnGold, firstName, day };
