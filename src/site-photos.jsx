// Website Photos (Admin > Communications & Website): the simple way to change a photo on the website.
// Pick a page -> see its headings (H1/H2) with the photos under each, cropped exactly as the website shows them
// -> Replace (upload or pick from the Media Library) or Adjust view (drag the frame, computer and phone).
// The website does the work: GET/POST https://www.northstarhouse.org/api/site-images (site repo:
// src/lib/siteImages.js, siteImagesAdmin.js, photoFocus.js). The real crop boxes come from loading the page in
// two hidden frames (computer and phone width); the page measures its photos and reports back (photoLayout.js).
import { mediaClient, MediaPicker } from './media-library.jsx';

const GOLD = '#886c44';
const SITE = 'https://www.northstarhouse.org';
const TOKEN_KEY = 'nsh-app-token';
const VIEWS = { d: { label: 'Computer', w: 1280, h: 800 }, m: { label: 'Phone', w: 390, h: 844 } };

const btn = (primary) => ({ background: primary ? GOLD : '#fff', color: primary ? '#fff' : GOLD, border: '1px solid ' + GOLD, borderRadius: 8, padding: '8px 16px', fontSize: 13, fontWeight: 600, cursor: 'pointer' });
const smallBtn = (primary) => ({ ...btn(primary), padding: '5px 8px', fontSize: 12, flex: 1 });
const card = { background: '#fff', border: '0.5px solid #e0d8cc', borderRadius: 12 };
const errBox = { background: '#fdecea', color: '#b3261e', borderRadius: 8, padding: '9px 13px', fontSize: 13, marginBottom: 10 };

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
const sized = (url, opts) => String(url).replace(/\/[^/]+$/, '/' + opts);
const photoUrl = (id, opts) => 'https://imagedelivery.net/Rrohk4_BCOw-Pt2qc0eZDQ/' + id + '/' + opts;
// Photos built into the page code (id "asset:...") are shown from the website itself; everything else comes from the photo library.
const imgSrc = (img, opts) => (String(img.id).indexOf('asset:') === 0 ? img.thumb : photoUrl(img.id, opts));

// "50% 35%" -> { x: 50, y: 35 } (anything else -> centered)
function parsePos(s) {
  const m = String(s || '').match(/(-?[\d.]+)%\s+(-?[\d.]+)%/);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: 50, y: 50 };
}
const posCss = (p) => p.x + '% ' + p.y + '%';

