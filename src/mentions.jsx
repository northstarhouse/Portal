// @mentions for comments: pick a person while typing "@", and find who was mentioned so they can be emailed.
import React from 'react';

// Everyone active with an email: [{ name: 'First Last', first: 'First', email }]. A Work Email wins over the personal one (cachedSbFetch applies it).
export function loadMentionPeople(cachedSbFetch) {
  return cachedSbFetch('2026 Volunteers', ['First Name', 'Last Name', 'Email', 'Status']).then(function(rows) {
    var out = [];
    (Array.isArray(rows) ? rows : []).forEach(function(v) {
      if (String(v['Status'] || '').trim().toLowerCase() !== 'active') return;
      var first = String(v['First Name'] || '').trim(), last = String(v['Last Name'] || '').trim(), email = String(v['Email'] || '').trim();
      if (!first || !email) return;
      out.push({ name: (first + ' ' + last).trim(), first: first, email: email });
    });
    out.sort(function(a, b) { return a.name.localeCompare(b.name); });
    return out;
  }).catch(function() { return []; });
}

// Initiatives / ideas that can be tagged with "#" in a comment. app.jsx fills this list ({ id, title }).
export var ideaTags = { list: [] };
// "#tas" right before the caret -> "tas"; null when the caret isn't in a # tag.
export function ideaQuery(before) {
  var m = /(^|[\s>(])#([^#\n<>]{0,40})$/.exec(before || '');
  return m ? m[2] : null;
}
export function matchIdeas(q) {
  var s = String(q || '').trim().toLowerCase(), words = s.split(/\s+/).filter(Boolean);
  var hits = (ideaTags.list || []).filter(function(i) {
    var t = String(i.title || '').toLowerCase();
    return t && words.every(function(w) { return t.indexOf(w) >= 0; });
  });
  hits.sort(function(a, b) {
    var as = String(a.title).toLowerCase().indexOf(s) === 0 ? 0 : 1, bs = String(b.title).toLowerCase().indexOf(s) === 0 ? 0 : 1;
    return as - bs || String(a.title).localeCompare(String(b.title));
  });
  return hits.slice(0, 6).map(function(i) { return { name: String(i.title).trim(), id: i.id, email: 'idea-' + i.id }; });
}

export function plainText(html) {
  var d = document.createElement('div');
  d.innerHTML = String(html || '').replace(/<\/(p|div|li)>|<br\s*\/?>/gi, ' ');
  return (d.textContent || '').replace(/\s+/g, ' ').trim();
}

// Who is @-mentioned in this text: "@First Last" counts for that person; "@First" counts only when no one else shares that first name.
export function findMentions(html, people) {
  var text = plainText(html).toLowerCase();
  if (text.indexOf('@') < 0) return [];
  var found = {}, out = [];
  function boundaryAfter(i) { return i >= text.length || !/[a-z0-9'’]/.test(text[i]); }
  (people || []).forEach(function(p) {
    var full = '@' + p.name.toLowerCase(), i = text.indexOf(full);
    while (i >= 0) {
      if (boundaryAfter(i + full.length)) { if (!found[p.email.toLowerCase()]) { found[p.email.toLowerCase()] = 1; out.push(p); } break; }
      i = text.indexOf(full, i + 1);
    }
  });
  (people || []).forEach(function(p) {
    if (found[p.email.toLowerCase()]) return;
    var same = people.filter(function(q) { return q.first.toLowerCase() === p.first.toLowerCase(); });
    if (same.length !== 1) return;
    var f = '@' + p.first.toLowerCase(), i = text.indexOf(f);
    while (i >= 0) {
      if (boundaryAfter(i + f.length)) { found[p.email.toLowerCase()] = 1; out.push(p); break; }
      i = text.indexOf(f, i + 1);
    }
  });
  return out;
}

// "@par" right before the caret -> "par"; null when the caret isn't in an @word.
export function mentionQuery(before) {
  var m = /(^|[\s>(])@([A-Za-z'’.\- ]{0,30})$/.exec(before || '');
  if (!m) return null;
  var q = m[2];
  if (/\s{2}/.test(q) || q.split(' ').length > 2) return null;
  return q;
}
export function matchPeople(people, q) {
  var s = String(q || '').trim().toLowerCase();
  return (people || []).filter(function(p) { return !s || p.name.toLowerCase().indexOf(s) === 0 || p.first.toLowerCase().indexOf(s) === 0 || p.name.toLowerCase().split(' ').some(function(w) { return w.indexOf(s) === 0; }); }).slice(0, 6);
}

export function MentionList({ items, idx, onPick, prefix }) {
  if (!items || !items.length) return null;
  return (
    <div style={{ position: 'absolute', left: 8, bottom: '100%', marginBottom: 4, zIndex: 40, background: '#fff', border: '0.5px solid #d9cdb4', borderRadius: 8, boxShadow: '0 4px 14px rgba(0,0,0,0.12)', minWidth: 190, overflow: 'hidden' }}>
      {items.map(function(p, i) {
        return <div key={p.email} onMouseDown={function(e) { e.preventDefault(); onPick(p); }} style={{ padding: '6px 12px', fontSize: 12, cursor: 'pointer', background: i === idx ? '#f4ecda' : '#fff', color: '#2a2a2a' }}>{prefix || '@'}{p.name}</div>;
      })}
    </div>
  );
}

// A textarea that offers @ names while typing. Calls onValue(newText).
export function MentionTextarea({ value, onValue, people, style, rows, placeholder }) {
  var ref = React.useRef(null);
  var [menu, setMenu] = React.useState(null); // { items, idx, start }
  function check(el) {
    var pos = el.selectionStart, before = el.value.slice(0, pos);
    var q = mentionQuery(before);
    if (q === null) {
      var iq = ideaQuery(before);
      if (iq === null) { setMenu(null); return; }
      var ii = matchIdeas(iq);
      setMenu(ii.length ? { items: ii, idx: 0, start: pos - iq.length - 1, kind: 'idea' } : null);
      return;
    }
    var items = matchPeople(people, q);
    setMenu(items.length ? { items: items, idx: 0, start: pos - q.length - 1 } : null);
  }
  function pick(p) {
    var el = ref.current; if (!el || !menu) return;
    var pos = el.selectionStart, next = el.value.slice(0, menu.start) + (menu.kind === 'idea' ? '#' : '@') + p.name + ' ' + el.value.slice(pos);
    onValue(next); setMenu(null);
    var at = menu.start + p.name.length + 2;
    setTimeout(function() { if (ref.current) { ref.current.focus(); ref.current.setSelectionRange(at, at); } }, 0);
  }
  return (
    <div style={{ position: 'relative' }}>
      {menu && <MentionList items={menu.items} idx={menu.idx} onPick={pick} prefix={menu.kind === 'idea' ? '#' : '@'} />}
      <textarea ref={ref} value={value} rows={rows} placeholder={placeholder} style={style}
        onChange={function(e) { onValue(e.target.value); check(e.target); }}
        onClick={function(e) { check(e.target); }}
        onBlur={function() { setTimeout(function() { setMenu(null); }, 120); }}
        onKeyDown={function(e) {
          if (!menu) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setMenu(Object.assign({}, menu, { idx: (menu.idx + 1) % menu.items.length })); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setMenu(Object.assign({}, menu, { idx: (menu.idx + menu.items.length - 1) % menu.items.length })); }
          else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(menu.items[menu.idx]); }
          else if (e.key === 'Escape') { setMenu(null); }
        }} />
    </div>
  );
}
