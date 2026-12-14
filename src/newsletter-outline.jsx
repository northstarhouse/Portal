// Admin > Newsletter Outline Builder: plan an issue section by section (what goes in, who writes it, what's still needed),
// reorder it, and copy a clean outline to paste into the newsletter tool or an email.
// The draft saves in this browser as you type, so closing the page does not lose it.
import React from 'react';

const GOLD = '#886c44';
const STORE = 'nsh-newsletter-outline-v1';
const serif = "'Cardo', Georgia, serif";

const TYPES = [
  'Welcome note',
  'Upcoming events',
  'Project or restoration update',
  'Volunteer spotlight',
  'Donor or sponsor thanks',
  'Fundraising ask',
  'History corner',
  'Photos',
  'Venue and rentals',
  'Call to action',
  'Custom',
];
const STATUSES = ['To do', 'Drafting', 'Ready'];
const STATUS_TONE = { 'To do': ['#f5ebd9', '#8a6d3b'], Drafting: ['#fdf3e3', '#a15c00'], Ready: ['#e8efe2', '#4d6542'] };

const uid = () => Math.random().toString(36).slice(2, 9);
const newSection = (type, extra) => Object.assign({ id: uid(), type: type || 'Custom', headline: '', notes: '', owner: '', needsPhoto: false, status: 'To do' }, extra || {});

const MONTHLY = () => [
  newSection('Welcome note', { headline: 'A note from the house' }),
  newSection('Upcoming events', { headline: 'On the calendar' }),
  newSection('Project or restoration update'),
  newSection('Volunteer spotlight'),
  newSection('Donor or sponsor thanks'),
  newSection('Call to action', { headline: 'How you can help' }),
];

const blankIssue = () => ({ title: 'North Star House Newsletter', issue: '', subject: '', preview: '', sections: MONTHLY() });

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (raw && Array.isArray(raw.sections)) return Object.assign(blankIssue(), raw);
  } catch (e) { /* ignore a bad saved draft */ }
  return blankIssue();
}