// Loads the page at computer and phone width in hidden frames; each reports the box every photo is drawn in.
function usePhotoLayout(path, nonce) {
  const [layout, setLayout] = React.useState({ d: null, m: null, failed: false });
  React.useEffect(() => {
    const key = Math.random().toString(36).slice(2);
    const best = { d: null, m: null };
    const frames = Object.entries(VIEWS).map(([v, size]) => {
      const f = document.createElement('iframe');
      f.setAttribute('aria-hidden', 'true');
      f.tabIndex = -1;
      // On screen but invisible and shrunk: browsers pause timers in frames that are far off-screen.
      f.style.cssText = 'position:fixed;left:0;top:0;border:0;opacity:0;pointer-events:none;z-index:-1;transform:scale(0.02);transform-origin:0 0;width:' + size.w + 'px;height:' + size.h + 'px';
      f.src = SITE + path + '?nsh-photo-layout=' + key + '-' + v;
      document.body.appendChild(f);
      return f;
    });
    const onMsg = (e) => {
      const d = e.data;
      if (!d || d.type !== 'nsh-photo-layout' || typeof d.key !== 'string' || !d.key.startsWith(key + '-')) return;
      const v = d.key.slice(key.length + 1);
      if (!VIEWS[v]) return;
      const n = Object.keys(d.boxes || {}).length;
      if (!best[v] || n >= Object.keys(best[v]).length) best[v] = d.boxes || {};
      setLayout({ d: best.d, m: best.m, failed: false });
    };
    window.addEventListener('message', onMsg);
    const giveUp = setTimeout(() => { setLayout((l) => ({ ...l, failed: !l.d })); }, 25000);
    const cleanup = setTimeout(() => frames.forEach((f) => f.remove()), 30000);
    return () => { window.removeEventListener('message', onMsg); clearTimeout(giveUp); clearTimeout(cleanup); frames.forEach((f) => f.remove()); };
  }, [path, nonce]);
  return layout;
}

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
      {err && <div style={errBox}>{err}</div>}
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
  const [focus, setFocus] = React.useState({});
  const [history, setHistory] = React.useState([]);
  const [replacing, setReplacing] = React.useState(null);
  const [adjusting, setAdjusting] = React.useState(null);
  const [note, setNote] = React.useState(null);
  const [err, setErr] = React.useState('');
  const [view, setView] = React.useState('d');
  const [reload, setReload] = React.useState(0);
  const [openPart, setOpenPart] = React.useState('');
  const layout = usePhotoLayout(page.path, reload);

  const load = React.useCallback(() => {
    getJson('?path=' + encodeURIComponent(page.path)).then((m) => { setMap(m); setFocus(m.focus || {}); onCount(countPhotos(m)); }).catch(() => setErr('Could not load this page.'));
    siteApi({ action: 'history', path: page.path }).then((o) => setHistory(o.swaps || [])).catch(() => {});
  }, [page.path]);
  React.useEffect(load, [load]);

  async function undo(s) {
    setErr('');
    try { await siteApi({ action: 'undo', id: s.id }); setNote({ text: 'Put back the previous photo.' }); load(); setReload((n) => n + 1); }
    catch (e) { setErr(e.message); }
  }
  // Crop box for a photo in the chosen view, with the framing to show (saved choice, else what the page uses now).
  const frameFor = (id, v) => {
    const box = layout[v] && layout[v][id];
    if (!box) return null;
    const saved = focus[id] && (v === 'm' ? focus[id].m || focus[id].d : focus[id].d);
    return { ...box, pos: saved || parsePos(box.position) };
  };

  return (
    <div style={{ maxWidth: 960 }}>
      <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, fontSize: 13, fontWeight: 500, padding: 0, marginBottom: 14 }}>← All pages</button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
          <div style={{ fontFamily: "'Cardo', serif", fontSize: 22, fontWeight: 700, color: GOLD }}>{page.name}</div>
          <a href={SITE + page.path} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: GOLD }}>View page ↗</a>
        </div>
        <div style={{ display: 'flex', border: '1px solid ' + GOLD, borderRadius: 8, overflow: 'hidden' }}>
          {Object.entries(VIEWS).map(([v, s]) => (
            <button key={v} onClick={() => setView(v)} style={{ background: view === v ? GOLD : '#fff', color: view === v ? '#fff' : GOLD, border: 'none', padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{s.label}</button>
          ))}
        </div>
      </div>
      <div style={{ fontSize: 12, color: '#999', marginBottom: 12 }}>
        {layout[view] ? 'Photos are cropped exactly as the website shows them on a ' + VIEWS[view].label.toLowerCase() + '.' : layout.failed ? 'Could not measure the page, so photos show uncropped.' : 'Measuring how the page crops each photo…'}
      </div>
      {note && <div style={{ background: '#eafaf0', color: '#2e7d32', borderRadius: 8, padding: '9px 13px', fontSize: 13, marginBottom: 10 }}>{note.text}</div>}
      {err && <div style={errBox}>{err}</div>}
      {map === null && <div style={{ color: '#999', fontSize: 13 }}>Loading sections…</div>}
      {map && !map.sections.length && <div style={{ color: '#999', fontSize: 13 }}>No sections found on this page.</div>}

      {(map && map.slideshows && map.slideshows.length ? map.slideshows : SLIDESHOW_PAGES.indexOf(page.path) !== -1 ? [{ part: '', label: 'Slideshow', hint: 'The scrolling photo strip under the Host Your Event buttons.', min: 1 }] : []).map((sh) => (
        <SlideshowPanel key={sh.part || 'main'} page={page} show={sh} supabaseUrl={supabaseUrl} supabaseKey={supabaseKey} onChanged={() => { setReload((n) => n + 1); load(); }} />
      ))}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {(map ? map.sections : []).map((s, i) => (
          <div key={i} style={{ ...card, padding: '12px 16px', opacity: s.images.length ? 1 : 0.65 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: GOLD, background: '#f5f0e8', borderRadius: 4, padding: '2px 6px', flexShrink: 0 }}>{s.level ? 'H' + s.level : 'TOP'}</span>
                <span style={{ fontSize: 14, fontWeight: 600, color: '#2a2a2a' }}>{s.heading}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                <span style={{ fontSize: 12, color: s.images.length ? GOLD : '#bbb', fontWeight: 600, whiteSpace: 'nowrap' }}>{s.images.length ? s.images.length + (s.images.length === 1 ? ' photo' : ' photos') : 'No photos'}</span>
                {s.slideshowPart && (
                  <button onClick={() => setOpenPart(openPart === s.slideshowPart ? '' : s.slideshowPart)} style={{ ...smallBtn(false), flex: 'none', padding: '4px 10px', fontSize: 12 }}>
                    {openPart === s.slideshowPart ? 'Close' : s.images.some((im) => im.part === s.slideshowPart) ? 'Edit photos' : '+ Add photos'}
                  </button>
                )}
              </div>
            </div>
            {s.slideshowPart && openPart === s.slideshowPart && (
              <div style={{ marginTop: 12 }}>
                <SlideshowPanel page={page} show={{ part: s.slideshowPart, label: 'Photos under "' + s.heading + '"', hint: 'A slow scrolling strip right under this heading on the website. With no photos, nothing extra shows.', min: 0 }}
                  supabaseUrl={supabaseUrl} supabaseKey={supabaseKey} onChanged={() => { setReload((n) => n + 1); load(); }} />
              </div>
            )}
            {s.images.filter((im) => !(im.part && String(im.part).indexOf('hp_') === 0)).length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12, alignItems: 'flex-start' }}>
                {s.images.filter((im) => !(im.part && String(im.part).indexOf('hp_') === 0)).map((img) => (
                  <PhotoTile key={img.id} img={img} frame={frameFor(img.id, view)} framed={!!focus[img.id]}
                    onReplace={() => setReplacing(img)}
                    onAdjust={frameFor(img.id, 'd') || frameFor(img.id, 'm') ? () => setAdjusting(img) : null} />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {history.length > 0 && (
        <div style={{ ...card, marginTop: 20, overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: '0.5px solid #f0ece6', fontSize: 13, fontWeight: 700, color: '#2a2a2a' }}>Recent photo changes on this page</div>
          {history.map((s) => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderBottom: '0.5px solid #f5f0e8' }}>
              <img src={s.old_url && sized(s.old_url, 'w=120,q=60')} alt="" style={{ width: 48, height: 36, objectFit: 'cover', borderRadius: 4, opacity: 0.6 }} />
              <span style={{ color: '#aaa' }}>→</span>
              <img src={sized(s.new_url, 'w=120,q=60')} alt="" style={{ width: 48, height: 36, objectFit: 'cover', borderRadius: 4 }} />
              <div style={{ flex: 1, fontSize: 12, color: '#777' }}>{when(s.created_at)}{s.swapped_by ? ' · ' + s.swapped_by : ''}{s.undone_at ? ' · undone' : ''}</div>
              {!s.undone_at && <button onClick={() => undo(s)} style={{ ...btn(false), padding: '4px 10px', fontSize: 12 }}>Undo</button>}
            </div>
          ))}
        </div>
      )}

      {replacing && (
        <ReplaceDialog img={replacing} page={page} frame={frameFor(replacing.id, 'd')} supabaseUrl={supabaseUrl} supabaseKey={supabaseKey} onClose={() => setReplacing(null)}
          onDone={() => { setReplacing(null); setNote({ text: 'Photo changed. It shows on the website within a few seconds.' }); load(); setReload((n) => n + 1); }} />
      )}
      {adjusting && (
        <AdjustDialog img={adjusting} page={page} frames={{ d: frameFor(adjusting.id, 'd'), m: frameFor(adjusting.id, 'm') }} saved={focus[adjusting.id] || null}
          onClose={() => setAdjusting(null)}
          onSaved={(pageFocus) => { setFocus(pageFocus); setAdjusting(null); setNote({ text: 'Framing saved. It shows on the website within a few seconds.' }); }} />
      )}
    </div>
  );
}

// Pages whose scrolling photo strip is edited here. Its list is separate from every other photo on the page:
// adding, removing or replacing a photo elsewhere never changes it (website side: siteImagesAdmin.js "slideshow-*").
const SLIDESHOW_PAGES = ['/womens-history-month'];

function SlideshowPanel({ page, show, supabaseUrl, supabaseKey, onChanged }) {
  const part = (show && show.part) || undefined;
  const min = show && show.min != null ? show.min : 1;
  const [images, setImages] = React.useState(null);
  const [picking, setPicking] = React.useState(false);
  const [busy, setBusy] = React.useState('');
  const [err, setErr] = React.useState('');
  const [ok, setOk] = React.useState('');
  const run = React.useCallback(async (body, done) => {
    setErr(''); setOk(''); setBusy('Saving…');
    try { const o = await siteApi({ path: page.path, part, ...body }); setImages(o.images || []); if (done) setOk(done); if (body.action !== 'slideshow-list') onChanged(); }
    catch (e) { setErr(e.message); }
    setBusy('');
  }, [page.path, part]);
  React.useEffect(() => { run({ action: 'slideshow-list' }); }, [run]);

  return (
    <div style={{ ...card, padding: '14px 16px', marginBottom: 14, borderColor: GOLD }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: GOLD, fontFamily: "'Cardo', serif" }}>{(show && show.label) || 'Slideshow'}{images ? ' · ' + images.length + (images.length === 1 ? ' photo' : ' photos') : ''}</div>
          <div style={{ fontSize: 12, color: '#999', marginTop: 2 }}>{(show && show.hint) || 'The scrolling photo strip under the Host Your Event buttons.'} Separate from the other photos on this page.</div>
        </div>
        <button onClick={() => setPicking(true)} disabled={!!busy} style={btn(true)}>+ Add photo</button>
      </div>
      {err && <div style={{ ...errBox, marginTop: 10, marginBottom: 0 }}>{err}</div>}
      {ok && <div style={{ background: '#eafaf0', color: '#2e7d32', borderRadius: 8, padding: '9px 13px', fontSize: 13, marginTop: 10 }}>{ok}</div>}
      {images === null && <div style={{ color: '#999', fontSize: 13, marginTop: 10 }}>Loading…</div>}
      {images && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
          {images.map((im, i) => (
            <div key={i + im.src} style={{ width: 130, border: '0.5px solid #e0d8cc', borderRadius: 8, overflow: 'hidden', background: '#fdfcfb' }}>
              <img src={sized(im.src, 'w=260,fit=scale-down,q=70')} alt={im.alt || ''} style={{ width: 130, height: 100, objectFit: 'cover', display: 'block' }} />
              <div style={{ padding: 6, display: 'flex', gap: 4 }}>
                <button disabled={!!busy || i === 0} title="Move earlier" onClick={() => run({ action: 'slideshow-move', index: i, to: i - 1 }, 'Moved. The slideshow updates on the website within a few seconds.')}
                  style={{ ...smallBtn(false), flex: 'none', padding: '4px 7px' }}>‹</button>
                <button disabled={!!busy || images.length <= min} onClick={() => { if (window.confirm('Remove this photo from the slideshow? It stays in the Media Library.')) run({ action: 'slideshow-remove', index: i }, 'Removed. The slideshow updates on the website within a few seconds.'); }}
                  style={{ ...smallBtn(false), flex: 1 }}>Remove</button>
                <button disabled={!!busy || i === images.length - 1} title="Move later" onClick={() => run({ action: 'slideshow-move', index: i, to: i + 1 }, 'Moved. The slideshow updates on the website within a few seconds.')}
                  style={{ ...smallBtn(false), flex: 'none', padding: '4px 7px' }}>›</button>
              </div>
            </div>
          ))}
          {!images.length && <div style={{ color: '#bbb', fontSize: 13 }}>No photos yet{min === 0 ? ' — the website shows a text card for this one until you add some.' : '.'}</div>}
        </div>
      )}
      {picking && (
        <MediaPicker supabaseUrl={supabaseUrl} supabaseKey={supabaseKey} title="Add a photo to the slideshow" onClose={() => setPicking(false)}
          onPick={(p) => { setPicking(false); run({ action: 'slideshow-add', newUrl: p.url, alt: p.alt || '' }, 'Added to the end of the slideshow. It shows on the website within a few seconds.'); }} />
      )}
    </div>
  );
}

