// Admin > "Brick Orders Wording": every brick and exactly what goes on it, in one list for the engraver.
// Two places a brick comes from: bricks bought online or entered as donations (type "Brick Purchase", wording in
// brick_inscription), and the legacy brick included with a wedding (the three lines the couple submit on their event page,
// venue_inquiries.brick_lines). Read-only; wording is edited where it was entered.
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

export function BrickOrdersView() {
  const [rows, setRows] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [q, setQ] = React.useState('');
  const [src, setSrc] = React.useState('all');
  const [copied, setCopied] = React.useState('');
  const [status, setStatus] = React.useState('all');
  const [fulfilled, setFulfilled] = React.useState({}); // key -> fulfilled_at

  React.useEffect(() => {
    let off = false;
    (async () => {
      try {
        const [orders, dons, weds, ful] = await Promise.all([
          boGet('ticket_orders?select=id,created_at,buyer_name,paypal_payer_name,amount,note,tickets,status,event_title,source&note=ilike.Engraving*&status=eq.completed&order=created_at.desc&limit=2000'),
          boGet('donations?select=id,date,amount,type,payment_type,brick_inscription,donation_notes,donor_id,acknowledged,source_ticket_order_id&type=ilike.*brick*&source_ticket_order_id=is.null&order=date.desc&limit=2000'),
          boGet('venue_inquiries?select=id,name,event_type,event_date,brick_lines,brick_submitted_at&brick_submitted_at=not.is.null&order=brick_submitted_at.desc&limit=2000'),
          boGet('brick_fulfilled?select=key,fulfilled_at&limit=5000').catch(() => []),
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
        ].sort((a, b) => String(b.when || '').localeCompare(String(a.when || '')));
        if (!off) { const fm = {}; ful.forEach(x => { fm[x.key] = x.fulfilled_at; }); setFulfilled(fm); setRows(out); }
      } catch (e) { if (!off) { setErr('Could not load brick orders: ' + e.message); setRows([]); } }
    })();
    return () => { off = true; };
  }, []);

  const isDone = r => !!fulfilled[r.key];
  const shown = (rows || []).filter(r => (status === 'all' || (status === 'done') === isDone(r)) && (src === 'all' || r.source === src) && (!q.trim() || (r.name + ' ' + r.lines.join(' ') + ' ' + r.detail + ' ' + r.form).toLowerCase().includes(q.trim().toLowerCase())));
  async function toggleDone(r) {
    const on = !isDone(r), prev = fulfilled;
    setFulfilled(m => { const n = { ...m }; if (on) n[r.key] = new Date().toISOString(); else delete n[r.key]; return n; });
    try {
      if (on) await boSend('POST', 'brick_fulfilled?on_conflict=key', { key: r.key, fulfilled_at: new Date().toISOString() });
      else await boSend('DELETE', 'brick_fulfilled?key=eq.' + encodeURIComponent(r.key));
    } catch (e) { setFulfilled(prev); setErr(e.message); }
  }
  const copy = (r) => { try { navigator.clipboard.writeText(r.lines.join('\n')); setCopied(r.key); setTimeout(() => setCopied(''), 1500); } catch (_e) { /* clipboard unavailable */ } };
  function download() {
    const X = window.XLSX; if (!X) { alert('The spreadsheet tool has not loaded. Please refresh and try again.'); return; }
    const aoa = [['Date', 'Name', 'Source', 'Form', 'Size / note', 'Line 1', 'Line 2', 'Line 3', 'Amount', 'Fulfilled']].concat(shown.map(r => [day(r.when), r.name, r.source, r.form, r.detail, r.lines[0] || '', r.lines[1] || '', r.lines[2] || '', r.amount == null ? '' : Number(r.amount), isDone(r) ? 'Yes' : '']));
    const ws = X.utils.aoa_to_sheet(aoa); ws['!cols'] = [12, 26, 13, 30, 28, 24, 24, 24, 10, 10].map(w => ({ wch: w }));
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Brick wording'); X.writeFile(wb, 'NSH-brick-wording-' + new Date().toISOString().slice(0, 10) + '.xlsx');
  }

  const counts = { all: (rows || []).length, 'Website order': (rows || []).filter(r => r.source === 'Website order').length, 'Venue rental': (rows || []).filter(r => r.source === 'Venue rental').length, 'Entered by hand': (rows || []).filter(r => r.source === 'Entered by hand').length };
  const nDone = (rows || []).filter(isDone).length;
  const total = (rows || []).length;
  // BR-### numbers run oldest to newest, so the newest brick has the highest number
  const brNo = {};
  [...(rows || [])].sort((a, b) => String(a.when || '').localeCompare(String(b.when || ''))).forEach((r, i) => { brNo[r.key] = 'BR-' + String(i + 1).padStart(3, '0'); });
  const sizeText = r => { const m = String(r.detail || '').match(/(\d+)\s*x\s*(\d+)/i); return m ? m[1] + ' × ' + m[2] : ''; };
  const sources = ['Website order', 'Venue rental', 'Entered by hand'].filter(k => (rows || []).some(r => r.source === k));
  const tabs = [['all', 'All bricks'], ['todo', 'To engrave'], ['done', 'Fulfilled']];
  const line = '0.5px solid #e0dacd';
  const copyIcon = <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>;
  const tickIcon = <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="#2e7d32" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>;
  const statCard = (icon, n, label) => <div style={{ flex: '1 1 140px', background: '#fff', border: line, borderRadius: 14, padding: '14px 16px' }}>
    <div style={{ color: GOLD, display: 'flex', marginBottom: 6 }}>{icon}</div>
    <div style={{ fontSize: 24, fontWeight: 700, color: '#1f1b16', lineHeight: 1.1 }}>{n}</div>
    <div style={{ fontSize: 12, color: '#777', marginTop: 2 }}>{label}</div>
  </div>;
  const tab = on => ({ border: 'none', background: on ? '#efebe3' : 'transparent', color: on ? '#1f1b16' : '#666', borderRadius: 16, padding: '6px 14px', fontSize: 12.5, fontWeight: on ? 600 : 500, cursor: 'pointer', fontFamily: 'inherit' });

  return <div style={{ padding: '4px 0 40px', maxWidth: 'none' }}>
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
      <div style={{ flex: 1, minWidth: 220 }}>
        <div style={{ fontSize: 26, fontWeight: 700, color: '#1f1b16', lineHeight: 1.2 }}>Brick Orders</div>
        <div style={{ fontSize: 13, color: '#777', marginTop: 4 }}>Every brick and exactly what goes on it, for the engraver.</div>
      </div>
      <button type="button" onClick={download} disabled={!shown.length} style={{ border: '1px solid #d9c9a8', background: '#fff', color: '#1f1b16', borderRadius: 20, padding: '8px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>Download (.xlsx)</button>
    </div>

    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
      {statCard(<svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="4" width="9" height="6" rx="1" /><rect x="13" y="4" width="9" height="6" rx="1" /><rect x="7" y="14" width="9" height="6" rx="1" /></svg>, total, 'Total bricks')}
      {statCard(<svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="3" width="14" height="18" rx="2" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="9" y1="12" x2="15" y2="12" /></svg>, total - nDone, 'To engrave')}
      {statCard(<svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><polyline points="8 12 11 15 16 9" /></svg>, nDone, 'Fulfilled')}
    </div>

    <div style={{ height: 1, background: '#e4ded2', marginBottom: 18 }} />
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 12 }}>
      <div style={{ fontSize: 19, fontWeight: 700, color: '#1f1b16' }}>Brick records</div>
      <div style={{ fontSize: 12.5, color: '#777' }}>Newest first</div>
    </div>
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
      {tabs.map(([k, label]) => <button key={k} type="button" style={tab(status === k)} onClick={() => setStatus(k)}>{label}</button>)}
    </div>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
      <select value={src} onChange={e => setSrc(e.target.value)} aria-label="Source" style={{ flex: '0 1 220px', border: line, borderRadius: 18, padding: '8px 14px', fontSize: 13, background: '#fff', fontFamily: 'inherit' }}>
        <option value="all">All sources</option>
        {sources.map(k => <option key={k} value={k}>{k} ({counts[k]})</option>)}
      </select>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name or wording" style={{ flex: '1 1 220px', border: line, borderRadius: 18, padding: '8px 14px', fontSize: 13, fontFamily: 'inherit', background: '#fff' }} />
    </div>
    {err && <div role="alert" style={{ color: '#b3261e', marginBottom: 10 }}>{err}</div>}
    {rows === null ? <div role="status" style={{ color: '#8a7e6b' }}>Loading brick orders…</div> : shown.length === 0 ? <div style={{ color: '#8a7e6b' }}>No bricks match.</div> : <div style={{ display: 'grid', gap: 14 }}>
      {shown.map(r => {
        const done = isDone(r);
        return <div key={r.key} style={{ background: '#fff', border: line, borderRadius: 14, padding: '14px 14px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
            <button type="button" onClick={() => toggleDone(r)} aria-pressed={done} aria-label={done ? 'Mark as not fulfilled' : 'Mark as fulfilled'} title={done ? 'Fulfilled ' + day(fulfilled[r.key]) + ' (click to undo)' : 'Mark as fulfilled'}
              style={{ width: 20, height: 20, borderRadius: '50%', border: '1.5px solid ' + (done ? '#2e7d32' : '#bdb3a1'), background: done ? '#e8f5e9' : '#fff', cursor: 'pointer', padding: 0, marginTop: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{done && tickIcon}</button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#1f1b16' }}>{r.name}</div>
              <div style={{ fontSize: 12.5, color: '#777', marginTop: 2 }}>{brNo[r.key]} · {day(r.when)}</div>
              <div style={{ fontSize: 12.5, color: '#777' }}>{r.source}{r.source === 'Venue rental' && r.detail ? ' · ' + r.detail : ''}</div>
            </div>
            <span style={{ fontSize: 11, fontWeight: 600, borderRadius: 12, padding: '3px 10px', background: done ? '#e8f5e9' : '#fde8de', color: done ? '#2e7d32' : '#b2502b', whiteSpace: 'nowrap' }}>{done ? 'Fulfilled' : 'To engrave'}</span>
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 240px', background: '#f3eee5', borderRadius: 10, padding: '12px 12px 10px', position: 'relative' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8, position: 'relative' }}>
                <span style={{ fontSize: 11.5, letterSpacing: '.06em', textTransform: 'uppercase', color: '#6b5d4a' }}>Engraving wording</span>
                {r.lines.length > 0 && <button type="button" onClick={() => copy(r)} title={copied === r.key ? 'Copied' : 'Copy wording'} aria-label="Copy wording"
                  style={{ position: 'absolute', right: 0, top: -4, border: 'none', background: 'transparent', cursor: 'pointer', color: copied === r.key ? '#2e7d32' : GOLD, padding: 4, display: 'flex' }}>{copied === r.key ? tickIcon : copyIcon}</button>}
              </div>
              <div style={{ background: '#eadfc8', border: '1px solid #c9ad7a', borderRadius: 8, padding: '12px 10px', textAlign: 'center', fontSize: 13.5, lineHeight: 1.55, color: '#2a2620' }}>
                {r.lines.length ? r.lines.map((l, i) => <div key={i}>{l}</div>) : <span style={{ color: '#9a8d78' }}>No wording on file</span>}
              </div>
              {sizeText(r) && <div style={{ textAlign: 'center', fontSize: 12, color: '#6b5d4a', marginTop: 8 }}>{sizeText(r)}</div>}
            </div>
            <div style={{ flex: '1 1 140px', fontSize: 12.5, color: '#777' }}>
              <div>Payment</div>
              <div style={{ fontSize: 17, fontWeight: 700, color: '#1f1b16', margin: '2px 0 10px' }}>{r.amount == null ? 'Included' : money(r.amount)}</div>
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
