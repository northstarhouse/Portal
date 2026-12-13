// Women's History Month partner form (Admin > Forms): "Create event page" puts a request on the website calendar.
// It publishes a website event for the chosen date (the same kind Admin > New Event makes), so the date shows on the
// calendar and the venue rental calendar blocks it. Private details (setup, food, cleaning, contact) go to the request's notes.
import React from 'react';

const GOLD = '#886c44';
const NL = String.fromCharCode(10);
export const WHM_FORM_ID = '7bad29bb-eb90-495d-b4fd-9ebc0f3f34ff';

// "3pm", "2:30 pm", "14:00" -> "15:00". A bare 1-7 is read as an afternoon time. Anything else -> ''.
function clock(t) {
  const m = String(t || '').trim().toLowerCase().match(/(\d{1,2})(?::(\d{2}))?\s*(a|p)?\.?m?\.?/);
  if (!m) return '';
  let h = parseInt(m[1], 10);
  const mi = m[2] ? parseInt(m[2], 10) : 0;
  if (m[3] === 'p' && h < 12) h += 12;
  if (m[3] === 'a' && h === 12) h = 0;
  if (!m[3] && h >= 1 && h <= 7) h += 12;
  if (h > 23 || mi > 59) return '';
  return String(h).padStart(2, '0') + ':' + String(mi).padStart(2, '0');
}
const nice = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