// Tile width tracks the real box shape: wide boxes get wide tiles, tall ones narrow tiles.
function tileSize(frame) {
  if (!frame) return { w: 180, h: 135 };
  const a = Math.max(0.35, Math.min(3.2, frame.w / frame.h));
  const h = 150;
  return { w: Math.round(Math.max(110, Math.min(380, h * a))), h: Math.round(Math.max(110, Math.min(380, h * a)) / a) };
}

function CroppedPhoto({ src, frame, w, h, style }) {
  const cover = !frame || frame.fit === 'cover';
  return (
    <div style={{ width: w, height: h, background: '#f5f0e8', overflow: 'hidden', ...style }}>
      <img src={src} alt="" loading="lazy" style={{ width: '100%', height: '100%', display: 'block', objectFit: cover ? 'cover' : 'contain', objectPosition: frame ? posCss(frame.pos) : '50% 50%' }} />
    </div>
  );
}

function PhotoTile({ img, frame, framed, onReplace, onAdjust }) {
  const editable = img.source === 'content';
  const why = img.source === 'post' ? 'From the journal post "' + img.title + '". Change it in the Blog Editor.'
    : img.source === 'event' ? 'From the event "' + img.title + '". Change it in that event.'
    : img.source === 'slideshow' ? 'This is the slideshow. Add or remove photos in the Slideshow box at the top of this page.'
    : !editable ? 'Built into the page design. Ask to have this one changed.' : '';
  const t = tileSize(frame);
  return (
    <div style={{ width: t.w, border: '0.5px solid #e0d8cc', borderRadius: 10, overflow: 'hidden', background: '#fdfcfb' }}>
      <CroppedPhoto src={imgSrc(img, 'w=' + Math.min(900, t.w * 2) + ',fit=scale-down,q=70')} frame={frame} w={t.w} h={t.h} />
      <div style={{ padding: '7px 8px' }}>
        {frame && <div style={{ fontSize: 10, color: '#aaa', marginBottom: 5 }}>{frame.w} × {frame.h} on the page{framed ? ' · framing set' : ''}</div>}
        <div style={{ display: 'flex', gap: 6 }}>
          {editable && <button onClick={onReplace} style={smallBtn(true)}>Replace</button>}
          {onAdjust && (!frame || frame.fit === 'cover') && <button onClick={onAdjust} style={smallBtn(false)}>Adjust view</button>}
        </div>
        {!editable && <div style={{ fontSize: 11, color: '#999', lineHeight: 1.4, marginTop: onAdjust ? 6 : 0 }}>{why}</div>}
        {editable && img.uses > 1 && <div style={{ fontSize: 10, color: '#999', marginTop: 4 }}>Used {img.uses} times on this page. All change together.</div>}
      </div>
    </div>
  );
}

