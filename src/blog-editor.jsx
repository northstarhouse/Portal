// Journal (blog) editor for the Portal. Posts live in public.site_posts, which the website reads live.
// Writes go through the site-posts-admin edge function (it checks the Portal sign-in).
import { MediaPicker } from './media-library.jsx';
import { buildBlogPrompt, parseBlogPackage, markdownToHtml } from './blog-prompt.js';
const GOLD = '#886c44';
const SITE = 'https://www.northstarhouse.org';
const STATUS_STYLE = {
  published: { bg: '#e8f5e9', color: '#2e7d32', label: 'Published' },
  scheduled: { bg: '#e3f2fd', color: '#1565c0', label: 'Scheduled' },
  draft: { bg: '#f3f4f6', color: '#6b7280', label: 'Draft' },
};
const inputStyle = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: '0.5px solid #d8d0c4', borderRadius: 10, fontSize: 14, fontFamily: 'inherit', background: '#fff' };
const labelStyle = { display: 'block', fontSize: 13, fontWeight: 700, color: '#2a2620', margin: '16px 0 6px' };
const panel = { background: '#fff', border: '0.5px solid #e0dacd', borderRadius: 16, padding: '18px 20px 20px' };
const panelHead = { display: 'flex', alignItems: 'center', gap: 10, fontFamily: "'Cardo', serif", fontSize: 21, fontWeight: 700, color: '#1f1b16', marginBottom: 2 };
const Ico = ({ children, size = 18 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>;
const iconBtn = { background: '#fff', border: '0.5px solid #e4e0ea', borderRadius: 8, width: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#a9a6b8', cursor: 'pointer', padding: 0, flexShrink: 0 };
const cardBox = { background: '#fff', border: '0.5px solid #e0dacd', borderRadius: 16, padding: '6px 20px 20px' };
const cardHead = { fontFamily: "'Cardo', serif", fontSize: 20, fontWeight: 700, color: '#1f1b16', padding: '12px 0 2px' };
const chipRow = { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 };
const chip = { background: '#f1ebe0', color: '#5a4a30', borderRadius: 12, padding: '2px 10px', fontSize: 12 };
const btn = (primary) => ({ background: primary ? GOLD : '#fff', color: primary ? '#fff' : GOLD, border: '1px solid ' + GOLD, borderRadius: 20, padding: '8px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 7 });

function slugify(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes());
}
// Pasted content keeps its structure but loses the fonts, colors and classes it came with.
function cleanPasted(html) {
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, '').replace(/<(meta|style|script|link)[^>]*>([\s\S]*?<\/\1>)?/gi, '')
    .replace(/\s(style|class|id|dir|lang)="[^"]*"/gi, '').replace(/<\/?(font|span)[^>]*>/gi, '');
}

const splitList = (t) => String(t || '').split(',').map((x) => x.trim()).filter(Boolean);
const wordsOf = (t) => (String(t || '').match(/\S+/g) || []).length;
function Counter({ n, max }) { return <span style={{ float: 'right', fontSize: 11, color: n > max ? '#b3261e' : '#999', textTransform: 'none', letterSpacing: 0, fontWeight: 400 }}>{n} / {max}</span>; }

// The same checks the old console showed, computed from the post as it is right now.
function seoChecks(post, html) {
  const doc = new DOMParser().parseFromString('<body>' + (html || '') + '</body>', 'text/html');
  const text = doc.body.textContent || '';
  const kw = String(post.focus_keyword || '').trim().toLowerCase();
  const title = post.seo_title || post.title || '';
  const desc = post.seo_description || '';
  const firstP = ((doc.querySelector('p') || {}).textContent || '').toLowerCase();
  const heads = [...doc.querySelectorAll('h1,h2,h3,h4')].map((h) => h.textContent.toLowerCase());
  const alts = [...doc.querySelectorAll('img')].map((i) => (i.getAttribute('alt') || '').toLowerCase()).concat([String(post.hero_image_alt || '').toLowerCase()]);
  const links = doc.querySelectorAll('a[href]').length;
  const words = wordsOf(text);
  const checks = [
    { ok: title.length >= 30 && title.length <= 70, text: 'Title is ' + title.length + ' chars' + (title.length > 70 ? ' (too long, keep under 70)' : title.length < 30 ? ' (a bit short)' : '') },
    { ok: desc.length >= 70 && desc.length <= 160, text: desc ? 'Meta description is ' + desc.length + ' chars' + (desc.length > 160 ? ' (too long, keep under 160)' : desc.length < 70 ? ' (a bit short)' : '') : 'Add a meta description' },
    { ok: !!post.slug && post.slug.length <= 120, text: post.slug ? 'URL slug set and clean' : 'Add a URL slug' },
    { ok: !!post.hero_image_url, text: post.hero_image_url ? 'Hero image set' : 'Add a hero image' },
    { ok: words >= 300, text: 'Body is ' + words + ' words' + (words < 300 ? ' (aim for 300+)' : '') },
    { ok: links > 0, text: links + ' link(s) in body' },
  ];
  if (kw) {
    checks.push({ ok: title.toLowerCase().includes(kw), text: 'Focus keyword in the title' });
    checks.push({ ok: firstP.includes(kw), text: 'Mention the keyword in the first paragraph' });
    checks.push({ ok: heads.some((h) => h.includes(kw)), text: 'Focus keyword in a heading' });
    checks.push({ ok: alts.some((a) => a.includes(kw)), text: 'Focus keyword in an image alt' });
  }
  return { checks, score: Math.round(100 * checks.filter((c) => c.ok).length / checks.length) };
}

// Accepts a pasted embed code, a watch link, a youtu.be link or a Shorts link; returns the video id or ''.
function youtubeId(text) {
  const t = String(text || '');
  const m = t.match(/(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?(?:[^"'\s]*&)?v=|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : /^[A-Za-z0-9_-]{11}$/.test(t.trim()) ? t.trim() : '';
}
const videoHtml = (id) => '<div class="nsh-video" contenteditable="false" style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;margin:18px 0;border-radius:6px"><iframe src="https://www.youtube.com/embed/' + id + '" title="YouTube video" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div><p><br></p>';

function Toolbar({ run, onLink, onImage, onVideo, uploading, onWrap, onSlides, hasImg }) {
  const b = (label, title, fn, extra) => (
    <button type="button" key={title} title={title} onMouseDown={(e) => { e.preventDefault(); fn(); }}
      style={{ background: '#fff', border: '0.5px solid #ddd3c0', borderRadius: 9, padding: '7px 7px', fontSize: 12.5, cursor: 'pointer', color: '#2a2620', minWidth: 30, whiteSpace: 'nowrap', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7, boxShadow: '0 1px 2px rgba(80,60,30,0.14)', ...(extra || {}) }}>{label}</button>
  );
  const dim = { opacity: hasImg ? 1 : 0.5 };
  const I = (children) => <Ico size={15}>{children}</Ico>;
  const gold = { color: '#886c44', display: 'inline-flex' };
  const withIcon = (icon, text) => <><span style={gold}>{icon}</span>{text}</>;
  const lines = (w1, w2, w3, w4) => I(<><line x1="3" y1="6" x2={w1} y2="6" /><line x1="3" y1="10" x2={w2} y2="10" /><line x1="3" y1="14" x2={w3} y2="14" /><line x1="3" y1="18" x2={w4} y2="18" /></>);
  const group = (label, items) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span style={{ fontSize: 12.5, color: '#444', fontWeight: 500 }}>{label}</span>
      <div style={{ display: 'flex', gap: 5, flexWrap: 'nowrap' }}>{items}</div>
    </div>
  );
  const divider = <span style={{ width: 1, alignSelf: 'stretch', background: '#ddd2bd', margin: '0 5px' }} />;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '14px 20px 16px', background: 'transparent', border: '0.5px solid #e0dacd', borderRadius: 14, margin: '4px 0 12px' }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'stretch' }}>
        {group('Text Style', [
          b('B', 'Bold', () => run('bold'), { fontWeight: 700 }),
          b('I', 'Italic', () => run('italic'), { fontStyle: 'italic' }),
          b('U', 'Underline', () => run('underline'), { textDecoration: 'underline' }),
          b('H2', 'Heading', () => run('formatBlock', 'h2')),
          b('H3', 'Subheading', () => run('formatBlock', 'h3')),
        ])}
        {divider}
        {group('Paragraph', [
          b('¶', 'Normal paragraph', () => run('formatBlock', 'p')),
          b('• List', 'Bulleted list', () => run('insertUnorderedList')),
          b('1. List', 'Numbered list', () => run('insertOrderedList')),
        ])}
        {divider}
        {group('Insert', [
          b(withIcon(I(<><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" /><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" /></>), 'Quote'), 'Quote', () => run('formatBlock', 'blockquote')),
          b(withIcon(I(<><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>), 'Link'), 'Add or edit a link', onLink),
          b(I(<><path d="M18.84 12.25l1.72-1.71a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M5.17 11.75l-1.71 1.71a5 5 0 0 0 7.07 7.07l1.71-1.71" /><line x1="8" y1="2" x2="8" y2="5" /><line x1="2" y1="8" x2="5" y2="8" /><line x1="16" y1="19" x2="16" y2="22" /><line x1="19" y1="16" x2="22" y2="16" /></>), 'Remove link', () => run('unlink'), { color: '#886c44' }),
          b(withIcon(I(<><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></>), uploading ? 'Uploading…' : 'Image'), 'Insert an image', onImage),
          b(withIcon(I(<polygon points="6 3 20 12 6 21 6 3" fill="currentColor" />), 'Video'), 'Insert a YouTube video (paste the embed code or link)', onVideo),
          b(withIcon(I(<><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M4 16V5a1 1 0 0 1 1-1h11" /></>), 'Slideshow'), 'Insert a slideshow of several photos', onSlides),
        ])}
      </div>
    </div>
  );
}

export function BlogEditorView({ navigate, supabaseUrl, supabaseKey }) {
  const [posts, setPosts] = React.useState(null);
  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState('all');
  const [catFilter, setCatFilter] = React.useState('all');
  const [sort, setSort] = React.useState('newest');
  const [view, setView] = React.useState('list'); // 'list' | 'grid'
  const [rowMenu, setRowMenu] = React.useState(null); // id of the post whose ... menu is open
  const [post, setPost] = React.useState(null);      // the post being edited
  const [editorKey, setEditorKey] = React.useState(0);
  const [htmlMode, setHtmlMode] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const uploading = false;
  const [picker, setPicker] = React.useState(false);
  const [msg, setMsg] = React.useState(null);        // { ok, text }
  const [slugTouched, setSlugTouched] = React.useState(false);
  const bodyRef = React.useRef(null);
  const picking = React.useRef('body');
  const savedRange = React.useRef(null);
  const tickT = React.useRef(null);
  const [pasteBox, setPasteBox] = React.useState(null);
  const wrapRef = React.useRef(null);
  const [menu, setMenu] = React.useState(null);   // insert menu (right click or the + button): { x, y }
  const [plus, setPlus] = React.useState(null);   // the + shown beside an empty line: { top, left }
  const [slides, setSlides] = React.useState([]);
  const [selImg, setSelImg] = React.useState(null);
  const [, setTick] = React.useState(0);

  async function api(action, data) {
    const r = await fetch(supabaseUrl + '/functions/v1/site-posts-admin', {
      method: 'POST',
      headers: { apikey: supabaseKey, Authorization: 'Bearer ' + supabaseKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...(data || {}) }),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok || out.error) throw new Error(out.error || 'Request failed (' + r.status + ')');
    return out;
  }
  function loadList() {
    api('list').then((o) => setPosts(o.posts || [])).catch((e) => { setPosts([]); setMsg({ ok: false, text: e.message }); });
  }
  React.useEffect(loadList, []);

  function set(k, v) { setPost((p) => ({ ...p, [k]: v })); }
  async function copyPrompt() {
    if (!String(post.title || '').trim()) { setMsg({ ok: false, text: 'Type the blog title first, then copy the prompt.' }); return; }
    const text = buildBlogPrompt(post.title, post.focus_keyword);
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    }
  }
  function applyDraft(text) {
    const d = parseBlogPackage(text);
    if (!d.body_md && !d.title) { setMsg({ ok: false, text: 'That does not look like the blog package (no TITLE or BODY found).' }); return false; }
    const html = markdownToHtml(d.body_md);
    setPost((p) => ({
      ...p,
      title: d.title || p.title,
      slug: d.slug ? slugify(d.slug) : p.slug,
      seo_title: d.seo_title || p.seo_title,
      seo_description: d.seo_description || p.seo_description,
      excerpt: d.excerpt || p.excerpt || d.seo_description || '',
      focus_keyword: d.focus_keyword || p.focus_keyword,
      // Suggested alt text for the main photo; kept if one was already written.
      hero_image_alt: p.hero_image_alt || d.image_alt || '',
      _cats: d.category || p._cats,
      _tags: d.tags || p._tags,
      body_html: html || p.body_html,
    }));
    setSlugTouched(true); setHtmlMode(false); setEditorKey((k) => k + 1); setPasteBox(null);
    setMsg({ ok: true, text: 'Filled in from the draft. Read it over, add a main image, then publish.' });
    return true;
  }
  async function pasteDraft() {
    if (String(currentHtmlSafe()).replace(/<[^>]+>|&nbsp;/g, '').trim() && !window.confirm('This replaces the text already in this post. Continue?')) return;
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) { applyDraft(text); return; }
    } catch (e) { /* the browser blocked reading the clipboard; fall back to a box */ }
    setPasteBox('');
  }

  const stripSel = (h) => String(h || '').replace(/\sclass="nsh-sel"/g, '');
  function currentHtmlSafe() { return stripSel(htmlMode ? post.body_html || '' : bodyRef.current ? bodyRef.current.innerHTML : post.body_html || ''); }
  function currentHtml() {
    if (htmlMode) return post.body_html || '';
    return stripSel(bodyRef.current ? bodyRef.current.innerHTML : post.body_html || '');
  }

  function withLists(p) {
    const cats = Array.isArray(p.categories) && p.categories.length ? p.categories : p.category ? [p.category] : [];
    return { ...p, _cats: cats.join(', '), _tags: (Array.isArray(p.tags) ? p.tags : []).join(', ') };
  }
  function openPost(row) {
    setMsg(null); setHtmlMode(false); setSlugTouched(true);
    if (!row) {
      setPost({ title: '', slug: '', status: 'draft', excerpt: '', body_html: '', hero_image_url: '', hero_image_alt: '', category: '', author_name: 'North Star House', seo_title: '', seo_description: '', scheduled_for: null, _cats: '', _tags: '', featured: false, focus_keyword: '', canonical_url: '', og_image_url: '' });
      setSlugTouched(false); setEditorKey((k) => k + 1);
      return;
    }
    api('get', { id: row.id }).then((o) => { setPost(withLists(o.post)); setEditorKey((k) => k + 1); }).catch((e) => setMsg({ ok: false, text: e.message }));
  }
  // The Admin "Add Blog Post" shortcut leaves a note so this page opens straight on a new, empty post.
  React.useEffect(() => { try { if (sessionStorage.getItem("nsh_blog_new") === "1") { sessionStorage.removeItem("nsh_blog_new"); openPost(null); } } catch (_e) { /* storage unavailable */ } }, []);

  function run(cmd, val) {
    if (htmlMode) return;
    if (bodyRef.current) bodyRef.current.focus();
    document.execCommand(cmd, false, val || null);
  }
  function rememberSelection() {
    const s = window.getSelection();
    if (s && s.rangeCount && bodyRef.current && bodyRef.current.contains(s.anchorNode)) savedRange.current = s.getRangeAt(0).cloneRange();
  }
  function restoreSelection() {
    if (bodyRef.current) bodyRef.current.focus();
    if (savedRange.current) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(savedRange.current); }
  }
  function addLink() {
    if (htmlMode) return;
    rememberSelection();
    const url = window.prompt('Link address (https://…)');
    if (!url) return;
    restoreSelection();
    document.execCommand('createLink', false, /^(https?:|mailto:|\/)/i.test(url) ? url : 'https://' + url);
  }

  function addVideo() {
    rememberSelection();
    const raw = window.prompt('Paste the YouTube embed code or the video link');
    if (!raw) return;
    const id = youtubeId(raw);
    if (!id) { setMsg({ ok: false, text: 'That does not look like a YouTube link or embed code.' }); return; }
    if (htmlMode) { set('body_html', (post.body_html || '') + '\n' + videoHtml(id)); return; }
    restoreSelection();
    document.execCommand('insertHTML', false, videoHtml(id));
  }

  function pickImage(forWhat) {
    picking.current = forWhat;
    if (forWhat === 'body' || forWhat === 'slide') rememberSelection();
    if (forWhat === 'slide') setSlides([]);
    setPicker(true);
  }
  // A slideshow is one row of photos at the same height, edge to edge, with an arrow on each side.
  // The arrows are small inline scripts; where a site drops those, the row still scrolls by swipe or trackpad.
  const arrow = (dir) => `<button type="button" aria-label="${dir < 0 ? 'Previous photos' : 'Next photos'}" onclick="var t=this.parentNode.querySelector('.nsh-track');t.scrollBy({left:${dir < 0 ? '-' : ''}t.clientWidth*0.8,behavior:'smooth'})" style="position:absolute;top:50%;${dir < 0 ? 'left' : 'right'}:10px;transform:translateY(-50%);width:42px;height:42px;border-radius:50%;border:0;background:rgba(255,255,255,0.9);color:#5a4a30;font-size:26px;line-height:40px;padding:0;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,0.25);z-index:2">${dir < 0 ? '&#8249;' : '&#8250;'}</button>`;
  const slideshowHtml = (list) => `<div class="nsh-slideshow" contenteditable="false" style="position:relative;margin:18px 0;border-radius:6px;overflow:hidden;background:#f5f0e8"><div class="nsh-track" style="display:flex;gap:0;align-items:stretch;overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch">`
    + list.map((x) => '<img src="' + x.url + '" alt="' + String(x.alt || '').replace(/"/g, '&quot;') + '" loading="lazy" style="display:block;flex:0 0 auto;height:320px;width:auto;max-width:none;scroll-snap-align:start;margin:0">').join('')
    + '</div>' + arrow(-1) + arrow(1) + '</div><p><br></p>';
  function insertSlideshow() {
    const list = slides;
    setPicker(false); setSlides([]);
    if (!list.length) return;
    if (htmlMode) { set('body_html', (post.body_html || '') + '\n' + slideshowHtml(list)); return; }
    restoreSelection();
    document.execCommand('insertHTML', false, slideshowHtml(list));
  }
  // Clicking a photo in the post selects it; the toolbar then wraps text around it or resizes it.
  function selectImg(e) {
    const t = e.target;
    const prev = bodyRef.current && bodyRef.current.querySelector('img.nsh-sel');
    if (prev && prev !== t) prev.classList.remove('nsh-sel');
    if (t && t.tagName === 'IMG' && !t.closest('.nsh-slideshow')) { t.classList.add('nsh-sel'); setSelImg(t); } else setSelImg(null);
  }
  function updatePlus() {
    const body = bodyRef.current; const wrap = wrapRef.current; const sel = window.getSelection();
    if (!body || !wrap || htmlMode || !sel || !sel.rangeCount || !sel.isCollapsed || !body.contains(sel.anchorNode)) { setPlus(null); return; }
    let n = sel.anchorNode;
    if (n === body) n = body.childNodes[sel.anchorOffset] || body.lastChild;
    while (n && n.parentNode !== body) n = n.parentNode;
    if (!n || n.nodeType !== 1 || n.textContent.trim() !== '' || n.querySelector('img,iframe')) { setPlus(null); return; }
    const r = n.getBoundingClientRect(); const w = wrap.getBoundingClientRect();
    setPlus({ top: r.top - w.top + Math.max(0, (r.height - 26) / 2), left: 6 });
  }
  function openMenuAt(clientX, clientY) {
    const w = wrapRef.current.getBoundingClientRect();
    setMenu({ x: Math.max(0, Math.min(clientX - w.left, w.width - 210)), y: clientY - w.top });
  }
  function wrapImg(mode) {
    const el = selImg;
    if (!el || htmlMode || !bodyRef.current || !bodyRef.current.contains(el)) { setMsg({ ok: false, text: 'Click a photo in the post first, then choose how the text wraps.' }); return; }
    const w = parseInt(el.style.width, 10) || (el.style.float && el.style.float !== 'none' ? 40 : 100);
    if (mode === 'left') { el.style.float = 'left'; el.style.margin = '4px 20px 12px 0'; el.style.width = (w < 100 ? w : 40) + '%'; }
    else if (mode === 'right') { el.style.float = 'right'; el.style.margin = '4px 0 12px 20px'; el.style.width = (w < 100 ? w : 40) + '%'; }
    else if (mode === 'center') { el.style.float = 'none'; el.style.display = 'block'; el.style.margin = '14px auto'; el.style.width = '100%'; }
    else if (mode === 'smaller') el.style.width = Math.max(15, w - 10) + '%';
    else if (mode === 'larger') el.style.width = Math.min(100, w + 10) + '%';
    el.style.maxWidth = '100%'; el.style.height = 'auto';
    setTick((n) => n + 1);
  }
  function onPicked(img) {
    if (picking.current === 'slide') { setSlides((s) => (s.some((x) => x.url === img.url) ? s.filter((x) => x.url !== img.url) : [...s, { url: img.url, alt: img.alt || '' }])); return; }
    setPicker(false);
    const url = img.url;
    const alt = String(img.alt || '').replace(/"/g, '&quot;');
    if (picking.current === 'hero') { set('hero_image_url', url); if (img.alt && !post.hero_image_alt) set('hero_image_alt', img.alt); }
    else if (picking.current === 'og') { set('og_image_url', url); }
    else if (htmlMode) { set('body_html', (post.body_html || '') + '\n<p><img src="' + url + '" alt="' + alt + '"></p>'); }
    else {
      restoreSelection();
      document.execCommand('insertHTML', false, '<p><img src="' + url + '" alt="' + alt + '" style="max-width:100%"></p>');
    }
  }

  function switchMode() {
    if (htmlMode) { setHtmlMode(false); setEditorKey((k) => k + 1); }
    else { set('body_html', bodyRef.current ? bodyRef.current.innerHTML : post.body_html); setHtmlMode(true); }
  }

  async function save(status) {
    const next = { ...post, body_html: currentHtml() };
    next.categories = splitList(next._cats); next.category = next.categories[0] || ''; next.tags = splitList(next._tags);
    delete next._cats; delete next._tags;
    if (status) next.status = status;
    if (next.status === 'scheduled' && !next.scheduled_for) { setMsg({ ok: false, text: 'Pick a date and time to schedule this post.' }); return; }
    if (next.status === 'scheduled' && new Date(next.scheduled_for) <= new Date()) { setMsg({ ok: false, text: 'That time has already passed. Pick a time ahead, or choose Published and set the publish date to backdate it.' }); return; }
    if (next.status === 'published' && next.published_at && new Date(next.published_at) > new Date()) { setMsg({ ok: false, text: 'That publish date is in the future. Choose Scheduled to post it then.' }); return; }
    if (!String(next.title || '').trim()) { setMsg({ ok: false, text: 'Add a title first.' }); return; }
    setBusy(true); setMsg(null);
    try {
      const out = await api('save', { post: next });
      setPost(withLists(out.post));
      const live = out.post.status === 'published';
      setMsg({ ok: true, text: live ? 'Saved and published.' + (out.refreshed ? ' The website is updating now.' : ' It will show on the website shortly.') : out.post.status === 'scheduled' ? 'Saved. It will publish at the scheduled time.' : 'Draft saved.' });
      loadList();
    } catch (err) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  }
  async function remove() {
    if (!post.id || !window.confirm('Delete "' + post.title + '" permanently? This also removes it from the website.')) return;
    setBusy(true);
    try { await api('delete', { id: post.id }); setPost(null); loadList(); }
    catch (err) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  }

  const back = (label, fn) => (
    <button onClick={fn} style={{ background: 'none', border: 'none', cursor: 'pointer', color: GOLD, fontSize: 13, fontWeight: 500, padding: 0, marginBottom: 14 }}>← {label}</button>
  );

  // ---------- editor ----------
  if (post) {
    const st = STATUS_STYLE[post.status] || STATUS_STYLE.draft;
    return (
      <div>
        {back('All posts', () => { setPost(null); setMsg(null); })}
        <style>{'.blog-body{min-height:340px;padding:16px 18px;border:0.5px solid #d8d0c4;border-radius:12px;background:#fff;font-size:16px;line-height:1.7;outline:none}.blog-body img{max-width:100%;height:auto}.blog-body img.nsh-sel{outline:3px solid #b5a185;outline-offset:2px}.blog-body:after{content:"";display:block;clear:both}.blog-body h2{font-family:Cardo,serif;font-size:24px}.blog-body h3{font-family:Cardo,serif;font-size:19px}.blog-body blockquote{border-left:3px solid #b5a185;margin:12px 0;padding:2px 14px;color:#555}.blog-body a{color:#886c44}.blog-body .nsh-video iframe{pointer-events:none}'}</style>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
          <div style={{ fontFamily: "'Cardo', serif", fontSize: 28, fontWeight: 700, color: '#1f1b16', marginRight: 4 }}>{post.id ? 'Edit Journal Post' : 'New Journal Post'}</div>
          <span style={{ background: st.bg, color: st.color, borderRadius: 10, padding: '2px 10px', fontSize: 11, fontWeight: 700 }}>{st.label}</span>
          {post.id && post.status === 'published' && <a href={SITE + '/journal/' + post.slug} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: GOLD }}>View on website ↗</a>}
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {post.id && <button disabled={busy} onClick={remove} style={{ ...btn(false), color: '#b3261e', borderColor: '#e6b8b4' }}>Delete</button>}
            <button disabled={busy} onClick={() => save('draft')} style={btn(false)}><Ico size={15}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></Ico>Save Draft</button>
            {post.status === 'scheduled'
              ? <button disabled={busy} onClick={() => save('scheduled')} style={btn(true)}>Save Schedule</button>
              : <button disabled={busy} onClick={() => save('published')} style={btn(true)}><Ico size={15}><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4 20-7z" /></Ico>{post.status === 'published' ? 'Update Post' : 'Publish'}</button>}
          </span>
        </div>
        {msg && <div style={{ background: msg.ok ? '#e8f5e9' : '#fdecea', color: msg.ok ? '#2e7d32' : '#b3261e', borderRadius: 8, padding: '9px 13px', fontSize: 13, margin: '8px 0' }}>{msg.text}</div>}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 16, alignItems: 'stretch', marginTop: 14 }}>
        <div style={{ ...panel, display: 'flex', flexDirection: 'column' }}>
        <div style={panelHead}><span style={{ color: GOLD, display: 'flex' }}><Ico size={20}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></Ico></span>Post Details</div>
        <label style={labelStyle}>Title</label>
        <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
          <textarea rows={2} value={post.title} onChange={(e) => { set('title', e.target.value); if (!slugTouched) set('slug', slugify(e.target.value)); }} style={{ ...inputStyle, fontSize: 16, lineHeight: 1.35, resize: 'none', fontFamily: "'Cardo', serif", flex: 1 }} placeholder="Post title" />
          <button type="button" onClick={copyPrompt} title="Copy the ChatGPT writing prompt with this title" style={iconBtn}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg></button>
          <button type="button" onClick={pasteDraft} title="Paste ChatGPT's finished blog to fill in this post" style={iconBtn}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg></button>
        </div>
        {pasteBox !== null && (
          <div style={{ marginTop: 8 }}>
            <textarea value={pasteBox} onChange={(e) => setPasteBox(e.target.value)} rows={8} autoFocus placeholder="Paste ChatGPT's answer here (starting at TITLE:)" style={{ ...inputStyle, fontFamily: 'Consolas, monospace', fontSize: 12 }} />
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <button type="button" onClick={() => applyDraft(pasteBox)} style={btn(true)}>Fill in the post</button>
              <button type="button" onClick={() => setPasteBox(null)} style={btn(false)}>Cancel</button>
            </div>
          </div>
        )}

        <label style={labelStyle}>Web address</label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: '#888' }}>
          <span>northstarhouse.org/journal/</span>
          <input value={post.slug} onChange={(e) => { setSlugTouched(true); set('slug', slugify(e.target.value)); }} style={{ ...inputStyle, flex: 1 }} />
        </div>
        {post.id && post.status === 'published' && <div style={{ fontSize: 11, color: '#b3261e', marginTop: 4 }}>Changing the address of a live post breaks links people already have.</div>}

        <label style={labelStyle}>Short Summary</label>
        <textarea value={post.excerpt || ''} onChange={(e) => set('excerpt', e.target.value)} rows={3} placeholder="A brief summary of the post (shows on the journal page and in search results)" style={{ ...inputStyle, resize: 'vertical', flex: 1, minHeight: 110 }} />
        </div>

        <div style={panel}>
          <div style={panelHead}><span style={{ color: GOLD, display: 'flex' }}><Ico size={20}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></Ico></span>Main Image</div>
          <div style={{ border: '1.5px dashed #cdbf9f', borderRadius: 12, padding: '22px 16px', textAlign: 'center', marginTop: 14, background: '#fffdf9' }}>
            {post.hero_image_url
              ? <img src={post.hero_image_url} alt="" style={{ maxWidth: '100%', maxHeight: 180, objectFit: 'cover', borderRadius: 8, border: '0.5px solid #d8d0c4' }} />
              : <div style={{ color: '#8a7e6b', display: 'flex', justifyContent: 'center', marginBottom: 8 }}><Ico size={34}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></Ico></div>}
            <div style={{ fontSize: 13.5, color: '#2a2620', margin: '8px 0 12px' }}>{post.hero_image_url ? 'This is the main image' : 'Choose an image for the post'}</div>
            <button type="button" onClick={() => pickImage('hero')} style={btn(false)}>{uploading ? 'Uploading…' : post.hero_image_url ? 'Replace Image' : 'Choose or Upload Image'}</button>
            {post.hero_image_url && <button type="button" onClick={() => set('hero_image_url', '')} style={{ ...btn(false), marginLeft: 8, color: '#888', borderColor: '#d8d0c4' }}>Remove</button>}
          </div>
          <label style={labelStyle}>Alt Text</label>
          <input value={post.hero_image_alt || ''} onChange={(e) => set('hero_image_alt', e.target.value)} placeholder="Describe the image (for screen readers and search)" style={inputStyle} />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, fontSize: 13.5, cursor: 'pointer' }}><input type="checkbox" checked={!!post.hide_hero_banner} onChange={(e) => set('hide_hero_banner', e.target.checked)} /> Don't show this as a big banner at the top of the post</label>
          <div style={{ fontSize: 11.5, color: '#999', marginTop: 3, marginLeft: 24 }}>It is still used for the post's card in lists and when the post is shared.</div>
        </div>
        </div>

        <div style={{ ...panel, marginTop: 16 }}>
        <div style={panelHead}><span style={{ color: GOLD, display: 'flex' }}><Ico size={20}><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" /></Ico></span>Post Content</div>
        <div style={{ height: 12 }} />
        <Toolbar run={run} onLink={addLink} onImage={() => pickImage('body')} onVideo={addVideo} uploading={uploading} onWrap={wrapImg} onSlides={() => pickImage('slide')} hasImg={!!selImg} />
        {htmlMode ? (
          <textarea value={post.body_html || ''} onChange={(e) => set('body_html', e.target.value)} style={{ ...inputStyle, minHeight: 340, borderRadius: 12, fontFamily: 'Consolas, monospace', fontSize: 13 }} />
        ) : (
          <div ref={wrapRef} style={{ position: 'relative' }}>
          <div key={editorKey} ref={bodyRef} className="blog-body" contentEditable suppressContentEditableWarning
            dangerouslySetInnerHTML={{ __html: post.body_html || '<p><br></p>' }}
            onClick={(e) => { selectImg(e); setTimeout(updatePlus, 0); }} onInput={updatePlus}
            onContextMenu={(e) => { if (e.shiftKey) return; e.preventDefault(); rememberSelection(); openMenuAt(e.clientX, e.clientY); }}
            onKeyUp={() => { rememberSelection(); updatePlus(); clearTimeout(tickT.current); tickT.current = setTimeout(() => setTick((n) => n + 1), 800); }} onMouseUp={() => { rememberSelection(); updatePlus(); }}
            onPaste={(e) => {
              const html = e.clipboardData.getData('text/html');
              const plain = e.clipboardData.getData('text/plain');
              e.preventDefault();
              if (/^\s*(<iframe[\s\S]*youtube|https?:\/\/(www\.)?(youtube\.com|youtu\.be)\/)/i.test(plain) && youtubeId(plain)) { document.execCommand('insertHTML', false, videoHtml(youtubeId(plain))); return; }
              if (html) document.execCommand('insertHTML', false, cleanPasted(html));
              else document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
            }} />
          {plus && !menu && (
            <button type="button" title="Insert a picture, slideshow or video" onMouseDown={(e) => { e.preventDefault(); rememberSelection(); const w = wrapRef.current.getBoundingClientRect(); setMenu({ x: plus.left + 34, y: plus.top + w.top + 28 - w.top }); }}
              style={{ position: 'absolute', top: plus.top, left: plus.left, width: 26, height: 26, borderRadius: '50%', border: '1px solid #b5a185', background: '#fff', color: '#886c44', fontSize: 18, lineHeight: '22px', padding: 0, cursor: 'pointer', zIndex: 15 }}>+</button>
          )}
          {menu && (
            <>
              <div onMouseDown={() => setMenu(null)} onContextMenu={(e) => { e.preventDefault(); setMenu(null); }} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
              <div style={{ position: 'absolute', top: menu.y, left: menu.x, zIndex: 41, minWidth: 200, background: '#fff', border: '0.5px solid #d8d0c4', borderRadius: 8, boxShadow: '0 6px 20px rgba(0,0,0,0.18)', padding: 4 }}>
                {[['🖼  Insert picture', () => pickImage('body')], ['🎞  Insert slideshow', () => pickImage('slide')], ['▶  Insert video', addVideo], ['🔗  Insert link', addLink]].map((it) => (
                  <button key={it[0]} type="button" onMouseDown={(e) => { e.preventDefault(); setMenu(null); it[1](); }}
                    style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', borderRadius: 6, padding: '8px 12px', fontSize: 14, cursor: 'pointer', color: '#333', fontFamily: 'inherit' }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f0e8'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; }}>{it[0]}</button>
                ))}
              </div>
            </>
          )}
          {selImg && bodyRef.current && bodyRef.current.contains(selImg) && wrapRef.current && (() => {
            // The same photo controls, right under the picture that is selected.
            const r = selImg.getBoundingClientRect(); const w = wrapRef.current.getBoundingClientRect();
            const top = r.bottom - w.top + 6; const left = Math.max(0, Math.min(r.left - w.left, w.width - 380));
            const mb = (label, title, fn) => (
              <button type="button" key={title} title={title} onMouseDown={(e) => { e.preventDefault(); fn(); }}
                style={{ background: '#fff', border: '0.5px solid #d8d0c4', borderRadius: 6, padding: '5px 9px', fontSize: 12, cursor: 'pointer', color: '#444', whiteSpace: 'nowrap' }}>{label}</button>
            );
            return (
              <div style={{ position: 'absolute', top, left, zIndex: 20, display: 'flex', gap: 4, flexWrap: 'wrap', maxWidth: 380, background: '#faf7f2', border: '0.5px solid #b5a185', borderRadius: 8, padding: 5, boxShadow: '0 4px 14px rgba(0,0,0,0.15)' }}>
                {mb('◧ Wraps right', 'Photo on the left, text wraps around it', () => wrapImg('left'))}
                {mb('◨ Wraps left', 'Photo on the right, text wraps around it', () => wrapImg('right'))}
                {mb('▬ Full width', 'Photo on its own line', () => wrapImg('center'))}
                {mb('Smaller', 'Make the photo smaller', () => wrapImg('smaller'))}
                {mb('Larger', 'Make the photo larger', () => wrapImg('larger'))}
                {mb('✕ Remove', 'Delete this photo from the post', () => { const el = selImg; setSelImg(null); const par = el.parentNode; el.remove(); if (par && par !== bodyRef.current && !par.textContent.trim() && !par.querySelector('img')) par.remove(); setTick((n) => n + 1); })}
              </div>
            );
          })()}
          </div>
        )}
        <div style={{ textAlign: 'right', marginTop: 6 }}>
          <button type="button" onClick={switchMode} style={{ background: 'none', border: 'none', color: '#888', fontSize: 12, cursor: 'pointer', textDecoration: 'underline' }}>{htmlMode ? 'Back to the editor' : 'Edit as HTML'}</button>
        </div>
        </div>
        {picker && <MediaPicker supabaseUrl={supabaseUrl} supabaseKey={supabaseKey} onPick={onPicked} onClose={() => setPicker(false)}
          title={picking.current === 'slide' ? 'Choose photos for the slideshow (click each one)' : undefined}
          footer={picking.current === 'slide' ? (
            <div style={{ position: 'sticky', bottom: -18, background: '#fdfcfb', borderTop: '0.5px solid #e0d8cc', marginTop: 14, padding: '10px 0 0', display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 4, flex: 1, minWidth: 0, overflowX: 'auto' }}>
                {slides.map((s) => <img key={s.url} src={s.url.replace(/\/public$/, '/w=120,h=80,fit=cover,q=70')} alt="" title="Click the photo in the grid again to remove it" style={{ width: 48, height: 36, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />)}
                {!slides.length && <span style={{ fontSize: 12, color: '#999' }}>No photos chosen yet.</span>}
              </div>
              <span style={{ fontSize: 12, color: '#666' }}>{slides.length} chosen</span>
              <button type="button" onClick={insertSlideshow} disabled={!slides.length} style={{ ...btn(true), opacity: slides.length ? 1 : 0.5 }}>Add slideshow</button>
            </div>) : null} />}

        <div style={{ ...cardBox, marginTop: 18 }}>
          <div style={cardHead}>Organize</div>
          <label style={labelStyle}>Categories <Counter n={splitList(post._cats).length} max={6} /></label>
          <input value={post._cats || ''} onChange={(e) => set('_cats', e.target.value)} style={inputStyle} placeholder="Add categories, comma-separated" />
          <div style={chipRow}>{splitList(post._cats).map((c, i) => <span key={i} style={chip}>{c}</span>)}</div>
          <label style={labelStyle}>Tags <Counter n={splitList(post._tags).length} max={30} /></label>
          <input value={post._tags || ''} onChange={(e) => set('_tags', e.target.value)} style={inputStyle} placeholder="Add tags, comma-separated" />
          <div style={chipRow}>{splitList(post._tags).map((c, i) => <span key={i} style={chip}>{c}</span>)}</div>
          <label style={labelStyle}>Author</label>
          <input value={post.author_name || ''} onChange={(e) => set('author_name', e.target.value)} style={inputStyle} />
          <div style={{ fontSize: 11, color: '#999', marginTop: 3 }}>Byline shown on the post.</div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, fontSize: 14, cursor: 'pointer' }}><input type="checkbox" checked={!!post.featured} onChange={(e) => set('featured', e.target.checked)} /> Featured post</label>
        </div>

        <label style={labelStyle}>Publishing</label>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <select value={post.status} onChange={(e) => set('status', e.target.value)} style={{ ...inputStyle, width: 'auto' }}>
            <option value="draft">Draft (not on the website)</option>
            <option value="published">Published</option>
            <option value="scheduled">Scheduled</option>
          </select>
          {post.status === 'scheduled' && (
            <input type="datetime-local" value={toLocalInput(post.scheduled_for)} onChange={(e) => set('scheduled_for', e.target.value ? new Date(e.target.value).toISOString() : null)} style={{ ...inputStyle, width: 'auto' }} />
          )}
          {post.status === 'published' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#6b6355' }}>Publish date (backdate it)
              <input type="datetime-local" value={toLocalInput(post.published_at)} onChange={(e) => set('published_at', e.target.value ? new Date(e.target.value).toISOString() : null)} style={{ ...inputStyle, width: 'auto' }} />
            </label>
          )}
        </div>

        {(() => {
          const r = seoChecks(post, currentHtmlSafe());
          const title = post.seo_title || post.title || '';
          const desc = post.seo_description || post.excerpt || '';
          const url = 'www.northstarhouse.org/journal/' + (post.slug || '');
          const og = post.og_image_url || post.hero_image_url;
          return (
            <div style={{ ...cardBox, marginTop: 16 }}>
              <div style={{ ...cardHead, display: 'flex', justifyContent: 'space-between' }}><span>SEO &amp; social</span><span style={{ color: r.score >= 80 ? '#2e7d32' : r.score >= 50 ? '#b45309' : '#b3261e' }}>SEO score {r.score}%</span></div>
              <label style={labelStyle}>Focus keyword</label>
              <input value={post.focus_keyword || ''} onChange={(e) => set('focus_keyword', e.target.value)} style={inputStyle} placeholder="historic preservation" />
              <div style={{ fontSize: 11, color: '#999', marginTop: 3 }}>The phrase this post should rank for. Optional, powers the checks below.</div>
              <label style={labelStyle}>SEO title <Counter n={(post.seo_title || '').length} max={70} /></label>
              <input value={post.seo_title || ''} onChange={(e) => set('seo_title', e.target.value)} style={inputStyle} placeholder="Leave blank to use the post title" />
              <label style={labelStyle}>Meta description <Counter n={(post.seo_description || '').length} max={160} /></label>
              <textarea value={post.seo_description || ''} onChange={(e) => set('seo_description', e.target.value)} rows={3} style={{ ...inputStyle, resize: 'vertical' }} placeholder="Leave blank to use the summary" />
              <label style={labelStyle}>URL slug <Counter n={(post.slug || '').length} max={120} /></label>
              <div style={{ fontSize: 12, color: '#888', wordBreak: 'break-all' }}>{url}</div>
              <label style={labelStyle}>Canonical URL</label>
              <input value={post.canonical_url || ''} onChange={(e) => set('canonical_url', e.target.value)} style={inputStyle} placeholder="https://…" />
              <div style={{ fontSize: 11, color: '#999', marginTop: 3 }}>Only set this if the same content lives at another URL.</div>
              <label style={labelStyle}>Social image (Open Graph)</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {post.og_image_url && <img src={post.og_image_url} alt="" style={{ width: 90, height: 50, objectFit: 'cover', borderRadius: 6 }} />}
                <button type="button" onClick={() => pickImage('og')} style={btn(false)}>Choose image</button>
                <button type="button" onClick={() => set('og_image_url', post.hero_image_url || '')} style={btn(false)}>Use hero image</button>
                {post.og_image_url && <button type="button" onClick={() => set('og_image_url', '')} style={{ ...btn(false), color: '#888', borderColor: '#d8d0c4' }}>Remove</button>}
              </div>
              <label style={labelStyle}>Google result</label>
              <div style={{ background: '#fff', border: '0.5px solid #e0d8cc', borderRadius: 8, padding: '10px 14px' }}>
                <div style={{ fontSize: 12, color: '#4d5156' }}>{url.replace(/\//g, ' › ')}</div>
                <div style={{ fontSize: 19, color: '#1a0dab', lineHeight: 1.3 }}>{title.slice(0, 70)}</div>
                <div style={{ fontSize: 13, color: '#4d5156' }}>{desc.slice(0, 160)}</div>
              </div>
              <label style={labelStyle}>Social card</label>
              <div style={{ border: '0.5px solid #e0d8cc', borderRadius: 8, overflow: 'hidden', maxWidth: 420, background: '#fff' }}>
                {og ? <img src={og} alt="" style={{ width: '100%', height: 190, objectFit: 'cover', display: 'block' }} /> : <div style={{ height: 120, background: '#f5f0e8' }} />}
                <div style={{ padding: '8px 12px' }}>
                  <div style={{ fontSize: 11, color: '#888' }}>www.northstarhouse.org</div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{title.slice(0, 70)}</div>
                  <div style={{ fontSize: 12, color: '#666' }}>{desc.length > 110 ? desc.slice(0, 110) + '…' : desc}</div>
                </div>
              </div>
              <div style={{ marginTop: 14 }}>
                {r.checks.map((k, i) => <div key={i} style={{ fontSize: 13, padding: '2px 0', color: k.ok ? '#2e7d32' : '#b45309' }}>{k.ok ? '✓' : '○'} {k.text}</div>)}
                <div style={{ fontSize: 11, color: '#999', marginTop: 6 }}>Checks update as you save or change fields.</div>
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  // ---------- list ----------
  const q = query.trim().toLowerCase();
  const catsOf = (p) => (Array.isArray(p.categories) && p.categories.length ? p.categories : p.category ? [p.category] : []).filter(Boolean);
  const allCats = [...new Set((posts || []).flatMap(catsOf))].sort();
  const dateOf = (p) => (p.status === 'scheduled' ? p.scheduled_for : p.published_at || p.updated_at) || '';
  const shown = (posts || [])
    .filter((p) => (filter === 'all' || p.status === filter) && (catFilter === 'all' || catsOf(p).includes(catFilter)) && (!q || ((p.title || '') + ' ' + (p.excerpt || '')).toLowerCase().includes(q)))
    .sort((a, b) => sort === 'title' ? String(a.title || '').localeCompare(String(b.title || '')) : sort === 'oldest' ? String(dateOf(a)).localeCompare(String(dateOf(b))) : String(dateOf(b)).localeCompare(String(dateOf(a))));
  const when = (p) => { const d = dateOf(p); return d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; };
  const count = (st) => (posts || []).filter((p) => p.status === st).length;
  const tiles = [
    ['Total Posts', (posts || []).length, <Ico size={26}><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" /></Ico>],
    ['Published', count('published'), <Ico size={26}><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></Ico>],
    ['Scheduled', count('scheduled'), <Ico size={26}><circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15 14" /></Ico>],
    ['Drafts', count('draft'), <Ico size={26}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></Ico>],
  ];
  const sel = { ...inputStyle, border: '1px solid #e8e1d4', borderRadius: 12, padding: '11px 14px', width: 'auto', appearance: 'auto' };
  const thumb = (p, w, h) => p.hero_image_url ? <img src={p.hero_image_url} alt="" style={{ width: w, height: h, objectFit: 'cover', borderRadius: 8, flexShrink: 0, display: 'block' }} /> : <div style={{ width: w, height: h, borderRadius: 8, background: '#f5f0e8', flexShrink: 0 }} />;
  const pill = (p) => { const st = STATUS_STYLE[p.status] || STATUS_STYLE.draft; return <span style={{ background: st.bg, color: st.color, borderRadius: 14, padding: '4px 14px', fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 5 }}>{p.status === 'published' && <Ico size={13}><polyline points="20 6 9 17 4 12" /></Ico>}{st.label}</span>; };
  const meta = (p) => <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12.5, color: '#6b5d4a', marginTop: 4 }}>
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Ico size={14}><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="3" y1="10" x2="21" y2="10" /></Ico>{when(p)}</span>
    {catsOf(p)[0] && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Ico size={14}><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></Ico><span style={{ background: '#f1ebe0', color: '#5a4a30', borderRadius: 10, padding: '1px 9px', fontSize: 12 }}>{catsOf(p)[0]}</span></span>}
  </div>;
  const actions = (p) => <div style={{ display: 'flex', alignItems: 'center', gap: 4, position: 'relative', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
    <button type="button" title="Edit post" aria-label={'Edit ' + (p.title || 'post')} onClick={() => openPost(p)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#555', padding: 8, display: 'flex' }}><Ico size={18}><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" /></Ico></button>
    <button type="button" title="More" aria-label="More options" onClick={() => setRowMenu(rowMenu === p.id ? null : p.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#555', padding: 8, display: 'flex' }}><Ico size={18}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></Ico></button>
    {rowMenu === p.id && <>
      <div onClick={() => setRowMenu(null)} style={{ position: 'fixed', inset: 0, zIndex: 30 }} />
      <div style={{ position: 'absolute', top: 38, right: 0, zIndex: 31, minWidth: 170, background: '#fff', border: '0.5px solid #d8d0c4', borderRadius: 10, boxShadow: '0 6px 20px rgba(0,0,0,0.15)', padding: 4 }}>
        <button type="button" onClick={() => { setRowMenu(null); openPost(p); }} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', borderRadius: 6, padding: '8px 12px', fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' }}>Edit post</button>
        {p.status === 'published' && p.slug && <a href={SITE + '/journal/' + p.slug} target="_blank" rel="noreferrer" onClick={() => setRowMenu(null)} style={{ display: 'block', borderRadius: 6, padding: '8px 12px', fontSize: 13.5, color: '#222', textDecoration: 'none' }}>View on website ↗</a>}
      </div>
    </>}
  </div>;
  return (
    <div>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'stretch', marginBottom: 24 }}>
        {tiles.map(([label, n, icon]) => (
          <div key={label} style={{ flex: '1 1 150px', display: 'flex', alignItems: 'center', gap: 14, background: '#fff', border: '1px solid #e8e1d4', borderRadius: 16, padding: '16px 18px', boxShadow: '0 1px 3px rgba(60,45,20,0.05)' }}>
            <span style={{ width: 46, height: 46, borderRadius: 13, background: '#f1e9dc', color: '#8a6d3b', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{icon}</span>
            <div><div style={{ fontFamily: "'Cardo', serif", fontSize: 28, fontWeight: 700, color: '#1f1b16', lineHeight: 1 }}>{posts === null ? '–' : n}</div><div style={{ fontSize: 13.5, color: '#555', marginTop: 3 }}>{label}</div></div>
          </div>
        ))}
      </div>

      <div style={{ background: '#fff', border: '1px solid #e8e1d4', borderRadius: 18, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '20px 24px', background: '#f5ebdc' }}>
          <span style={{ color: '#a8803f', display: 'flex' }}><Ico size={26}><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" /></Ico></span>
          <div style={{ fontSize: 22, fontWeight: 600, color: '#2a2620', flex: 1, minWidth: 120 }}>All posts</div>
          <div style={{ fontSize: 14, color: '#6b6152' }}>{posts === null ? '' : shown.length + (shown.length === 1 ? ' post' : ' posts')}</div>
        <div style={{ display: 'flex', background: '#fff', border: '1px solid #e8e1d4', borderRadius: 12, padding: 3 }}>
          {[['list', 'List view', <Ico size={18}><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></Ico>], ['grid', 'Grid view', <Ico size={18}><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></Ico>]].map(([k, label, icon]) => (
            <button key={k} type="button" title={label} aria-label={label} aria-pressed={view === k} onClick={() => setView(k)} style={{ border: 'none', cursor: 'pointer', borderRadius: 9, padding: '8px 14px', display: 'flex', background: view === k ? GOLD : 'transparent', color: view === k ? '#fff' : '#555' }}>{icon}</button>
          ))}
        </div>
        <button onClick={() => openPost(null)} style={{ background: 'linear-gradient(180deg, #9a7b4e 0%, #7d6039 100%)', color: '#fff', border: 'none', borderRadius: 10, padding: '10px 18px', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', boxShadow: '0 2px 6px rgba(125,96,57,0.25)', display: 'inline-flex', alignItems: 'center', gap: 7 }}><Ico size={16}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></Ico>New Post</button>
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', padding: '16px 22px', borderBottom: '1px solid #efe8da' }}>
          <div style={{ position: 'relative', flex: '2 1 260px' }}>
            <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#777', display: 'flex', pointerEvents: 'none' }}><Ico size={18}><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></Ico></span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search posts by title or keyword..." style={{ ...inputStyle, border: '1px solid #e8e1d4', borderRadius: 12, padding: '11px 14px 11px 42px' }} />
          </div>
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label="Category" style={{ ...sel, flex: '1 1 150px' }}><option value="all">All Categories</option>{allCats.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Status" style={{ ...sel, flex: '1 1 150px' }}><option value="all">All Statuses</option><option value="published">Published</option><option value="scheduled">Scheduled</option><option value="draft">Drafts</option></select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort posts" style={{ ...sel, flex: '1 1 150px' }}><option value="newest">Newest First</option><option value="oldest">Oldest First</option><option value="title">Title A–Z</option></select>
        </div>
        {msg && <div style={{ background: '#fdecea', color: '#b3261e', padding: '9px 22px', fontSize: 13 }}>{msg.text}</div>}
        {posts === null && <div style={{ color: '#999', fontSize: 13, padding: '18px 22px' }}>Loading posts…</div>}
        {posts && !shown.length && <div style={{ color: '#999', fontSize: 13, padding: '18px 22px' }}>No posts match.</div>}
        {view === 'list' ? (
          <div>
            {shown.map((p, i) => (
              <div key={p.id} onClick={() => openPost(p)} style={{ display: 'flex', gap: 16, alignItems: 'center', padding: '14px 22px', cursor: 'pointer', borderTop: i ? '1px solid #efe8da' : 'none' }}>
                {thumb(p, 124, 58)}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: "'Cardo', serif", fontWeight: 700, fontSize: 18, color: '#1f1b16', lineHeight: 1.25 }}>{p.title || '(untitled)'}</div>
                  {meta(p)}
                </div>
                {pill(p)}
                {actions(p)}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16, padding: '18px 22px 22px' }}>
            {shown.map((p) => (
              <div key={p.id} onClick={() => openPost(p)} style={{ background: '#fff', border: '1px solid #e8e1d4', borderRadius: 14, padding: 12, cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {p.hero_image_url ? <img src={p.hero_image_url} alt="" style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 8, display: 'block' }} /> : <div style={{ height: 130, borderRadius: 8, background: '#f5f0e8' }} />}
                <div style={{ fontFamily: "'Cardo', serif", fontWeight: 700, fontSize: 17, color: '#1f1b16', lineHeight: 1.25 }}>{p.title || '(untitled)'}</div>
                {meta(p)}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto' }}>{pill(p)}{actions(p)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
