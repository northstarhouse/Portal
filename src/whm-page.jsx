// Admin > Women's History Month: one page for the March program. Partner requests from the website form, and the
// events already pushed to Event Overviews. Read-only; replying, adding to the calendar and pushing stay on the form responses.
import React from 'react';
import { WHM_FORM_ID } from './whm-calendar.jsx';
import { whmStage } from './whm-scope.jsx';

const GOLD = '#886c44';
// The event's name: what the team saved in its scope, else what the partner wrote on the form.
const eventName = (r, sc) => String(((sc && sc.scope && sc.scope.title) || (r.answers || {}).whm_title || '')).trim();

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
  const serif = "'Cardo', Georgia, serif";
  // Requests in date order, like the program itself.
  const sorted = (reqs || []).slice().sort((x, y) => String((x.answers || {}).whm_date1 || '9').localeCompare(String((y.answers || {}).whm_date1 || '9')));
  const tile = (d) => {
    const ok = /^\d{4}-\d{2}-\d{2}/.test(String(d || ''));
    const dt = ok ? new Date(String(d).slice(0, 10) + 'T12:00:00') : null;
    return (
      <div style={{ width: 52, flexShrink: 0, borderRadius: 10, overflow: 'hidden', border: '0.5px solid #e6dccb', textAlign: 'center', background: '#fff' }}>
        <div style={{ background: GOLD, color: '#fff', fontSize: 10, fontWeight: 700, letterSpacing: 1, padding: '3px 0' }}>{dt ? dt.toLocaleDateString('en-US', { month: 'short' }).toUpperCase() : 'TBD'}</div>
        <div style={{ fontFamily: serif, fontSize: 22, fontWeight: 700, color: '#2c2418', lineHeight: 1.15, paddingTop: 3 }}>{dt ? dt.getDate() : '–'}</div>
        <div style={{ fontSize: 9.5, color: '#9a8f7c', fontWeight: 600, letterSpacing: 0.6, paddingBottom: 4 }}>{dt ? dt.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase() : ''}</div>
      </div>
    );
  };
  const stat = (n, label, accent) => (
    <div style={{ flex: '1 1 150px', padding: '14px 18px', borderLeft: '0.5px solid #eadfcc' }}>
      <div style={{ fontFamily: serif, fontSize: 30, fontWeight: 700, color: accent || '#2c2418', lineHeight: 1 }}>{n == null ? '…' : n}</div>
      <div style={{ fontSize: 11, color: '#8a8070', textTransform: 'uppercase', letterSpacing: 0.9, fontWeight: 600, marginTop: 6 }}>{label}</div>
    </div>
  );
  const section = (title, right) => (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, margin: '26px 0 12px' }}>
      <h3 style={{ fontFamily: serif, fontSize: 21, fontWeight: 700, color: '#2c2418', margin: 0 }}>{title}</h3>
      {right}
    </div>
  );
  const link = (label, to) => <button onClick={() => navigate && navigate(to)} style={{ background: 'none', border: 'none', color: GOLD, fontSize: 12, fontWeight: 600, cursor: 'pointer', padding: 0 }}>{label} →</button>;

  return (
    <div style={{ maxWidth: 960 }}>
      {open && Drawer && <Drawer formId={WHM_FORM_ID} responseId={open} heading={(() => { const rr = (reqs || []).find((x) => x.id === open); return rr ? (eventName(rr, scopes[String(rr.id)]) || 'No event name yet') : ''; })()} kicker="Women's History Month request" onClose={() => { setOpen(null); loadCmts(); loadScopes(); }} />}

      <div style={{ background: 'linear-gradient(135deg, #fffdf9 0%, #f6efe3 100%)', border: '0.5px solid #e8dcc6', borderRadius: 18, display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', overflow: 'hidden' }}>
        <div style={{ flex: '2 1 240px', padding: '18px 22px' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: GOLD, letterSpacing: 1.6, textTransform: 'uppercase' }}>March 2027</div>
          <div style={{ fontFamily: serif, fontSize: 26, fontWeight: 700, color: '#2c2418', lineHeight: 1.2, marginTop: 4 }}>Women’s History Month</div>
          <div style={{ fontSize: 12.5, color: '#7a705f', marginTop: 4 }}>Partner events at North Star House</div>
        </div>
        {stat(reqs && reqs.length, 'Requests')}
        {stat(reqs && todo.length, 'To answer', todo.length ? '#a15c00' : null)}
        {stat(events && events.length, 'On Event Overviews')}
      </div>
      {err && <div style={{ fontSize: 12, color: '#b3402a', marginTop: 10 }}>Some of this could not load ({err}). Try refreshing.</div>}

      {section('Partner requests', link('All form responses', 'form-builder'))}
      {reqs === null && <div style={{ fontSize: 13, color: '#888' }}>Loading…</div>}
      {reqs && reqs.length === 0 && <div style={{ fontSize: 13, color: '#888', background: '#fff', border: '1px dashed #dccfb8', borderRadius: 14, padding: 24, textAlign: 'center' }}>No requests yet.</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
        {sorted.map((r) => {
          const a = r.answers || {};
          const done = r.status === 'handled';
          const mine = cmts.filter((c) => c.response_id === String(r.id));
          const openQ = mine.filter((c) => c.kind === 'question' && !c.answered_at).length;
          const sc = scopes[String(r.id)];
          const n = eventName(r, sc);
          const st = whmStage(r, sc);
          return (
            <div key={r.id} onClick={() => setOpen(r.id)} title="Open this request" className="whm-card"
              style={{ cursor: 'pointer', background: '#fff', border: '0.5px solid #e6dccb', borderRadius: 16, padding: 16, display: 'flex', flexDirection: 'column', gap: 12, boxShadow: '0 1px 2px rgba(60,45,20,0.04)', transition: 'box-shadow .15s, transform .15s' }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                {tile(a.whm_date1)}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', marginBottom: 3 }}>
                    <div style={{ fontSize: 11, color: '#8a8070', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.whm_org || a.whm_contact || ''}</div>
                    <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase', color: done ? '#426b4a' : '#a15c00', background: done ? '#edf4ed' : '#fbf1e2', borderRadius: 20, padding: '3px 9px', whiteSpace: 'nowrap' }}>{done ? 'Handled' : 'To do'}</span>
                  </div>
                  <div style={{ fontFamily: serif, fontSize: 18, fontWeight: 700, color: n ? '#2c2418' : '#b9ad98', fontStyle: n ? 'normal' : 'italic', lineHeight: 1.25 }}>{n || 'Event name to come'}</div>
                  {a.whm_what && <div title={String(a.whm_what)} style={{ fontSize: 12.5, color: '#6f685c', marginTop: 4, lineHeight: 1.45, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{String(a.whm_what)}</div>}
                </div>
              </div>
              <div style={{ marginTop: 'auto' }}>
                <div style={{ display: 'flex', gap: 4 }}>
                  {Array.from({ length: st.total }).map((_, i) => <div key={i} style={{ flex: 1, height: 4, borderRadius: 4, background: i < st.count ? (st.count === st.total ? '#6b8c6c' : GOLD) : '#eee6d8' }} />)}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 7, fontSize: 11.5 }}>
                  <span style={{ color: st.count === st.total ? '#426b4a' : '#6f685c', fontWeight: 600 }}>{st.label}</span>
                  {mine.length > 0
                    ? <span style={{ color: openQ ? '#a15c00' : '#9a8f7c', fontWeight: 600 }}>{mine.length} comment{mine.length === 1 ? '' : 's'}{openQ ? ' · ' + openQ + ' unanswered' : ''}</span>
                    : <span style={{ color: '#c2b69f' }}>Open ›</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <style>{'.whm-card:hover{box-shadow:0 8px 24px rgba(60,45,20,0.10)!important;transform:translateY(-1px)}'}</style>

      {section('On Event Overviews', link('Open Event Overviews', 'event-overviews'))}
      <div style={{ background: '#fff', border: '0.5px solid #e6dccb', borderRadius: 16, padding: '6px 16px' }}>
        {events === null && <div style={{ fontSize: 13, color: '#888', padding: '10px 0' }}>Loading…</div>}
        {events && events.length === 0 && <div style={{ fontSize: 13, color: '#888', padding: '10px 0' }}>Nothing pushed yet.</div>}
        {(events || []).map((e, i) => (
          <div key={e.id} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '10px 0', borderTop: i ? '0.5px solid #f0e9de' : 'none' }}>
            {tile(e.date)}
            <div style={{ fontSize: 14, color: '#2c2418', fontWeight: 600 }}>{String(e.name || '').replace(/^WHM:\s*/, '')}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
