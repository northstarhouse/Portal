// Admin > Known Facts: a place to drop things the team knows and wants on record. Paste or type a note, optionally
// give it a title, category and link; search, edit or delete later. Stored in known_facts.
const KF_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', KF_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const KF_H = { apikey: KF_KEY, Authorization: 'Bearer ' + KF_KEY };
const kfSend = (method, path, body) => fetch(KF_URL + '/rest/v1/' + path, { method, headers: { ...KF_H, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: body ? JSON.stringify(body) : undefined })
  .then(async r => { const t = await r.text(); const d = t ? JSON.parse(t) : null; if (!r.ok) throw new Error((d && (d.message || d.hint)) || 'Request failed'); return d; });
const GOLD = '#886c44';
const panel = { background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 12, padding: '16px 18px', boxShadow: '0 1px 3px rgba(80,60,30,0.06)' };
const field = { width: '100%', boxSizing: 'border-box', padding: '9px 12px', border: '1px solid #ded7cb', borderRadius: 8, fontSize: 14, background: '#fff', fontFamily: 'inherit' };
const pillBtn = (filled) => ({ background: filled ? GOLD : '#fff', color: filled ? '#fff' : GOLD, border: '1px solid ' + GOLD, borderRadius: 8, padding: '7px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer' });
const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';

// Each category gets its own soft colour so the pills are easy to tell apart.
const KF_COLORS = { 'First Floor Restoration': ['#f3e6d3', '#8a5a1f'], 'Second Floor Construction': ['#e3e9f4', '#3b5a8c'], Garden: ['#e1efdc', '#3f7a35'], Grounds: ['#e6efd6', '#5d7a2a'], 'Venue Terms': ['#f6e0e4', '#a23b54'], 'Public Events': ['#f9ead0', '#a8661a'], 'Internal Organization': ['#ebe4f3', '#6a4a96'], History: ['#efe2d2', '#7a5230'], Conservancy: ['#d9eeee', '#2b7a7a'], Volunteers: ['#fbe3d8', '#b0532c'], Documents: ['#e4e6ea', '#4f5866'] };
const kfColor = c => KF_COLORS[c] || ['#f3ede2', '#886c44'];
const KF_CATEGORIES = ['First Floor Restoration', 'Second Floor Construction', 'Garden', 'Grounds', 'Venue Terms', 'Public Events', 'Internal Organization', 'History', 'Conservancy', 'Volunteers', 'Documents'];
export function KnownFactsView() {
  const [rows, setRows] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [f, setF] = React.useState({ title: '', body: '', category: '', link: '' });
  const [editId, setEditId] = React.useState(null);
  const [q, setQ] = React.useState('');
  const [cat, setCat] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const load = () => kfSend('GET', 'known_facts?select=*&order=created_at.desc').then(setRows).catch(e => { setErr(e.message); setRows([]); });
  React.useEffect(() => { load(); }, []);

  // The fixed category list, in this order; any older free-typed category already on a fact is kept at the end so it still filters and edits.
  const cats = KF_CATEGORIES.concat(Array.from(new Set((rows || []).map(r => r.category).filter(c => c && !KF_CATEGORIES.includes(c)))).sort());
  const needle = q.trim().toLowerCase();
  const shown = (rows || []).filter(r => (!cat || r.category === cat) && (!needle || JSON.stringify([r.title, r.body, r.category, r.link]).toLowerCase().includes(needle)));

  async function save() {
    if (!f.body.trim()) return;
    setBusy(true); setErr('');
    const rec = { title: f.title.trim() || null, body: f.body.trim(), category: f.category.trim() || null, link: f.link.trim() || null };
    try {
      if (editId) await kfSend('PATCH', 'known_facts?id=eq.' + editId, { ...rec, updated_at: new Date().toISOString() });
      else await kfSend('POST', 'known_facts', rec);
      setF({ title: '', body: '', category: '', link: '' }); setEditId(null);
      await load();
    } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  async function del(r) {
    if (!window.confirm('Delete this fact?')) return;
    try { await kfSend('DELETE', 'known_facts?id=eq.' + r.id); await load(); } catch (e) { setErr(e.message); }
  }
  const edit = (r) => { setEditId(r.id); setF({ title: r.title || '', body: r.body || '', category: r.category || '', link: r.link || '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ ...panel, borderTop: '3px solid ' + GOLD, marginBottom: 16 }}>
        <div style={{ fontFamily: "'Cardo', Georgia, serif", fontSize: 19, fontWeight: 700, color: '#2a2420', marginBottom: 10 }}>{editId ? 'Edit fact' : 'Drop a fact'}</div>
        <textarea value={f.body} onChange={e => setF({ ...f, body: e.target.value })} placeholder="Type or paste anything you know and want on record…" rows={5} style={{ ...field, resize: 'vertical', lineHeight: 1.5 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, marginTop: 10 }}>
          <input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="Title (optional)" style={field} />
          <select value={f.category} onChange={e => setF({ ...f, category: e.target.value })} style={field}><option value="">Category (optional)</option>{cats.map(c => <option key={c} value={c}>{c}</option>)}</select>
          <input value={f.link} onChange={e => setF({ ...f, link: e.target.value })} placeholder="Link (optional)" style={field} />
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center' }}>
          <button type="button" onClick={save} disabled={busy || !f.body.trim()} style={{ ...pillBtn(true), opacity: busy || !f.body.trim() ? 0.5 : 1 }}>{editId ? 'Save changes' : 'Add fact'}</button>
          {editId && <button type="button" onClick={() => { setEditId(null); setF({ title: '', body: '', category: '', link: '' }); }} style={pillBtn(false)}>Cancel</button>}
          {err && <span style={{ color: '#b3261e', fontSize: 13 }}>{err}</span>}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search known facts…" style={{ ...field, flex: 1, minWidth: 220 }} />
        <select value={cat} onChange={e => setCat(e.target.value)} style={{ ...field, width: 'auto' }}><option value="">All categories</option>{cats.map(c => <option key={c} value={c}>{c}</option>)}</select>
      </div>

      {rows === null ? <div style={{ color: '#aaa' }}>Loading…</div> : shown.length === 0 ? <div style={{ color: '#999', fontSize: 14, padding: 16 }}>{rows.length ? 'Nothing matches.' : 'No facts yet. Drop the first one above.'}</div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {shown.map(r => (
            <div key={r.id} style={panel}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
                {r.title && <span style={{ fontFamily: "'Cardo', Georgia, serif", fontSize: 17, fontWeight: 700, color: '#2a2420' }}>{r.title}</span>}
                {r.category && <span style={{ fontSize: 11, fontWeight: 700, background: kfColor(r.category)[0], color: kfColor(r.category)[1], borderRadius: 10, padding: '2px 9px' }}>{r.category}</span>}
                <span style={{ fontSize: 12, color: '#999', marginLeft: 'auto' }}>{fmt(r.created_at)}</span>
              </div>
              <div style={{ fontSize: 14, color: '#3a342c', marginTop: (r.title || r.category) ? 12 : 0, whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{r.body}</div>
              {r.link && <a href={/^https?:/i.test(r.link) ? r.link : 'https://' + r.link} target="_blank" rel="noreferrer" style={{ display: 'inline-block', marginTop: 6, fontSize: 13, color: GOLD, wordBreak: 'break-all' }}>{r.link}</a>}
              <div style={{ display: 'flex', gap: 14, marginTop: 8 }}>
                <button type="button" onClick={() => edit(r)} style={{ background: 'none', border: 'none', padding: 0, color: GOLD, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Edit</button>
                <button type="button" onClick={() => del(r)} style={{ background: 'none', border: 'none', padding: 0, color: '#b3261e', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
