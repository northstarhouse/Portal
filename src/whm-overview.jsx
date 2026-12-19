// Women's History Month partner form (Admin > Forms): "Push to Events Overview" makes the request an event on Event Overviews
// (the Events Committee list). It lists there for the team, and a dated event also blocks that day for venue rentals.
// It does not put anything on the website. Private details (setup, food, cleaning, contact) go in the event's General Planning Notes.
import React from 'react';

const GOLD = '#886c44';
const NL = String.fromCharCode(10);
// Tags the event with the submission it came from, so it is found by that (not by name) and can be renamed freely.
const MARK = (id) => "From Women's History Month submission " + id;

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

// Puts the request's latest uploaded flyer (an image; a PDF can't be a card picture) on its Event Overviews card.
// Called when the event is pushed, and again when a flyer is uploaded after that. Never throws; returns true when a flyer was applied.
export async function whmApplyFlyer(supabaseUrl, supabaseKey, responseId) {
  try {
    const H = { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey, 'Content-Type': 'application/json' };
    const [sc, ev] = await Promise.all([
      fetch(supabaseUrl + '/rest/v1/whm_event_scope?response_id=eq.' + encodeURIComponent(responseId) + '&select=files', { headers: H }).then((r) => (r.ok ? r.json() : [])),
      fetch(supabaseUrl + '/rest/v1/events_committee?select=name,date&website->details->>whmSource=eq.' + encodeURIComponent(responseId) + '&limit=1', { headers: H }).then((r) => (r.ok ? r.json() : [])),
    ]);
    const flyers = ((sc[0] && sc[0].files) || []).filter((x) => x && x.kind === 'Flyer' && /^image\//.test(x.type || '') && x.url);
    if (!flyers.length || !ev[0]) return false;
    const res = await fetch(supabaseUrl + '/rest/v1/event_overview_cards?on_conflict=event_name', { method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ event_name: ev[0].name, event_date: ev[0].date || null, image_url: flyers[flyers.length - 1].url, updated_at: new Date().toISOString() }) });
    return res.ok;
  } catch (e) { return false; }
}

