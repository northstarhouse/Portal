// Sponsors > Auction Items: keep track of in-kind items donated for auctions. Who gave it (optionally linked to a
// sponsor), its estimated value, which event's auction, where it stands (Pledged > Received > Sold / Unsold / Returned),
// what it sold for and to whom, and whether the donor has been thanked. Data: auction_items (migrations_manual/auction_items.sql).
const AI_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', AI_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const GOLD = '#886c44';
const UI = "'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif"; // titles and labels; big numbers stay in Cardo
const api = (path, init = {}) => fetch(AI_URL + '/rest/v1/' + path, { ...init, headers: { apikey: AI_KEY, Authorization: 'Bearer ' + AI_KEY, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) } })
  .then(async r => { const t = await r.text(); const d = t ? JSON.parse(t) : null; if (!r.ok) throw new Error((d && d.message) || 'Request failed'); return d; });

const STATUSES = ['Pledged', 'Received', 'Sold', 'Unsold', 'Returned'];
const TONE = { Pledged: ['#fff8e1', '#8a6200'], Received: ['#e8f5e9', '#2e7d32'], Sold: ['#e3f2fd', '#1565c0'], Unsold: ['#f3e5f5', '#6a1b9a'], Returned: ['#eceff1', '#546e7a'] };
const usd = (n) => n == null || n === '' ? '—' : Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: Number(n) % 1 ? 2 : 0 });
const empty = { item: '', description: '', donor: '', sponsor_id: '', donor_contact: '', est_value: '', event: '', status: 'Pledged', received_date: '', sold_amount: '', winner: '', acknowledged: false, notes: '', donor_address: '', received_item: '', received_cost: '', category: '' };

// Splits "Street, City, ST 12345" (or lines) into the donor record's mailing fields.
function parseAddr(text) {
  if (!text || !text.trim()) return null;
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const m = (v) => v.match(/^([A-Za-z]{2})\.?\s+(\d{5}(-\d{4})?)$/);
  if (lines.length === 1) {
    const parts = lines[0].split(',').map(x => x.trim()).filter(Boolean);
    const mm = parts.length >= 3 && m(parts[parts.length - 1]);
    if (mm) return { line1: parts.slice(0, -2).join(', '), line2: '', city: parts[parts.length - 2], state: mm[1].toUpperCase(), zip: mm[2] };
    return { line1: lines[0], line2: '', city: '', state: '', zip: '' };
  }
  const last = lines[lines.length - 1].match(/^(.*?),?\s*([A-Za-z]{2})\.?\s+(\d{5}(-\d{4})?)$/);
  if (last) return { line1: lines[0], line2: lines.slice(1, -1).join(', '), city: last[1].trim(), state: last[2].toUpperCase(), zip: last[3] };
  return { line1: lines[0], line2: lines.slice(1).join(', '), city: '', state: '', zip: '' };
}
const POSTABLE = ['Received', 'Sold', 'Unsold'];
const canPost = (it) => !it.donation_id && POSTABLE.includes(it.status) && String(it.received_item || '').trim() && it.received_cost != null && it.received_cost !== '';
// Adds the received item to Donations as an In-Kind gift (finding or creating the donor), and records the link on the item.
async function postToDonations(it, sponsors) {
  const sp = it.sponsor_id ? (sponsors || []).find(x => String(x.id) === String(it.sponsor_id)) : null;
  const name = String(it.donor || (sp && sp['Business Name']) || '').trim();
  if (!name) throw new Error('Add the donor name before this can go to Donations.');
  const addr = parseAddr(it.donor_address);
  const mailing = addr ? { mailing_address_line1: addr.line1 || null, mailing_address_line2: addr.line2 || null, mailing_city: addr.city || null, mailing_state: addr.state || null, mailing_zip: addr.zip || null } : {};
  const found = await api('donors?formal_name=ilike.' + encodeURIComponent(name.replace(/[%_*,()]/g, '')) + '&select=id,mailing_address_line1&limit=1');
  let donorId;
  if (found && found.length) {
    donorId = found[0].id;
    if (addr && !found[0].mailing_address_line1) await api('donors?id=eq.' + donorId, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(Object.assign({ address: it.donor_address }, mailing)) });
  } else {
    const contact = String(it.donor_contact || '');
    const email = (contact.match(/[^\s,;·<>]+@[^\s,;·<>]+\.[A-Za-z]{2,}/) || [])[0] || null;
    const phone = (contact.match(/\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/) || [])[0] || null;
    const created = await api('donors', { method: 'POST', body: JSON.stringify(Object.assign({ formal_name: name, email, phone, address: it.donor_address || null }, mailing)) });
    donorId = created[0].id;
  }
  const cost = Number(it.received_cost);
  const gift = await api('donations', { method: 'POST', body: JSON.stringify({ donor_id: donorId, amount: cost, date: it.received_date || new Date().toISOString().slice(0, 10), type: 'In-Kind Gift', acknowledged: !!it.acknowledged, acknowledgment_type: 'In-Kind Donation', in_kind_description: String(it.received_item).trim(), in_kind_value: cost, event_name: it.event || null, donation_notes: 'Auction item: ' + String(it.received_item).trim() + (it.event ? ' (' + it.event + ')' : '') }) });
  await api('auction_items?id=eq.' + it.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ donation_id: gift[0].id }) });
  return gift[0].id;
}

