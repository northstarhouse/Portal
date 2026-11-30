// Website Photos (Admin > Communications & Website): the simple way to change a photo on the website.
// Pick a page -> see its headings (H1/H2) with the photos under each -> Replace -> upload (or pick from the
// Media Library) -> done. The website does the work: GET/POST https://www.northstarhouse.org/api/site-images
// (site repo: src/lib/siteImages.js + siteImagesAdmin.js). Uploads go to Cloudflare Images via site-media.
import { mediaClient, MediaPicker } from './media-library.jsx';

const GOLD = '#886c44';
const SITE = 'https://www.northstarhouse.org';
const TOKEN_KEY = 'nsh-app-token';

const btn = (primary) => ({ background: primary ? GOLD : '#fff', color: primary ? '#fff' : GOLD, border: '1px solid ' + GOLD, borderRadius: 8, padding: '8px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer' });
const card = { background: '#fff', border: '0.5px solid #e0d8cc', borderRadius: 12 };

async function siteApi(body) {
  let token = '';
  try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { /* private window */ }
  let email = '';
  try { email = localStorage.getItem('nsh-app-email') || ''; } catch (e) { /* ignore */ }
  const r = await fetch(SITE + '/api/site-images', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-app-token': token }, body: JSON.stringify({ by: email, ...body }) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok || out.error) throw new Error(out.error || 'Request failed (' + r.status + ')');
  return out;
}
const getJson = (q) => fetch(SITE + '/api/site-images' + (q || '') + (q ? '&' : '?') + 't=' + Date.now()).then((r) => r.json());
const countPhotos = (map) => (map.sections || []).reduce((n, s) => n + s.images.length, 0);
const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function SitePhotosView({ navigate, supabaseUrl, supabaseKey }) {
  const [pages, setPages] = React.useState(null);
  const [counts, setCounts] = React.useState({});
  const [page, setPage] = React.useState(null);
  const [err, setErr] = React.useState('');

  React.useEffect(() => {
    getJson('').then((o) => {
      setPages(o.pages || []);
      // Photo counts fill in a few at a time.
      const queue = (o.pages || []).slice();
      const next = () => {
        const p = queue.shift();
        if (!p) return;
        getJson('?path=' + encodeURIComponent(p.path)).then((m) => setCounts((c) => ({ ...c, [p.path]: countPhotos(m) }))).catch(() => {}).finally(next);
      };
      for (let i = 0; i < 4; i++) next();
    }).catch(() => { setPages([]); setErr('Could not reach the website.'); });
  }, []);

  if (page) return <PageDetail page={page} onBack={() => setPage(null)} supabaseUrl={supabaseUrl} supabaseKey={supabaseKey} onCount={(n) => setCounts((c) => ({ ...c, [page.path]: n }))} />;

  return (
    <div style={{ maxWidth: 900 }}>
      <button onClick={() => navigate('admin')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, fontSize: 13, fontWeight: 500, padding: 0, marginBottom: 14 }}>← Admin</button>
      <div style={{ fontSize: 13, color: '#888', marginBottom: 16 }}>Choose a page to see its sections and change any photo.</div>
      {err && <div style={{ background: '#fdecea', color: '#b3261e', borderRadius: 8, padding: '9px 13px', fontSize: 13, marginBottom: 10 }}>{err}</div>}
      {pages === null && <div style={{ color: '#999', fontSize: 13 }}>Loading pages…</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 10 }}>
        {(pages || []).map((p) => (
          <div key={p.path} onClick={() => setPage(p)} style={{ ...card, padding: '14px 16px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
            onMouseEnter={(e) => { e.currentTarget.style.boxShadow = '0 2px 12px rgba(0,0,0,0.07)'; }} onMouseLeave={(e) => { e.currentTarget.style.boxShadow = 'none'; }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#2a2a2a' }}>{p.name}</div>
              <div style={{ fontSize: 11, color: '#aaa', marginTop: 2 }}>{p.path}</div>
            </div>
            <div style={{ fontSize: 12, color: counts[p.path] ? GOLD : '#bbb', fontWeight: 600, whiteSpace: 'nowrap' }}>
              {counts[p.path] == null ? '' : counts[p.path] + (counts[p.path] === 1 ? ' photo' : ' photos')}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PageDetail({ page, onBack, supabaseUrl, supabaseKey, onCount }) {
  const [map, setMap] = React.useState(null);
  const [history, setHistory] = React.useState([]);
  const [replacing, setReplacing] = React.useState(null);
  const [note, setNote] = React.useState(null);
  const [err, setErr] = React.useState('');

  const load = React.useCallback(() => {
    getJson('?path=' + encodeURIComponent(page.path)).then((m) => { setMap(m); onCount(countPhotos(m)); }).catch(() => setErr('Could not load this page.'));
    siteApi({ action: 'history', path: page.path }).then((o) => setHistory(o.swaps || [])).catch(() => {});
  }, [page.path]);
  React.useEffect(load, [load]);

  async function undo(s) {
    setErr('');
    try { await siteApi({ action: 'undo', id: s.id }); setNote({ text: 'Put back the previous photo.' }); load(); }
    catch (e) { setErr(e.message); }
  }

  return (
    <div style={{ maxWidth: 900 }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, fontSize: 13, fontWeight: 500, padding: 0, marginBottom: 14 }}>← All pages</button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <div style={{ fontFamily: "'Cardo', serif", fontSize: 22, fontWeight: 700, color: GOLD }}>{page.name}</div>
        <a href={SITE + page.path} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: GOLD }}>View page ↗</a>
      </div>
      {note && <div style={{ background: '#eafaf0', color: '#2e7d32', borderRadius: 8, padding: '9px 13px', fontSize: 13, marginBottom: 10 }}>{note.text}</div>}
      {err && <div style={{ background: '#fdecea', color: '#b3261e', borderRadius: 8, padding: '9px 13px', fontSize: 13, marginBottom: 10 }}>{err}</div>}
      {map === null && <div style={{ color: '#999', fontSize: 13 }}>Loading sections…</div>}
      {map && !map.sections.length && <div style={{ color: '#999', fontSize: 13 }}>No sections found on this page.</div>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {(map ? map.sections : []).map((s, i) => (
          <div key={i} style={{ ...card, padding: '12px 16px', marginLeft: s.level === 2 ? 0 : 0, opacity: s.images.length ? 1 : 0.65 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: GOLD, background: '#f5f0e8', borderRadius: 4, padding: '2px 6px', flexShrink: 0 }}>{s.level ? 'H' + s.level : 'TOP'}</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#2a2a2a' }}>{s.heading}</span>
              </div>
              <span style={{ fontSize: 12, color: s.images.length ? GOLD : '#bbb', fontWeight: 600, whiteSpace: 'nowrap' }}>{s.images.length ? s.images.length + (s.images.length === 1 ? ' photo' : ' photos') : 'No photos'}</span>
            </div>
            {s.images.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10, marginTop: 12 }}>
                {s.images.map((img) => <PhotoTile key={img.id} img={img} onReplace={() => setReplacing(img)} />)}
              </div>
            )}
          </div>
        ))}
      </div>

      {history.length > 0 && (
        <div style={{ ...card, marginTop: 20, overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: '0.5px solid #f0ece6', fontSize: 13, fontWeight: 700, color: '#2a2a2a' }}>Recent changes on this page</div>
          {history.map((s) => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderBottom: '0.5px solid #f5f0e8' }}>
              <img src={s.old_url && s.old_url.replace(/\/[^/]+$/, '/w=120,q=60')} alt="" style={{ width: 48, height: 36, objectFit: 'cover', borderRadius: 4, opacity: 0.6 }} />
              <span style={{ color: '#aaa' }}>→</span>
              <img src={s.new_url.replace(/\/[^/]+$/, '/w=120,q=60')} alt="" style={{ width: 48, height: 36, objectFit: 'cover', borderRadius: 4 }} />
              <div style={{ flex: 1, fontSize: 12, color: '#777' }}>{when(s.created_at)}{s.swapped_by ? ' · ' + s.swapped_by : ''}{s.undone_at ? ' · undone' : ''}</div>
              {!s.undone_at && <button onClick={() => undo(s)} style={{ ...btn(false), padding: '4px 10px', fontSize: 12 }}>Undo</button>}
            </div>
          ))}
        </div>
      )}

      {replacing && (
        <ReplaceDialog img={replacing} page={page} supabaseUrl={supabaseUrl} supabaseKey={supabaseKey} onClose={() => setReplacing(null)}
          onDone={() => { setReplacing(null); setNote({ text: 'Photo changed. It shows on the website within a few seconds.' }); load(); }} />
      )}
    </div>
  );
}

