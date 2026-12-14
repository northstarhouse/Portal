// Admin > Newsletter Outline Builder: one big blank page for the current draft, with a quick-reference panel beside it
// (volunteer and board hours, donations, sponsors, tours, upcoming events and expected guests, public tour dates).
// Click any line in the reference panel to drop it into the draft at the cursor.
// The draft saves in this browser as you type, so closing the page does not lose it.
import React from 'react';

const GOLD = '#886c44';
const STORE = 'nsh-newsletter-draft-v2';
const serif = "'Cardo', Georgia, serif";

const fmtNum = (v, d) => (v == null ? '…' : Number(v).toLocaleString('en-US', { maximumFractionDigits: d == null ? 1 : d }));
const fmtMoney = (v) => (v == null ? '…' : '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const dayLabel = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const isoDay = (s) => new Date(String(s).slice(0, 10) + 'T12:00:00');
const highGuests = (s) => { const m = String(s || '').match(/\d+/g); return m ? parseInt(m[m.length - 1], 10) : 0; };

function useReference({ supabaseUrl, supabaseKey, loadCalendar }) {
  const [d, setD] = React.useState({});
  React.useEffect(() => {
    let dead = false;
    const H = { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey };
    const get = (path) => fetch(supabaseUrl + '/rest/v1/' + path, { headers: H }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
    const put = (patch) => { if (!dead) setD((p) => Object.assign({}, p, patch)); };
    const now = new Date();
    const year = now.getFullYear();
    const today = now.toISOString().slice(0, 10);
    const in120 = new Date(now.getTime() + 120 * 86400000).toISOString().slice(0, 10);

    get('donations?select=amount,date&date=gte.' + year + '-01-01&date=lt.' + (year + 1) + '-01-01').then((rows) => put({ donations: (Array.isArray(rows) ? rows : []).reduce((s, r) => s + (parseFloat(r.amount) || 0), 0) }));
    get('Sponsors?select=sponsor_status').then((rows) => put({ sponsors: (Array.isArray(rows) ? rows : []).filter((r) => (r.sponsor_status || 'current') === 'current').length }));
    get(encodeURIComponent('2026 Volunteers') + '?select=Status').then((rows) => put({ activeVols: (Array.isArray(rows) ? rows : []).filter((r) => String(r.Status || '').trim().toLowerCase() === 'active').length }));

    // Volunteer and board hours from kiosk check-in / check-out pairs (same method as the Overview).
    const page = (offset, acc) => get('kiosk_logs?type=eq.volunteer&timestamp=gte.' + year + '-01-01T00:00:00.000Z&timestamp=lt.' + (year + 1) + '-01-01T00:00:00.000Z&order=name.asc,timestamp.asc&select=name,action,timestamp&limit=1000&offset=' + offset)
      .then((rows) => { const all = acc.concat(Array.isArray(rows) ? rows : []); return (rows || []).length < 1000 ? all : page(offset + 1000, all); });
    page(0, []).then((logs) => {
      const by = {};
      logs.forEach((l) => { const n = String(l.name || '').trim(); if (n) (by[n] = by[n] || []).push(l); });
      let m = 0, y = 0; const per = {};
      Object.keys(by).forEach((name) => {
        const a = by[name];
        for (let i = 0; i < a.length; i++) {
          if (a[i].action !== 'check-in') continue;
          let out = null;
          for (let j = i + 1; j < a.length; j++) { if (a[j].action === 'check-out') { out = a[j]; break; } }
          if (!out) continue;
          const hrs = (new Date(out.timestamp) - new Date(a[i].timestamp)) / 3600000;
          if (hrs <= 0 || hrs > 24) continue;
          const inM = new Date(a[i].timestamp).getMonth() === now.getMonth();
          y += hrs; if (inM) m += hrs;
          const k = name.toLowerCase().replace(/\s+/g, ' ').trim();
          per[k] = per[k] || { m: 0, y: 0 }; per[k].y += hrs; if (inM) per[k].m += hrs;
        }
      });
      put({ hoursMonth: m, hoursYear: y });
      get(encodeURIComponent('2026 Volunteers') + '?select=' + encodeURIComponent('First Name,Last Name,Team') + '&Team=ilike.*board*').then((people) => {
        let bm = 0, by2 = 0;
        (Array.isArray(people) ? people : []).forEach((p) => { const k = ((p['First Name'] || '') + ' ' + (p['Last Name'] || '')).toLowerCase().replace(/\s+/g, ' ').trim(); if (per[k]) { bm += per[k].m; by2 += per[k].y; } });
        put({ boardMonth: bm, boardYear: by2 });
      });
    });

    // Venue tours booked this year, and walk-in guests.
    get('estate_tours?select=status,date&date=gte.' + year + '-01-01&date=lte.' + year + '-12-31&status=eq.booked').then((rows) => {
      const a = Array.isArray(rows) ? rows : [];
      put({ toursYear: a.length, toursDone: a.filter((r) => String(r.date) < today).length });
    });
    get(encodeURIComponent('Walk-In Guests') + '?select=visit_date&visit_date=gte.' + year + '-01-01&visit_date=lte.' + year + '-12-31').then((rows) => put({ walkIns: (Array.isArray(rows) ? rows : []).length }));

    // Upcoming events (with expected guests) from the Events Committee.
    get('events_committee?select=name,date,status,expected_attendance,hidden&date=gte.' + today + '&date=lte.' + in120 + '&order=date.asc').then((rows) => {
      const ev = (Array.isArray(rows) ? rows : []).filter((e) => !e.hidden && String(e.status || '').toLowerCase() !== 'cancelled');
      put({ events: ev });
    });

    // Public docent tours and other dates from the calendar (next 45 days).
    if (loadCalendar) {
      loadCalendar(new Date(now.getTime()), new Date(now.getTime() + 45 * 86400000)).then((list) => {
        const l = (Array.isArray(list) ? list : []).filter((e) => e.start).sort((a, b) => a.start - b.start);
        const docent = l.filter((e) => /docent/i.test(e.title));
        const estate = l.filter((e) => !/docent/i.test(e.title) && /estate|walk.?thr|\btour\b/i.test(e.title));
        const other = l.filter((e) => !/docent/i.test(e.title) && !/estate|walk.?thr|\btour\b/i.test(e.title));
        put({ docent, estateCount: estate.length, other });
      }).catch(() => put({ docent: [], estateCount: 0, other: [] }));
    }
    return () => { dead = true; };
  }, []);
  return d;
}

export function NewsletterOutlineView({ supabaseUrl, supabaseKey, loadCalendar }) {
  const [text, setText] = React.useState(() => { try { return localStorage.getItem(STORE) || ''; } catch (e) { return ''; } });
  const [copied, setCopied] = React.useState(false);
  const ta = React.useRef(null);
  const ref = useReference({ supabaseUrl, supabaseKey, loadCalendar });

  React.useEffect(() => { try { localStorage.setItem(STORE, text); } catch (e) { /* storage full or blocked */ } }, [text]);

  const words = (text.trim() ? text.trim().split(/\s+/).length : 0);
  const copy = () => {
    const done = () => { setCopied(true); setTimeout(() => setCopied(false), 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(() => window.prompt('Copy your draft:', text));
    else window.prompt('Copy your draft:', text);
  };
  const clear = () => { if (text && window.confirm('Clear the whole draft? This cannot be undone.')) setText(''); };
  // Drop a line from the reference panel into the draft at the cursor (or at the end).
  const insert = (line) => {
    const el = ta.current;
    const s = el && typeof el.selectionStart === 'number' ? el.selectionStart : text.length;
    const e = el && typeof el.selectionEnd === 'number' ? el.selectionEnd : text.length;
    const before = text.slice(0, s), after = text.slice(e);
    const add = (before && !before.endsWith('\n') ? '\n' : '') + line + '\n';
    setText(before + add + after);
    setTimeout(() => { if (el) { el.focus(); const p = (before + add).length; el.setSelectionRange(p, p); } }, 0);
  };

  const head = (t) => <div style={{ fontSize: 10.5, fontWeight: 700, color: GOLD, letterSpacing: 1.2, textTransform: 'uppercase', margin: '14px 0 4px' }}>{t}</div>;
  const row = (label, value, line) => (
    <div key={label} onClick={() => insert(line || (label + ': ' + value))} title="Click to add to your draft"
      style={{ display: 'flex', alignItems: 'baseline', gap: 8, padding: '5px 6px', margin: '0 -6px', borderRadius: 6, cursor: 'pointer', fontSize: 12.5 }} className="nl-row">
      <span style={{ flex: 1, minWidth: 0, color: '#4a3f2c' }}>{label}</span>
      <span style={{ fontFamily: serif, fontWeight: 700, fontSize: 15, color: '#1f180d', whiteSpace: 'nowrap' }}>{value}</span>
    </div>
  );
  const item = (key, when, what, extra, line) => (
    <div key={key} onClick={() => insert(line || (when + ' — ' + what))} title="Click to add to your draft"
      style={{ display: 'flex', gap: 8, padding: '5px 6px', margin: '0 -6px', borderRadius: 6, cursor: 'pointer', fontSize: 12.5, alignItems: 'baseline' }} className="nl-row">
      <span style={{ flex: '0 0 78px', color: GOLD, fontWeight: 600, fontSize: 11.5 }}>{when}</span>
      <span style={{ flex: 1, minWidth: 0, color: '#2a2418', lineHeight: 1.35 }}>{what}</span>
      {extra && <span style={{ color: '#8a8070', fontSize: 11, whiteSpace: 'nowrap' }}>{extra}</span>}
    </div>
  );

  const events = ref.events;
  const guestTotal = events ? events.reduce((s, e) => s + highGuests(e.expected_attendance), 0) : null;
  const year = new Date().getFullYear();

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 18, alignItems: 'start' }}>
      <div style={{ gridColumn: 'span 1', minWidth: 0 }}>
        <div style={{ background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 12, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', background: '#f5ebdc' }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#2d2a26' }}>Draft</span>
            <span style={{ fontSize: 11.5, color: '#7a705f' }}>{words.toLocaleString('en-US')} word{words === 1 ? '' : 's'}</span>
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" onClick={clear} style={{ background: 'none', border: 'none', color: '#a04545', fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}>Clear</button>
              <button type="button" onClick={copy} style={{ background: copied ? '#4d6542' : GOLD, color: '#fff', border: 'none', borderRadius: 7, padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{copied ? 'Copied ✓' : 'Copy draft'}</button>
            </span>
          </div>
          <textarea ref={ta} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste or write your newsletter draft here…"
            style={{ display: 'block', width: '100%', minHeight: '68vh', boxSizing: 'border-box', border: 'none', outline: 'none', resize: 'vertical', padding: '18px 20px', fontSize: 15, lineHeight: 1.65, color: '#2a2418', fontFamily: 'system-ui, sans-serif', background: '#fff' }} />
        </div>
        <div style={{ fontSize: 11.5, color: '#9a8f7c', marginTop: 8, lineHeight: 1.5 }}>Your draft saves in this browser as you type. Use Copy draft to move it somewhere else.</div>
      </div>

      <div style={{ position: 'sticky', top: 12, minWidth: 0 }}>
        <div style={{ background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 12, overflow: 'hidden' }}>
          <div style={{ padding: '10px 16px', background: '#f5ebdc' }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#2d2a26' }}>Quick reference</div>
            <div style={{ fontSize: 11, color: '#7a705f', marginTop: 1 }}>Click any line to add it to your draft</div>
          </div>
          <div style={{ padding: '2px 16px 14px', maxHeight: '74vh', overflowY: 'auto' }}>
            {head('Volunteers')}
            {row('Volunteer hours this month', fmtNum(ref.hoursMonth))}
            {row('Volunteer hours this year', fmtNum(ref.hoursYear))}
            {row('Board hours this month', fmtNum(ref.boardMonth))}
            {row('Board hours this year', fmtNum(ref.boardYear))}
            {row('Active volunteers', fmtNum(ref.activeVols, 0))}

            {head('Giving')}
            {row('Donations so far in ' + year, fmtMoney(ref.donations), 'Donations so far in ' + year + ': ' + fmtMoney(ref.donations))}
            {row('Current sponsors', fmtNum(ref.sponsors, 0))}

            {head('Visitors')}
            {row('Venue tours booked in ' + year, fmtNum(ref.toursYear, 0), 'Venue tours booked in ' + year + ': ' + fmtNum(ref.toursYear, 0) + (ref.toursDone != null ? ' (' + ref.toursDone + ' already given)' : ''))}
            {row('Walk-in guests in ' + year, fmtNum(ref.walkIns, 0))}
            {ref.estateCount != null && row('Venue tours coming up (45 days)', fmtNum(ref.estateCount, 0))}

            {head('Upcoming events · next 4 months')}
            {!events && <div style={{ fontSize: 12, color: '#aaa' }}>Loading…</div>}
            {events && events.length === 0 && <div style={{ fontSize: 12, color: '#aaa' }}>No events on the schedule.</div>}
            {events && events.length > 0 && <div style={{ fontSize: 11.5, color: '#7a705f', margin: '0 0 4px' }}>About {fmtNum(guestTotal, 0)} guests expected across {events.length} event{events.length === 1 ? '' : 's'}</div>}
            {(events || []).map((e) => item(e.name + e.date, dayLabel(isoDay(e.date)), e.name, e.expected_attendance ? e.expected_attendance + ' exp.' : '', dayLabel(isoDay(e.date)) + ' — ' + e.name + (e.expected_attendance ? ' (about ' + e.expected_attendance + ' guests expected)' : '')))}

            {head('Public docent tours · next 45 days')}
            {!ref.docent && <div style={{ fontSize: 12, color: '#aaa' }}>Loading…</div>}
            {ref.docent && ref.docent.length === 0 && <div style={{ fontSize: 12, color: '#aaa' }}>None on the calendar.</div>}
            {(ref.docent || []).map((e, i) => item('d' + i, dayLabel(e.start), e.title, e.start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), dayLabel(e.start) + ' — ' + e.title + ' at ' + e.start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })))}

            {head('Also on the calendar · next 45 days')}
            {!ref.other && <div style={{ fontSize: 12, color: '#aaa' }}>Loading…</div>}
            {ref.other && ref.other.length === 0 && <div style={{ fontSize: 12, color: '#aaa' }}>Nothing else.</div>}
            {(ref.other || []).slice(0, 25).map((e, i) => item('o' + i, dayLabel(e.start), e.title))}
          </div>
        </div>
      </div>
      <style>{'.nl-row:hover{background:#faf5ea}'}</style>
    </div>
  );
}
