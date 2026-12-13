// Admin > Women's History Month: one page for the March program. Partner requests from the website form, and the
// events already pushed to Event Overviews. Read-only; replying, adding to the calendar and pushing stay on the form responses.
import React from 'react';
import { WHM_FORM_ID } from './whm-calendar.jsx';

const GOLD = '#886c44';
const nice = (d) => (d ? new Date(String(d).slice(0, 10) + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '');

export function WhmPage({ supabaseUrl, supabaseKey, navigate }) {
  const [reqs, setReqs] = React.useState(null);
  const [events, setEvents] = React.useState(null);
  const [err, setErr] = React.useState('');
  const H = { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey };

  React.useEffect(() => {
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
          return (
            <div key={r.id} style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '8px 0', borderTop: '0.5px solid #f0e9de' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: done ? '#2e7d32' : GOLD, background: done ? '#eef7ee' : '#f5ebdc', borderRadius: 6, padding: '2px 8px', whiteSpace: 'nowrap' }}>{done ? 'Handled' : 'To do'}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#3a3226' }}>{String(a.whm_title || a.whm_what || 'Event request').slice(0, 90)}</div>
                <div style={{ fontSize: 12, color: '#888' }}>{[a.whm_org, a.whm_contact, nice(a.whm_date1)].filter(Boolean).join(' · ')}</div>
              </div>
            </div>
          );
        })}
        <div style={{ marginTop: 10 }}>
          <button onClick={() => navigate && navigate('form-builder')} style={{ background: 'none', border: 'none', color: GOLD, fontSize: 12, textDecoration: 'underline', cursor: 'pointer', padding: 0 }}>Open the form responses to reply, add to the calendar or push to Event Overviews</button>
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
