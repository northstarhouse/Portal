// Push to Policies (Venue Communication): turns a decision into a Policy / FAQ entry. The first dropdown picks a new policy or an
// existing one. An existing policy loads its current wording to edit; saving replaces it, and the old wording stays in
// venue_resource_history (written by a database trigger). data.source_threads lists every discussion a policy came from.
import { POLICY_FAQ_CATEGORIES } from './venue-policies.jsx';
const RV_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', RV_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const GOLD = '#886c44';
const HEAD = { apikey: RV_KEY, Authorization: 'Bearer ' + RV_KEY, 'Content-Type': 'application/json' };
const api = (path, init = {}) => fetch(RV_URL + '/rest/v1/' + path, { ...init, headers: { ...HEAD, Prefer: 'return=representation' } })
  .then(async r => { const t = await r.text(); const d = t ? JSON.parse(t) : null; if (!r.ok) throw new Error((d && d.message) || 'Could not save to Policies.'); return d; });
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

// The policy this discussion was already pushed to (its id), or ''.
export function findPolicyForThread(title) {
  const t = String(title || '').replace(/["\\]/g, '');
  return api('venue_resources?kind=eq.faq&status=neq.archived&select=id&limit=1&data=cs.' + encodeURIComponent(JSON.stringify({ source_threads: [title] })))
    .then(d => (d && d[0]) ? d : api('venue_resources?kind=eq.faq&status=neq.archived&select=id&limit=1&or=' + encodeURIComponent('(title.eq."' + t + '",data->>source_thread.eq."' + t + '")')))
    .then(d => (d && d[0] && d[0].id) || '');
}

export function PolicyPushForm({ threadTitle, who, linkedId, onCancel, onSaved }) {
  const [mode, setMode] = React.useState(linkedId ? 'existing' : 'new');
  const [policies, setPolicies] = React.useState(null);
  const [picked, setPicked] = React.useState('');
  const [title, setTitle] = React.useState(linkedId ? '' : threadTitle || '');
  const [body, setBody] = React.useState('');
  const [cat, setCat] = React.useState('');
  const [date, setDate] = React.useState(today());
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const pol = (policies || []).find(p => p.id === picked);

  React.useEffect(() => {
    let on = true;
    api('venue_resources?kind=eq.faq&status=neq.archived&select=id,title,category,body,data,updated_at&order=sort_order.asc,title.asc')
      .then(d => { if (!on) return; setPolicies(d || []); const l = linkedId && (d || []).find(p => p.id === linkedId); if (l) load(l); })
      .catch(e => { if (on) { setPolicies([]); setErr('Could not load the existing policies. ' + e.message); } });
    return () => { on = false; };
  }, []);

  function load(p) { setPicked(p.id); setTitle(p.title || ''); setBody(p.body || ''); setCat(p.category || ''); setErr(''); }
  function changeMode(m) { setMode(m); setErr(''); setPicked(''); setBody(''); setCat(''); setTitle(m === 'new' ? threadTitle || '' : ''); }

  const ready = !busy && title.trim() && body.trim() && cat && (mode === 'new' || pol);
  const same = pol && body.trim() === (pol.body || '').trim() && title.trim() === pol.title && cat === (pol.category || '');
  async function save() {
    if (!ready || same) return;
    setBusy(true); setErr('');
    const t = title.trim(), decided = date || today(), by = who ? ' by ' + who : '';
    const old = (pol && pol.data) || {};
    const threads = (old.source_threads || [old.source_thread]).filter(x => x && x !== threadTitle).concat(threadTitle);
    const row = { title: t, category: cat, body: body.trim(), status: 'approved', approved_at: decided, data: { ...old, source_thread: threadTitle, source_threads: threads, decided_on: decided } };
    try {
      if (mode === 'new') {
        await api('venue_resources', { method: 'POST', body: JSON.stringify({ ...row, kind: 'faq', audience: 'internal', change_summary: 'Pushed from Venue Communication' + by }) });
      } else {
        // only saves over the wording that was loaded; if someone changed it meanwhile, nothing is overwritten
        const d = await api('venue_resources?id=eq.' + pol.id + '&updated_at=eq.' + encodeURIComponent(pol.updated_at), { method: 'PATCH', body: JSON.stringify({ ...row, change_summary: 'Updated from Venue Communication' + by }) });
        if (!d || !d.length) throw new Error('Someone changed this policy while you were writing. Copy your wording, then close and reopen this form to see theirs.');
      }
    } catch (e) { setErr(e.message); setBusy(false); return; }
    // contracts and client documents that may mention it are flagged for review (never edited), as saving on the Policies page does
    api('venue_resources?kind=eq.template&status=eq.approved&category=in.("Rental Agreements","Booking Documents","Client Communication")', { method: 'PATCH', body: JSON.stringify({ needs_review: true, change_summary: 'Flagged for review: "' + t + '" changed' }) }).catch(() => {});
    onSaved({ title: t, category: cat, updated: mode === 'existing' });
  }

  const inp = { width: '100%', boxSizing: 'border-box', fontSize: 14, border: '1px solid #e0d8cc', borderRadius: 7, padding: '9px 10px', background: '#fff', fontFamily: 'inherit', color: '#2a2420' };
  const lab = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600, color: '#6b5d4a', minWidth: 0 };
  const cats = Array.from(new Set(POLICY_FAQ_CATEGORIES.concat((policies || []).map(p => p.category || 'Other'))));
  const off = !ready || same;
  return (
    <div style={{ flex: '1 1 100%', minWidth: 0, boxSizing: 'border-box', border: '1px solid #e0d8cc', borderRadius: 10, padding: 16, background: '#fff', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <label style={lab}>Add this decision as
        <select value={mode} onChange={e => changeMode(e.target.value)} style={inp}><option value="new">A new policy</option><option value="existing">An update to an existing policy</option></select>
      </label>
      {mode === 'existing' && <label style={lab}>Which policy?
        <select value={picked} onChange={e => { const p = policies.find(x => x.id === e.target.value); if (p) load(p); }} disabled={!policies} style={inp}>
          <option value="" disabled>{policies ? 'Select a policy…' : 'Loading policies…'}</option>
          {cats.map(c => { const l = (policies || []).filter(p => (p.category || 'Other') === c); return l.length ? <optgroup key={c} label={c}>{l.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</optgroup> : null; })}
        </select>
      </label>}
      {(mode === 'new' || pol) && <>
        <label style={lab}>Policy title<input value={title} onChange={e => setTitle(e.target.value)} style={inp} /></label>
        <label style={lab}>{mode === 'new' ? 'What was decided' : 'Policy wording'}
          <textarea value={body} onChange={e => setBody(e.target.value)} rows={5} placeholder="Start with the rule: what clients can or can't do" style={{ ...inp, resize: 'vertical', lineHeight: 1.5 }} />
          {mode === 'existing' && <span style={{ fontWeight: 400 }}>This is the current wording. Edit it to match the new decision. The old version stays in the change history.</span>}
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <label style={lab}>Category<select value={cat} onChange={e => setCat(e.target.value)} style={inp}><option value="" disabled>Select a category…</option>{cats.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
          <label style={lab}>Date decided<input type="date" value={date} onChange={e => setDate(e.target.value)} style={inp} /></label>
        </div>
      </>}
      {err && <div role="alert" style={{ color: '#b3261e', fontSize: 13 }}>{err}</div>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button type="button" onClick={onCancel} disabled={busy} style={{ background: '#fff', color: '#6b5d4a', border: '1px solid #e0d8cc', borderRadius: 7, padding: '9px 14px', fontSize: 13, cursor: 'pointer' }}>Cancel</button>
        <button type="button" onClick={save} disabled={!!off} style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 7, padding: '9px 18px', fontSize: 13, fontWeight: 600, cursor: off ? 'default' : 'pointer', opacity: off ? 0.5 : 1 }}>{busy ? 'Saving…' : mode === 'new' ? 'Add to Policies' : 'Update policy'}</button>
      </div>
    </div>
  );
}
