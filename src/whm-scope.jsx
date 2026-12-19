// Women's History Month partner request: the event's scope, in one place on the request (Admin > Women's History Month,
// click a request). Like Event Overviews' basics, plus a file area for the flyer, photo and logo, and a timeline like
// Venue Rentals: Form Received > Marketing Information Received > Flyer Created > Featured on Website.
// Saved in whm_event_scope, one row per request (response_id).
import React from 'react';
import { whmApplyFlyer } from './whm-overview.jsx';

const GOLD = '#886c44';
export const WHM_STEPS = [
  { key: 'form_received', label: 'Form Received' },
  { key: 'marketing_received', label: 'Marketing Information Received' },
  { key: 'flyer_created', label: 'Flyer Created' },
  { key: 'featured_website', label: 'Featured on Website' },
];
const KINDS = ['Flyer', 'Event photo', 'Logo', 'Other'];
const short = (iso) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');

// Which steps are done. Form Received is always done (the form came in); the rest are checked off by the team.
export function whmStepsDone(r, row) {
  const s = (row && row.steps) || {};
  const out = { form_received: { at: r && r.created_at, by: '' } };
  WHM_STEPS.slice(1).forEach((st) => { if (s[st.key] && s[st.key].at) out[st.key] = s[st.key]; });
  return out;
}
// The furthest step reached, for the list on the Women's History Month page.
export function whmStage(r, row) {
  const done = whmStepsDone(r, row);
  let last = WHM_STEPS[0];
  WHM_STEPS.forEach((st) => { if (done[st.key]) last = st; });
  return { label: last.label, count: Object.keys(done).length, total: WHM_STEPS.length };
}