// A box that grows taller as the person types.
function Grow({ value, onChange, placeholder, style }) {
  const ref = React.useRef(null);
  const fit = () => { const el = ref.current; if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
  React.useLayoutEffect(fit, [value]);
  return <textarea ref={ref} rows={2} value={value} onChange={onChange} placeholder={placeholder} style={Object.assign({}, style, { display: 'block', resize: 'none', overflow: 'hidden', lineHeight: 1.45 })} />;
}

export function outlineText(d) {
  const lines = [];
  lines.push(String(d.title || 'Newsletter') + (d.issue ? ' — ' + d.issue : ''));
  if (d.subject) lines.push('Subject line: ' + d.subject);
  if (d.preview) lines.push('Preview text: ' + d.preview);
  lines.push('');
  d.sections.forEach((s, i) => {
    lines.push((i + 1) + '. ' + (s.headline || s.type) + (s.headline && s.type !== 'Custom' ? ' (' + s.type + ')' : ''));
    String(s.notes || '').split('\n').map((x) => x.trim()).filter(Boolean).forEach((x) => lines.push('   - ' + x.replace(/^[-•*]\s*/, '')));
    const meta = [];
    if (s.owner) meta.push('Writer: ' + s.owner);
    if (s.needsPhoto) meta.push('Needs a photo');
    meta.push('Status: ' + s.status);
    lines.push('   [' + meta.join(' · ') + ']');
    lines.push('');
  });
  return lines.join('\n').replace(/\n+$/, '\n');
}

export function NewsletterOutlineView() {
  const [d, setD] = React.useState(load);
  const [copied, setCopied] = React.useState(false);
  const [adding, setAdding] = React.useState('Custom');
  React.useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify(d)); } catch (e) { /* storage full or blocked */ } }, [d]);

  const set = (k, v) => setD((p) => Object.assign({}, p, { [k]: v }));
  const setSec = (id, patch) => setD((p) => Object.assign({}, p, { sections: p.sections.map((s) => (s.id === id ? Object.assign({}, s, patch) : s)) }));
  const move = (i, dir) => setD((p) => {
    const a = p.sections.slice(); const j = i + dir;
    if (j < 0 || j >= a.length) return p;
    const t = a[i]; a[i] = a[j]; a[j] = t;
    return Object.assign({}, p, { sections: a });
  });
  const remove = (id) => { if (window.confirm('Remove this section?')) setD((p) => Object.assign({}, p, { sections: p.sections.filter((s) => s.id !== id) })); };
  const dupe = (i) => setD((p) => { const a = p.sections.slice(); a.splice(i + 1, 0, Object.assign({}, a[i], { id: uid() })); return Object.assign({}, p, { sections: a }); });
  const add = () => setD((p) => Object.assign({}, p, { sections: p.sections.concat([newSection(adding)]) }));
  const reset = () => { if (window.confirm('Start a new issue? This clears the current outline.')) setD(blankIssue()); };

  const text = outlineText(d);
  const copy = () => {
    const done = () => { setCopied(true); setTimeout(() => setCopied(false), 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(() => window.prompt('Copy this outline:', text));
    else window.prompt('Copy this outline:', text);
  };

  const lbl = { fontSize: 11, color: '#7a705f', fontWeight: 600, letterSpacing: 0.3 };
  const inp = { width: '100%', padding: '8px 10px', border: '0.5px solid #e0d8cc', borderRadius: 8, fontSize: 13, marginTop: 3, boxSizing: 'border-box', fontFamily: 'system-ui, sans-serif', background: '#fff', color: '#2a2a2a' };
  const iconBtn = (disabled) => ({ background: '#fff', border: '0.5px solid #e0d8cc', borderRadius: 6, width: 26, height: 26, cursor: disabled ? 'default' : 'pointer', color: disabled ? '#ccc' : GOLD, fontSize: 13, lineHeight: 1, padding: 0 });
  const done = d.sections.filter((s) => s.status === 'Ready').length;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 18, alignItems: 'start' }}>
      <div>
        <div style={{ background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 12, padding: '14px 16px', marginBottom: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10, marginBottom: 10 }}>
            <div><label style={lbl}>Newsletter name</label><input value={d.title} onChange={(e) => set('title', e.target.value)} style={inp} /></div>
            <div><label style={lbl}>Issue</label><input value={d.issue} onChange={(e) => set('issue', e.target.value)} placeholder="March 2027" style={inp} /></div>
          </div>
          <div style={{ marginBottom: 10 }}><label style={lbl}>Subject line</label><input value={d.subject} onChange={(e) => set('subject', e.target.value)} placeholder="What makes someone open it" style={inp} /></div>
          <div><label style={lbl}>Preview text</label><input value={d.preview} onChange={(e) => set('preview', e.target.value)} placeholder="The line that shows after the subject in the inbox" style={inp} /></div>
        </div>

        {d.sections.map((s, i) => {
          const tone = STATUS_TONE[s.status] || STATUS_TONE['To do'];
          return (
            <div key={s.id} style={{ background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 12, padding: '12px 14px', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                <span style={{ width: 24, height: 24, borderRadius: '50%', background: '#f3ead9', color: GOLD, fontWeight: 700, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</span>
                <select value={s.type} onChange={(e) => setSec(s.id, { type: e.target.value })} style={Object.assign({}, inp, { width: 'auto', marginTop: 0, fontWeight: 600, color: GOLD })}>
                  {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <select value={s.status} onChange={(e) => setSec(s.id, { status: e.target.value })} style={Object.assign({}, inp, { width: 'auto', marginTop: 0, fontSize: 12, fontWeight: 600, background: tone[0], color: tone[1], border: 'none' })}>
                  {STATUSES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                  <button type="button" title="Move up" disabled={i === 0} onClick={() => move(i, -1)} style={iconBtn(i === 0)}>↑</button>
                  <button type="button" title="Move down" disabled={i === d.sections.length - 1} onClick={() => move(i, 1)} style={iconBtn(i === d.sections.length - 1)}>↓</button>
                  <button type="button" title="Duplicate" onClick={() => dupe(i)} style={iconBtn(false)}>⧉</button>
                  <button type="button" title="Remove" onClick={() => remove(s.id)} style={Object.assign({}, iconBtn(false), { color: '#a04545' })}>×</button>
                </span>
              </div>
              <input value={s.headline} onChange={(e) => setSec(s.id, { headline: e.target.value })} placeholder="Headline for this section" style={Object.assign({}, inp, { fontFamily: serif, fontSize: 16, fontWeight: 700, marginTop: 0 })} />
              <Grow value={s.notes} onChange={(e) => setSec(s.id, { notes: e.target.value })} placeholder="Key points, one per line" style={Object.assign({}, inp, { marginTop: 8 })} />
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                <input value={s.owner} onChange={(e) => setSec(s.id, { owner: e.target.value })} placeholder="Who writes it" style={Object.assign({}, inp, { width: 180, marginTop: 0 })} />
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#5a5246', cursor: 'pointer' }}>
                  <input type="checkbox" checked={s.needsPhoto} onChange={(e) => setSec(s.id, { needsPhoto: e.target.checked })} /> Needs a photo
                </label>
              </div>
            </div>
          );
        })}

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <select value={adding} onChange={(e) => setAdding(e.target.value)} style={Object.assign({}, inp, { width: 'auto', marginTop: 0 })}>
            {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <button type="button" onClick={add} style={{ background: GOLD, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>+ Add section</button>
          <button type="button" onClick={reset} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#a04545', fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}>Start a new issue</button>
        </div>
      </div>

      <div style={{ position: 'sticky', top: 12 }}>
        <div style={{ background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 12, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 16px', background: '#f5ebdc' }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: '#2d2a26' }}>Outline</span>
            <span style={{ fontSize: 11.5, color: '#7a705f' }}>{done} of {d.sections.length} ready</span>
            <button type="button" onClick={copy} style={{ marginLeft: 'auto', background: copied ? '#4d6542' : GOLD, color: '#fff', border: 'none', borderRadius: 7, padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{copied ? 'Copied ✓' : 'Copy outline'}</button>
          </div>
          <pre style={{ margin: 0, padding: '14px 16px', fontSize: 12.5, lineHeight: 1.6, color: '#3a3226', whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontFamily: 'system-ui, sans-serif', maxHeight: '70vh', overflowY: 'auto' }}>{text}</pre>
        </div>
        <div style={{ fontSize: 11.5, color: '#9a8f7c', marginTop: 8, lineHeight: 1.5 }}>Your outline saves in this browser as you type. Use Copy outline to share it.</div>
      </div>
    </div>
  );
}
