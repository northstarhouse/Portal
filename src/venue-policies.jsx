// Venue Rentals > Tools > Policies & Resources: the venue team's cheat sheet. Pricing by rental year, templates,
// policies & FAQs, Site Manager and Venue Coordinator references, and venue information, all searchable in one place.
// Data: venue_resources (one row per entry) and venue_resource_history (written by a database trigger on every change,
// with the signed-in person). See supabase/migrations_manual/venue_resources.sql.
import { sampleKindFor, openTemplateSample, TemplateSampleModal } from './template-samples.jsx';
import { printPricingGuide } from './pricing-guide.js';
const RV_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', RV_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const GOLD = '#886c44';
const H = { apikey: RV_KEY, Authorization: 'Bearer ' + RV_KEY, 'Content-Type': 'application/json' };
const api = (path, init = {}) => fetch(RV_URL + '/rest/v1/' + path, { ...init, headers: { ...H, Prefer: 'return=representation', ...(init.headers || {}) } })
  .then(async r => { const t = await r.text(); const d = t ? JSON.parse(t) : null; if (!r.ok) throw new Error((d && (d.message || d.hint)) || 'Request failed'); return d; });

const KINDS = {
  pricing: { label: 'Pricing', color: '#2e7d32', tab: 'pricing' },
  template: { label: 'Template', color: '#1565c0', tab: 'templates' },
  faq: { label: 'Policy / FAQ', color: '#8a6200', tab: 'faq' },
  sm_ref: { label: 'Site Manager', color: '#5e35b1', tab: 'sm' },
  vc_ref: { label: 'Venue Coordinator', color: '#00838f', tab: 'vc' },
  info: { label: 'Venue Info', color: '#6d4c41', tab: 'info' },
};
const TABS = [['home', 'Dashboard'], ['pricing', 'Pricing'], ['templates', 'Templates'], ['faq', 'Policies & FAQs'], ['sm', 'Site Manager'], ['vc', 'Venue Coordinator'], ['info', 'Venue Info'], ['changes', 'Changes']];
const TAB_KIND = { pricing: 'pricing', templates: 'template', faq: 'faq', sm: 'sm_ref', vc: 'vc_ref', info: 'info' };
const CATEGORIES = {
  pricing: ['Wedding', 'Rehearsal', 'Private Event', 'Corporate Event', 'Nonprofit', 'Memorial', 'Other'],
  template: ['Rental Agreements', 'Booking Documents', 'Event Management', 'Client Communication'],
  faq: ['Bookings and reservations', 'Soft holds', 'Retainers and payments', 'Cancellations and rescheduling', 'Rental access and hours', 'Vendors and catering', 'Alcohol', 'Animals', 'Decorations', 'Music and noise', 'Parking', 'Building and grounds access', 'Setup and breakdown', 'Cleaning and damage', 'Site Manager requirements', 'Exceptions and special requests'],
  sm_ref: ['Site Manager responsibilities', 'Pre-event procedures', 'Arrival and property opening', 'Client and vendor access', 'Event monitoring', 'Closing procedures', 'Property security', 'Incident reporting', 'Emergency contacts', 'Escalation procedures'],
  vc_ref: ['New inquiry workflow', 'Tours and follow-ups', 'Soft hold management', 'Pre-booking form procedures', 'Contract preparation', 'Invoice and payment procedures', 'Calendar management', 'Client communications', 'Event preparation timelines', 'Site Manager handoffs', 'Post-event closeout'],
  info: ['Location', 'Rental spaces', 'Capacities', 'Tables and chairs', 'Equipment', 'Parking', 'Restrooms', 'Accessibility', 'Vendor flexibility', 'Catering arrangements', 'Historic building restrictions', 'Property access times', 'Setup and breakdown'],
};
// Pricing fields, in display order.
const PRICE_FIELDS = [['base_price', 'Base rental price'], ['retainer', 'Retainer'], ['included_hours', 'Included hours'], ['extra_hour', 'Additional hourly rate'], ['fees', 'Additional fees'], ['payment_schedule', 'Payment schedule'], ['booking_window', 'Booking window'], ['amenities', 'Included amenities'], ['conditions', 'Special conditions'], ['effective_date', 'Effective date'], ['notes', 'Notes']];
export const POLICY_FAQ_CATEGORIES = CATEGORIES.faq;
// A pricing or policy change can affect these templates; they are flagged for review (never edited automatically).
const REVIEW_DOC_TYPES = ['Rental Agreements', 'Booking Documents', 'Client Communication'];

const fmtDate = (iso) => iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const fmtDateTime = (iso) => iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const priceSummary = (d) => d.base_price || (d.rates || []).map(r => r.label + ' ' + r.price).join(' · ');
function driveDownload(url) {
  const m = String(url || '').match(/drive\.google\.com\/file\/d\/([^/]+)/);
  return m ? 'https://drive.google.com/uc?export=download&id=' + m[1] : url;
}
function previewUrl(url) {
  const u = String(url || '');
  if (/docs\.google\.com\/(document|spreadsheets|presentation)\//.test(u)) return u.replace(/\/(edit|view)[^/]*$/, '') + '/preview';
  const m = u.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (m) return 'https://drive.google.com/file/d/' + m[1] + '/preview';
  return u;
}

const pill = (text, bg, color) => <span style={{ fontSize: 10, fontWeight: 700, background: bg, color, borderRadius: 10, padding: '2px 8px', whiteSpace: 'nowrap' }}>{text}</span>;
const audiencePill = (a) => a === 'client' ? pill('Client-safe', '#e8f5e9', '#2e7d32') : pill('Internal only', '#f0ece6', '#6b5d4a');
const statusPill = (s) => s === 'draft' ? pill('Draft', '#fff8e1', '#8a6200') : s === 'archived' ? pill('Archived', '#eceff1', '#546e7a') : null;
const kindPill = (k) => KINDS[k] ? pill(KINDS[k].label, '#fff', KINDS[k].color) : null;
const btn = { background: '#fff', color: GOLD, border: '1px solid ' + GOLD, borderRadius: 7, padding: '5px 11px', fontSize: 12, fontWeight: 600, cursor: 'pointer', textDecoration: 'none', display: 'inline-block' };
const btnGold = { ...btn, background: GOLD, color: '#fff' };
const card = { background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 10, padding: '14px 16px' };
// Section card: gold top edge, serif heading, rows that drop open (same look as the dashboard's Pricing).
const sectionCard = { background: '#fff', border: '0.5px solid #e8e0d5', borderTop: '3px solid ' + GOLD, borderRadius: 10, overflow: 'hidden' };
const sectionHead = { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, padding: '14px 16px 10px' };
const h2 = { fontFamily: "'Cardo', Georgia, serif", fontSize: 19, fontWeight: 700, color: '#2a2420', margin: '0 0 10px' };

// Quiet text actions in the top-right corner of an opened entry.
const act = { background: 'none', border: 'none', padding: 0, color: '#8a7a62', fontSize: 12, fontWeight: 600, cursor: 'pointer', textDecoration: 'none' };
function CopyButton({ text, label, style }) {
  const [done, setDone] = React.useState(false);
  return <button type="button" style={style || btn} onClick={() => { navigator.clipboard.writeText(text || '').then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }); }}>{done ? '✓ Copied' : label}</button>;
}