export function WhmScope({ r, supabaseUrl, supabaseKey, who, logActivity }) {
  const a = r.answers || {};
  const H = { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey, 'Content-Type': 'application/json' };
  const [row, setRow] = React.useState(undefined); // undefined = loading, null = nothing saved yet
  const [me, setMe] = React.useState('');
  const [f, setF] = React.useState(null);
  const [dirty, setDirty] = React.useState(false);
  const [editing, setEditing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [kind, setKind] = React.useState('Flyer');
  const [msg, setMsg] = React.useState('');
  const [drag, setDrag] = React.useState(false);
  const fileRef = React.useRef(null);

  const defaults = () => ({
    title: String(a.whm_title || '').trim(),
    org: String(a.whm_org || '').trim(),
    date: String(a.whm_date1 || '').slice(0, 10),
    time: [a.whm_start, a.whm_out].filter(Boolean).map((t) => String(t).trim()).join(' – '),
    description: String(a.whm_what || '').trim(),
    bio: '',
    tickets: [a.whm_charge, a.whm_price ? '$' + String(a.whm_price).replace(/^\$/, '') : '', a.whm_where].filter(Boolean).map((t) => String(t).trim()).join(' · '),
    notes: '',
  });

  React.useEffect(() => {
    if (who) who().then((n) => n && setMe(n)).catch(() => {});
    fetch(supabaseUrl + '/rest/v1/whm_event_scope?response_id=eq.' + encodeURIComponent(r.id) + '&select=*', { headers: H })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((d) => {
        const x = Array.isArray(d) && d[0] ? d[0] : null;
        setRow(x);
        setF({ ...defaults(), ...((x && x.scope) || {}) });
      })
      .catch(() => { setRow(null); setF(defaults()); setMsg('Could not load the saved scope. Try refreshing.'); });
  }, [r.id]);

  function save(patch, note) {
    const savedScope = { ...defaults(), ...((row && row.scope) || {}) };
    const next = { response_id: String(r.id), scope: savedScope, steps: (row && row.steps) || {}, files: (row && row.files) || [], ...patch, updated_at: new Date().toISOString(), updated_by: me || null };
    setSaving(true); setMsg('');
    return fetch(supabaseUrl + '/rest/v1/whm_event_scope?on_conflict=response_id', { method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify(next) })
      .then((res) => (res.ok ? res.json() : res.text().then((t) => Promise.reject(new Error(t || String(res.status))))))
      
      .then((d) => { setRow(d[0] || next); if (note && logActivity) logActivity(note, 'whm_scope'); return true; })
      .catch(() => { setMsg('Could not save. Please try again.'); return false; })
      .finally(() => setSaving(false));
  }

  function toggleStep(key) {
    if (key === 'form_received' || saving) return;
    const steps = { ...((row && row.steps) || {}) };
    const title = f.title || 'request';
    if (steps[key] && steps[key].at) {
      if (!window.confirm('Mark "' + WHM_STEPS.find((s) => s.key === key).label + '" as not done?')) return;
      delete steps[key];
      save({ steps }, "Women's History Month: " + title + ' step reopened');
    } else {
      steps[key] = { at: new Date().toISOString(), by: me || '' };
      save({ steps }, "Women's History Month: " + title + ', ' + WHM_STEPS.find((s) => s.key === key).label);
    }
  }

  function upload(file) {
    if (!file || uploading) return;
    if (!/^image\/|^application\/pdf$/.test(file.type)) { setMsg('Please choose an image (JPG, PNG, WebP) or a PDF.'); return; }
    if (file.size > 20 * 1024 * 1024) { setMsg('That file is over 20 MB. Please choose a smaller one.'); return; }
    setUploading(true); setMsg('');
    const path = 'whm/' + r.id + '/' + Date.now() + '_' + file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    fetch(supabaseUrl + '/storage/v1/object/event-flyers/' + path, { method: 'POST', headers: { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey, 'Content-Type': file.type }, body: file })
      .then((res) => { if (!res.ok) throw new Error(); })
      .then(() => {
        const entry = { name: file.name, url: supabaseUrl + '/storage/v1/object/public/event-flyers/' + path, kind, type: file.type, at: new Date().toISOString(), by: me || '' };
        const files = [...((row && row.files) || []), entry];
        const steps = { ...((row && row.steps) || {}) };
        // Uploading a flyer checks off Flyer Created (it can be unchecked on the timeline).
        if (kind === 'Flyer' && !(steps.flyer_created && steps.flyer_created.at)) steps.flyer_created = { at: entry.at, by: me || '' };
        return save({ files, steps }, "Women's History Month: " + kind.toLowerCase() + ' uploaded for ' + (f.title || 'a request'))
          .then((ok) => { if (ok && kind === 'Flyer') return whmApplyFlyer(supabaseUrl, supabaseKey, r.id); }); // already on Event Overviews: its card picture follows
      })
      .catch(() => setMsg('Upload failed. Please try again.'))
      .finally(() => setUploading(false));
  }

  function removeFile(i) {
    const files = [...((row && row.files) || [])];
    if (!window.confirm('Remove "' + files[i].name + '" from this event?')) return;
    files.splice(i, 1);
    save({ files });
  }

  const card = { background: '#fff', border: '0.5px solid #e6dfd3', borderRadius: 14, padding: '16px 18px', marginBottom: 14, width: '100%', boxSizing: 'border-box' };
  const head = { fontFamily: "'Cardo', Georgia, serif", fontSize: 17, fontWeight: 700, color: '#2c2418', margin: '0 0 12px' };
  const lb = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 10.5, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10 };
  const inp = { padding: '7px 9px', border: '0.5px solid #ddd3c4', borderRadius: 7, fontSize: 13, fontFamily: 'inherit', background: '#fff', textTransform: 'none', letterSpacing: 0, fontWeight: 400, color: '#2a2a2a', boxSizing: 'border-box', width: '100%' };

  if (row === undefined || !f) return <div style={{ ...card, color: '#999', fontSize: 13 }}>Loading event scope…</div>;
  const done = whmStepsDone(r, row);
  const files = (row && row.files) || [];
  const field = (k, label, opts = {}) => (
    <label style={{ ...lb, ...(opts.half ? { flex: '1 1 180px' } : {}) }}>{label}
      {opts.area
        ? <textarea rows={opts.rows || 3} style={{ ...inp, resize: 'vertical' }} value={f[k] || ''} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setDirty(true); }} placeholder={opts.ph || ''} />
        : <input type={opts.type || 'text'} style={inp} value={f[k] || ''} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setDirty(true); }} placeholder={opts.ph || ''} />}
    </label>
  );

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={card}>
        <div style={head}>Timeline</div>
        <div style={{ display: 'flex', alignItems: 'flex-start' }}>
          {WHM_STEPS.map((st, i) => {
            const d = done[st.key];
            const next = !d && WHM_STEPS.slice(0, i).every((p) => done[p.key]);
            return (
              <div key={st.key} style={{ flex: 1, minWidth: 0, position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                {i > 0 && <div style={{ position: 'absolute', top: 11, right: '50%', width: '100%', height: 2, background: d ? '#6b8c6c' : '#e6dfd3' }} />}
                <button onClick={() => toggleStep(st.key)} disabled={st.key === 'form_received' || saving} title={st.key === 'form_received' ? 'Done when the form came in' : d ? 'Click to mark not done' : 'Click to mark done'}
                  style={{ position: 'relative', zIndex: 1, width: 24, height: 24, borderRadius: '50%', border: '2px solid ' + (d ? '#6b8c6c' : next ? GOLD : '#ccc'), background: d ? '#6b8c6c' : '#fff', color: d ? '#fff' : next ? GOLD : '#aaa', fontSize: 11, fontWeight: 700, cursor: st.key === 'form_received' ? 'default' : 'pointer', padding: 0 }}>
                  {d ? '✓' : i + 1}
                </button>
                <div style={{ fontSize: 11, fontWeight: 600, color: d ? '#426b4a' : '#3a3226', textAlign: 'center', marginTop: 6, lineHeight: 1.3, padding: '0 4px' }}>{st.label}</div>
                <div style={{ fontSize: 10, color: '#999', marginTop: 2, textAlign: 'center' }}>{d ? short(d.at) + (d.by ? ' · ' + d.by : '') : next ? 'Next' : ''}</div>
              </div>
            );
          })}
        </div>
        <div style={{ fontSize: 11, color: '#aaa', marginTop: 10 }}>Click a step to check it off. Uploading a flyer checks off Flyer Created.</div>
      </div>

      <div style={card}>
        <div style={head}>Flyer &amp; files</div>
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files && e.dataTransfer.files[0]); }}
          style={{ border: '1.5px dashed ' + (drag ? GOLD : '#d8cdb9'), background: drag ? '#fbf6ec' : '#fdfbf7', borderRadius: 10, padding: '16px 14px', textAlign: 'center', marginBottom: files.length ? 12 : 0 }}>
          <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
            {KINDS.map((k) => <button key={k} onClick={() => setKind(k)} style={{ background: kind === k ? GOLD : '#fff', color: kind === k ? '#fff' : GOLD, border: '0.5px solid ' + GOLD, borderRadius: 7, padding: '3px 11px', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>{k}</button>)}
          </div>
          <div style={{ fontSize: 13, color: '#6f685c', marginBottom: 8 }}>{uploading ? 'Uploading…' : 'Drop the ' + kind.toLowerCase() + ' here, or'}</div>
          {!uploading && <button onClick={() => fileRef.current && fileRef.current.click()} style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 7, padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Choose a file</button>}
          <input ref={fileRef} type="file" accept="image/*,application/pdf" style={{ display: 'none' }} onChange={(e) => { const x = e.target.files && e.target.files[0]; e.target.value = ''; upload(x); }} />
          <div style={{ fontSize: 10.5, color: '#aaa', marginTop: 8 }}>Images or PDFs, up to 20 MB</div>
        </div>
        {files.length > 0 && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10 }}>
          {files.map((x, i) => (
            <div key={x.url} style={{ border: '0.5px solid #e6dfd3', borderRadius: 9, overflow: 'hidden', background: '#fff' }}>
              <a href={x.url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', height: 110, background: '#f5f0e8', textDecoration: 'none' }}>
                {/^image\//.test(x.type || '') ? <img src={x.url} alt={x.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  : <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: GOLD }}>PDF</div>}
              </a>
              <div style={{ padding: '6px 8px' }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: GOLD, textTransform: 'uppercase', letterSpacing: 0.5 }}>{x.kind}</div>
                <div style={{ fontSize: 11.5, color: '#444', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={x.name}>{x.name}</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#aaa', marginTop: 2 }}>
                  <span>{short(x.at)}{x.by ? ' · ' + x.by : ''}</span>
                  <button onClick={() => removeFile(i)} style={{ background: 'none', border: 'none', color: '#a04545', fontSize: 10, cursor: 'pointer', padding: 0 }}>Remove</button>
                </div>
              </div>
            </div>
          ))}
        </div>}
      </div>

      <div style={{ ...card, order: -1 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
          <div style={head}>Event details</div>
          {!editing && <button onClick={() => { setF({ ...defaults(), ...((row && row.scope) || {}) }); setDirty(false); setEditing(true); }} style={{ background: 'none', border: '0.5px solid ' + GOLD, color: GOLD, borderRadius: 7, padding: '4px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Edit</button>}
        </div>
        {!editing && (() => {
          const v = { ...defaults(), ...((row && row.scope) || {}) };
          const dateTxt = /^\d{4}-\d{2}-\d{2}$/.test(v.date || '') ? new Date(v.date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : v.date;
          const fact = (label, val) => (
            <div style={{ padding: '10px 0', borderTop: '0.5px solid #eee6da', display: 'flex', gap: 14 }}>
              <div style={{ flex: '0 0 130px', fontSize: 10.5, fontWeight: 700, color: GOLD, textTransform: 'uppercase', letterSpacing: 0.8, paddingTop: 2 }}>{label}</div>
              <div style={{ flex: 1, fontSize: 13.5, color: val ? '#2a2a2a' : '#bbb', fontStyle: val ? 'normal' : 'italic', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{val || 'Not added yet'}</div>
            </div>
          );
          return (
            <div>
              <div style={{ textAlign: 'center', padding: '4px 0 16px' }}>
                <div style={{ fontFamily: "'Cardo', Georgia, serif", fontSize: 26, fontWeight: 700, color: v.title ? '#2c2418' : '#bbb', fontStyle: v.title ? 'normal' : 'italic', lineHeight: 1.25 }}>{v.title || 'Event name not added yet'}</div>
                {v.org && <div style={{ fontSize: 13, color: '#6f685c', marginTop: 4 }}>Presented by {v.org}</div>}
                <div style={{ width: 60, height: 1, background: GOLD, margin: '12px auto' }} />
                <div style={{ fontSize: 12.5, fontWeight: 700, color: GOLD, letterSpacing: 0.6, textTransform: 'uppercase' }}>{[dateTxt, v.time].filter(Boolean).join('  ·  ') || 'Date and time not set'}</div>
              </div>
              {v.description && <div style={{ margin: '0 0 14px' }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: GOLD, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 4 }}>Scope</div>
                <div style={{ fontSize: 14, color: '#3a3226', lineHeight: 1.65, whiteSpace: 'pre-wrap' }}>{v.description}</div>
              </div>}
              {fact('About the presenter', v.bio)}
              {fact('Tickets', v.tickets)}
              {fact('Planning notes', v.notes)}
              {row && row.updated_at && <div style={{ fontSize: 11, color: '#aaa', marginTop: 8 }}>Last updated {short(row.updated_at)}{row.updated_by ? ' by ' + row.updated_by : ''}</div>}
            </div>
          );
        })()}
        {editing && <div>
        {field('title', 'Event name', { ph: 'The official title for the flyer and website' })}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {field('date', 'Date', { half: true, type: 'date' })}
          {field('time', 'Time', { half: true, ph: '6:00 – 8:00 pm' })}
        </div>
        {field('org', 'Presented by')}
        {field('description', 'Scope', { area: true, rows: 4, ph: 'What the event is: talk, reading, workshop, panel' })}
        {field('bio', 'Presenter or organization bio', { area: true, rows: 3 })}
        {field('tickets', 'Tickets', { ph: 'Free with a donation at the door' })}
        {field('notes', 'Planning notes', { area: true, rows: 3, ph: 'Setup, needs, anything the team should know' })}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={() => save({ scope: f }, "Women's History Month: scope saved for " + (f.title || 'a request')).then((ok) => { if (ok) { setDirty(false); setEditing(false); } })} disabled={saving}
            style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 7, padding: '7px 16px', fontSize: 12, fontWeight: 600, cursor: 'pointer', opacity: saving ? 0.5 : 1 }}>{saving ? 'Saving…' : 'Save'}</button>
          <button onClick={() => { if (dirty && !window.confirm('Discard your changes?')) return; setDirty(false); setEditing(false); }} disabled={saving}
            style={{ background: 'none', border: '1px solid #e0d8cc', borderRadius: 7, padding: '7px 14px', fontSize: 12, color: '#666', cursor: 'pointer' }}>Cancel</button>
        </div>
        </div>}
      </div>
      {msg && <div style={{ fontSize: 12, color: '#b3402a', marginBottom: 10 }}>{msg}</div>}
    </div>
  );
}