export function WhmPushToOverview({ r, supabaseUrl, supabaseKey, logActivity, onPushed }) {
  const a = r.answers || {};
  const what = String(a.whm_what || '').trim(), org = String(a.whm_org || '').trim();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState(null);
  const [f, setF] = React.useState({ name: 'WHM: ' + (String(a.whm_title || '').trim() || ((org ? org + ' - ' : '') + what.slice(0, 60))), date: String(a.whm_date1 || ''), start: clock(a.whm_start) || '', end: '' });
  const set = (k, v) => setF((o) => ({ ...o, [k]: v }));
  const notes = r.internal_notes || '';
  const done = /Pushed to Event Overviews/i.test(notes);
  const inp = { width: '100%', boxSizing: 'border-box', padding: '7px 9px', border: '0.5px solid #d8d0c4', borderRadius: 7, fontSize: 13, fontFamily: 'inherit', background: '#fff' };
  const lb = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: '#888', marginBottom: 10 };
  const dates = [a.whm_date1, a.whm_date2].filter(Boolean);

  function push() {
    if (busy) return;
    const name = f.name.trim();
    if (!name) { setMsg({ ok: false, text: 'Give the event a name.' }); return; }
    if (f.date && !/^\d{4}-\d{2}-\d{2}$/.test(f.date)) { setMsg({ ok: false, text: 'Choose a valid date.' }); return; }
    if (!window.confirm('Add "' + name + '" to Event Overviews' + (f.date ? ' for ' + nice(f.date) + '? That day is then blocked for venue rentals.' : '?'))) return;
    setBusy(true); setMsg(null);
    const H = { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey, 'Content-Type': 'application/json' };
    const charge = String(a.whm_charge || '').trim(), price = String(a.whm_price || '').trim();
    const pricing = [charge, price ? '$' + price.replace(/^\$/, '') : ''].filter(Boolean).join(' · ');
    const details = [['Setup starts', a.whm_setup], ['Event starts', a.whm_start], ['Out by', a.whm_out], ['Food or drink', a.whm_food], ['Needs', a.whm_needs], ['Tickets sold', a.whm_where], ['Contact', [a.whm_contact, a.whm_email, a.whm_phone].filter(Boolean).join(' · ')]]
      .filter((p) => p[1]).map((p) => p[0] + ': ' + p[1]).join(NL);
    const row = {
      name, date: f.date || null, start_time: f.start || null, end_time: f.end || null,
      location: 'North Star House', status: 'planning', purpose: "Women's History Month",
      description: what,
      expected_attendance: String(a.whm_attend || '').trim() || null, pricing: pricing || null,
      committee_notes: null, hidden: false, volunteers_needed: 2,
      // The form's answers become the event's Event Basics (website.details), in the same words as the form.
      website: { details: { whmSource: r.id, org, who: String(a.whm_who || '').trim(), setup: String(a.whm_setup || '').trim(), out: String(a.whm_out || '').trim(), food: String(a.whm_food || '').trim(), needs: String(a.whm_needs || '').trim(), where: String(a.whm_where || '').trim(), contact: String(a.whm_contact || '').trim(), email: String(a.whm_email || '').trim(), phone: String(a.whm_phone || '').trim() } },
      // A "volunteers" need with a target of 2: it shows in the planning checklist under Volunteers & vendors with a Sign up button.
      // The person who sent the request goes on the Volunteers, Staffing & Vendors list with their contact info.
      vendors: [{ id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now() + 1), name: String(a.whm_contact || '').trim() || org || 'Event presenter', kind: 'vendor', who: String(a.whm_contact || '').trim(), contact: [a.whm_email, a.whm_phone].filter(Boolean).join(' · '), notes: [org, "Submitted the Women's History Month request."].filter(Boolean).join(' · '), confirmed: true }, { id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()), name: 'Day-of volunteers', kind: 'volunteer', target: 2, assignedIds: [], people: [], who: '', contact: '', notes: 'Each Women\x27s History Month event needs two NSH volunteers on the day.', confirmed: false }],
    };
    // One event per submission (found by the tag, not the name, so it can be renamed on Event Overviews without being copied).
    fetch(supabaseUrl + '/rest/v1/events_committee?select=id&website->details->>whmSource=eq.' + encodeURIComponent(r.id) + '&limit=1', { headers: H })
      .then((res) => (res.ok ? res.json() : []))
      .then((found) => {
        if (Array.isArray(found) && found.length) throw new Error('This submission is already on Event Overviews. Open it there to edit or rename it.');
        return fetch(supabaseUrl + '/rest/v1/events_committee', { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify(row) });
      })
      .then((res) => { if (!res.ok) { return res.text().then((t) => { throw new Error(/duplicate|unique/i.test(t) ? 'Another event already has that name. Change the name here, then push again.' : 'Could not add it to Event Overviews (' + res.status + ': ' + String(t).slice(0, 160) + ').'); }); } })
      .then(() => whmApplyFlyer(supabaseUrl, supabaseKey, r.id))
      .then(() => {
        const note = [notes, 'Pushed to Event Overviews' + (f.date ? ' for ' + nice(f.date) : '') + ' (' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ').'].filter(Boolean).join(NL);
        return fetch(supabaseUrl + '/rest/v1/nsh_form_responses?id=eq.' + r.id, { method: 'PATCH', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'handled', internal_notes: note }) })
          .then(() => { logActivity("Women's History Month event pushed to Event Overviews: " + name + (f.date ? ' (' + f.date + ')' : ''), 'whm_pushed_overview'); onPushed(r.id, note); setOpen(false); });
      })
      .catch((e) => setMsg({ ok: false, text: e.message }))
      .finally(() => setBusy(false));
  }

  // Undo: removes the event this submission made on Event Overviews and puts the request back to unhandled.
  function undo() {
    if (busy) return;
    if (!window.confirm('Remove this event from Event Overviews? Anything added to it there (checklist, volunteers, notes) is deleted too, and its date is freed up for venue rentals.')) return;
    setBusy(true); setMsg(null);
    const H = { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey, 'Content-Type': 'application/json' };
    fetch(supabaseUrl + '/rest/v1/events_committee?website->details->>whmSource=eq.' + encodeURIComponent(r.id), { method: 'DELETE', headers: { ...H, Prefer: 'return=minimal' } })
      .then((res) => { if (!res.ok) throw new Error('Could not remove it from Event Overviews (' + res.status + ').'); })
      .then(() => {
        const note = notes.split(NL).filter((l) => !/^Pushed to Event Overviews/i.test(l)).join(NL).trim();
        return fetch(supabaseUrl + '/rest/v1/nsh_form_responses?id=eq.' + r.id, { method: 'PATCH', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ status: null, internal_notes: note }) })
          .then(() => { logActivity("Women's History Month event removed from Event Overviews (undo): " + (f.name || ''), 'whm_pushed_overview_undo'); onPushed(r.id, note, true); });
      })
      .catch((e) => setMsg({ ok: false, text: e.message }))
      .finally(() => setBusy(false));
  }

  if (done) return (
    <div style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: '#2e7d32', background: '#eef7ee', border: '1px solid #bfe0bf', borderRadius: 7, padding: '6px 10px' }}>✓ On Event Overviews</span>
      <button onClick={undo} disabled={busy} style={{ background: 'none', border: '1px solid #e0d8cc', borderRadius: 7, padding: '6px 12px', fontSize: 12, color: '#666', cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Undoing…' : 'Undo'}</button>
      {msg && <span style={{ fontSize: 12, color: '#b3402a' }}>{msg.text}</span>}
    </div>
  );
  return (
    <div style={{ marginBottom: 12 }}>
      {!open && <button onClick={() => setOpen(true)} style={{ background: '#fff', color: GOLD, border: '1px solid ' + GOLD, borderRadius: 7, padding: '7px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Push to Events Overview</button>}
      {open && (
        <div style={{ background: '#fdfaf4', border: '1px solid #e8e0d5', borderRadius: 10, padding: '14px 16px', maxWidth: 640 }}>
          <div style={{ fontSize: 12, color: '#888', marginBottom: 12 }}>This adds the event to Event Overviews with their details. It is not put on the website. A dated event also blocks that day for venue rentals.</div>
          <label style={lb}>Event name<input style={inp} value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <label style={{ ...lb, flex: '2 1 200px' }}>Date{dates.length > 1 ? ' (they asked for ' + dates.map(nice).join(' or ') + ')' : ''}<input type="date" style={inp} value={f.date} onChange={(e) => set('date', e.target.value)} /></label>
            <label style={{ ...lb, flex: '1 1 110px' }}>Starts<input type="time" style={inp} value={f.start} onChange={(e) => set('start', e.target.value)} /></label>
            <label style={{ ...lb, flex: '1 1 110px' }}>Ends (optional)<input type="time" style={inp} value={f.end} onChange={(e) => set('end', e.target.value)} /></label>
          </div>
          {msg && <div style={{ fontSize: 12, marginBottom: 8, color: msg.ok ? '#2e7d32' : '#b3402a' }}>{msg.text}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={push} disabled={busy} style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 7, padding: '7px 16px', fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Adding…' : 'Push to Events Overview'}</button>
            <button onClick={() => { setOpen(false); setMsg(null); }} style={{ background: 'none', border: '1px solid #e0d8cc', borderRadius: 7, padding: '7px 14px', fontSize: 12, color: '#666', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
