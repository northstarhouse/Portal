// Quick answers: a drop-down of the approved, client-safe answers from Venue Rentals > Policies & FAQs (rehearsal times, music cut-off, vendors...).
// Choosing one adds its answer to the message being written, so it never has to be retyped.
const QA_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', QA_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
let qaCache = null, qaLoading = null;
function loadQuickAnswers() {
  if (qaCache) return Promise.resolve(qaCache);
  if (!qaLoading) qaLoading = fetch(QA_URL + '/rest/v1/venue_resources?select=id,category,title,body,sort_order&kind=eq.faq&status=eq.approved&audience=eq.client&order=sort_order.asc', { headers: { apikey: QA_KEY, Authorization: 'Bearer ' + QA_KEY } })
    .then(r => r.ok ? r.json() : []).catch(() => []).then(rows => { qaCache = (Array.isArray(rows) ? rows : []).filter(r => String(r.body || '').trim()); qaLoading = null; return qaCache; });
  return qaLoading;
}
// Adds an answer under whatever has been typed already, with a blank line between.
export const addAnswerTo = (current, answer) => (String(current || '').trim() ? String(current).replace(/\s+$/, '') + '\n\n' : '') + String(answer || '').trim();

export function QuickAnswers({ onPick, style }) {
  const [rows, setRows] = React.useState(qaCache || []);
  React.useEffect(() => { let on = true; loadQuickAnswers().then(r => { if (on) setRows(r); }); return () => { on = false; }; }, []);
  if (!rows.length) return null;
  const cats = []; rows.forEach(r => { const c = r.category || 'Other'; if (cats.indexOf(c) < 0) cats.push(c); });
  return <select aria-label="Add a quick answer from Policies" value="" onChange={e => { const r = rows.find(x => x.id === e.target.value); if (r) onPick(String(r.body).trim()); }}
    style={{ border: '1px solid #e0d8cc', background: '#fff', borderRadius: 7, padding: '6px 10px', fontSize: 12, color: '#6b5d4a', cursor: 'pointer', maxWidth: '100%', ...style }}>
    <option value="">+ Quick answer from Policies…</option>
    {cats.map(c => <optgroup key={c} label={c}>{rows.filter(r => (r.category || 'Other') === c).map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</optgroup>)}
  </select>;
}