// One entry (FAQ, reference, info, template): title, badges, the text, and its actions.
function ResourceCard({ r, onEdit, onArchive, onReviewed, onNewVersion, onSample, open, onToggle, highlight }) {
  const d = r.data || {};
  const isTemplate = r.kind === 'template';
  return (
    <div id={'res-' + r.id} style={{ borderTop: '1px solid #f2ece2', background: '#fff', boxShadow: highlight ? 'inset 3px 0 0 ' + GOLD : 'none' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, padding: '11px 16px', cursor: 'pointer' }} onClick={onToggle}>
        <span style={{ fontSize: 10, color: '#2a2420', width: 10, flexShrink: 0 }}>{open ? '▾' : '▸'}</span>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#2a2420', flex: 1, minWidth: 0 }}>{r.title}</span>
        {r.needs_review && pill('Review needed', '#ffebee', '#c62828')}
        {r.status !== 'approved' && statusPill(r.status)}
      </div>
      {open && (
        <div style={{ padding: '0 16px 14px 36px' }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8, alignItems: 'center' }}>
            {audiencePill(r.audience)}{statusPill(r.status)}
            {r.needs_review && pill('Review needed', '#ffebee', '#c62828')}
            {isTemplate && d.version && pill('v' + d.version, '#e3f2fd', '#1565c0')}
            {isTemplate && r.year && pill(String(r.year), '#f3e5f5', '#6a1b9a')}
            {r.quick_ref && pill('Quick reference', '#fff3e0', '#e65100')}
            <span style={{ fontSize: 11, color: '#999' }}>{r.kind === 'faq' ? 'Approved ' : 'Updated '}{fmtDate(r.approved_at || r.updated_at)}{r.updated_by && r.updated_by !== 'Setup' ? ' · ' + r.updated_by : ''}</span>
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
              {r.body && !isTemplate && <CopyButton text={r.body} label="Copy answer" style={act} />}
              {r.body && isTemplate && r.category === 'Client Communication' && <CopyButton text={r.body} label="Copy template" style={act} />}
              {isTemplate && d.url && <>
                <a href={d.url} target="_blank" rel="noopener noreferrer" style={act}>Open ↗</a>
                <a href={previewUrl(d.url)} target="_blank" rel="noopener noreferrer" style={act}>Preview</a>
                <a href={driveDownload(d.url)} target="_blank" rel="noopener noreferrer" style={act}>Download</a>
              </>}
              {isTemplate && onSample && sampleKindFor(r) && <button type="button" style={{ ...act, fontWeight: 700 }} onClick={() => onSample(sampleKindFor(r))}>View sample</button>}
              {r.needs_review && onReviewed && <button type="button" style={act} onClick={onReviewed}>Mark reviewed</button>}
              {isTemplate && r.status !== 'archived' && onNewVersion && <button type="button" style={act} onClick={onNewVersion}>New version</button>}
              {onEdit && <button type="button" style={act} onClick={onEdit}>Edit</button>}
              {onArchive && r.status !== 'archived' && <button type="button" style={{ ...act, color: '#b07a7a' }} onClick={onArchive}>Archive</button>}
            </span>
          </div>
          {r.body && <div style={{ fontSize: 13, color: '#333', whiteSpace: 'pre-wrap', lineHeight: 1.55 }}>{r.body}</div>}
          {r.detail && <details style={{ marginTop: 8 }}><summary style={{ cursor: 'pointer', color: GOLD, fontSize: 12, fontWeight: 600 }}>More detail</summary><div style={{ fontSize: 13, color: '#444', whiteSpace: 'pre-wrap', marginTop: 6, lineHeight: 1.55 }}>{r.detail}</div></details>}
          {Array.isArray(d.related) && d.related.length > 0 && <div style={{ fontSize: 12, color: '#666', marginTop: 8 }}><b>Related documents:</b> {d.related.join(', ')}</div>}
          {isTemplate && d.format && <div style={{ fontSize: 12, color: '#888', marginTop: 6 }}>Format: {d.format}</div>}
        </div>
      )}
    </div>
  );
}

