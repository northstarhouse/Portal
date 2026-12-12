// Gift Inquiries (Admin): a record of every offer of furnishings, art or collected pieces. Forms filled in on the website
// (the "Gift Acceptance Form") are added here automatically by a database trigger; a paper or phone offer is typed in by hand.
// Each record carries a status through review (New, Acknowledged, Under review, Accepted, Declined, Received) and decision notes.
const SB_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', SB_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const HDR = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };
const gold = '#886c44';
const STATUSES = ['New', 'Acknowledged', 'Under review', 'Accepted', 'Declined', 'Received'];
const STATUS_COLOR = { New: ['#e8f0fb', '#1d4ed8'], Acknowledged: ['#f3efe6', '#886c44'], 'Under review': ['#fff3e0', '#a15c00'], Accepted: ['#e8f5e9', '#2e7d32'], Declined: ['#fdecea', '#a04545'], Received: ['#e3f6ec', '#15803d'] };
const todayStr = () => new Date().toLocaleDateString('en-CA');
const fmtDay = d => d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const EMPTY = { signature: '', form_image_url: '', donor_name: '', contact_info: '', date_of_offer: todayStr(), items_offered: '', provenance: '', preferred_timeline: '', special_considerations: '', public_ack: '', unused_pref: '', additional_notes: '' };
const FIELDS = [
  ['donor_name', 'Donor name', 'text', true],
  ['contact_info', 'Contact info (phone / email / address)', 'text', true],
  ['date_of_offer', 'Date of offer', 'date'],
  ['items_offered', 'Item(s) being offered', 'area', true],
  ['provenance', 'Known history or provenance (origin, prior owners, connection to North Star House)', 'area'],
  ['preferred_timeline', 'Preferred timeline for response or transfer', 'text'],
  ['special_considerations', 'Special considerations or wishes (display preferences, acknowledgments, etc.)', 'area'],
  ['public_ack', 'Permission to acknowledge the gift publicly?', 'choice', false, ['Yes', 'No']],
  ['unused_pref', 'If the item is later unused, donor would prefer it be', 'choice', false, ['Returned to you', 'Donated or sold at our discretion']],
  ['additional_notes', 'Any additional notes', 'area'],
  ['signature', 'Signature (name as signed on the form)', 'text'],
];

// ---- Copy / paste with an AI: the prompt asks for exactly these keys back; the pasted answer (JSON, or "Label: value" lines) fills the form.
const AI_KEYS = FIELDS.map(f => f[0]);
const AI_HINT = { date_of_offer: '   // format YYYY-MM-DD', public_ack: '   // exactly "Yes" or "No" (whichever is checked)', unused_pref: '   // exactly "Returned to you" or "Donated or sold at our discretion" (whichever is checked)', signature: '   // the name as signed' };
const AI_PROMPT = () => 'I am attaching a photo of a North Star House "Gift Inquiry Form" (handwritten or typed). Read it and reply with ONLY a JSON object, no other text, using exactly these keys. Use an empty string for anything left blank.\n\n{\n'
  + FIELDS.map(f => '  "' + f[0] + '": ""' + (AI_HINT[f[0]] || '')).join(',\n')
  + '\n}\n\nCopy handwriting exactly as written; do not correct spelling or add anything that is not on the form.';