function PhotoTile({ img, onReplace }) {
  const editable = img.source === 'content';
  const why = img.source === 'post' ? 'From the journal post "' + img.title + '". Change it in the Blog Editor.'
    : img.source === 'event' ? 'From the event "' + img.title + '". Change it in that event.'
    : !editable ? 'Built into the page design. Ask to have this one changed.' : '';
  return (
    <div style={{ border: '0.5px solid #e0d8cc', borderRadius: 10, overflow: 'hidden', background: '#fdfcfb' }}>
      <div style={{ height: 110, background: '#f5f0e8' }}>
        <img src={img.thumb} alt={img.alt || ''} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      </div>
      <div style={{ padding: '7px 8px' }}>
        {editable
          ? <button onClick={onReplace} style={{ ...btn(true), width: '100%', padding: '6px 8px', fontSize: 12 }}>Replace</button>
          : <div style={{ fontSize: 11, color: '#999', lineHeight: 1.4 }}>{why}</div>}
        {editable && img.uses > 1 && <div style={{ fontSize: 10, color: '#999', marginTop: 4 }}>Used {img.uses} times on this page. All change together.</div>}
      </div>
    </div>
  );
}

function ReplaceDialog({ img, page, supabaseUrl, supabaseKey, onClose, onDone }) {
  const api = React.useMemo(() => mediaClient(supabaseUrl, supabaseKey), [supabaseUrl, supabaseKey]);
  const [chosen, setChosen] = React.useState(null); // { url, thumb }
  const [alt, setAlt] = React.useState(img.alt || '');
  const [busy, setBusy] = React.useState('');
  const [err, setErr] = React.useState('');
  const [picking, setPicking] = React.useState(false);
  const fileRef = React.useRef(null);

  async function upload(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { setErr(file.name + ' is not a photo.'); return; }
    setErr(''); setBusy('Uploading…');
    try { const up = await api.upload(file, 'Website/' + page.name); setChosen({ url: up.url, thumb: up.thumb }); }
    catch (e) { setErr(e.message); }
    setBusy('');
  }
  async function save() {
    setErr(''); setBusy('Saving…');
    try { await siteApi({ action: 'swap', path: page.path, oldId: img.id, newUrl: chosen.url, alt: img.alt != null ? alt : undefined }); onDone(); }
    catch (e) { setErr(e.message); setBusy(''); }
  }

  if (picking) {
    return <MediaPicker supabaseUrl={supabaseUrl} supabaseKey={supabaseKey} title="Choose the new photo" onClose={() => setPicking(false)}
      onPick={(p) => { setChosen({ url: p.url, thumb: p.thumb }); if (p.alt && !alt) setAlt(p.alt); setPicking(false); }} />;
  }
  const box = { flex: 1, minWidth: 200 };
  const frame = { height: 170, borderRadius: 8, overflow: 'hidden', background: '#f5f0e8', border: '0.5px solid #e0d8cc' };
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files[0]); }}
        style={{ background: '#fdfcfb', borderRadius: 12, width: '100%', maxWidth: 620, maxHeight: '90vh', overflow: 'auto', padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ fontFamily: "'Cardo', serif", fontSize: 18, color: GOLD, fontWeight: 700 }}>Replace photo</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#888' }}>×</button>
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          <div style={box}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 }}>Now</div>
            <div style={frame}><img src={img.thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
          </div>
          <div style={box}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 }}>New</div>
            {chosen
              ? <div style={frame}><img src={chosen.thumb || chosen.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
              : <div onClick={() => fileRef.current.click()} style={{ ...frame, border: '1.5px dashed #c9b99f', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: GOLD, fontSize: 13, fontWeight: 600, textAlign: 'center', padding: 10 }}>
                  {busy || <>Upload a photo<span style={{ fontSize: 11, color: '#999', fontWeight: 400, marginTop: 4 }}>click or drop it here</span></>}
                </div>}
            <input ref={fileRef} type="file" accept="image/*" onChange={(e) => { upload(e.target.files[0]); e.target.value = ''; }} style={{ display: 'none' }} />
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              {chosen && <button onClick={() => fileRef.current.click()} style={{ ...btn(false), padding: '4px 10px', fontSize: 12 }}>Upload a different one</button>}
              <button onClick={() => setPicking(true)} style={{ ...btn(false), padding: '4px 10px', fontSize: 12 }}>Choose from Media Library</button>
            </div>
          </div>
        </div>
        {img.alt != null && (
          <label style={{ display: 'block', marginTop: 16 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: '#886c44', textTransform: 'uppercase', letterSpacing: 0.5, display: 'block', marginBottom: 6 }}>Describe the photo (for Google and screen readers)</span>
            <input value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="e.g. Couple dancing under the courtyard lights" style={{ width: '100%', padding: '9px 12px', border: '0.5px solid #e0d8cc', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' }} />
          </label>
        )}
        {err && <div style={{ background: '#fdecea', color: '#b3261e', borderRadius: 8, padding: '9px 13px', fontSize: 13, marginTop: 12 }}>{err}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
          <button onClick={onClose} style={btn(false)}>Cancel</button>
          <button onClick={save} disabled={!chosen || !!busy} style={{ ...btn(true), opacity: !chosen || busy ? 0.55 : 1 }}>{busy === 'Saving…' ? 'Saving…' : 'Replace photo'}</button>
        </div>
      </div>
    </div>
  );
}