// One policy on the Policies & FAQs page: question and answer, always readable. Copy stays in view; the rest sits behind the dots.
const LONG_ANSWER = 320;
function PolicyEntry({ r, first, highlight, onEdit, onArchive, onReviewed }) {
  const [menu, setMenu] = React.useState(false);
  const [full, setFull] = React.useState(false);
  const body = r.body || '', long = body.length > LONG_ANSWER;
  const decided = (r.data || {}).decided_on;
  const text = { fontSize: 15, color: '#3d352d', whiteSpace: 'pre-wrap', lineHeight: 1.6, maxWidth: 720 };
  return (
    <div id={'res-' + r.id} style={{ background: '#fff', borderTop: first ? 'none' : '1px solid #f0eae0', padding: '16px 18px', boxShadow: highlight ? 'inset 3px 0 0 ' + GOLD : 'none' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700, color: '#2a2420', lineHeight: 1.4 }}>{r.title}</div>
        <button type="button" aria-label={'More options for ' + r.title} aria-expanded={menu} onClick={() => setMenu(!menu)} style={{ flexShrink: 0, width: 40, height: 40, margin: '-9px -10px -9px 0', background: 'none', border: 'none', color: '#8a7a62', fontSize: 18, letterSpacing: 1, cursor: 'pointer' }}>•••</button>
      </div>
      {body && <div style={{ ...text, marginTop: 6 }}>{long && !full ? body.slice(0, LONG_ANSWER).replace(/\s+\S*$/, '') + '…' : body}</div>}
      {long && <button type="button" onClick={() => setFull(!full)} style={{ ...act, color: GOLD, fontSize: 13, padding: '8px 0 0' }}>{full ? 'Show less' : 'Read more'}</button>}
      {r.detail && <details style={{ marginTop: 8 }}><summary style={{ cursor: 'pointer', color: GOLD, fontSize: 13, fontWeight: 600 }}>More detail</summary><div style={{ ...text, marginTop: 6 }}>{r.detail}</div></details>}
      {Array.isArray((r.data || {}).related) && r.data.related.length > 0 && <div style={{ fontSize: 13, color: '#6b5d4a', marginTop: 8 }}><b>Related documents:</b> {r.data.related.join(', ')}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
        {body && <CopyButton text={body} label="Copy answer" style={{ ...act, color: GOLD, fontSize: 13, padding: '4px 0' }} />}
        {r.audience !== 'client' && <span style={{ fontSize: 12, color: '#7a6c58' }}>Internal only</span>}
        {decided && <span style={{ fontSize: 12, color: '#7a6c58' }}>Decided {fmtDate(decided)}</span>}
        {statusPill(r.status)}{r.needs_review && pill('Review needed', '#ffebee', '#c62828')}
      </div>
      {menu && <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap', marginTop: 10, paddingTop: 10, borderTop: '1px solid #f0eae0' }}>
        <button type="button" style={{ ...act, fontSize: 13, padding: '4px 0' }} onClick={onEdit}>Edit</button>
        {r.needs_review && <button type="button" style={{ ...act, fontSize: 13, padding: '4px 0' }} onClick={onReviewed}>Mark reviewed</button>}
        {r.status !== 'archived' && <button type="button" style={{ ...act, fontSize: 13, padding: '4px 0', color: '#a04545' }} onClick={onArchive}>Archive</button>}
        <span style={{ fontSize: 12, color: '#7a6c58', marginLeft: 'auto' }}>{r.audience === 'client' ? 'OK to share with clients · ' : ''}Approved {fmtDate(r.approved_at || r.updated_at)}{r.updated_by && r.updated_by !== 'Setup' ? ' · ' + r.updated_by : ''}</span>
      </div>}
    </div>
  );
}

// Add / edit any entry. Pricing and templates get their own fields; everything asks for a short change summary,
// which goes into the change history.
function EditModal({ entry, onClose, onSaved }) {
  const isNew = !entry.id;
  const [f, setF] = React.useState(() => ({
    title: entry.title || '', category: entry.category || '', body: entry.body || '', detail: entry.detail || '',
    audience: entry.audience || (entry.kind === 'sm_ref' || entry.kind === 'vc_ref' ? 'internal' : 'client'),
    status: entry.status || 'approved', year: entry.year || '', quick_ref: !!entry.quick_ref,
    data: { ...(entry.data || {}) }, summary: '',
    ratesText: ((entry.data || {}).rates || []).map(r => [r.label, r.price, r.extra].filter(Boolean).join(' | ')).join('\n'),
    relatedText: ((entry.data || {}).related || []).join(', '),
  }));
  const [busy, setBusy] = React.useState(false), [err, setErr] = React.useState('');
  const k = entry.kind;
  const set = (key, v) => setF(p => ({ ...p, [key]: v }));
  const setData = (key, v) => setF(p => ({ ...p, data: { ...p.data, [key]: v } }));
  async function save() {
    if (!f.title.trim()) { setErr('Add a title.'); return; }
    if (k === 'pricing' && !f.year) { setErr('Add the rental year.'); return; }
    setBusy(true); setErr('');
    const data = { ...f.data };
    if (k === 'pricing') data.rates = f.ratesText.split('\n').map(l => l.split('|').map(x => x.trim())).filter(p => p[0]).map(p => ({ label: p[0], price: p[1] || '', ...(p[2] ? { extra: p[2] } : {}) }));
    data.related = f.relatedText.split(',').map(x => x.trim()).filter(Boolean);
    const row = {
      kind: k, title: f.title.trim(), category: f.category.trim() || null, body: f.body.trim() || null, detail: f.detail.trim() || null,
      audience: f.audience, status: f.status, year: f.year ? parseInt(f.year, 10) : null, quick_ref: f.quick_ref, data,
      change_summary: f.summary.trim() || (isNew ? 'Added' : 'Updated'),
      ...(f.status === 'approved' && (isNew || entry.status !== 'approved' || f.body !== (entry.body || '')) ? { approved_at: new Date().toISOString().slice(0, 10) } : {}),
    };
    try {
      // only one approved price schedule per rental type and year: the previous one is archived
      if (k === 'pricing' && f.status === 'approved' && row.category) {
        await api('venue_resources?kind=eq.pricing&status=eq.approved&category=eq.' + encodeURIComponent(row.category) + '&year=eq.' + row.year + (isNew ? '' : '&id=neq.' + entry.id), {
          method: 'PATCH', body: JSON.stringify({ status: 'archived', change_summary: 'Replaced by a newer approved schedule' }) });
      }
      const saved = isNew
        ? await api('venue_resources', { method: 'POST', body: JSON.stringify(row) })
        : await api('venue_resources?id=eq.' + entry.id, { method: 'PATCH', body: JSON.stringify(row) });
      // a pricing or policy change flags the contracts and client documents that may mention it
      const changedContent = isNew || f.body !== (entry.body || '') || JSON.stringify(data) !== JSON.stringify(entry.data || {});
      if ((k === 'pricing' || k === 'faq') && f.status === 'approved' && changedContent) {
        const yearFilter = k === 'pricing' && row.year ? '&or=(year.is.null,year.eq.' + row.year + ')' : '';
        await api('venue_resources?kind=eq.template&status=eq.approved&category=in.(' + REVIEW_DOC_TYPES.map(c => '"' + c + '"').join(',') + ')' + yearFilter, {
          method: 'PATCH', body: JSON.stringify({ needs_review: true, change_summary: 'Flagged for review: "' + row.title + '" changed' }) }).catch(() => {});
      }
      onSaved(saved && saved[0]);
    } catch (e) { setErr(/one_approved_price|duplicate/i.test(e.message) ? 'There is already an approved schedule for this rental type and year.' : e.message); setBusy(false); }
  }
  const inp = { width: '100%', boxSizing: 'border-box', padding: '7px 10px', border: '1px solid #e0d8cc', borderRadius: 7, fontSize: 13, fontFamily: 'inherit' };
  const lab = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, fontWeight: 700, color: '#666', textTransform: 'uppercase', letterSpacing: 0.4 };
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', overflowY: 'auto' }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 680, padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={h2}>{isNew ? 'Add ' : 'Edit '}{KINDS[k].label.toLowerCase()}</div>
        <label style={lab}>{k === 'faq' ? 'Question' : k === 'template' ? 'Document name' : k === 'pricing' ? 'Name' : 'Title'}<input style={inp} value={f.title} onChange={e => set('title', e.target.value)} /></label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          <label style={lab}>{k === 'pricing' ? 'Rental type' : k === 'template' ? 'Document type' : 'Category'}
            <input style={inp} list={'cats-' + k} value={f.category} onChange={e => set('category', e.target.value)} />
            <datalist id={'cats-' + k}>{(CATEGORIES[k] || []).map(c => <option key={c} value={c} />)}</datalist>
          </label>
          {(k === 'pricing' || k === 'template') && <label style={lab}>{k === 'pricing' ? 'Rental year' : 'Applies to year (optional)'}<input style={inp} type="number" value={f.year} onChange={e => set('year', e.target.value)} /></label>}
          <label style={lab}>Status<select style={inp} value={f.status} onChange={e => set('status', e.target.value)}><option value="approved">{k === 'pricing' ? 'Approved (current)' : 'Approved'}</option><option value="draft">Draft</option><option value="archived">Archived</option></select></label>
          <label style={lab}>Audience<select style={inp} value={f.audience} onChange={e => set('audience', e.target.value)}><option value="client">Client-safe</option><option value="internal">Internal only</option></select></label>
        </div>
        {k === 'pricing' && <>
          <label style={lab}>Rates (one per line: label | price | extra-hour note)<textarea style={{ ...inp, minHeight: 70 }} value={f.ratesText} onChange={e => set('ratesText', e.target.value)} placeholder={'Saturday | $1,200\nSunday | $1,000'} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
            {PRICE_FIELDS.map(([key, label]) => <label key={key} style={lab}>{label}<input style={inp} type={key === 'effective_date' ? 'date' : 'text'} value={f.data[key] || ''} onChange={e => setData(key, e.target.value)} /></label>)}
          </div>
        </>}
        {k === 'template' && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
          <label style={{ ...lab, gridColumn: '1 / -1' }}>Link (Google Doc, Drive file or PDF)<input style={inp} value={f.data.url || ''} onChange={e => setData('url', e.target.value)} placeholder="https://docs.google.com/…" /></label>
          <label style={lab}>Version<input style={inp} value={f.data.version || ''} onChange={e => setData('version', e.target.value)} /></label>
          <label style={lab}>Format<input style={inp} value={f.data.format || ''} onChange={e => setData('format', e.target.value)} placeholder="Google Doc, PDF, Word…" /></label>
        </div>}
        {k !== 'pricing' && <label style={lab}>{k === 'faq' ? 'Official answer' : k === 'template' ? (f.category === 'Client Communication' ? 'Template text' : 'Description / intended use') : 'Content'}<textarea style={{ ...inp, minHeight: 120 }} value={f.body} onChange={e => set('body', e.target.value)} /></label>}
        {(k === 'faq' || k === 'sm_ref' || k === 'vc_ref' || k === 'info') && <label style={lab}>Detailed explanation (optional)<textarea style={{ ...inp, minHeight: 60 }} value={f.detail} onChange={e => set('detail', e.target.value)} /></label>}
        {k !== 'pricing' && <label style={lab}>Related documents (comma separated)<input style={inp} value={f.relatedText} onChange={e => set('relatedText', e.target.value)} /></label>}
        {k !== 'pricing' && k !== 'template' && <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}><input type="checkbox" checked={f.quick_ref} onChange={e => set('quick_ref', e.target.checked)} /> Show in Quick Reference</label>}
        <label style={lab}>Summary of this change<input style={inp} value={f.summary} onChange={e => set('summary', e.target.value)} placeholder={isNew ? 'e.g. Added 2027 wedding pricing' : 'e.g. Retainer raised to $1,000'} /></label>
        {err && <div style={{ color: '#b3261e', fontSize: 13 }}>{err}</div>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" style={btnGold} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
          <button type="button" style={btn} onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

function PricingCard({ r, onEdit, onArchive }) {
  const d = r.data || {};
  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: '#2a2420', flex: 1 }}>{r.title}</div>
        {r.status === 'approved' ? pill('Current approved', '#e8f5e9', '#2e7d32') : statusPill(r.status)}{audiencePill(r.audience)}
      </div>
      {d.base_price && <div style={{ fontFamily: "'Cardo', Georgia, serif", fontSize: 26, color: GOLD, marginTop: 4 }}>{d.base_price}</div>}
      {(d.rates || []).length > 0 && <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 8, fontSize: 13 }}><tbody>
        {d.rates.map((x, i) => <tr key={i} style={{ borderTop: i ? '1px solid #f2ece2' : 'none' }}><td style={{ padding: '6px 0', color: '#444' }}>{x.label}</td><td style={{ padding: '6px 0', fontWeight: 700, color: GOLD, textAlign: 'right', whiteSpace: 'nowrap' }}>{x.price}</td>{x.extra && <td style={{ padding: '6px 0 6px 10px', color: '#888', fontSize: 12, whiteSpace: 'nowrap' }}>{x.extra}</td>}</tr>)}
      </tbody></table>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px 16px', marginTop: 10 }}>
        {PRICE_FIELDS.filter(([key]) => key !== 'base_price' && d[key]).map(([key, label]) => <div key={key}><div style={{ fontSize: 10, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div><div style={{ fontSize: 13, color: '#333', whiteSpace: 'pre-wrap' }}>{key === 'effective_date' ? fmtDate(d[key]) : d[key]}</div></div>)}
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" style={btn} onClick={onEdit}>Edit</button>
        {r.status !== 'archived' && <button type="button" style={{ ...btn, color: '#a04545', borderColor: '#e0b4b4' }} onClick={onArchive}>Archive</button>}
        <span style={{ fontSize: 11, color: '#999', marginLeft: 'auto' }}>Updated {fmtDate(r.updated_at)}{r.updated_by && r.updated_by !== 'Setup' ? ' · ' + r.updated_by : ''}</span>
      </div>
    </div>
  );
}

