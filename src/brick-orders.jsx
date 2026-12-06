// Admin > "Brick Orders": every brick and exactly what goes on it, plus batches sent to the engraver.
// Where a brick comes from: bricks bought online or entered as donations (type "Brick Purchase", wording in
// brick_inscription), the legacy brick included with a wedding (the three lines the couple submit on their event page,
// venue_inquiries.brick_lines), and bricks added by hand on this page (brick_manual). Wording is edited where it was entered.
// A brick is "To order" until it is put in an engraver order (brick_engraver_orders), "Ordered" while it is in one, and
// "Fulfilled" once marked (brick_fulfilled).
const BO_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', BO_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const BO_H = { apikey: BO_KEY, Authorization: 'Bearer ' + BO_KEY };
const boSend = (method, path, body) => fetch(BO_URL + '/rest/v1/' + path, { method, headers: { ...BO_H, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: body ? JSON.stringify(body) : undefined }).then(r => { if (!r.ok) throw new Error('Could not save (' + r.status + ')'); });
const boGet = path => fetch(BO_URL + '/rest/v1/' + path, { headers: BO_H }).then(async r => { const d = await r.json(); if (!r.ok) throw new Error((d && d.message) || 'Request failed'); return d; });
const GOLD = '#886c44';

const day = d => { if (!d) return ''; const x = new Date(String(d).slice(0, 10) + 'T12:00:00'); return isNaN(x) ? '' : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
const money = n => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const sizeOf = notes => { const m = String(notes || '').match(/Size:\s*(\d+\s*x\s*\d+)/i); return m ? m[1].replace(/\s+/g, '') : ''; };
const splitLines = t => String(t || '').split(/\r?\n|\s*\/\s*/).map(x => x.trim()).filter(Boolean);
const sizeOfTier = tickets => { const t = Array.isArray(tickets) && tickets[0] ? String(tickets[0].tier || '') : ''; const m = t.match(/(\d+)"?\s*x\s*(\d+)/i); return m ? m[1] + 'x' + m[2] : ''; };
const wordingOf = d => {
  const ins = String(d.brick_inscription || '').trim();
  if (ins) return splitLines(ins);
  const m = String(d.donation_notes || '').match(/engrave on your brick\?:\s*([\s\S]*)$/i);
  return m ? splitLines(m[1]) : [];
};
const SIZES = ['4x8', '8x8'];

export function BrickOrdersView() {
  const [rows, setRows] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [q, setQ] = React.useState('');
  const [src, setSrc] = React.useState('all');
  const [copied, setCopied] = React.useState('');
  const [status, setStatus] = React.useState('toorder');
  const [fulfilled, setFulfilled] = React.useState({}); // key -> fulfilled_at
  const [batches, setBatches] = React.useState([]); // engraver orders, oldest first
  const [picking, setPicking] = React.useState(false); // choosing bricks for a new engraver order
  const [picked, setPicked] = React.useState({});
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const [form, setForm] = React.useState({ name: '', size: '4x8', l1: '', l2: '', l3: '', amount: '' });
  const [busy, setBusy] = React.useState(false);

  async function load() {
    try {
      const [orders, dons, weds, ful, bat, man] = await Promise.all([
        boGet('ticket_orders?select=id,created_at,buyer_name,paypal_payer_name,amount,note,tickets,status,event_title,source&note=ilike.Engraving*&status=eq.completed&order=created_at.desc&limit=2000'),
        boGet('donations?select=id,date,amount,type,payment_type,brick_inscription,donation_notes,donor_id,acknowledged,source_ticket_order_id&type=ilike.*brick*&source_ticket_order_id=is.null&order=date.desc&limit=2000'),
        boGet('venue_inquiries?select=id,name,event_type,event_date,brick_lines,brick_submitted_at&brick_submitted_at=not.is.null&order=brick_submitted_at.desc&limit=2000'),
        boGet('brick_fulfilled?select=key,fulfilled_at&limit=5000').catch(() => []),
        boGet('brick_engraver_orders?select=id,created_at,note,keys&order=created_at.asc&limit=500').catch(() => []),
        boGet('brick_manual?select=id,created_at,name,size,lines,amount&order=created_at.desc&limit=2000').catch(() => []),
      ]);
      const ids = [...new Set(dons.map(d => d.donor_id).filter(Boolean))];
      const names = {};
      for (let i = 0; i < ids.length; i += 100) {
        const part = await boGet('donors?select=id,formal_name&id=in.(' + ids.slice(i, i + 100).join(',') + ')');
        part.forEach(p => { names[p.id] = p.formal_name; });
      }
      const out = [
        ...orders.map(o => ({ key: 'o' + o.id, when: o.created_at, name: o.buyer_name || o.paypal_payer_name || 'Unknown', source: 'Website order', form: 'Brick order form' + (o.source ? ' · ' + o.source : ' · website'), detail: sizeOfTier(o.tickets) ? sizeOfTier(o.tickets) + ' brick' : 'Brick', lines: splitLines(String(o.note || '').replace(/^\s*Engraving:\s*/i, '')), amount: o.amount, done: null })),
        ...dons.map(d => ({ key: 'd' + d.id, when: d.date, name: names[d.donor_id] || 'Unknown donor', source: 'Entered by hand', form: /website/i.test(d.payment_type || '') ? 'Website donation form' : 'Entered by staff (donation record)', detail: sizeOf(d.donation_notes) ? sizeOf(d.donation_notes) + ' brick' : 'Brick', lines: wordingOf(d), amount: d.amount, done: d.acknowledged === true || String(d.acknowledged).toUpperCase() === 'TRUE' })),
        ...weds.map(w => ({ key: 'w' + w.id, when: w.brick_submitted_at, name: w.name, source: 'Venue rental', form: 'Venue client page · brick wording form', detail: 'Legacy brick' + (w.event_date ? ' · ' + String(w.event_type || 'event').toLowerCase() + ' ' + day(w.event_date) : ''), lines: (Array.isArray(w.brick_lines) ? w.brick_lines : []).map(x => String(x || '').trim()).filter(Boolean), amount: null, done: null })),
        ...man.map(m => ({ key: 'm' + m.id, when: m.created_at, name: m.name, source: 'Added here', form: 'Added on the Brick Orders page', detail: (m.size ? m.size + ' ' : '') + 'brick', lines: (m.lines || []).filter(Boolean), amount: m.amount, done: null })),
      ].sort((a, b) => String(b.when || '').localeCompare(String(a.when || '')));
      const fm = {}; ful.forEach(x => { fm[x.key] = x.fulfilled_at; });
      setFulfilled(fm); setBatches(bat); setRows(out);
    } catch (e) { setErr('Could not load brick orders: ' + e.message); setRows([]); }
  }
  React.useEffect(() => { load(); }, []);

  const isDone = r => !!fulfilled[r.key];
  // the newest engraver order a brick is in
  const orderOf = {};
  batches.forEach((b, i) => (b.keys || []).forEach(k => { orderOf[k] = i + 1; }));
  const stageOf = r => isDone(r) ? 'done' : orderOf[r.key] ? 'ordered' : 'toorder';
  const shown = (rows || []).filter(r => (status === 'all' || status === stageOf(r)) && (src === 'all' || r.source === src) && (!q.trim() || (r.name + ' ' + r.lines.join(' ') + ' ' + r.detail + ' ' + r.form).toLowerCase().includes(q.trim().toLowerCase())));
  async function toggleDone(r) {
    const on = !isDone(r), prev = fulfilled;
    setFulfilled(m => { const n = { ...m }; if (on) n[r.key] = new Date().toISOString(); else delete n[r.key]; return n; });
    try {
      if (on) await boSend('POST', 'brick_fulfilled?on_conflict=key', { key: r.key, fulfilled_at: new Date().toISOString() });
      else await boSend('DELETE', 'brick_fulfilled?key=eq.' + encodeURIComponent(r.key));
    } catch (e) { setFulfilled(prev); setErr(e.message); }
  }
  const copyText = (key, text) => { try { navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(''), 1500); } catch (_e) { /* clipboard unavailable */ } };
  const copy = r => copyText(r.key, r.lines.join('\n'));
  function exportRows(list, file) {
    const X = window.XLSX; if (!X) { alert('The spreadsheet tool has not loaded. Please refresh and try again.'); return; }
    const aoa = [['Date', 'Name', 'Source', 'Form', 'Size / note', 'Line 1', 'Line 2', 'Line 3', 'Amount', 'Fulfilled']].concat(list.map(r => [day(r.when), r.name, r.source, r.form, r.detail, r.lines[0] || '', r.lines[1] || '', r.lines[2] || '', r.amount == null ? '' : Number(r.amount), isDone(r) ? 'Yes' : '']));
    const ws = X.utils.aoa_to_sheet(aoa); ws['!cols'] = [12, 26, 13, 30, 28, 24, 24, 24, 10, 10].map(w => ({ wch: w }));
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Brick wording'); X.writeFile(wb, file + '-' + new Date().toISOString().slice(0, 10) + '.xlsx');
  }

  // Engraver orders
  const pickable = shown.filter(r => stageOf(r) === 'toorder');
  const nPicked = Object.keys(picked).filter(k => picked[k]).length;
  async function createOrder() {
    const keys = Object.keys(picked).filter(k => picked[k]);
    if (!keys.length) return;
    const note = window.prompt('Note for this engraver order (optional, for example the engraver\'s name):', '');
    if (note === null) return;
    setBusy(true);
    try { await boSend('POST', 'brick_engraver_orders', { note: note.trim() || null, keys }); setPicking(false); setPicked({}); setStatus('ordered'); await load(); setHistoryOpen(true); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  }
  async function deleteOrder(b, n) {
    if (!window.confirm('Delete engraver order ' + n + '? Its bricks go back to "To order". Nothing else changes.')) return;
    try { await boSend('DELETE', 'brick_engraver_orders?id=eq.' + b.id); await load(); } catch (e) { setErr(e.message); }
  }
  // Add a brick by hand
  async function addBrick() {
    const name = form.name.trim(), lines = [form.l1, form.l2, form.l3].map(x => x.trim()).filter(Boolean);
    if (!name) { setErr('Enter the name for the brick order.'); return; }
    if (!lines.length) { setErr('Enter the wording to engrave.'); return; }
    setBusy(true); setErr('');
    try { await boSend('POST', 'brick_manual', { name, size: form.size, lines, amount: form.amount === '' ? null : Number(form.amount) }); setAdding(false); setForm({ name: '', size: '4x8', l1: '', l2: '', l3: '', amount: '' }); await load(); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  }

  const counts = { all: (rows || []).length };
  (rows || []).forEach(r => { counts[r.source] = (counts[r.source] || 0) + 1; });
  const nDone = (rows || []).filter(isDone).length;
  const total = (rows || []).length;
  // BR-### numbers run oldest to newest, so the newest brick has the highest number
  const brNo = {};
  [...(rows || [])].sort((a, b) => String(a.when || '').localeCompare(String(b.when || ''))).forEach((r, i) => { brNo[r.key] = 'BR-' + String(i + 1).padStart(3, '0'); });
  const sizeText = r => { if (r.source === 'Venue rental') return '4 × 8'; const m = String(r.detail || '').match(/(\d+)\s*x\s*(\d+)/i); return m ? m[1] + ' × ' + m[2] : ''; };
  const sources = ['Website order', 'Venue rental', 'Entered by hand', 'Added here'].filter(k => (rows || []).some(r => r.source === k));
  const tabs = [['all', 'All bricks'], ['toorder', 'To order'], ['ordered', 'Ordered'], ['done', 'Fulfilled']];
  const line = '0.5px solid #e0dacd';
  const stageTag = { toorder: ['To order', '#fde8de', '#b2502b'], ordered: ['Ordered', '#fff3d6', '#8a6d1f'], done: ['Fulfilled', '#e8f5e9', '#2e7d32'] };
  const ico = (children, size = 18, extra = {}) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...extra}>{children}</svg>;
  const copyIcon = ico(<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>, 15, { strokeWidth: 1.8 });
  const tickIcon = ico(<polyline points="20 6 9 17 4 12" />, 14, { stroke: '#2e7d32', strokeWidth: 2.4 });
  const statCard = (icon, n, label) => <div style={{ flex: '1 1 140px', background: '#fff', border: line, borderRadius: 14, padding: '14px 16px' }}>
    <div style={{ color: GOLD, display: 'flex', marginBottom: 6 }}>{icon}</div>
    <div style={{ fontSize: 24, fontWeight: 600, color: '#1f1b16', lineHeight: 1.1 }}>{n}</div>
    <div style={{ fontSize: 12.5, color: '#777', marginTop: 2 }}>{label}</div>
  </div>;
  const tab = on => ({ border: 'none', background: on ? '#efebe3' : 'transparent', color: on ? '#1f1b16' : '#666', borderRadius: 16, padding: '6px 14px', fontSize: 13, fontWeight: on ? 600 : 500, cursor: 'pointer', fontFamily: 'inherit' });
  const field = { border: line, borderRadius: 10, padding: '9px 12px', fontSize: 13.5, fontFamily: 'inherit', background: '#fff', width: '100%', boxSizing: 'border-box' };
  const circle = on => ({ width: 20, height: 20, borderRadius: '50%', border: '1.5px solid ' + (on ? '#2e7d32' : '#bdb3a1'), background: on ? '#e8f5e9' : '#fff', cursor: 'pointer', padding: 0, marginTop: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 });

  return <div style={{ padding: '20px 20px 40px', maxWidth: 700, margin: '0 auto', background: '#fff', borderRadius: 16, border: '0.5px solid #e8e2d6' }}>
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 16 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 26, fontWeight: 700, color: '#1f1b16', lineHeight: 1.2 }}>Brick Orders</div>
        <div style={{ fontSize: 13.5, color: '#777', marginTop: 4 }}>Manage donations, engraving orders and brick installations.</div>
      </div>
      <button type="button" onClick={() => { setAdding(a => !a); setErr(''); }} style={{ border: 'none', background: '#efebe3', color: '#1f1b16', borderRadius: 20, padding: '9px 16px', fontSize: 13.5, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>{ico(<><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></>, 15, { strokeWidth: 2 })} Add brick</button>
    </div>

    {adding && <div style={{ background: '#fff', border: line, borderRadius: 14, padding: 16, marginBottom: 16 }}>
      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Add a brick</div>
      <div style={{ display: 'grid', gap: 10 }}>
        <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Name on the order" aria-label="Name on the order" style={field} />
        <div style={{ display: 'flex', gap: 10 }}>
          <select value={form.size} onChange={e => setForm({ ...form, size: e.target.value })} aria-label="Brick size" style={{ ...field, flex: 1 }}>{SIZES.map(z => <option key={z} value={z}>{z.replace('x', ' × ')} brick</option>)}</select>
          <input value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} placeholder="Amount paid (optional)" inputMode="decimal" aria-label="Amount paid" style={{ ...field, flex: 1 }} />
        </div>
        {['l1', 'l2', 'l3'].map((k, i) => <input key={k} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} placeholder={'Engraving line ' + (i + 1)} aria-label={'Engraving line ' + (i + 1)} style={field} />)}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button type="button" onClick={addBrick} disabled={busy} style={{ border: 'none', background: '#111', color: '#fff', borderRadius: 20, padding: '9px 20px', fontSize: 13.5, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', opacity: busy ? 0.6 : 1 }}>Save brick</button>
        <button type="button" onClick={() => setAdding(false)} style={{ border: line, background: '#fff', borderRadius: 20, padding: '9px 20px', fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>Cancel</button>
      </div>
    </div>}

    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
      {statCard(ico(<><rect x="2" y="4" width="9" height="6" rx="1" /><rect x="13" y="4" width="9" height="6" rx="1" /><rect x="7" y="14" width="9" height="6" rx="1" /></>), total, 'Total bricks')}
      {statCard(ico(<><rect x="5" y="3" width="14" height="18" rx="2" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="9" y1="12" x2="15" y2="12" /></>), total - nDone, 'To engrave')}
      {statCard(ico(<><circle cx="12" cy="12" r="9" /><polyline points="8 12 11 15 16 9" /></>), nDone, 'Fulfilled')}
    </div>

    <div style={{ background: '#fff', border: line, borderRadius: 14, padding: '14px 16px', marginBottom: 18 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 12 }}>
        <span style={{ color: GOLD, display: 'flex', marginTop: 2 }}>{ico(<><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></>, 18)}</span>
        <div>
          <div style={{ fontSize: 15.5, fontWeight: 600, color: '#1f1b16' }}>Engraver orders</div>
          <div style={{ fontSize: 13, color: '#777', marginTop: 2 }}>Create and track batches of bricks sent for engraving.</div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" onClick={() => setHistoryOpen(h => !h)} style={{ flex: 1, border: line, background: '#fff', color: '#444', borderRadius: 22, padding: '11px 12px', fontSize: 14, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit' }}>Order history{batches.length ? ' (' + batches.length + ')' : ''}</button>
        <button type="button" onClick={() => { setPicking(p => !p); setPicked({}); setStatus('toorder'); }} style={{ flex: 1, border: 'none', background: '#111', color: '#fff', borderRadius: 22, padding: '11px 12px', fontSize: 14, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>{picking ? 'Cancel new order' : 'Create new order'}</button>
      </div>
      {picking && <div style={{ marginTop: 12, paddingTop: 12, borderTop: line, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: '#555', flex: '1 1 200px' }}>Tick the bricks to send to the engraver ({pickable.length} waiting to be ordered).</span>
        <button type="button" onClick={() => { const all = {}; pickable.forEach(r => { all[r.key] = true; }); setPicked(nPicked === pickable.length ? {} : all); }} style={{ border: line, background: '#fff', borderRadius: 18, padding: '7px 14px', fontSize: 13, cursor: 'pointer', fontFamily: 'inherit' }}>{nPicked && nPicked === pickable.length ? 'Clear all' : 'Select all'}</button>
        <button type="button" onClick={createOrder} disabled={!nPicked || busy} style={{ border: 'none', background: GOLD, color: '#fff', borderRadius: 18, padding: '8px 16px', fontSize: 13, fontWeight: 600, cursor: nPicked ? 'pointer' : 'default', opacity: nPicked && !busy ? 1 : 0.5, fontFamily: 'inherit' }}>Create order{nPicked ? ' with ' + nPicked : ''}</button>
      </div>}
      {historyOpen && <div style={{ marginTop: 12, paddingTop: 12, borderTop: line }}>
        {batches.length === 0 ? <div style={{ fontSize: 13, color: '#8a7e6b' }}>No engraver orders yet.</div> : [...batches].map((b, i) => ({ b, n: i + 1 })).reverse().map(({ b, n }) => {
          const list = (b.keys || []).map(k => (rows || []).find(r => r.key === k)).filter(Boolean);
          return <div key={b.id} style={{ border: line, borderRadius: 10, padding: '10px 12px', marginBottom: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 14, fontWeight: 600, flex: '1 1 160px' }}>Order {n} <span style={{ fontWeight: 400, color: '#777', fontSize: 12.5 }}>· {day(b.created_at)} · {list.length} brick{list.length === 1 ? '' : 's'}{b.note ? ' · ' + b.note : ''}</span></div>
              <button type="button" onClick={() => copyText('b' + b.id, list.map(r => r.name + '\n' + r.lines.join('\n')).join('\n\n'))} style={{ border: line, background: '#fff', borderRadius: 14, padding: '4px 10px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>{copied === 'b' + b.id ? 'Copied ✓' : 'Copy wording'}</button>
              <button type="button" onClick={() => exportRows(list, 'NSH-engraver-order-' + n)} style={{ border: line, background: '#fff', borderRadius: 14, padding: '4px 10px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>Download</button>
              <button type="button" onClick={() => deleteOrder(b, n)} style={{ border: 'none', background: 'transparent', color: '#a04545', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' }}>Delete</button>
            </div>
            <div style={{ fontSize: 12.5, color: '#6b5d4a', marginTop: 6, lineHeight: 1.5 }}>{list.map(r => r.name + (isDone(r) ? ' (fulfilled)' : '')).join(' · ') || 'Bricks no longer on the list'}</div>
          </div>;
        })}
      </div>}
    </div>

    <div style={{ height: 1, background: '#e4ded2', marginBottom: 18 }} />
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 }}>
      <div style={{ fontSize: 19, fontWeight: 600, color: '#1f1b16' }}>Brick records</div>
      <div style={{ fontSize: 13, color: '#777' }}>Newest first · <button type="button" onClick={() => exportRows(shown, 'NSH-brick-wording')} disabled={!shown.length} style={{ border: 'none', background: 'transparent', color: GOLD, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit', padding: 0, textDecoration: 'underline' }}>Download (.xlsx)</button></div>
    </div>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
      {tabs.map(([k, label]) => <button key={k} type="button" style={tab(status === k)} onClick={() => setStatus(k)}>{label}</button>)}
    </div>
    <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
      <select value={src} onChange={e => setSrc(e.target.value)} aria-label="Source" style={{ ...field, borderRadius: 20, padding: '9px 16px' }}>
        <option value="all">All sources</option>
        {sources.map(k => <option key={k} value={k}>{k} ({counts[k]})</option>)}
      </select>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or wording" style={{ ...field, borderRadius: 20, padding: '9px 16px' }} />
    </div>
    {err && <div role="alert" style={{ color: '#b3261e', marginBottom: 10 }}>{err}</div>}
    <div style={{ display: 'flex', justifyContent: 'flex-end', fontSize: 12.5, color: '#777', marginBottom: 8 }}>{shown.length} record{shown.length === 1 ? '' : 's'}</div>
    {rows === null ? <div role="status" style={{ color: '#8a7e6b' }}>Loading brick orders…</div> : shown.length === 0 ? <div style={{ color: '#8a7e6b' }}>No bricks match.</div> : <div style={{ display: 'grid', gap: 12 }}>
      {shown.map(r => {
        const stage = stageOf(r), done = stage === 'done', tag = stageTag[stage];
        const canPick = picking && stage === 'toorder';
        return <div key={r.key} style={{ background: '#fff', border: canPick && picked[r.key] ? '1px solid ' + GOLD : line, borderRadius: 14, padding: '12px 12px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
            {canPick
              ? <button type="button" onClick={() => setPicked(p => ({ ...p, [r.key]: !p[r.key] }))} aria-pressed={!!picked[r.key]} aria-label={'Include ' + r.name + ' in the order'} style={{ ...circle(false), borderColor: picked[r.key] ? GOLD : '#bdb3a1', background: picked[r.key] ? GOLD : '#fff' }}>{picked[r.key] && <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>}</button>
              : <button type="button" onClick={() => toggleDone(r)} aria-pressed={done} aria-label={done ? 'Mark as not fulfilled' : 'Mark as fulfilled'} title={done ? 'Fulfilled ' + day(fulfilled[r.key]) + ' (click to undo)' : 'Mark as fulfilled'} style={circle(done)}>{done && tickIcon}</button>}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: '#1f1b16' }}>{r.name}</div>
              <div style={{ fontSize: 12.5, color: '#777', marginTop: 2 }}>{brNo[r.key]} · {day(r.when)}</div>
              <div style={{ fontSize: 12.5, color: '#777' }}>{r.source}{r.source === 'Venue rental' && r.detail ? ' · ' + r.detail : ''}</div>
            </div>
            <span style={{ fontSize: 11, fontWeight: 600, borderRadius: 12, padding: '3px 10px', background: tag[1], color: tag[2], whiteSpace: 'nowrap' }}>{tag[0]}</span>
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 240px', background: '#f3eee5', borderRadius: 10, padding: '12px 12px 10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8, position: 'relative' }}>
                <span style={{ fontSize: 11.5, letterSpacing: '.06em', textTransform: 'uppercase', color: '#6b5d4a' }}>Engraving wording</span>
                {r.lines.length > 0 && <button type="button" onClick={() => copy(r)} title={copied === r.key ? 'Copied' : 'Copy wording'} aria-label="Copy wording" style={{ position: 'absolute', right: 0, top: -4, border: 'none', background: 'transparent', cursor: 'pointer', color: copied === r.key ? '#2e7d32' : GOLD, padding: 4, display: 'flex' }}>{copied === r.key ? tickIcon : copyIcon}</button>}
              </div>
              <div style={{ background: '#eadfc8', border: '1px solid #c9ad7a', borderRadius: 8, padding: '12px 10px', textAlign: 'center', fontSize: 13.5, lineHeight: 1.55, color: '#2a2620' }}>
                {r.lines.length ? r.lines.map((l, i) => <div key={i}>{l}</div>) : <span style={{ color: '#9a8d78' }}>No wording on file</span>}
              </div>
              {sizeText(r) && <div style={{ textAlign: 'center', fontSize: 12, color: '#6b5d4a', marginTop: 8 }}>{sizeText(r)}</div>}
            </div>
            <div style={{ flex: '1 1 140px', fontSize: 12.5, color: '#777' }}>
              <div>Payment</div>
              <div style={{ fontSize: 17, fontWeight: 700, color: '#1f1b16', margin: '2px 0 10px' }}>{r.amount == null ? 'Included' : money(r.amount)}</div>
              <div>Engraving order</div>
              <div style={{ color: '#2a2620', fontWeight: 500, margin: '2px 0 10px' }}>{orderOf[r.key] ? 'Order ' + orderOf[r.key] : 'Not yet assigned'}</div>
              <div>Came in on</div>
              <div style={{ color: '#2a2620', fontWeight: 500, marginTop: 2 }}>{r.form}</div>
              {done && <div style={{ marginTop: 10 }}>Fulfilled {day(fulfilled[r.key])}</div>}
            </div>
          </div>
        </div>;
      })}
    </div>}
  </div>;
}