const normDate = v => {
  const t = String(v || '').trim(); if (!t) return '';
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); if (m) return (m[3].length === 2 ? (Number(m[3]) > new Date().getFullYear() % 100 + 1 ? '19' : '20') + m[3] : m[3]) + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
  const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('en-CA');
};
const plainLabel = f => f[1].toLowerCase().replace(/ \(.*\)$/, '').replace(/[^a-z ]/g, '').trim();
function parseAiAnswer(text) {
  let obj = null;
  const t = String(text || '').replace(/```(?:json)?/gi, '').trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a !== -1 && b > a) { try { obj = JSON.parse(t.slice(a, b + 1)); } catch (e) { obj = null; } }
  if (!obj) { // "Label: value" lines, matched to a field by its key or the start of its label
    obj = {};
    t.split(/\r?\n/).forEach(line => {
      const m = line.match(/^\s*[-*]?\s*\**([^:]{2,90}?)\**\s*:\s*(.*)$/); if (!m) return;
      const lab = m[1].toLowerCase().replace(/[^a-z ]/g, '').trim();
      const f = FIELDS.find(x => x[0].replace(/_/g, ' ') === lab || plainLabel(x).indexOf(lab) === 0 || lab.indexOf(plainLabel(x).slice(0, 14)) === 0);
      if (f) obj[f[0]] = m[2].trim();
    });
  }
  const out = {};
  AI_KEYS.forEach(k => { if (obj && obj[k] != null && String(obj[k]).trim() !== '') out[k] = String(obj[k]).trim(); });
  if (out.date_of_offer) out.date_of_offer = normDate(out.date_of_offer);
  if (out.public_ack) out.public_ack = /^y/i.test(out.public_ack) ? 'Yes' : /^n/i.test(out.public_ack) ? 'No' : '';
  if (out.unused_pref) out.unused_pref = /return/i.test(out.unused_pref) ? 'Returned to you' : /donat|sold|discretion/i.test(out.unused_pref) ? 'Donated or sold at our discretion' : '';
  Object.keys(out).forEach(k => { if (out[k] === '') delete out[k]; });
  return out;
}

export function GiftInquiriesView({ navigate }) {
  const [rows, setRows] = React.useState(null);
  const [missing, setMissing] = React.useState(false);
  const [filter, setFilter] = React.useState('All');
  const [adding, setAdding] = React.useState(false);
  const [form, setForm] = React.useState(EMPTY);
  const [openId, setOpenId] = React.useState(null);
  const [edit, setEdit] = React.useState(null); // { id, ...fields } while editing a record's details
  const [busy, setBusy] = React.useState(false);
  const [up, setUp] = React.useState(false);
  const [aiMsg, setAiMsg] = React.useState(null);
  const [msg, setMsg] = React.useState(null);

  const load = React.useCallback(() => {
    fetch(SB_URL + '/rest/v1/gift_inquiries?select=*&order=created_at.desc&limit=1000', { headers: HDR })
      .then(r => r.json()).then(d => { if (Array.isArray(d)) { setRows(d); setMissing(false); } else { setRows([]); setMissing(true); } })
      .catch(() => { setRows([]); setMissing(true); });
  }, []);
  React.useEffect(() => { load(); const iv = setInterval(load, 120000); return () => clearInterval(iv); }, [load]);

  const myName = () => { try { return localStorage.getItem('nsh-app-email') || ''; } catch (e) { return ''; } };
  function copyPrompt() {
    const t = AI_PROMPT();
    const done = () => setAiMsg({ text: 'Instructions copied.' });
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done).catch(() => setAiMsg({ bad: true, text: 'Could not copy. Select the text and copy it yourself.' }));
    else setAiMsg({ bad: true, text: 'Copying is not available in this browser.' });
  }
  function pasteAnswer() {
    const apply = text => fillFromAi(text);
    if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(apply).catch(() => { const t = window.prompt("Paste the AI's answer here:"); if (t) apply(t); });
    else { const t = window.prompt("Paste the AI's answer here:"); if (t) apply(t); }
  }
  function fillFromAi(text) {
    const got = parseAiAnswer(text);
    const n = Object.keys(got).length;
    if (!n) { setAiMsg({ bad: true, text: 'Nothing from the form was found in what was pasted.' }); return; }
    setForm(f => ({ ...f, ...got }));
    setAiMsg({ text: 'Filled ' + n + ' field' + (n === 1 ? '' : 's') + '. Check them, then save.' });
  }
  function save() {
    if (!form.donor_name.trim() || !form.items_offered.trim()) { setMsg({ bad: true, text: 'Add the donor name and what is being offered.' }); return; }
    setBusy(true); setMsg(null);
    const body = {}; FIELDS.forEach(f => { const v = String(form[f[0]] || '').trim(); body[f[0]] = v || null; });
    body.form_image_url = form.form_image_url || null;
    body.source = 'manual'; body.entered_by = myName() || null;
    fetch(SB_URL + '/rest/v1/gift_inquiries', { method: 'POST', headers: { ...HDR, Prefer: 'return=representation' }, body: JSON.stringify(body) })
      .then(r => r.json()).then(d => {
        setBusy(false);
        if (!Array.isArray(d)) { setMsg({ bad: true, text: 'Could not save: ' + ((d && d.message) || 'try again') }); return; }
        setRows(p => d.concat(p || [])); setForm({ ...EMPTY, date_of_offer: todayStr() }); setAdding(false); setMsg({ text: 'Saved.' });
      }).catch(() => { setBusy(false); setMsg({ bad: true, text: 'Could not save. Try again.' }); });
  }
  function patch(id, body) {
    setRows(p => p.map(r => r.id === id ? { ...r, ...body } : r));
    return fetch(SB_URL + '/rest/v1/gift_inquiries?id=eq.' + id, { method: 'PATCH', headers: { ...HDR, Prefer: 'return=minimal' }, body: JSON.stringify(body) });
  }
  function setStatus(r, status) {
    const body = { status };
    if ((status === 'Accepted' || status === 'Declined') && !r.decision_date) body.decision_date = todayStr();
    patch(r.id, body);
  }
  function saveEdit() {
    const body = {}; FIELDS.forEach(f => { const v = String(edit[f[0]] || '').trim(); body[f[0]] = v || null; });
    body.form_image_url = edit.form_image_url || null;
    patch(edit.id, body); setEdit(null);
  }
  // Sends one inquiry to Bec Freeman (Interiors lead) again, e.g. after editing it or for one entered before the automatic email existed.
  const [sentId, setSentId] = React.useState(null);
  function emailBec(r) {
    setMsg(null);
    fetch(SB_URL + '/rest/v1/' + encodeURIComponent('2026 Volunteers') + '?select=Email&First%20Name=ilike.bec*&Last%20Name=ilike.freeman*&limit=1', { headers: HDR })
      .then(x => x.json()).then(d => {
        const to = Array.isArray(d) && d[0] && String(d[0].Email || '').trim();
        if (!to) throw new Error('No email address on file for Bec Freeman.');
        const esc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const rowsData = FIELDS.map(f => [f[1].replace(/ \(.*\)$/, ''), r[f[0]]]).filter(x => x[1]);
        const text = 'A gift has been offered to North Star House.\n\n' + rowsData.map(x => x[0] + ': ' + x[1]).join('\n\n') + (r.form_image_url ? '\n\nSigned form: ' + r.form_image_url : '') + '\n\nOpen the record in the Portal: https://northstarhouse.github.io/Portal/#gift-inquiries';
        const html = '<div style="font-family:Georgia,serif;background:#f6f1e7;padding:24px"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e6dfd3;border-top:4px solid #886c44;border-radius:10px;padding:28px"><div style="font-size:12px;letter-spacing:.12em;color:#886c44;font-weight:700">NORTH STAR HOUSE</div><h2 style="margin:8px 0 14px;font-size:22px;color:#2c2418">Gift inquiry</h2><table style="font-family:system-ui,sans-serif;font-size:14px;color:#3a3226;border-collapse:collapse;width:100%">'
          + rowsData.map(x => '<tr><td style="padding:7px 12px 7px 0;color:#8a7e6b;vertical-align:top;width:150px">' + esc(x[0]) + '</td><td style="padding:7px 0;white-space:pre-wrap">' + esc(x[1]) + '</td></tr>').join('')
          + (r.form_image_url ? '<tr><td style="padding:7px 12px 7px 0;color:#8a7e6b">Signed form</td><td style="padding:7px 0"><a href="' + esc(r.form_image_url) + '" style="color:#886c44">Open the photo / scan</a></td></tr>' : '')
          + '</table><p style="margin:22px 0 0"><a href="https://northstarhouse.github.io/Portal/#gift-inquiries" style="display:inline-block;background:#886c44;color:#fff;text-decoration:none;font-family:system-ui,sans-serif;font-weight:600;padding:11px 22px;border-radius:6px">Open in the Portal</a></p></div></div>';
        return fetch(SB_URL + '/functions/v1/send-email', { method: 'POST', headers: HDR, body: JSON.stringify({ to: [to], subject: 'Gift inquiry: ' + (r.donor_name || 'a donor') + ' (' + String(r.items_offered || '').slice(0, 60) + ')', body: text, html }) })
          .then(x => x.json()).then(j => { if (j.error) throw new Error(String(j.error)); });
      })
      .then(() => { setSentId(r.id); setTimeout(() => setSentId(null), 4000); })
      .catch(e => setMsg({ bad: true, text: String(e.message || e) }));
  }
  function remove(r) {
    if (!window.confirm('Delete the gift inquiry from ' + (r.donor_name || 'this donor') + '? This cannot be undone.')) return;
    setRows(p => p.filter(x => x.id !== r.id));
    fetch(SB_URL + '/rest/v1/gift_inquiries?id=eq.' + r.id, { method: 'DELETE', headers: HDR });
  }

  const card = { background: '#fff', border: '0.5px solid #e6dfd3', borderRadius: 16, boxShadow: '0 1px 4px rgba(60,45,20,0.05)' };
  const inp = { width: '100%', padding: '8px 10px', border: '0.5px solid #d9cfbe', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit', background: '#fff' };
  const iconBtn = { background: 'none', border: '0.5px solid #e0d8cc', borderRadius: 7, width: 28, height: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#a89a82', cursor: 'pointer', padding: 0 };
  const lab = { fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4, display: 'block' };
  const pill = (t, c) => <span style={{ fontSize: 10, fontWeight: 700, background: c[0], color: c[1], borderRadius: 10, padding: '2px 9px', whiteSpace: 'nowrap' }}>{t}</span>;
  const all = rows || [];
  const shown = all.filter(r => filter === 'All' || r.status === filter);
  const counts = {}; all.forEach(r => { counts[r.status] = (counts[r.status] || 0) + 1; });

  function uploadScan(e, v, set) {
    const file = (e.target.files || [])[0]; e.target.value = '';
    if (!file) return;
    if (String(file.type || '').indexOf('image/') !== 0 && file.type !== 'application/pdf') { setMsg({ bad: true, text: 'Attach a photo or a PDF of the form.' }); return; }
    setUp(true); setMsg(null);
    const path = 'gift_' + Date.now() + '_' + file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    fetch(SB_URL + '/storage/v1/object/event-flyers/' + path, { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': file.type, 'x-upsert': 'true' }, body: file })
      .then(r => { if (!r.ok) throw new Error('Upload failed'); set({ ...v, form_image_url: SB_URL + '/storage/v1/object/public/event-flyers/' + path }); })
      .catch(() => setMsg({ bad: true, text: 'Could not upload the picture.' })).finally(() => setUp(false));
  }
  function renderFields(v, set) {
    return <div>{FIELDS.map(f => (
      <div key={f[0]} style={{ marginBottom: 10 }}>
        <label style={lab}>{f[1]}{f[3] ? ' *' : ''}</label>
        {f[2] === 'area' ? <textarea rows={3} value={v[f[0]] || ''} onChange={e => set({ ...v, [f[0]]: e.target.value })} style={{ ...inp, resize: 'vertical' }} />
          : f[2] === 'choice' ? <select value={v[f[0]] || ''} onChange={e => set({ ...v, [f[0]]: e.target.value })} style={inp}><option value="">—</option>{f[4].map(o => <option key={o} value={o}>{o}</option>)}</select>
          : <input type={f[2] === 'date' ? 'date' : 'text'} value={v[f[0]] || ''} onChange={e => set({ ...v, [f[0]]: e.target.value })} style={inp} />}
      </div>
    ))}
      <div style={{ marginBottom: 10 }}>
        <label style={lab}>Photo or scan of the signed form</label>
        {v.form_image_url && <div style={{ marginBottom: 6 }}><a href={v.form_image_url} target="_blank" rel="noreferrer"><img src={v.form_image_url} alt="Signed form" style={{ maxWidth: 160, maxHeight: 200, borderRadius: 6, border: '0.5px solid #e0d8cc' }} onError={e => { e.target.style.display = 'none'; }} /></a> <button type="button" onClick={() => set({ ...v, form_image_url: '' })} style={{ background: 'none', border: 'none', color: '#b04a3a', fontSize: 12, cursor: 'pointer' }}>Remove</button></div>}
        <label style={{ display: 'inline-block', background: '#fff', border: '0.5px solid ' + gold, borderRadius: 8, padding: '7px 14px', fontSize: 12, fontWeight: 600, color: gold, cursor: 'pointer' }}>{up ? 'Uploading…' : v.form_image_url ? 'Replace photo' : '+ Attach photo / PDF'}<input type="file" accept="image/*,.pdf" disabled={up} onChange={e => uploadScan(e, v, set)} style={{ display: 'none' }} /></label>
      </div>
    </div>;
  }

  return (
    <div style={{ maxWidth: 860 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div style={{ flex: 1 }} />
        <button onClick={() => { setAdding(a => !a); setMsg(null); }} style={{ background: gold, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>{adding ? 'Cancel' : '+ Add gift inquiry'}</button>
      </div>
      {missing && <div style={{ ...card, padding: 14, marginBottom: 14, fontSize: 13, color: '#a04545' }}>The gift inquiry list is not set up yet. Run supabase/migrations_manual/gift_inquiries.sql once, then reload.</div>}
      {adding && <div style={{ ...card, padding: 18, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#2a2420', flex: 1 }}>New gift inquiry</div>
          {aiMsg && <span style={{ fontSize: 11, color: aiMsg.bad ? '#c0392b' : '#2e7d32' }}>{aiMsg.text}</span>}
          <button type="button" onClick={copyPrompt} aria-label="Copy instructions for AI" style={iconBtn}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
          <button type="button" onClick={pasteAnswer} aria-label="Paste AI answer" style={iconBtn}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>
          </button>
        </div>
        {renderFields(form, setForm)}
        {msg && <div style={{ fontSize: 12, marginBottom: 8, color: msg.bad ? '#c0392b' : '#2e7d32' }}>{msg.text}</div>}
        <button onClick={save} disabled={busy} style={{ background: gold, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 22px', fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Saving…' : 'Save inquiry'}</button>
      </div>}
      {!adding && msg && !msg.bad && <div style={{ fontSize: 12, color: '#2e7d32', marginBottom: 10 }}>{msg.text}</div>}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {['All'].concat(STATUSES).map(s => (
          <button key={s} onClick={() => setFilter(s)} style={{ fontSize: 13, padding: '6px 16px', borderRadius: 999, cursor: 'pointer', border: '1px solid ' + (filter === s ? 'transparent' : '#e3dccd'), background: filter === s ? 'linear-gradient(180deg, #9a7b4e 0%, #7d6039 100%)' : '#fff', color: filter === s ? '#fff' : '#7a5f38', fontWeight: 600 }}>{s}{s === 'All' ? ' (' + all.length + ')' : counts[s] ? ' (' + counts[s] + ')' : ''}</button>
        ))}
      </div>
      {rows === null && <div style={{ fontSize: 13, color: '#888' }}>Loading…</div>}
      {rows !== null && !missing && shown.length === 0 && <div style={{ fontSize: 13, color: '#aaa', fontStyle: 'italic' }}>{all.length ? 'Nothing with that status.' : 'No gift inquiries yet. Online submissions will appear here automatically.'}</div>}
      {shown.map(r => {
        const open = openId === r.id, editing = edit && edit.id === r.id;
        return <div key={r.id} style={{ ...card, marginBottom: 10, overflow: 'hidden' }}>
          <div onClick={() => setOpenId(open ? null : r.id)} style={{ padding: '16px 20px', cursor: 'pointer', display: 'flex', gap: 14, alignItems: 'center' }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: '#f5ebd9', color: '#8a6d3b', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8"/><line x1="12" y1="8" x2="12" y2="20"/><path d="M12 8c-2-3-5-3-5-1s3 1 5 1zM12 8c2-3 5-3 5-1s-3 1-5 1z"/></svg>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: '#1f1b16', fontFamily: "'Cardo', Georgia, serif" }}>{r.donor_name || '(no name)'}</div>
              <div style={{ fontSize: 14, color: '#5a5246', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.items_offered}</div>
              <div style={{ fontSize: 12, color: '#a09580', marginTop: 3 }}>Offered {fmtDay(r.date_of_offer || r.created_at)} · {r.source === 'online' ? 'Submitted on the website' : 'Entered by hand'}</div>
            </div>
            {pill(r.status, STATUS_COLOR[r.status] || STATUS_COLOR.New)}
            <span style={{ color: '#b5894a', display: 'flex', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg></span>
          </div>
          {open && <div style={{ padding: '4px 20px 20px', borderTop: '1px solid #ece6da' }}>
            {editing ? <div style={{ paddingTop: 12 }}>
              {renderFields(edit, setEdit)}
              <button onClick={saveEdit} style={{ background: gold, color: '#fff', border: 'none', borderRadius: 8, padding: '8px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer', marginRight: 8 }}>Save changes</button>
              <button onClick={() => setEdit(null)} style={{ background: 'none', border: '0.5px solid #d9cfbe', borderRadius: 8, padding: '8px 14px', fontSize: 13, color: '#777', cursor: 'pointer' }}>Cancel</button>
            </div> : <div style={{ paddingTop: 6 }}>
              {[['Offer', ['items_offered', 'provenance', 'date_of_offer']], ['Donor', ['donor_name', 'contact_info', 'signature']], ["Donor's wishes", ['preferred_timeline', 'special_considerations', 'public_ack', 'unused_pref', 'additional_notes']]].map(sec => {
                const items = sec[1].map(k => FIELDS.find(f => f[0] === k)).filter(f => f && r[f[0]]);
                if (!items.length) return null;
                return <div key={sec[0]} style={{ marginTop: 16 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#7a5f38', textTransform: 'uppercase', letterSpacing: 0.9, paddingBottom: 6, borderBottom: '1px solid #e6dcc6' }}>{sec[0]}</div>
                  {items.map(f => (
                    <div key={f[0]} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 210px) 1fr', gap: 16, padding: '10px 0', borderBottom: '0.5px solid #f0ebe2', alignItems: 'baseline' }}>
                      <div style={{ fontSize: 13, color: '#8a7e6b', lineHeight: 1.4 }}>{f[1].replace(/ \(.*\)$/, '')}</div>
                      <div style={{ fontSize: 15, color: '#1f1b16', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{f[2] === 'date' ? fmtDay(r[f[0]]) : r[f[0]]}</div>
                    </div>
                  ))}
                </div>;
              })}
              {r.form_image_url && <div style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 210px) 1fr', gap: 16, padding: '10px 0', borderBottom: '0.5px solid #f0ebe2', alignItems: 'baseline' }}>
                <div style={{ fontSize: 13, color: '#8a7e6b' }}>Signed form</div>
                <a href={r.form_image_url} target="_blank" rel="noreferrer" style={{ color: gold, fontSize: 15, fontWeight: 600 }}>Open the photo / scan</a>
              </div>}
              <div style={{ marginTop: 18, padding: '14px 16px', background: '#faf7f0', border: '0.5px solid #ece4d3', borderRadius: 12 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#7a5f38', textTransform: 'uppercase', letterSpacing: 0.9, marginBottom: 10 }}>Review</div>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <div><label style={lab}>Status</label><select value={r.status} onChange={e => setStatus(r, e.target.value)} style={{ ...inp, width: 'auto' }}>{STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select></div>
                  <div><label style={lab}>Decision date</label><input type="date" value={r.decision_date || ''} onChange={e => patch(r.id, { decision_date: e.target.value || null })} style={{ ...inp, width: 'auto' }} /></div>
                </div>
                <div style={{ marginTop: 10 }}><label style={lab}>Review / decision notes</label>
                  <textarea rows={3} defaultValue={r.decision_notes || ''} onBlur={e => { const v = e.target.value.trim(); if (v !== (r.decision_notes || '')) patch(r.id, { decision_notes: v || null }); }} placeholder="Committee comments, condition, where it will go, who is collecting it…" style={{ ...inp, resize: 'vertical' }} /></div>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                <button onClick={() => setEdit({ id: r.id, form_image_url: r.form_image_url || '', ...FIELDS.reduce((o, f) => { o[f[0]] = r[f[0]] || ''; return o; }, {}) })} style={{ background: '#fff', border: '1px solid #c9b48c', color: '#7a5f38', borderRadius: 999, padding: '7px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Edit details</button>
                <button onClick={() => emailBec(r)} style={{ background: '#fff', border: '1px solid #c9b48c', color: '#7a5f38', borderRadius: 999, padding: '7px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>{sentId === r.id ? 'Sent to Bec ✓' : 'Email to Bec'}</button>
                <button onClick={() => remove(r)} style={{ background: 'none', border: 'none', color: '#b04a3a', fontSize: 13, cursor: 'pointer', marginLeft: 'auto' }}>Delete</button>
              </div>
            </div>}
          </div>}
        </div>;
      })}
    </div>
  );
}