// What changed between two versions of an entry, as "field: old → new" lines.
function diffLines(prev, next) {
  if (!prev || !next) return [];
  const out = [];
  ['title', 'category', 'status', 'audience', 'year', 'body', 'detail', 'quick_ref', 'needs_review'].forEach(k => { if (JSON.stringify(prev[k]) !== JSON.stringify(next[k])) out.push([k.replace('_', ' '), prev[k], next[k]]); });
  const pd = prev.data || {}, nd = next.data || {};
  Array.from(new Set(Object.keys(pd).concat(Object.keys(nd)))).forEach(k => { if (JSON.stringify(pd[k]) !== JSON.stringify(nd[k])) out.push([k.replace(/_/g, ' '), pd[k], nd[k]]); });
  return out;
}
const show = (v) => v == null || v === '' ? '—' : typeof v === 'object' ? (Array.isArray(v) ? v.map(x => typeof x === 'object' ? Object.values(x).join(' ') : x).join('; ') : JSON.stringify(v)) : String(v);

function ChangesList({ history, compact }) {
  const [open, setOpen] = React.useState(null);
  return (
    <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
      {history.length === 0 && <div style={{ padding: 16, fontSize: 13, color: '#999' }}>No changes yet.</div>}
      {history.map((h, i) => {
        const lines = diffLines(h.previous, h.next);
        const big = h.kind === 'pricing' || h.kind === 'template' || h.kind === 'faq';
        return (
          <div key={h.id} style={{ padding: '10px 14px', borderTop: i ? '1px solid #f2ece2' : 'none', background: big && h.action !== 'created' ? '#fffdf7' : '#fff' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: '#888', minWidth: 150 }}>{fmtDateTime(h.at)}</span>
              {kindPill(h.kind)}
              <span style={{ fontSize: 13, fontWeight: 700, color: '#2a2420' }}>{h.title}</span>
              {h.category && <span style={{ fontSize: 12, color: '#888' }}>· {h.category}</span>}
            </div>
            <div style={{ fontSize: 12, color: '#555', marginTop: 3 }}>
              <b style={{ textTransform: 'capitalize' }}>{h.action}</b>{h.summary ? ': ' + h.summary : ''}{h.updated_by ? ' — ' + h.updated_by : ''}
              {!compact && lines.length > 0 && <button type="button" onClick={() => setOpen(open === h.id ? null : h.id)} style={{ background: 'none', border: 'none', color: GOLD, fontWeight: 600, fontSize: 12, cursor: 'pointer', marginLeft: 8 }}>{open === h.id ? 'Hide' : 'Previous vs new'}</button>}
            </div>
            {open === h.id && <div style={{ marginTop: 6, fontSize: 12 }}>
              {lines.map(([k, a, b]) => <div key={k} style={{ padding: '4px 0', borderTop: '1px dashed #eee' }}><b style={{ textTransform: 'capitalize' }}>{k}:</b> <span style={{ color: '#a04545', textDecoration: 'line-through', whiteSpace: 'pre-wrap' }}>{show(a)}</span> → <span style={{ color: '#2e7d32', whiteSpace: 'pre-wrap' }}>{show(b)}</span></div>)}
            </div>}
          </div>
        );
      })}
    </div>
  );
}