function ItemModal({ entry, sponsors, events, onClose, onSaved }) {
  const [f, setF] = React.useState(() => {
    const base = { ...empty, ...Object.fromEntries(Object.entries(entry || {}).map(([k, v]) => [k, v == null ? (k === 'acknowledged' ? false : '') : v])) };
    const sc = splitContact(base.donor_contact), ad = parseAddr(base.donor_address) || {};
    return { ...base, c_name: sc.person, c_email: sc.email, c_phone: sc.phone, a_line1: ad.line1 || '', a_line2: ad.line2 || '', a_city: ad.city || '', a_state: ad.state || '', a_zip: ad.zip || '' };
  });
  const [busy, setBusy] = React.useState(false), [err, setErr] = React.useState('');
  const set = (k, v) => setF(p => ({ ...p, [k]: v }));
  // picking a sponsor fills in the donor name and contact
  function pickSponsor(id) {
    const s = sponsors.find(x => String(x.id) === String(id));
    setF(p => {
      if (!s) return { ...p, sponsor_id: id };
      const ad = parseAddr(s['Mailing Address'] || s.MailingAddress || '') || {};
      const keep = (cur, v) => cur || v || '';
      return { ...p, sponsor_id: id, donor: s['Business Name'] || p.donor, c_name: keep(p.c_name, s['Main Contact']), c_email: keep(p.c_email, s['Email Address']),
        a_line1: keep(p.a_line1, ad.line1), a_line2: keep(p.a_line2, ad.line2), a_city: keep(p.a_city, ad.city), a_state: keep(p.a_state, ad.state), a_zip: keep(p.a_zip, ad.zip) };
    });
  }
  async function save() {
    if (!f.item.trim()) { setErr('Add the item.'); return; }
    if (f.c_email.trim() && !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(f.c_email.trim())) { setErr('That email address does not look right.'); return; }
    if (f.a_state.trim() && !/^[A-Za-z]{2}$/.test(f.a_state.trim())) { setErr('State should be 2 letters, like CA.'); return; }
    if (f.a_zip.trim() && !/^\d{5}(-\d{4})?$/.test(f.a_zip.trim())) { setErr('ZIP should be 5 digits (or ZIP+4).'); return; }
    const contact = [f.c_name.trim(), f.c_email.trim(), f.c_phone.trim()].filter(Boolean).join(', ');
    const cityLine = [f.a_city.trim(), [f.a_state.trim().toUpperCase(), f.a_zip.trim()].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const address = [f.a_line1.trim(), f.a_line2.trim(), cityLine].filter(Boolean).join('\n');
    setBusy(true); setErr('');
    const num = (v) => v === '' || v == null ? null : parseFloat(String(v).replace(/[$,]/g, ''));
    const row = { item: f.item.trim(), description: f.description.trim() || null, donor: f.donor.trim() || null, sponsor_id: f.sponsor_id ? Number(f.sponsor_id) : null, donor_contact: contact || null,
      est_value: num(f.est_value), event: f.event.trim() || null, status: f.status, received_date: f.received_date || null, sold_amount: num(f.sold_amount), winner: f.winner.trim() || null, acknowledged: !!f.acknowledged, notes: f.notes.trim() || null,
      category: f.category || null, donor_address: address || null, received_item: f.received_item.trim() || null, received_cost: num(f.received_cost) };
    try {
      const saved = entry && entry.id ? await api('auction_items?id=eq.' + entry.id, { method: 'PATCH', body: JSON.stringify(row) }) : await api('auction_items', { method: 'POST', body: JSON.stringify(row) });
      // A gift already added to Donations keeps its event and item in step with this item, so the thank-you letter says where it was used.
      if (entry && entry.donation_id) {
        const sync = { event_name: row.event };
        if (row.received_item) sync.in_kind_description = row.received_item;
        try { await api('donations?id=eq.' + entry.donation_id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(sync) }); } catch (e2) { /* the item itself is saved; the donation can be edited there */ }
      }
      onSaved(saved && saved[0]);
    } catch (e) { setErr(e.message); setBusy(false); }
  }
  const inp = { width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #e0d8cc', borderRadius: 7, fontSize: 13, fontFamily: 'inherit' };
  const lab = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: 0.4 };
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', zIndex: 1011, display: 'flex', alignItems: 'stretch', justifyContent: 'flex-end' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', width: 520, maxWidth: '100vw', height: '100%', overflowY: 'auto', boxSizing: 'border-box', padding: '24px 28px', boxShadow: '-4px 0 32px rgba(0,0,0,0.12)', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontFamily: UI, fontSize: 17, fontWeight: 600, color: '#2a2420' }}>{entry && entry.id ? 'Edit auction item' : 'Add auction item'}</div>
        <div style={{ background: '#fff', border: '1px solid #e0d8cc', borderRadius: 12, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontFamily: UI, fontSize: 14, fontWeight: 600, color: '#2a2420' }}>Official item received</div>
          <div style={{ fontSize: 12, color: '#7a6a4f', lineHeight: 1.45 }}>Once this and its cost are filled in and the status is Received, the gift is added to Donations as an In-Kind gift, ready for the thank-you letter.</div>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
            <label style={lab}>Item description<input style={inp} value={f.received_item} onChange={e => set('received_item', e.target.value)} placeholder="Describe what was actually received" /></label>
            <label style={lab}>Cost / value<input style={inp} value={f.received_cost} onChange={e => set('received_cost', e.target.value)} placeholder="$0" /></label>
          </div>
          {entry && entry.donation_id && <div style={{ fontSize: 12, fontWeight: 700, color: '#2e7d32' }}>✓ Already added to Donations</div>}
        </div>
        <label style={lab}>Item<input style={inp} value={f.item} onChange={e => set('item', e.target.value)} placeholder="e.g. Weekend stay at Tahoe cabin" /></label>
        <label style={lab}>Description<textarea style={{ ...inp, minHeight: 60 }} value={f.description} onChange={e => set('description', e.target.value)} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
          <label style={lab}>Sponsor (optional)<select style={inp} value={f.sponsor_id} onChange={e => pickSponsor(e.target.value)}><option value="">Not a sponsor</option>{sponsors.slice().sort((a, b) => String(a['Business Name'] || '').localeCompare(String(b['Business Name'] || ''))).map(s => <option key={s.id} value={s.id}>{s['Business Name']}</option>)}</select></label>
          <label style={lab}>Donor<input style={inp} value={f.donor} onChange={e => set('donor', e.target.value)} /></label>
          <label style={{ ...lab, gridColumn: '1 / -1' }}>Contact name<input style={inp} value={f.c_name} onChange={e => set('c_name', e.target.value)} /></label>
          <label style={{ ...lab, gridColumn: '1 / -1' }}>Donor email<input style={inp} type="email" value={f.c_email} onChange={e => set('c_email', e.target.value)} placeholder="name@example.com" /></label>
          <label style={{ ...lab, gridColumn: '1 / -1' }}>Donor phone<input style={inp} type="tel" value={f.c_phone} onChange={e => set('c_phone', e.target.value)} placeholder="(555) 555-5555" /></label>
          <label style={{ ...lab, gridColumn: '1 / -1' }}>Street address<input style={inp} value={f.a_line1} onChange={e => set('a_line1', e.target.value)} placeholder="123 Main St" autoComplete="address-line1" /></label>
          <label style={{ ...lab, gridColumn: '1 / -1' }}>Apt, suite or PO box (optional)<input style={inp} value={f.a_line2} onChange={e => set('a_line2', e.target.value)} autoComplete="address-line2" /></label>
          <div style={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '2fr 70px 1fr', gap: 10 }}>
            <label style={lab}>City<input style={inp} value={f.a_city} onChange={e => set('a_city', e.target.value)} autoComplete="address-level2" /></label>
            <label style={lab}>State<input style={{ ...inp, textTransform: 'uppercase' }} maxLength={2} value={f.a_state} onChange={e => set('a_state', e.target.value)} placeholder="CA" autoComplete="address-level1" /></label>
            <label style={lab}>ZIP<input style={inp} inputMode="numeric" maxLength={10} value={f.a_zip} onChange={e => set('a_zip', e.target.value)} placeholder="95945" autoComplete="postal-code" /></label>
          </div>
          <label style={lab}>Estimated value<input style={inp} value={f.est_value} onChange={e => set('est_value', e.target.value)} placeholder="$0" /></label>
          <label style={lab}>Category<select style={inp} value={f.category} onChange={e => set('category', e.target.value)}><option value="">Choose a category</option>{CATEGORIES.map(c => <option key={c[0]} value={c[0]}>{c[0]}</option>)}</select></label>
          <label style={lab}>Event / auction<input style={inp} list="ai-events" value={f.event} onChange={e => set('event', e.target.value)} /><datalist id="ai-events">{events.map(ev => <option key={ev} value={ev} />)}</datalist></label>
          <label style={lab}>Status<select style={inp} value={f.status} onChange={e => set('status', e.target.value)}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select></label>
          <label style={lab}>Date received<input style={inp} type="date" value={f.received_date} onChange={e => set('received_date', e.target.value)} /></label>
          <label style={lab}>Sold for<input style={inp} value={f.sold_amount} onChange={e => set('sold_amount', e.target.value)} placeholder="$0" /></label>
          <label style={lab}>Winning bidder<input style={inp} value={f.winner} onChange={e => set('winner', e.target.value)} /></label>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}><input type="checkbox" checked={!!f.acknowledged} onChange={e => set('acknowledged', e.target.checked)} /> Donor thanked / acknowledged</label>
        {err && <div style={{ color: '#b3261e', fontSize: 13 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" disabled={busy} onClick={save} style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 8, padding: '8px 20px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>{busy ? 'Saving…' : 'Save'}</button>
          <button type="button" onClick={onClose} style={{ background: '#f0ece6', color: '#666', border: 'none', borderRadius: 8, padding: '8px 16px', fontSize: 13, cursor: 'pointer' }}>Cancel</button>
          {entry && entry.id && <button type="button" onClick={async () => { if (!window.confirm('Delete "' + entry.item + '"?')) return; try { await api('auction_items?id=eq.' + entry.id, { method: 'DELETE' }); onSaved(null); } catch (e) { setErr(e.message); } }} style={{ marginLeft: 'auto', background: 'none', color: '#a04545', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Delete</button>}
        </div>
      </div>
    </div>
  );
}

// Receipts and other files on one item. Stored on the item (auction_items.attachments), uploaded to the Drive folder
// "Auction Item Attachments" through the auction-attachments function, and opened in a Portal viewer (no Drive access needed).
function ItemAttachments({ it, onChange, bare }) {
  const H = { apikey: AI_KEY, Authorization: 'Bearer ' + AI_KEY };
  const list = Array.isArray(it.attachments) ? it.attachments : [];
  const [busy, setBusy] = React.useState(false), [err, setErr] = React.useState(''), [viewer, setViewer] = React.useState(null);
  const inputRef = React.useRef(null);
  const kind = (m) => /pdf/i.test(m) ? 'PDF' : /^image\//i.test(m) ? 'IMG' : /sheet|excel|csv/i.test(m) ? 'XLS' : /word|document/i.test(m) ? 'DOC' : 'FILE';
  const uploadOne = (file) => new Promise((resolve, reject) => {
    if (file.size > 20 * 1024 * 1024) { reject(new Error(file.name + ' is over 20 MB.')); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const mime = file.type || 'application/octet-stream';
      fetch(AI_URL + '/functions/v1/auction-attachments', { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: new Date().toISOString().slice(0, 10) + ' - ' + (it.item || 'Item') + ' - ' + file.name, mimeType: mime, base64: String(reader.result).split(',')[1] }) })
        .then(r => r.json()).then(res => {
          if (!res.success) { reject(new Error(res.error || 'Upload failed')); return; }
          let by = ''; try { by = localStorage.getItem('nsh-app-email') || ''; } catch (e) {}
          resolve({ name: file.name, file_id: res.fileId, mime_type: mime, uploaded_by: by, added: new Date().toISOString() });
        }).catch(reject);
    };
    reader.onerror = () => reject(new Error('Could not read ' + file.name + '.'));
    reader.readAsDataURL(file);
  });
  async function save(next) {
    await api('auction_items?id=eq.' + it.id, { method: 'PATCH', body: JSON.stringify({ attachments: next }) });
    onChange(next);
  }
  async function pick(e) {
    const files = Array.from(e.target.files || []); e.target.value = '';
    if (!files.length) return;
    setBusy(true); setErr('');
    try {
      let next = list.slice();
      for (const f of files) { next = next.concat([await uploadOne(f)]); await save(next); }
    } catch (ex) { setErr(ex.message || 'Upload failed'); }
    setBusy(false);
  }
  const remove = async (a) => {
    if (!window.confirm('Remove "' + a.name + '" from this item? The file itself stays in the Drive folder.')) return;
    try { await save(list.filter(x => x.file_id !== a.file_id)); } catch (ex) { setErr(ex.message); }
  };
  const open = (a) => {
    setViewer({ name: a.name, mime: a.mime_type || '', loading: true });
    fetch(AI_URL + '/functions/v1/auction-attachments?fileId=' + encodeURIComponent(a.file_id), { headers: H })
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
      .then(blob => setViewer({ name: a.name, mime: blob.type || a.mime_type || '', url: URL.createObjectURL(blob) }))
      .catch(() => setViewer({ name: a.name, error: true }));
  };
  const closeViewer = () => setViewer(v => { if (v && v.url) URL.revokeObjectURL(v.url); return null; });
  const canShow = viewer && viewer.url && (/pdf/i.test(viewer.mime) || /^image\//i.test(viewer.mime) || /^text\//i.test(viewer.mime));
  return (
    <div style={bare ? { marginTop: 10 } : { background: '#fff', border: '1px solid #ece4d6', borderRadius: 10, padding: '12px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: list.length || err ? 8 : 0 }}>
        <div style={{ fontFamily: UI, fontSize: 13, fontWeight: 600, color: '#2a2420' }}>{bare ? 'Receipts' : 'Receipts & attachments'}</div>
        {list.length > 0 && <span style={{ fontSize: 11, color: '#999' }}>{list.length} file{list.length === 1 ? '' : 's'}</span>}
        <button type="button" disabled={busy} onClick={() => inputRef.current && inputRef.current.click()} style={{ marginLeft: 'auto', background: '#fff', border: '1px solid ' + GOLD, borderRadius: 8, padding: '4px 12px', fontSize: 12, fontWeight: 600, color: GOLD, cursor: busy ? 'default' : 'pointer' }}>{busy ? 'Uploading…' : '+ Add attachment'}</button>
        <input ref={inputRef} type="file" multiple onChange={pick} style={{ display: 'none' }} />
      </div>
      {err && <div style={{ fontSize: 12, color: '#b3261e', marginBottom: 6 }}>{err}</div>}
      {list.length === 0 && !err && <div style={{ fontSize: 12, color: '#aaa', fontStyle: 'italic', marginTop: 6 }}>No receipts or files yet.</div>}
      {list.map(a => (
        <div key={a.file_id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 10px', background: '#faf6ef', border: '1px solid #f0e8da', borderRadius: 8, marginBottom: 5, fontSize: 13 }}>
          <span style={{ fontSize: 10, fontWeight: 700, color: GOLD, border: '1px solid ' + GOLD, borderRadius: 5, padding: '1px 5px', flexShrink: 0 }}>{kind(a.mime_type || '')}</span>
          <button type="button" onClick={() => open(a)} title="Open in the Portal" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#5e4a2c', fontSize: 13, textAlign: 'left', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</button>
          <button type="button" onClick={() => remove(a)} title="Remove" style={{ background: 'none', border: 'none', color: '#b0a590', cursor: 'pointer', fontSize: 16, lineHeight: 1, padding: 0 }}>×</button>
        </div>
      ))}
      {viewer && (
        <div onClick={closeViewer} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 900, height: '88vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderBottom: '1px solid #eee' }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: '#2a2420', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{viewer.name}</div>
              {viewer.url && <a href={viewer.url} download={viewer.name} style={{ fontSize: 12, fontWeight: 600, color: GOLD, textDecoration: 'none' }}>Download</a>}
              <button type="button" onClick={closeViewer} style={{ background: '#f0ece6', border: 'none', borderRadius: 8, padding: '4px 12px', fontSize: 13, cursor: 'pointer' }}>Close</button>
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f6f3ee' }}>
              {viewer.loading ? <div style={{ color: '#999', fontSize: 13 }}>Loading…</div>
                : viewer.error ? <div style={{ color: '#b3261e', fontSize: 13 }}>Could not open this file.</div>
                : canShow ? (/^image\//i.test(viewer.mime) ? <img src={viewer.url} alt={viewer.name} style={{ maxWidth: '100%', maxHeight: '100%' }} /> : <iframe title={viewer.name} src={viewer.url} style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }} />)
                : <div style={{ color: '#666', fontSize: 13, textAlign: 'center' }}>This file type can't be previewed here.<br />Use Download above to open it.</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// The saved item, read-only, shown when its row is clicked. Edit opens the form; the value can be edited in place.
const ICON = { stroke: GOLD, fill: 'none', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' };
const Ico = ({ d, size = 26 }) => <svg width={size} height={size} viewBox="0 0 24 24" {...ICON}>{d}</svg>;
const ICO_PERSON = <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></>;
const ICO_MAIL = <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 7 9-7" /></>;
const ICO_PIN = <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>;
const ICO_COINS = <><ellipse cx="9" cy="6" rx="6" ry="2.6" /><path d="M3 6v4c0 1.4 2.7 2.6 6 2.6s6-1.2 6-2.6V6M3 10v4c0 1.4 2.7 2.6 6 2.6s6-1.2 6-2.6v-4" /><path d="M15 11.5c3 .1 6 1.2 6 2.6v4c0 1.4-2.7 2.6-6 2.6s-6-1.2-6-2.6" /></>;
const ICO_SPROUT = <><path d="M12 21v-9" /><path d="M12 12C12 8 9 5.5 4 5.5c0 4.5 3 6.5 8 6.5z" /><path d="M12 14c0-3.5 2.5-6 7-6 0 4-2.5 6-7 6z" /></>;
const ICO_CAL = <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4" /></>;
const ICO_SEARCH = <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>;
const ICO_GIFT = <><rect x="3" y="9" width="18" height="12" rx="1" /><path d="M12 9v12M3 13h18M12 9c-3 0-5-1-5-3s3-3 5 3c2-6 5-5 5-3s-2 3-5 3z" /></>;

// What kind of item it is. The drop-down on the form and the icon on each item come from this list.
const CATEGORIES = [
  ['Tickets & Passes', 'Concert tickets, skating passes, admission', <><path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z" /><path d="M14.5 7v10" strokeDasharray="2 2" /></>],
  ['Alcohol', 'Wine, beer, spirits', <><path d="M8 3h8l-.5 6a3.5 3.5 0 0 1-7 0z" /><path d="M12 12.5V20M8.5 20h7" /></>],
  ['Gift Cards & Certificates', 'Restaurant, retail, bakery gift cards', <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h3" /></>],
  ['Physical Items', 'Gift baskets, merchandise, products', ICO_GIFT],
  ['Experiences', 'Wine tastings, private tours, workshops', <><path d="M11 3l1.8 5.2L18 10l-5.2 1.8L11 17l-1.8-5.2L4 10l5.2-1.8z" /><path d="M19 15v4M17 17h4" /></>],
  ['Professional Services', 'Photography, consulting, landscaping', <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18" /></>],
  ['Food & Dining', 'Catering, baked goods, dining packages', <><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10" /><path d="M17 3c-2 2-2.5 5-2.5 8H17v10" /></>],
  ['Travel & Accommodations', 'Hotel stays, vacation rentals', <><path d="M3 19v-10M3 15h18v4M21 15v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="12" r="1.5" /></>],
  ['Art & Collectibles', 'Paintings, sculptures, antiques', <><path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2s0-2 1.5-2h2a3 3 0 0 0 3-3A9 9 0 0 0 12 3z" /><circle cx="8" cy="10" r="1" /><circle cx="12" cy="7.5" r="1" /><circle cx="16" cy="10" r="1" /></>],
  ['Health & Wellness', 'Spa treatments, massages, fitness packages', <><path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" /><path d="M6 12h3l1.5-2.5 2 5L14 12h4" /></>],
  ['Flowers & Plants', 'Bouquets, plants, garden arrangements', <><circle cx="12" cy="7.5" r="1.6" /><circle cx="12" cy="3.8" r="1.9" /><circle cx="12" cy="11.2" r="1.9" /><circle cx="8.3" cy="7.5" r="1.9" /><circle cx="15.7" cy="7.5" r="1.9" /><path d="M12 13.5V21" /><path d="M12 18c-3.2 0-5-1.6-5-4 3.2 0 5 1.6 5 4z" /><path d="M12 16.5c2.8 0 4.5-1.4 4.5-3.5-2.8 0-4.5 1.4-4.5 3.5z" /></>],
  ['Monetary Contributions', 'Cash donations, event sponsorships', <><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6.5 12h.01M17.5 12h.01" /></>],
  ['Other', 'Miscellaneous donations', <><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5L12 12l8-4.5M12 12v9" /></>],
];
const catIcon = (name) => { const c = CATEGORIES.find(x => x[0] === name); return c ? c[2] : null; };
// "Anne Starr, anne@x.com (209) 747-7733" -> { person, email }
function splitContact(c) {
  const text = String(c || '');
  const email = (text.match(/[^\s,;·<>]+@[^\s,;·<>]+\.[A-Za-z]{2,}/) || [])[0] || '';
  const person = text.replace(email, '').replace(/\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/, '').replace(/[,;·]+/g, ' ').replace(/\s+/g, ' ').trim();
  const phone = (text.match(/\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/) || [])[0] || '';
  return { person, email, phone };
}
// One click-to-edit value: shows the saved text; click it to change it, Enter (or clicking away) saves, Esc cancels.
function EditCell({ raw, display, kind, options, onSave, multiline }) {
  const [on, setOn] = React.useState(false);
  const [v, setV] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const start = () => { setV(raw == null ? '' : String(raw)); setOn(true); };
  const done = async (commit) => {
    if (!on) return; setOn(false);
    if (!commit || v === (raw == null ? '' : String(raw))) return;
    setBusy(true); try { await onSave(v); } finally { setBusy(false); }
  };
  const inp = { width: '100%', boxSizing: 'border-box', padding: '4px 7px', border: '1px solid ' + GOLD, borderRadius: 6, fontSize: 12, fontFamily: 'inherit', background: '#fffdf8' };
  if (on) {
    if (kind === 'select') return <select autoFocus value={v} onChange={e => setV(e.target.value)} onBlur={() => done(true)} style={inp}><option value="">—</option>{(options || []).map(o => <option key={o} value={o}>{o}</option>)}</select>;
    if (multiline) return <textarea autoFocus rows={3} value={v} onChange={e => setV(e.target.value)} onBlur={() => done(true)} onKeyDown={e => { if (e.key === 'Escape') done(false); }} style={{ ...inp, resize: 'vertical' }} />;
    return <input autoFocus type={kind === 'date' ? 'date' : 'text'} value={v} onChange={e => setV(e.target.value)} onBlur={() => done(true)} onKeyDown={e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); }} style={inp} />;
  }
  const has = display !== '' && display != null;
  return <span onClick={start} title="Click to edit" style={{ cursor: 'pointer', display: 'block', minHeight: 16, borderRadius: 4, opacity: busy ? 0.5 : 1, color: has ? 'inherit' : '#b5a98f', fontStyle: has ? 'normal' : 'italic', whiteSpace: multiline ? 'pre-wrap' : undefined }}>{has ? display : 'Add'}</span>;
}
function ItemDetails({ it, sponsors, onEdit, onAttachments, onField, Notes }) {
  const sponsor = it.sponsor_id ? sponsors.find(s => String(s.id) === String(it.sponsor_id)) : null;
  const day = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  const t = TONE[it.status] || TONE.Pledged;
  const { person, email, phone } = splitContact(it.donor_contact);
  const donorName = it.donor || (sponsor && sponsor['Business Name']) || '';
  const received = POSTABLE.includes(it.status);
  const card = { background: '#fff', border: '1px solid #e0d8cc', borderRadius: 10, padding: '14px 18px' };
  const head = (title) => <div style={{ fontFamily: UI, fontSize: 14, fontWeight: 600, color: '#2a2420', paddingBottom: 8, marginBottom: 2, borderBottom: '2px solid ' + GOLD }}>{title}</div>;
  // label on the left, value on the right, thin line between rows; rows with no value are left out
  // Every row can be edited in place: [label, shown text, how to save (field name or a function), kind, raw value for the editor, options]
  const num = (v) => v === '' || v == null ? null : (isNaN(parseFloat(String(v).replace(/[$,]/g, ''))) ? null : parseFloat(String(v).replace(/[$,]/g, '')));
  const contactWith = (part, v) => { const c = { person, email, phone }; c[part] = String(v).trim(); return [c.person, c.email, c.phone].filter(Boolean).join(', ') || null; };
  const table = (rows) => rows.map(([k, shown, save, kind, raw, opts], i) =>
    <div key={k} style={{ display: 'grid', gridTemplateColumns: '130px 1fr', gap: 12, padding: '9px 0', borderTop: i ? '1px solid #efe9de' : 'none', fontSize: 12 }}>
      <div style={{ color: '#777' }}>{k}</div>
      <div style={{ color: '#2a2420', overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{save ? <EditCell raw={raw !== undefined ? raw : shown} display={shown} kind={kind} options={opts} multiline={kind === 'area'} onSave={(v) => typeof save === 'function' ? save(v) : onField({ [save]: kind === 'money' ? num(v) : (String(v).trim() || null) })} /> : shown}</div>
    </div>);
  return (
    <div style={{ padding: '2px 20px 20px 30px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <span style={{ fontSize: 11, color: '#999' }}>{it.updated_at ? 'Updated ' + new Date(it.updated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + (it.updated_by ? ' · ' + it.updated_by : '') : ''}</span>
        <button type="button" onClick={onEdit} style={{ background: 'none', border: '1px solid ' + GOLD, borderRadius: 8, padding: '3px 14px', color: GOLD, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Edit</button>
      </div>
      <div style={{ background: t[0], border: '1px solid ' + t[1] + '33', borderRadius: 10, padding: '10px 16px' }}>
        <div style={{ fontFamily: UI, fontSize: 13, fontWeight: 600, color: t[1] }}>{received ? '✓ Item Received' : it.status}</div>
        <div style={{ fontSize: 11, color: t[1], opacity: 0.8 }}>{it.acknowledged ? 'Donor thanked' : (received ? 'Not thanked yet' : '')}</div>
      </div>
      <div style={card}>
        {head('Gift details')}
        {table([['Description', it.description || it.item, 'description', 'area', it.description || it.item], ['Category', it.category || '', 'category', 'select', it.category || '', CATEGORIES.map(c => c[0])], ['Estimated value', it.est_value != null ? usd(it.est_value) : '', 'est_value', 'money', it.est_value], ['Event / auction', it.event || '', 'event', 'text', it.event || ''],
          ['Date received', day(it.received_date), 'received_date', 'date', it.received_date || ''], ['Sold for', it.sold_amount != null ? usd(it.sold_amount) : '', 'sold_amount', 'money', it.sold_amount], ['Winning bidder', it.winner || '', 'winner', 'text', it.winner || '']])}
      </div>
      <div style={card}>
        {head('Donor')}
        {table([['Donor', donorName, 'donor', 'text', it.donor || donorName], ['Contact', person, (v) => onField({ donor_contact: contactWith('person', v) }), 'text', person], ['Email', email, (v) => onField({ donor_contact: contactWith('email', v) }), 'text', email], ['Phone', phone, (v) => onField({ donor_contact: contactWith('phone', v) }), 'text', phone], ['Address', it.donor_address || '', 'donor_address', 'area', it.donor_address || '']])}
      </div>
      <div style={{ ...card, background: it.donation_id ? '#e3ecd9' : '#fff', borderColor: it.donation_id ? '#cfdcc1' : '#e0d8cc' }}>
        {head('Official item received')}
        {table([['Item description', it.received_item || '', 'received_item', 'text', it.received_item || ''], ['Cost / value', it.received_cost != null ? usd(it.received_cost) : '', 'received_cost', 'money', it.received_cost], ...(it.donation_id ? [['In Donations', '✓ Added as an In-Kind gift']] : [])])}
        {!it.donation_id && <div style={{ fontSize: 12, color: '#777', padding: '9px 0 0', borderTop: it.received_item || it.received_cost != null ? '1px solid #efe9de' : 'none', marginTop: it.received_item || it.received_cost != null ? 0 : 0 }}>{canPost(it) ? 'Adding to Donations…' : 'Fill in the item and cost (Edit) and set the status to Received to add it to Donations.'}</div>}
      </div>
      <div style={card}>
        {head('Notes')}
        {Notes ? <Notes itemId={it.id} name={it.item || it.description || donorName} /> : null}
      </div>
      <div style={card}>
        {head('Attachments')}
        <ItemAttachments it={it} onChange={onAttachments} bare />
      </div>
    </div>
  );
}

export function AuctionItemsPanel({ sponsors, navigate, slot, Notes }) {
  const [items, setItems] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [editing, setEditing] = React.useState(null);
  const [openId, setOpenId] = React.useState(null); // item shown as saved (read-only) below its row
  const [event, setEvent] = React.useState('');
  const [status, setStatus] = React.useState('');
  const [q, setQ] = React.useState('');
  // An item added to Donations is marked thanked on its own once its gift has been thanked there (letter mailed, emailed or marked done).
  const syncThanked = async (list) => {
    const pending = (list || []).filter(x => x.donation_id && !x.acknowledged);
    if (!pending.length) return list;
    try {
      const gifts = await api('donations?select=id,acknowledged,acknowledgment_status&id=in.(' + pending.map(x => x.donation_id).join(',') + ')');
      const done = new Set((gifts || []).filter(g => g.acknowledged === true || String(g.acknowledged).toUpperCase() === 'TRUE' || ['mailed', 'email_sent', 'done'].includes(g.acknowledgment_status)).map(g => String(g.id)));
      const ids = pending.filter(x => done.has(String(x.donation_id))).map(x => x.id);
      if (!ids.length) return list;
      await api('auction_items?id=in.(' + ids.join(',') + ')', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ acknowledged: true }) });
      return list.map(x => ids.includes(x.id) ? { ...x, acknowledged: true } : x);
    } catch (e) { return list; }
  };
  const load = () => api('auction_items?select=*&order=created_at.desc').then(syncThanked).then(d => { setItems(d || []); setErr(''); }).catch(e => { setItems([]); setErr(/auction_items/.test(e.message) ? 'The auction items list is not set up yet.' : e.message); });
  React.useEffect(() => { load(); }, []);
  const all = items || [];
  const events = Array.from(new Set(all.map(i => i.event).filter(Boolean))).sort();
  const needle = q.trim().toLowerCase();
  const shown = all.filter(i => (!event || i.event === event) && (!status || i.status === status) && (!needle || JSON.stringify([i.item, i.description, i.donor, i.winner, i.notes]).toLowerCase().includes(needle)));
  const sum = (list, k) => list.reduce((s, i) => s + (Number(i[k]) || 0), 0);
  async function tryPost(row) {
    if (!canPost(row)) return;
    try { await postToDonations(row, sponsors); } catch (e) { setErr(e.message || 'Could not add to Donations.'); }
  }
  // Saves one value edited in place on the details page; a received item with its cost still goes to Donations on its own.
  async function saveField(it, patch) {
    setItems(prev => prev.map(x => x.id === it.id ? { ...x, ...patch } : x));
    try {
      await api('auction_items?id=eq.' + it.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });
      if (it.donation_id && ('event' in patch || 'received_item' in patch)) {
        const sync = {}; if ('event' in patch) sync.event_name = patch.event; if (patch.received_item) sync.in_kind_description = patch.received_item;
        try { await api('donations?id=eq.' + it.donation_id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(sync) }); } catch (e2) { /* the item is saved; the donation can be edited there */ }
      }
      await tryPost({ ...it, ...patch }); load();
    } catch (e) { setErr(e.message); load(); }
  }
  async function setItemStatus(it, value) {
    setItems(prev => prev.map(x => x.id === it.id ? { ...x, status: value } : x));
    try { await api('auction_items?id=eq.' + it.id, { method: 'PATCH', body: JSON.stringify({ status: value }) }); await tryPost({ ...it, status: value }); load(); } catch (e) { setErr(e.message); load(); }
  }
  const stat = (label, value, icon) => <div style={{ background: '#fff', border: '1px solid #ece4d6', borderRadius: 12, padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 1px 3px rgba(80,60,30,.05)' }}><div style={{ flexShrink: 0 }}><Ico d={icon} size={22} /></div><div><div style={{ fontSize: 11, color: '#777' }}>{label}</div><div style={{ fontFamily: "'Cardo', Georgia, serif", fontSize: 18, fontWeight: 700, color: '#2a2420', lineHeight: 1.15 }}>{value}</div></div></div>;
  const chev = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%232a2420' stroke-width='1.6' stroke-linecap='round'/%3E%3C/svg%3E\")";
  const sel = { padding: '6px 30px 6px 10px', border: '1px solid #e0d8cc', borderRadius: 8, fontSize: 12, fontFamily: UI, fontWeight: 700, color: '#2a2420', background: '#fff ' + chev + ' no-repeat right 12px center', appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer' };
  const tiles = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 16 }}>
      {stat('Total Items', items ? shown.length : '…', ICO_GIFT)}
      {stat('Estimated Value', items ? usd(sum(shown, 'est_value')) : '…', ICO_COINS)}
      {stat('Still to Collect', items ? shown.filter(i => i.status === 'Pledged').length : '…', ICO_CAL)}
    </div>
  );
  return (
    <div>
      {slot === undefined ? tiles : slot ? ReactDOM.createPortal(tiles, slot) : null}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 180 }}><span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', display: 'flex' }}><svg width="14" height="14" viewBox="0 0 24 24" {...ICON}>{ICO_SEARCH}</svg></span><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search items, donors or bidders…" style={{ width: '100%', boxSizing: 'border-box', padding: '7px 12px 7px 32px', border: '1px solid #e0d8cc', borderRadius: 8, fontSize: 12, background: '#fff', fontFamily: 'inherit' }} /></div>
        <select style={sel} value={event} onChange={e => setEvent(e.target.value)}><option value="">All events</option>{events.map(ev => <option key={ev}>{ev}</option>)}</select>
        <select style={sel} value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{STATUSES.map(s => <option key={s}>{s}</option>)}</select>
        <button type="button" onClick={() => setEditing({ event: event || '' })} style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 8, padding: '7px 14px', fontSize: 13, fontFamily: UI, fontWeight: 700, cursor: 'pointer' }}>+ Add Item</button>
      </div>
      {err && <div style={{ color: '#b3261e', fontSize: 13, marginBottom: 10 }}>{err}</div>}
      {items === null ? <div style={{ color: '#aaa', fontSize: 13, padding: 20, textAlign: 'center' }}>Loading…</div> : shown.length === 0 ? <div style={{ color: '#aaa', fontSize: 13, padding: 20, textAlign: 'center' }}>{all.length ? 'Nothing matches.' : 'No auction items yet.'}</div> :
        <div>
          {shown.map((it, i) => {
            const t = TONE[it.status] || TONE.Pledged;
            const isOpen = openId === it.id;
            return <div key={it.id} style={{ background: '#fff', border: '1px solid #ece4d6', borderRadius: 12, marginBottom: 10, boxShadow: '0 1px 3px rgba(80,60,30,.05)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '12px 16px' }}>
              <div style={{ flex: '1 1 240px', minWidth: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 14 }} onClick={() => setOpenId(isOpen ? null : it.id)}>
                <div title={it.category || ''} style={{ width: 44, height: 44, borderRadius: 10, background: '#faf6ef', border: '1px solid #ece4d6', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Ico d={catIcon(it.category) || ICO_GIFT} size={22} /></div>
                <div style={{ width: 1, alignSelf: 'stretch', background: '#d9cdb4', flexShrink: 0 }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#2a2420' }}>{it.item}</div>
                <div style={{ fontSize: 12, color: '#888', marginTop: 2 }}>{[it.donor ? 'From ' + it.donor : '', it.event, it.est_value != null ? 'Value ' + usd(it.est_value) : '', Array.isArray(it.attachments) && it.attachments.length ? it.attachments.length + (it.attachments.length === 1 ? ' file' : ' files') : '', it.status === 'Sold' && it.sold_amount != null ? 'Sold ' + usd(it.sold_amount) + (it.winner ? ' to ' + it.winner : '') : ''].filter(Boolean).join(' · ')}</div>
                </div>
              </div>
              {it.acknowledged ? <span style={{ fontSize: 10, fontWeight: 700, color: '#2e7d32' }}>✓ Thanked</span> : POSTABLE.includes(it.status) ? <span style={{ fontSize: 10, fontWeight: 700, color: '#b07a7a' }}>Not thanked</span> : null}
              <select value={it.status} onChange={e => setItemStatus(it, e.target.value)} aria-label={'Status of ' + it.item}
                style={{ fontSize: 12, fontWeight: 700, padding: '5px 8px', borderRadius: 6, border: '1px solid transparent', background: t[0], color: t[1], cursor: 'pointer' }}>
                {STATUSES.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            </div>;
          })}
        </div>}
      {(function() {
        const open = openId ? all.find(i => i.id === openId) : null;
        if (!open) return null;
        const t = TONE[open.status] || TONE.Pledged;
        return (
          <div onClick={() => setOpenId(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.3)', zIndex: 1010, display: 'flex', alignItems: 'stretch', justifyContent: 'flex-end' }}>
            <div onClick={e => e.stopPropagation()} style={{ background: '#fff', width: 580, maxWidth: '100vw', height: '100%', overflowY: 'auto', boxSizing: 'border-box', boxShadow: '-4px 0 32px rgba(0,0,0,0.12)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '18px 20px 10px 30px' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: UI, fontSize: 16, fontWeight: 600, color: '#2a2420' }}>{open.item}</div>
                  <div style={{ fontSize: 12, color: '#888', marginTop: 2 }}>{open.donor ? 'From ' + open.donor : ''}</div>
                </div>
                <select value={open.status} onChange={e => setItemStatus(open, e.target.value)} aria-label={'Status of ' + open.item}
                  style={{ fontSize: 12, fontWeight: 700, padding: '5px 8px', borderRadius: 6, border: '1px solid transparent', background: t[0], color: t[1], cursor: 'pointer' }}>
                  {STATUSES.map(st => <option key={st}>{st}</option>)}
                </select>
                <button type="button" onClick={() => setOpenId(null)} aria-label="Close" style={{ background: '#f0ece6', border: 'none', borderRadius: 8, width: 30, height: 30, fontSize: 16, color: '#666', cursor: 'pointer' }}>×</button>
              </div>
              <ItemDetails it={open} sponsors={sponsors || []} onField={(patch) => saveField(open, patch)} Notes={Notes} onEdit={() => setEditing(open)} onAttachments={(next) => setItems(prev => prev.map(x => x.id === open.id ? { ...x, attachments: next } : x))} onValue={(v) => setItems(prev => prev.map(x => x.id === open.id ? { ...x, est_value: v } : x))} />
            </div>
          </div>
        );
      })()}
      {editing && <ItemModal entry={editing} sponsors={sponsors || []} events={events} onClose={() => setEditing(null)} onSaved={async (row) => { setEditing(null); if (row) await tryPost(row); load(); }} />}
    </div>
  );
}