// Full photo with the page's crop box on top; drag the box to choose what stays in view.
function CropPicker({ src, box, pos, onChange }) {
  const wrapRef = React.useRef(null);
  const [nat, setNat] = React.useState(null);
  const [width, setWidth] = React.useState(0);
  React.useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const R = nat ? nat.w / nat.h : null;
  const A = box.w / box.h;
  const W = width, H = R ? W / R : 0;
  let cw = W, ch = H;
  if (R) { if (R > A) { ch = H; cw = H * A; } else { cw = W; ch = W / A; } }
  const left = (W - cw) * pos.x / 100, top = (H - ch) * pos.y / 100;

  function start(e) {
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY, l0 = left, t0 = top;
    const move = (ev) => {
      const nx = W - cw > 0.5 ? Math.max(0, Math.min(100, ((l0 + ev.clientX - sx) / (W - cw)) * 100)) : 50;
      const ny = H - ch > 0.5 ? Math.max(0, Math.min(100, ((t0 + ev.clientY - sy) / (H - ch)) * 100)) : 50;
      onChange({ x: Math.round(nx * 10) / 10, y: Math.round(ny * 10) / 10 });
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  return (
    <div ref={wrapRef} style={{ position: 'relative', width: '100%', userSelect: 'none', touchAction: 'none', overflow: 'hidden', borderRadius: 6 }}>
      <img src={src} alt="" draggable={false} onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} style={{ width: '100%', display: 'block', filter: R ? 'brightness(0.4)' : 'none' }} />
      {R && (
        <div onPointerDown={start} style={{ position: 'absolute', left, top, width: cw, height: ch, cursor: 'move', outline: '2px solid #fff', outlineOffset: -2 }}>
          <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
            <img src={src} alt="" draggable={false} style={{ position: 'absolute', left: -left, top: -top, width: W, height: H, maxWidth: 'none', pointerEvents: 'none' }} />
          </div>
          <div style={{ position: 'absolute', inset: 0, border: '1px dashed rgba(255,255,255,0.7)', margin: 4 }} />
        </div>
      )}
    </div>
  );
}

function AdjustDialog({ img, page, frames, saved, onClose, onSaved }) {
  const views = Object.keys(VIEWS).filter((v) => frames[v]);
  const [v, setV] = React.useState(views[0]);
  const [pos, setPos] = React.useState(() => ({
    d: (saved && saved.d) || (frames.d ? parsePos(frames.d.position) : { x: 50, y: 50 }),
    m: (saved && (saved.m || saved.d)) || (frames.m ? parsePos(frames.m.position) : { x: 50, y: 50 }),
  }));
  const [touched, setTouched] = React.useState({ d: !!(saved && saved.d), m: !!(saved && saved.m) });
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const src = imgSrc(img, 'w=1400,fit=scale-down,q=75');
  const box = frames[v];
  // Preview at most 260px on its long side.
  const ar = box.w / box.h;
  const pw = ar >= 1 ? 260 : Math.round(260 * ar);
  const ph = ar >= 1 ? Math.round(260 / ar) : 260;

  async function save(reset) {
    setErr(''); setBusy(true);
    try {
      const body = reset ? { d: null, m: null } : { d: touched.d ? pos.d : null, m: touched.m ? pos.m : null };
      const out = await siteApi({ action: 'focus', path: page.path, id: img.id, ...body });
      onSaved(out.focus || {});
    } catch (e) { setErr(e.message); setBusy(false); }
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: '#fdfcfb', borderRadius: 12, width: '100%', maxWidth: 900, maxHeight: '92vh', overflow: 'auto', padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <div style={{ fontFamily: "'Cardo', serif", fontSize: 18, color: GOLD, fontWeight: 700 }}>Adjust view</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#888' }}>×</button>
        </div>
        <div style={{ fontSize: 13, color: '#777', marginBottom: 12 }}>Drag the bright box to choose what shows. The dark part is cut off on the website.</div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          {views.map((k) => (
            <button key={k} onClick={() => setV(k)} style={{ ...btn(v === k), padding: '5px 14px', fontSize: 12 }}>{VIEWS[k].label}{touched[k] ? ' ✓' : ''}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ flex: '1 1 380px', minWidth: 260 }}>
            <CropPicker key={v} src={src} box={box} pos={pos[v]} onChange={(p) => { setPos((s) => ({ ...s, [v]: p })); setTouched((t) => ({ ...t, [v]: true })); }} />
          </div>
          <div style={{ flex: '0 0 auto' }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 }}>On the {VIEWS[v].label.toLowerCase()}</div>
            <CroppedPhoto src={imgSrc(img, 'w=700,fit=scale-down,q=70')} frame={{ ...box, pos: pos[v] }} w={pw} h={ph} style={{ borderRadius: 6, border: '0.5px solid #e0d8cc' }} />
            <div style={{ fontSize: 10, color: '#aaa', marginTop: 4 }}>{box.w} × {box.h} on the page</div>
            {v === 'd' && frames.m && !touched.m && <div style={{ fontSize: 11, color: '#999', marginTop: 8, maxWidth: 220 }}>The phone uses this framing too unless you set its own.</div>}
          </div>
        </div>
        {err && <div style={{ ...errBox, marginTop: 12 }}>{err}</div>}
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 18, flexWrap: 'wrap' }}>
          <button onClick={() => save(true)} disabled={busy || !saved} style={{ ...btn(false), opacity: busy || !saved ? 0.5 : 1 }}>Reset to default</button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={onClose} style={btn(false)}>Cancel</button>
            <button onClick={() => save(false)} disabled={busy || !(touched.d || touched.m)} style={{ ...btn(true), opacity: busy || !(touched.d || touched.m) ? 0.55 : 1 }}>{busy ? 'Saving…' : 'Save framing'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ReplaceDialog({ img, page, frame, supabaseUrl, supabaseKey, onClose, onDone }) {
  const api = React.useMemo(() => mediaClient(supabaseUrl, supabaseKey), [supabaseUrl, supabaseKey]);
  // The new photo's description comes from the Media Library (its alt text); none yet -> the page keeps its current one.
  const [chosen, setChosen] = React.useState(null); // { url, thumb, alt }
  const [busy, setBusy] = React.useState('');
  const [err, setErr] = React.useState('');
  const [picking, setPicking] = React.useState(false);
  const fileRef = React.useRef(null);

  async function upload(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { setErr(file.name + ' is not a photo.'); return; }
    setErr(''); setBusy('Uploading…');
    try { const up = await api.upload(file, 'Website/' + page.name); setChosen({ url: up.url, thumb: up.thumb, alt: up.alt || '' }); }
    catch (e) { setErr(e.message); }
    setBusy('');
  }
  async function save() {
    setErr(''); setBusy('Saving…');
    try { await siteApi({ action: 'swap', path: page.path, oldId: img.id, newUrl: chosen.url, alt: chosen.alt ? chosen.alt : undefined }); onDone(); }
    catch (e) { setErr(e.message); setBusy(''); }
  }

  if (picking) {
    return <MediaPicker supabaseUrl={supabaseUrl} supabaseKey={supabaseKey} title="Choose the new photo" onClose={() => setPicking(false)}
      onPick={(p) => { setChosen({ url: p.url, thumb: p.thumb, alt: p.alt || '' }); setPicking(false); }} />;
  }
  // Both previews use the page's real box shape (centered framing for the new photo; adjust it afterwards).
  const a = frame ? Math.max(0.35, Math.min(3.2, frame.w / frame.h)) : 4 / 3;
  const fw = 260, fh = Math.round(fw / a);
  const label = { fontSize: 11, fontWeight: 700, color: '#888', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 };
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); upload(e.dataTransfer.files[0]); }}
        style={{ background: '#fdfcfb', borderRadius: 12, width: '100%', maxWidth: 640, maxHeight: '90vh', overflow: 'auto', padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ fontFamily: "'Cardo', serif", fontSize: 18, color: GOLD, fontWeight: 700 }}>Replace photo</div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#888' }}>×</button>
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          <div>
            <div style={label}>Now</div>
            <CroppedPhoto src={imgSrc(img, 'w=600,fit=scale-down,q=70')} frame={frame} w={fw} h={fh} style={{ borderRadius: 8, border: '0.5px solid #e0d8cc' }} />
          </div>
          <div>
            <div style={label}>New</div>
            {chosen
              ? <CroppedPhoto src={sized(chosen.url, 'w=600,fit=scale-down,q=70')} frame={frame ? { ...frame, pos: { x: 50, y: 50 } } : null} w={fw} h={fh} style={{ borderRadius: 8, border: '0.5px solid #e0d8cc' }} />
              : <div onClick={() => fileRef.current.click()} style={{ width: fw, height: fh, borderRadius: 8, border: '1.5px dashed #c9b99f', background: '#f5f0e8', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: GOLD, fontSize: 13, fontWeight: 600, textAlign: 'center', padding: 10, boxSizing: 'border-box' }}>
                  {busy || <>Upload a photo<span style={{ fontSize: 11, color: '#999', fontWeight: 400, marginTop: 4 }}>click or drop it here</span></>}
                </div>}
            <input ref={fileRef} type="file" accept="image/*" onChange={(e) => { upload(e.target.files[0]); e.target.value = ''; }} style={{ display: 'none' }} />
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              {chosen && <button onClick={() => fileRef.current.click()} style={{ ...btn(false), padding: '4px 10px', fontSize: 12 }}>Upload a different one</button>}
              <button onClick={() => setPicking(true)} style={{ ...btn(false), padding: '4px 10px', fontSize: 12 }}>Choose from Media Library</button>
            </div>
          </div>
        </div>
        {chosen && <div style={{ fontSize: 12, color: '#999', marginTop: 10 }}>After replacing, use Adjust view to choose what part of the new photo shows.</div>}
        {err && <div style={{ ...errBox, marginTop: 12 }}>{err}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
          <button onClick={onClose} style={btn(false)}>Cancel</button>
          <button onClick={save} disabled={!chosen || !!busy} style={{ ...btn(true), opacity: !chosen || busy ? 0.55 : 1 }}>{busy === 'Saving…' ? 'Saving…' : 'Replace photo'}</button>
        </div>
      </div>
    </div>
  );
}