// Dashboard tiles: one per section.
const TILE_ICONS = {
  pricing: <><circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .9-3 2.1 0 2.9 6 1.6 6 4.6 0 1.2-1.3 2.3-3 2.3-1.5 0-2.7-.6-3.2-1.7"/><line x1="12" y1="6" x2="12" y2="8"/><line x1="12" y1="17" x2="12" y2="18.5"/></>,
  templates: <><rect x="5" y="3" width="14" height="18" rx="2"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="13" y2="16"/></>,
  faq: <><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 0 1 4.9.7c0 1.7-2.4 2.1-2.4 3.6"/><line x1="12" y1="17" x2="12" y2="17.01"/></>,
  sm: <><rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2.5" width="6" height="3" rx="1"/><polyline points="9 13 11 15 15 11"/></>,
  vc: <><circle cx="9" cy="8" r="3.2"/><circle cx="16.5" cy="8.5" r="2.6"/><path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1"/><path d="M16 14h1a4 4 0 0 1 4 4v1"/></>,
  info: <><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></>,
};
const TILES = [['pricing', 'Pricing & Packages', 'Annual rental rates'], ['templates', 'Contract Templates', 'Official documents'], ['faq', 'Policies & FAQs', 'Rules and answers'], ['sm', 'Site Manager', 'Event-day procedures'], ['vc', 'Venue Coordinator', 'Booking workflows'], ['info', 'Venue Information', 'Spaces and amenities']];
const NAV_GROUPS = [
  ['Policies & FAQs', [['faq', 'Policies & FAQs'], ['info', 'Venue Information']]],
  ['Templates & Forms', [['templates', 'Contract Templates']]],
  ['Venue Resources', [['pricing', 'Pricing & Packages'], ['info', 'Spaces & Amenities']]],
  ['Team & Operations', [['sm', 'Site Manager'], ['vc', 'Venue Coordinator'], ['changes', 'Change History']]],
];
function NavMenu({ label, items, tab, onPick }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef(null);
  React.useEffect(() => {
    if (!open) return;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const active = items.some(([k]) => k === tab);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" onClick={() => setOpen(!open)} style={{ background: 'none', border: 'none', borderBottom: '2px solid ' + (active ? GOLD : 'transparent'), padding: '8px 4px', cursor: 'pointer', fontFamily: "'Cardo', Georgia, serif", fontSize: 16, color: active ? GOLD : '#2a2420', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        {label}
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
      </button>
      {open && <div style={{ position: 'absolute', top: '100%', left: 0, marginTop: 4, minWidth: 210, background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 10, boxShadow: '0 8px 22px rgba(60,40,10,0.14)', padding: 6, zIndex: 30 }}>
        {items.map(([k, t]) => <button key={t} type="button" onClick={() => { setOpen(false); onPick(k); }} style={{ display: 'block', width: '100%', textAlign: 'left', background: k === tab ? '#faf6ef' : 'none', border: 'none', borderRadius: 7, padding: '9px 12px', fontSize: 14, cursor: 'pointer', color: '#2a2420' }}>{t}</button>)}
      </div>}
    </div>
  );
}
const Chev = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#b5a68c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 6 15 12 9 18" /></svg>;
function SectionTile({ id, title, sub, count, onClick }) {
  const [hover, setHover] = React.useState(false);
  return (
    <button type="button" onClick={onClick} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{ textAlign: 'left', background: hover ? '#fdfaf4' : '#fff', border: '1px solid ' + (hover ? '#c9b48f' : '#e8e0d5'), borderRadius: 14, padding: '18px 20px', cursor: 'pointer', boxShadow: hover ? '0 4px 14px rgba(136,108,68,.12)' : 'none', transition: 'all .15s' }}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={GOLD} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{TILE_ICONS[id]}</svg>
      <div style={{ fontFamily: "'Cardo', Georgia, serif", fontSize: 19, fontWeight: 700, color: '#2a2420', marginTop: 10 }}>{title}</div>
      <div style={{ fontSize: 13, color: '#8a7a62', marginTop: 4 }}>{sub}{count ? ' · ' + count : ''}</div>
    </button>
  );
}

