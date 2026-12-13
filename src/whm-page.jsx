// Admin > Women's History Month: one page for the March program. Partner requests from the website form, and the
// events already pushed to Event Overviews. Read-only; replying, adding to the calendar and pushing stay on the form responses.
import React from 'react';
import { WHM_FORM_ID } from './whm-calendar.jsx';
import { whmStage } from './whm-scope.jsx';

const GOLD = '#886c44';
// The event's name: what the team saved in its scope, else what the partner wrote on the form.
const eventName = (r, sc) => String(((sc && sc.scope && sc.scope.title) || (r.answers || {}).whm_title || '')).trim();
const nice = (d) => (d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '');

export function WhmPage({ supabaseUrl, supabaseKey, navigate, Drawer }) {
  const [open, setOpen] = React.useState(null);
  const [cmts, setCmts] = React.useState([]);
  const [scopes, setScopes] = React.useState({});
  const [reqs, setReqs] = React.useState(null);
  const [events, setEvents] = React.useState(null);
  const [err, setErr] = React.useState('');
  const H = { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey };

  const loadCmts = () => fetch(supabaseUrl + '/rest/v1/form_response_comments?form_id=eq.' + WHM_FORM_ID + '&select=response_id,kind,answered_at', { headers: H })
    .then((r) => (r.ok ? r.json() : [])).then((d) => setCmts(Array.isArray(d) ? d : [])).catch(() => {});
  const loadScopes = () => fetch(supabaseUrl + '/rest/v1/whm_event_scope?select=response_id,steps,scope', { headers: H })
    .then((r) => (r.ok ? r.json() : [])).then((d) => { const m = {}; (Array.isArray(d) ? d : []).forEach((x) => { m[x.response_id] = x; }); setScopes(m); }).catch(() => {});
  React.useEffect(() => {
    loadCmts(); loadScopes();
    fetch(supabaseUrl + '/rest/v1/nsh_form_responses?form_id=eq.' + WHM_FORM_ID + '&archived_at=is.null&select=id,created_at,answers,status,internal_notes&order=created_at.desc&limit=200', { headers: H })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('requests ' + r.status))))
      .then((d) => setReqs(Array.isArray(d) ? d : []))
      .catch((e) => { setErr(String(e.message || e)); setReqs([]); });
    fetch(supabaseUrl + '/rest/v1/events_committee?purpose=eq.' + encodeURIComponent("Women's History Month") + '&select=id,name,date,start_time,status&order=date.asc.nullslast&limit=200', { headers: H })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('events ' + r.status))))
      .then((d) => setEvents(Array.isArray(d) ? d : []))
      .catch((e) => { setErr(String(e.message || e)); setEvents([]); });
  }, []);

  const todo = (reqs || []).filter((r) => r.status !== 'handled');
  const card = { background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 12, padding: '16px 18px', marginBottom: 16 };
  const h = { fontSize: 15, fontWeight: 600, color: '#3a3226', margin: '0 0 10px' };
  const stat = (n, label) => (
    <div style={{ flex: '1 1 120px', background: '#fdfaf4', border: '0.5px solid #e8e0d5', borderRadius: 10, padding: '12px 14px' }}>
      <div style={{ fontSize: 24, fontWeight: 700, color: GOLD }}>{n == null ? '…' : n}</div>
      <div style={{ fontSize: 12, color: '#888' }}>{label}</div>
    </div>
  );

  return (
    <div style={{ maxWidth: 820 }}>
      {open && Drawer && <Drawer formId={WHM_FORM_ID} responseId={open} heading={(() => { const rr = (reqs || []).find((x) => x.id === open); return rr ? (eventName(rr, scopes[String(rr.id)]) || 'No event name yet') : ''; })()} kicker="Women's History Month request" onClose={() => { setOpen(null); loadCmts(); loadScopes(); }} />}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        {stat(reqs && reqs.length, 'Partner requests')}
        {stat(reqs && todo.length, 'Still to answer')}
        {stat(events && events.length, 'On Event Overviews')}
      </div>
      {err && <div style={{ fontSize: 12, color: '#b3402a', marginBottom: 10 }}>Some of this could not load ({err}). Try refreshing.</div>}

      <div style={card}>
        <h3 style={h}>Partner requests</h3>
        {reqs === null && <div style={{ fontSize: 13, color: '#888' }}>Loading…</div>}
        {reqs && reqs.length === 0 && <div style={{ fontSize: 13, color: '#888' }}>No requests yet.</div>}
        {(reqs || []).map((r) => {
          const a = r.answers || {};
          const done = r.status === 'handled';
          const mine = cmts.filter((c) => c.response_id === String(r.id));
          const openQ = mine.filter((c) => c.kind === 'question' && !c.answered_at).length;
          return (
            <div key={r.id} onClick={() => setOpen(r.id)} title="Open this request" style={{ cursor: 'pointer', display: 'flex', gap: 10, alignItems: 'baseline', padding: '8px 0', borderTop: '0.5px solid #f0e9de' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: done ? '#2e7d32' : GOLD, background: done ? '#eef7ee' : '#f5ebdc', borderRadius: 6, padding: '2px 8px', whiteSpace: 'nowrap' }}>{done ? 'Handled' : 'To do'}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                {(() => { const n = eventName(r, scopes[String(r.id)]); return n
                  ? <div style={{ fontSize: 14, fontWeight: 700, color: '#2c2418' }}>{n.slice(0, 90)}</div>
                  : <div style={{ fontSize: 13, fontWeight: 600, color: '#a15c00', fontStyle: 'italic' }}>No event name yet</div>; })()}
                {a.whm_what && <div title={String(a.whm_what)} style={{ fontSize: 12, color: '#6f685c', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{String(a.whm_what)}</div>}
                <div style={{ fontSize: 12, color: '#888' }}>{[a.whm_org, a.whm_contact, nice(a.whm_date1)].filter(Boolean).join(' · ')}</div>
              </div>
              {(() => { const st = whmStage(r, scopes[String(r.id)]); return <span title={st.count + ' of ' + st.total + ' steps done'} style={{ fontSize: 11, color: st.count === st.total ? '#426b4a' : '#6f685c', whiteSpace: 'nowrap' }}>{st.count === st.total ? '✓ ' : st.count + '/' + st.total + ' · '}{st.label}</span>; })()}
              {mine.length > 0 && <span style={{ fontSize: 11, fontWeight: 600, color: openQ ? '#a15c00' : '#888', whiteSpace: 'nowrap' }}>💬 {mine.length}{openQ ? ' · ' + openQ + ' unanswered' : ''}</span>}
              <span style={{ color: '#c9b999', fontSize: 16 }}>›</span>
            </div>
          );
        })}
        <div style={{ marginTop: 10 }}>
          <button onClick={() => navigate && navigate('form-builder')} style={{ background: 'none', border: 'none', color: GOLD, fontSize: 12, textDecoration: 'underline', cursor: 'pointer', padding: 0 }}>Click a request to see its timeline, flyer and scope, or to comment. Open all form responses</button>
        </div>
      </div>

      <div style={card}>
        <h3 style={h}>Events on Event Overviews</h3>
        {events === null && <div style={{ fontSize: 13, color: '#888' }}>Loading…</div>}
        {events && events.length === 0 && <div style={{ fontSize: 13, color: '#888' }}>Nothing pushed yet.</div>}
        {(events || []).map((e) => (
          <div key={e.id} style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '8px 0', borderTop: '0.5px solid #f0e9de' }}>
            <span style={{ fontSize: 12, color: '#888', minWidth: 130 }}>{nice(e.date) || 'No date yet'}</span>
            <span style={{ fontSize: 13, color: '#3a3226' }}>{e.name}</span>
          </div>
        ))}
        <div style={{ marginTop: 10 }}>
          <button onClick={() => navigate && navigate('event-overviews')} style={{ background: 'none', border: 'none', color: GOLD, fontSize: 12, textDecoration: 'underline', cursor: 'pointer', padding: 0 }}>Open Event Overviews</button>
        </div>
      </div>
    </div>
  );
}