export function WhmAddToCalendar({ r, supabaseUrl, supabaseKey, logActivity, onAdded }) {
  const a = r.answers || {};
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState(null);
  const what = String(a.whm_what || '').trim(), org = String(a.whm_org || '').trim();
  const charge = String(a.whm_charge || '').trim(), price = String(a.whm_price || '').trim(), where = String(a.whm_where || '').trim(), who = String(a.whm_who || '').trim();
  const tickets = charge && !/^no\b/i.test(charge)
    ? 'Tickets: ' + charge + (price ? ' ($' + price.replace(/^\$/, '') + ')' : '') + (where ? '. ' + where : '') + '.'
    : charge ? charge.replace(/^no,?\s*/i, '').replace(/^./, (c) => c.toUpperCase()) + '.' : '';
  const descDefault = [what, org ? 'Presented by ' + org + '.' : '', who ? 'Who can come: ' + who + '.' : '', tickets, "Part of Women's History Month at North Star House."].filter(Boolean).join('\n\n');
  const [f, setF] = React.useState({ title: String(a.whm_title || '').trim() || what.slice(0, 70), date: String(a.whm_date1 || ''), start: clock(a.whm_start) || '18:00', end: '', desc: descDefault });
  const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
  const notes = r.internal_notes || '';
  const already = /Event page drafted/i.test(notes);
  const draftId = (notes.match(/\[draft:([0-9a-f-]{36})\]/i) || [])[1] || '';
  const inp = { width: '100%', boxSizing: 'border-box', padding: '7px 9px', border: '0.5px solid #d8d0c4', borderRadius: 7, fontSize: 13, fontFamily: 'inherit', background: '#fff' };
  const lb = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#888', marginBottom: 10 };
  const dates = [a.whm_date1, a.whm_date2].filter(Boolean);

  function openEditor(id) {
    try { if (id) sessionStorage.setItem('nsh-edit-site-event', id); } catch (e) {}
    window.location.hash = 'new-site-event';
  }
  function add() {
    if (busy) return;
    if (!f.title.trim()) { setMsg({ ok: false, text: 'Give the event a title.' }); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) { setMsg({ ok: false, text: 'Choose the date.' }); return; }
    if (!window.confirm('Create a draft event page for "' + f.title.trim() + '" on ' + nice(f.date) + '? It is NOT on the website or the calendar until you confirm the details and publish it.')) return;
    setBusy(true); setMsg(null);
    const H = { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey, 'Content-Type': 'application/json' };
    fetch(supabaseUrl + '/functions/v1/site-events-admin', {
      method: 'POST', headers: H,
      body: JSON.stringify({ action: 'save', event: { title: f.title.trim(), short_description: ("Women's History Month: " + f.desc.split(NL)[0]).slice(0, 300), description: f.desc, date: f.date, start_time: f.start || '18:00', end_time: f.end || '', registration_type: 'NONE', status: 'draft' } }),
    })
      .then((res) => res.json().catch(() => ({})).then((j) => { if (!res.ok || j.error) throw new Error(j.error || 'Something went wrong. Please try again.'); return j; }))
      .then((j) => {
        const id = j.event && j.event.id;
        const details = [['Setup starts', a.whm_setup], ['Out by', a.whm_out], ['Expected attendance', a.whm_attend], ['Food or drink', a.whm_food], ['Needs', a.whm_needs], ['Contact', [a.whm_contact, a.whm_email, a.whm_phone].filter(Boolean).join(' · ')]]
          .filter((p) => p[1]).map((p) => p[0] + ': ' + p[1]).join(NL);
        const note = [r.internal_notes, 'Event page drafted for ' + nice(f.date) + ' (' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + '), not live until published.' + (id ? ' [draft:' + id + ']' : ''), details].filter(Boolean).join(NL);
        return fetch(supabaseUrl + '/rest/v1/nsh_form_responses?id=eq.' + r.id, { method: 'PATCH', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'handled', internal_notes: note }) })
          .then(() => { logActivity("Women's History Month event page drafted: " + f.title.trim() + ' (' + f.date + ')', 'whm_calendar_added'); onAdded(r.id, note); setOpen(false); openEditor(id); });
      })
      .catch((e) => setMsg({ ok: false, text: e.message }))
      .finally(() => setBusy(false));
  }

  // Undo: deletes the event page this made and puts the request back to unhandled.
  function undo() {
    if (busy) return;
    if (!window.confirm('Delete the event page that was created for this request? If it was already published, it comes off the website and calendar.')) return;
    setBusy(true); setMsg(null);
    const H = { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey, 'Content-Type': 'application/json' };
    const gone = draftId
      ? fetch(supabaseUrl + '/functions/v1/site-events-admin', { method: 'POST', headers: H, body: JSON.stringify({ action: 'delete', id: draftId }) })
          .then((res) => res.json().catch(() => ({})).then((j) => { if (!res.ok || j.error) throw new Error(j.error || 'Could not delete the event page.'); }))
      : Promise.resolve();
    gone
      .then(() => {
        const labels = /^(Setup starts|Out by|Expected attendance|Food or drink|Cleaning needed|Needs|Contact): /;
        const note = notes.split(NL).filter((l) => !/Event page drafted/i.test(l) && !labels.test(l)).join(NL).trim();
        return fetch(supabaseUrl + '/rest/v1/nsh_form_responses?id=eq.' + r.id, { method: 'PATCH', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ status: null, internal_notes: note }) })
          .then(() => { logActivity("Women's History Month event page removed (undo): " + (f.title || ''), 'whm_calendar_undo'); onAdded(r.id, note, true); });
      })
      .catch((e) => setMsg({ ok: false, text: e.message }))
      .finally(() => setBusy(false));
  }

  if (already) return <div style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}><span style={{ fontSize: 12, fontWeight: 600, color: '#8a6d1d', background: '#fff8ec', border: '1px solid #f0dba6', borderRadius: 7, padding: '6px 10px' }}>Draft event page created. Not on the website or calendar until you publish it.</span><button onClick={() => openEditor(draftId)} style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 7, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Open event page</button><button onClick={undo} disabled={busy} style={{ background: 'none', border: '1px solid #e0d8cc', borderRadius: 7, padding: '6px 12px', fontSize: 12, color: '#666', cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Undoing…' : 'Undo'}</button>{msg && <span style={{ fontSize: 12, color: '#b3402a' }}>{msg.text}</span>}</div>;
  return (
    <div style={{ marginBottom: 12 }}>
      {!open && <button onClick={() => setOpen(true)} style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 7, padding: '7px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Create event page</button>}
      {open && (
        <div style={{ background: '#fdfaf4', border: '1px solid #e8e0d5', borderRadius: 10, padding: '14px 16px', maxWidth: 640 }}>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 12 }}>This creates a draft event page. Nothing goes on the website or the calendar until you confirm the details on the event page and publish it.</div>
          <label style={lb}>Event title<input style={inp} value={f.title} onChange={(e) => set('title', e.target.value)} /></label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <label style={{ ...lb, flex: '2 1 200px' }}>Date{dates.length > 1 ? ' (they asked for ' + dates.map(nice).join(' or ') + ')' : ''}<input type="date" style={inp} value={f.date} onChange={(e) => set('date', e.target.value)} /></label>
            <label style={{ ...lb, flex: '1 1 110px' }}>Starts<input type="time" style={inp} value={f.start} onChange={(e) => set('start', e.target.value)} /></label>
            <label style={{ ...lb, flex: '1 1 110px' }}>Ends (optional)<input type="time" style={inp} value={f.end} onChange={(e) => set('end', e.target.value)} /></label>
          </div>
          <label style={lb}>What the website listing will say<textarea style={{ ...inp, minHeight: 150, resize: 'vertical' }} value={f.desc} onChange={(e) => set('desc', e.target.value)} /></label>
          <div style={{ fontSize: 11, color: '#aaa', marginBottom: 10 }}>Setup and out-by times, food, cleaning, what they need and their contact info stay private. They are saved to this request's notes.</div>
          {msg && <div style={{ fontSize: 12, marginBottom: 8, color: msg.ok ? '#2e7d32' : '#b3402a' }}>{msg.text}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={add} disabled={busy} style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 7, padding: '7px 16px', fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Adding…' : 'Create event page'}</button>
            <button onClick={() => { setOpen(false); setMsg(null); }} style={{ background: 'none', border: '1px solid #e0d8cc', borderRadius: 7, padding: '7px 14px', fontSize: 12, color: '#666', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

// Shows staff whether each date the partner asked for (first and second choice) is still open on the
// venue calendar, with the day of the week. Uses the same calendar cache as the wedding inquiry check.
export function WhmDateAvailability({ r, calendarEvents, dateKey }) {
  const a = r.answers || {};
  const picks = [['First choice', a.whm_date1], ['Second choice', a.whm_date2]]
    .map(([label, d]) => [label, String(d || '').slice(0, 10)])
    .filter(([, d]) => /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (!picks.length) return null;
  const long = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const base = { fontSize: 12, fontWeight: 600, borderRadius: 7, padding: '6px 10px' };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10, width: '100%' }}>
      {picks.map(([label, d]) => {
        const head = label + ': ' + long(d);
        if (new Date(d + 'T12:00:00').getDay() === 4) return <div key={label} style={{ ...base, color: '#a15c00', background: '#fdf3e3', border: '1px solid #f0d9a8' }}>{head}, ⚠ Thursdays are not available</div>;
        if (calendarEvents === null) return <div key={label} style={{ ...base, fontWeight: 400, color: '#999', background: '#faf8f4', border: '1px solid #eee6da' }}>{head}, checking availability…</div>;
        const hits = calendarEvents.filter((e) => dateKey(e.DTSTART || e['DTSTART;VALUE=DATE']) === d);
        if (!hits.length) return <div key={label} style={{ ...base, color: '#2e7d32', background: '#eef7ee', border: '1px solid #bfe0bf' }}>{head}, ✓ Available</div>;
        return <div key={label} style={{ ...base, color: '#a15c00', background: '#fdf3e3', border: '1px solid #f0d9a8' }}>{head}, ⚠ Already on the calendar: {hits.map((c) => c.SUMMARY || 'Untitled').join(', ')}</div>;
      })}
    </div>
  );
}