export function VenuePoliciesView() {
  const [rows, setRows] = React.useState(null);
  const [history, setHistory] = React.useState([]);
  const [tab, setTab] = React.useState('home');
  const [q, setQ] = React.useState('');
  const [year, setYear] = React.useState(null);
  const [openId, setOpenId] = React.useState(null);
  const [polCat, setPolCat] = React.useState(null); // Policies & FAQs: the category pill picked as a filter (null = all)
  const [openPrice, setOpenPrice] = React.useState(null); // dashboard pricing row that is open
  const [editing, setEditing] = React.useState(null);
  const [sample, setSample] = React.useState(null); // template sample shown in a modal
  const [showArchived, setShowArchived] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [hf, setHf] = React.useState({ from: '', to: '', category: '', kind: '', person: '' });

  function load() {
    Promise.all([
      api('venue_resources?select=*&order=kind.asc,category.asc,sort_order.asc,title.asc'),
      api('venue_resource_history?select=*&order=at.desc&limit=500'),
    ]).then(([r, h]) => { setRows(r || []); setHistory(h || []); setErr(''); })
      .catch(e => { setRows([]); setErr(/venue_resources/.test(e.message) ? 'The Policies & Resources tables are not set up yet.' : e.message); });
  }
  React.useEffect(load, []);

  const all = rows || [];
  const live = all.filter(r => showArchived || r.status !== 'archived');
  const years = Array.from(new Set(all.filter(r => r.kind === 'pricing' && r.year).map(r => r.year))).sort();
  const thisYear = new Date().getFullYear();
  const curYear = year || (years.includes(thisYear) ? thisYear : years[years.length - 1]) || thisYear;
  // Quick Reference reads the approved pricing for the current rental year
  const quickYear = years.includes(thisYear) ? thisYear : years.filter(y => y <= thisYear).pop() || years[0];
  const currentPricing = all.filter(r => r.kind === 'pricing' && r.status === 'approved' && r.year === quickYear).sort((a, b) => a.sort_order - b.sort_order);

  async function patch(r, body, summary) {
    try { await api('venue_resources?id=eq.' + r.id, { method: 'PATCH', body: JSON.stringify({ ...body, change_summary: summary }) }); load(); }
    catch (e) { setErr(e.message); }
  }
  const archive = (r) => { if (window.confirm('Archive "' + r.title + '"? It stays in the history and can be restored by editing it.')) patch(r, { status: 'archived' }, 'Archived'); };
  const reviewed = (r) => patch(r, { needs_review: false }, 'Reviewed after a pricing/policy change');
  // A new version of a template: a copy with the next version number; the old one is archived (kept for reference).
  async function newVersion(r) {
    const url = window.prompt('Link to the new version (Google Doc, Drive file or PDF):', (r.data || {}).url || '');
    if (url == null) return;
    const v = String((parseInt((r.data || {}).version, 10) || 1) + 1);
    try {
      await api('venue_resources?id=eq.' + r.id, { method: 'PATCH', body: JSON.stringify({ status: 'archived', change_summary: 'Replaced by version ' + v }) });
      await api('venue_resources', { method: 'POST', body: JSON.stringify({ kind: 'template', category: r.category, title: r.title, body: r.body, audience: r.audience, status: 'approved', year: r.year, sort_order: r.sort_order, approved_at: new Date().toISOString().slice(0, 10), data: { ...(r.data || {}), url: url.trim(), version: v }, change_summary: 'New version ' + v }) });
      load();
    } catch (e) { setErr(e.message); }
  }
  function goTo(r) { setTab(KINDS[r.kind].tab); if (r.kind === 'pricing' && r.year) setYear(r.year); setOpenId(r.id); setPolCat(null); setQ(''); setTimeout(() => { const el = document.getElementById('res-' + r.id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60); }

  const needle = q.trim().toLowerCase();
  const results = needle ? live.filter(r => JSON.stringify([r.title, r.category, r.body, r.detail, r.data]).toLowerCase().includes(needle)) : [];
  const cardFor = (r) => <ResourceCard key={r.id} r={r} open={openId === r.id} highlight={openId === r.id} onToggle={() => setOpenId(openId === r.id ? null : r.id)}
    onEdit={() => setEditing(r)} onArchive={() => archive(r)} onReviewed={() => reviewed(r)} onNewVersion={() => newVersion(r)} onSample={(k) => openTemplateSample(k, setSample)} />;
  const grouped = (kind) => {
    const list = live.filter(r => r.kind === kind);
    const cats = Array.from(new Set((CATEGORIES[kind] || []).filter(c => list.some(r => r.category === c)).concat(list.map(r => r.category || 'Other'))));
    // one card per category, like the dashboard's Pricing: a heading, then a row per entry that drops open
    return cats.map(c => <div key={c} style={{ ...sectionCard, marginBottom: 16 }}>
      <div style={sectionHead}><div style={{ ...h2, margin: 0 }}>{c}</div><span style={{ fontSize: 12, color: '#999' }}>{list.filter(r => (r.category || 'Other') === c).length}</span></div>
      {list.filter(r => (r.category || 'Other') === c).map(cardFor)}
    </div>);
  };
  // Policies & FAQs: a heading per category on the page background, with its answers together on one white card.
  const policyList = () => {
    const list = live.filter(r => r.kind === 'faq');
    const cats = Array.from(new Set(CATEGORIES.faq.filter(c => list.some(r => r.category === c)).concat(list.map(r => r.category || 'Other'))));
    const active = polCat && cats.indexOf(polCat) >= 0 ? polCat : null;
    const shown = active ? [active] : cats;
    const pill = (label, on, fn) => <button key={label} type="button" onClick={fn} style={{ flexShrink: 0, background: on ? GOLD : '#fff', border: '1px solid ' + (on ? GOLD : '#e0d6c5'), borderRadius: 18, padding: '9px 14px', fontSize: 13, color: on ? '#fff' : '#5c4a30', cursor: 'pointer' }}>{label}</button>;
    return <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: window.innerWidth >= 700 ? 'wrap' : 'nowrap', overflowX: 'auto', paddingBottom: 8, marginBottom: 14 }}>
        {pill('All', !active, () => setPolCat(null))}
        {cats.map(c => pill(c, active === c, () => setPolCat(active === c ? null : c)))}
      </div>
      {shown.map((c, i) => <section key={c} id={'policy-cat-' + i} style={{ marginBottom: 28, scrollMarginTop: 120 }}>
        <h2 style={{ ...h2, fontSize: 21, color: GOLD, margin: '0 0 10px 2px' }}>{c}</h2>
        <div style={{ background: '#fff', border: '1px solid #ebe3d6', borderRadius: 12, overflow: 'hidden' }}>
          {list.filter(r => (r.category || 'Other') === c).map((r, n) => <PolicyEntry key={r.id} r={r} first={n === 0} highlight={openId === r.id} onEdit={() => setEditing(r)} onArchive={() => archive(r)} onReviewed={() => reviewed(r)} />)}
        </div>
      </section>)}
    </div>;
  };
  const addBtn = (kind, extra) => <button type="button" style={btnGold} onClick={() => setEditing({ kind, ...(extra || {}) })}>+ Add {KINDS[kind].label.toLowerCase()}</button>;

  const hist = history.filter(h => (!hf.from || h.at >= hf.from) && (!hf.to || h.at.slice(0, 10) <= hf.to) && (!hf.category || h.category === hf.category) && (!hf.kind || h.kind === hf.kind) && (!hf.person || h.updated_by === hf.person));
  const sel = { padding: '6px 8px', border: '1px solid #e0d8cc', borderRadius: 7, fontSize: 12, background: '#fff' };

  return (
    <div style={{ maxWidth: 980 }}>
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search policies, pricing, templates, FAQs and procedures…"
        style={{ width: '100%', boxSizing: 'border-box', padding: '11px 14px', border: '1px solid #ded7cb', borderRadius: 10, fontSize: 14, marginBottom: 12, background: '#fff' }} />
      <div style={{ display: 'flex', gap: '2px 26px', flexWrap: 'wrap', alignItems: 'center', marginBottom: 16, borderBottom: '1px solid #ece4d6', paddingBottom: 2 }}>
        <button type="button" onClick={() => { setTab('home'); setQ(''); }} style={{ background: 'none', border: 'none', borderBottom: '2px solid ' + (tab === 'home' && !needle ? GOLD : 'transparent'), padding: '8px 4px', cursor: 'pointer', fontFamily: "'Cardo', Georgia, serif", fontSize: 16, color: tab === 'home' && !needle ? GOLD : '#2a2420' }}>Dashboard</button>
        {NAV_GROUPS.map(([label, items]) => <NavMenu key={label} label={label} items={items} tab={needle ? '' : tab} onPick={(k) => { setTab(k); setQ(''); }} />)}
        <button type="button" onClick={printPricingGuide} title="Opens the 2027 pricing guide and the non-profit guide as a printable handout" style={{ marginLeft: 'auto', background: '#fff', color: GOLD, border: '1px solid ' + GOLD, borderRadius: 8, padding: '6px 13px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>🖨 Print pricing guide</button>
        <label style={{ fontSize: 12, color: '#777', display: 'flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={showArchived} onChange={e => setShowArchived(e.target.checked)} /> Show archived</label>
      </div>
      {err && <div style={{ color: '#b3261e', fontSize: 13, marginBottom: 10 }}>{err}</div>}
      {rows === null ? <div style={{ color: '#aaa' }}>Loading…</div> : needle ? (
        <div>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 8 }}>{results.length} result{results.length === 1 ? '' : 's'}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {results.map(r => <button key={r.id} type="button" onClick={() => goTo(r)} style={{ ...card, padding: '10px 14px', textAlign: 'left', cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              {kindPill(r.kind)}<span style={{ fontWeight: 700, fontSize: 13, color: '#2a2420' }}>{r.title}</span>
              <span style={{ fontSize: 12, color: '#888' }}>{r.category}{r.year ? ' · ' + r.year : ''}</span>
              {audiencePill(r.audience)}{statusPill(r.status)}
            </button>)}
          </div>
        </div>
      ) : tab === 'home' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 14 }}>
            <div style={sectionCard}>
              <div style={sectionHead}><div style={{ ...h2, margin: 0 }}>Quick Actions</div></div>
              {[['Print Pricing Guide', printPricingGuide], ['Access Contract Templates', () => setTab('templates')], ['View Venue Information', () => setTab('info')], ['Site Manager Procedures', () => setTab('sm')], ['Contact the Venue Coordinator', () => setTab('vc')]].map(([t, fn]) =>
                <button key={t} type="button" onClick={fn} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '11px 16px', background: '#fff', border: 'none', borderTop: '1px solid #f2ece2', cursor: 'pointer', fontSize: 14, color: '#2a2420', textAlign: 'left' }}>{t}<Chev /></button>)}
            </div>
            <div style={sectionCard}>
              <div style={sectionHead}><div style={{ ...h2, margin: 0 }}>Recent Updates</div></div>
              {history.filter(h => h.updated_by !== 'Setup').slice(0, 3).map(h => <div key={h.id} style={{ padding: '10px 16px', borderTop: '1px solid #f2ece2' }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#2a2420' }}>{h.title}</div>
                <div style={{ fontSize: 12, color: '#8a7a62', marginTop: 2 }}>{h.action ? h.action.charAt(0).toUpperCase() + h.action.slice(1) + ' · ' : ''}{fmtDate(h.at)}</div>
              </div>)}
              {history.filter(h => h.updated_by !== 'Setup').length === 0 && <div style={{ padding: '10px 16px', fontSize: 13, color: '#888', borderTop: '1px solid #f2ece2' }}>No changes yet.</div>}
              <button type="button" onClick={() => setTab('changes')} style={{ width: '100%', padding: '11px 16px', background: '#fff', border: 'none', borderTop: '1px solid #f2ece2', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: GOLD, textAlign: 'left' }}>View All Updates →</button>
            </div>
            <div style={sectionCard}>
              <div style={{ padding: '14px 16px', background: 'linear-gradient(135deg, #a58558, #886c44)' }}><div style={{ ...h2, margin: 0, color: '#fff' }}>Quick Reference</div></div>
              {live.filter(r => r.kind === 'faq' && r.status === 'approved').slice(0, 4).map(r =>
                <button key={r.id} type="button" onClick={() => goTo(r)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '11px 16px', background: '#fff', border: 'none', borderTop: '1px solid #f2ece2', cursor: 'pointer', fontSize: 14, color: '#2a2420', textAlign: 'left' }}>{r.title}<Chev /></button>)}
              <button type="button" onClick={() => setTab('faq')} style={{ width: '100%', padding: '11px 16px', background: '#fff', border: 'none', borderTop: '1px solid #f2ece2', cursor: 'pointer', fontSize: 13, fontWeight: 600, color: GOLD, textAlign: 'left' }}>View Full FAQs →</button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
            {TILES.map(([id, title, sub]) => <SectionTile key={id} id={id} title={title} sub={sub} count={live.filter(r => r.kind === TAB_KIND[id] && r.status !== 'archived').length} onClick={() => setTab(id)} />)}
          </div>
          <div style={{ ...card, borderTop: '3px solid ' + GOLD, padding: 0, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '14px 16px 6px' }}>
              <div style={{ ...h2, margin: 0 }}>Pricing {quickYear ? <span style={{ fontSize: 13, color: '#888', fontFamily: 'inherit', fontWeight: 400 }}>· {quickYear} rates</span> : null}</div>
              <button type="button" style={btn} onClick={() => setTab('pricing')}>All years</button>
            </div>
            {currentPricing.length === 0 && <div style={{ padding: '6px 16px 14px', fontSize: 13, color: '#888' }}>No approved pricing for this year yet.</div>}
            {currentPricing.map(r => {
              const d = r.data || {}, isOpen = openPrice === r.id;
              return <div key={r.id} style={{ borderTop: '1px solid #f2ece2' }}>
                <button type="button" onClick={() => setOpenPrice(isOpen ? null : r.id)} style={{ width: '100%', display: 'flex', alignItems: 'baseline', gap: 10, padding: '11px 16px', background: isOpen ? '#faf6ef' : '#fff', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#2a2420', flex: 1 }}>{isOpen ? '▾ ' : '▸ '}{r.category || r.title}</span>

                </button>
                {isOpen && <div style={{ padding: '0 16px 14px', background: '#faf6ef' }}><PricingCard r={r} onEdit={() => setEditing(r)} onArchive={() => archive(r)} /></div>}
              </div>;
            })}
          </div>
          <div style={{ ...card, borderTop: '3px solid ' + GOLD }}>
            <div style={h2}>Quick Reference</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {live.filter(r => r.quick_ref && r.status === 'approved').map(r => <div key={r.id} style={{ display: 'flex', gap: 10, alignItems: 'baseline', borderTop: '1px solid #f2ece2', paddingTop: 6 }}>
                <button type="button" onClick={() => goTo(r)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#2a2420' }}>{r.title}</div>
                  <div style={{ fontSize: 12, color: '#555', marginTop: 1 }}>{r.body}</div>
                </button>
                {audiencePill(r.audience)}
              </div>)}
            </div>
            {live.some(r => r.kind === 'template' && r.status === 'approved') && <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: '#8a7a62', marginBottom: 6 }}>Frequently requested documents</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{live.filter(r => r.kind === 'template' && r.status === 'approved').slice(0, 8).map(r => <button key={r.id} type="button" style={btn} onClick={() => goTo(r)}>{r.title}</button>)}</div>
            </div>}
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}><div style={h2}>Recently Updated</div><button type="button" style={btn} onClick={() => setTab('changes')}>View all changes</button></div>
            <ChangesList history={history.filter(h => h.updated_by !== 'Setup').slice(0, 5)} compact />
          </div>
        </div>
      ) : tab === 'pricing' ? (
        <div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
            <span style={{ fontSize: 12, color: '#777' }}>Rental year:</span>
            {Array.from(new Set(years.concat([curYear]))).sort().map(y => <button key={y} type="button" onClick={() => setYear(y)} style={{ ...btn, background: y === curYear ? GOLD : '#fff', color: y === curYear ? '#fff' : GOLD }}>{y}</button>)}
            <button type="button" style={btn} onClick={() => { const y = window.prompt('Add a rental year:', String(Math.max(thisYear, ...years) + 1)); if (y && /^\d{4}$/.test(y)) setYear(parseInt(y, 10)); }}>+ Year</button>
            <span style={{ marginLeft: 'auto' }}>{addBtn('pricing', { year: curYear })}</span>
          </div>
          {curYear === quickYear && <div style={{ fontSize: 12, color: '#2e7d32', marginBottom: 10 }}>These are the current rates shown in Quick Reference.</div>}
          {live.some(r => r.kind === 'pricing' && r.year === curYear) && <div style={sectionCard}>
            <div style={sectionHead}><div style={{ ...h2, margin: 0 }}>Pricing <span style={{ fontSize: 13, color: '#888', fontFamily: 'inherit', fontWeight: 400 }}>· {curYear} rates</span></div></div>
            {live.filter(r => r.kind === 'pricing' && r.year === curYear).sort((a, b) => a.sort_order - b.sort_order).map(r => {
              const isOpen = openId === r.id;
              return <div key={r.id} id={'res-' + r.id} style={{ borderTop: '1px solid #f2ece2' }}>
                <button type="button" onClick={() => setOpenId(isOpen ? null : r.id)} style={{ width: '100%', display: 'flex', alignItems: 'baseline', gap: 10, padding: '11px 16px', background: isOpen ? '#faf6ef' : '#fff', border: 'none', cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ fontSize: 10, color: '#2a2420', width: 10 }}>{isOpen ? '▾' : '▸'}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: '#2a2420', flex: 1 }}>{r.category || r.title}</span>
                  {r.status !== 'approved' && statusPill(r.status)}
                </button>
                {isOpen && <div style={{ padding: '0 16px 14px', background: '#faf6ef' }}><PricingCard r={r} onEdit={() => setEditing(r)} onArchive={() => archive(r)} /></div>}
              </div>;
            })}
          </div>}
          {!live.some(r => r.kind === 'pricing' && r.year === curYear) && <div style={{ ...card, color: '#888', fontSize: 13 }}>No pricing for {curYear} yet. Use “+ Add pricing” to enter it.</div>}
        </div>
      ) : tab === 'changes' ? (
        <div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
            <label style={{ fontSize: 12, color: '#777' }}>From <input type="date" style={sel} value={hf.from} onChange={e => setHf({ ...hf, from: e.target.value })} /></label>
            <label style={{ fontSize: 12, color: '#777' }}>To <input type="date" style={sel} value={hf.to} onChange={e => setHf({ ...hf, to: e.target.value })} /></label>
            <select style={sel} value={hf.kind} onChange={e => setHf({ ...hf, kind: e.target.value })}><option value="">All resource types</option>{Object.keys(KINDS).map(k => <option key={k} value={k}>{KINDS[k].label}</option>)}</select>
            <select style={sel} value={hf.category} onChange={e => setHf({ ...hf, category: e.target.value })}><option value="">All categories</option>{Array.from(new Set(history.map(h => h.category).filter(Boolean))).sort().map(c => <option key={c} value={c}>{c}</option>)}</select>
            <select style={sel} value={hf.person} onChange={e => setHf({ ...hf, person: e.target.value })}><option value="">Everyone</option>{Array.from(new Set(history.map(h => h.updated_by).filter(Boolean))).sort().map(p => <option key={p} value={p}>{p}</option>)}</select>
          </div>
          <ChangesList history={hist} />
        </div>
      ) : (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>{addBtn(TAB_KIND[tab])}</div>
          {tab === 'templates' && <div style={{ fontSize: 12, color: '#777', marginBottom: 12 }}>Contracts are never changed automatically: when pricing or a policy changes, the contracts and client documents that may mention it are marked “Review needed”.</div>}
          {live.some(r => r.kind === TAB_KIND[tab]) ? (tab === 'faq' ? policyList() : grouped(TAB_KIND[tab])) : <div style={{ ...card, color: '#888', fontSize: 13 }}>Nothing here yet.</div>}
        </div>
      )}
      {sample && <TemplateSampleModal kind={sample} onClose={() => setSample(null)} />}
      {editing && <EditModal entry={editing} onClose={() => setEditing(null)} onSaved={(r) => { setEditing(null); if (r) setOpenId(r.id); load(); }} />}
    </div>
  );
}
