// Enter a Form (Admin): type in a paper or phone submission of any website form, so it lands in the same place as an online one
// (nsh_form_responses; the form's usual follow-ups, such as the gift inquiry record, run just as they do for a web submission).
// Works for every form in nsh_forms. The copy icon puts instructions for an AI on the clipboard (the form's questions and the
// exact answers allowed); the paste icon reads the AI's reply and fills the fields in one go.
const SB_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', SB_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const HDR = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };
// Only the forms that arrive on paper / in person are offered here.
const IN_PERSON = ['Volunteer Intake Form', 'Gift Acceptance Form', 'Commemorative Brick Order'];
const gold = '#886c44';
const CHOICE = { single_choice: 1, multiple_choice: 1, yes_no: 1, rating: 1 };

// The questions that take an answer, with group parts flattened and section titles remembered.
function inputs(form) {
  const out = [];
  (form && Array.isArray(form.fields) ? form.fields : []).forEach(q => {
    if (!q) return;
    if (q.type === 'group') (q.parts || []).forEach(p => { if (p && p.id && p.label) out.push({ ...p, section: q.section, groupLabel: q.label }); });
    else if (q.id && q.label && q.type) out.push(q);
  });
  return out;
}
const optionsOf = q => q.type === 'yes_no' ? ['Yes', 'No'] : q.type === 'rating' ? ['1', '2', '3', '4', '5'] : (Array.isArray(q.options) ? q.options : []);
const normDate = v => {
  const t = String(v || '').trim(); if (!t) return '';
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); if (m) return (m[3].length === 2 ? (Number(m[3]) > new Date().getFullYear() % 100 + 1 ? '19' : '20') + m[3] : m[3]) + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
  const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('en-CA');
};
const matchOpt = (v, opts) => { const t = String(v == null ? '' : v).trim().toLowerCase(); return opts.find(o => String(o).toLowerCase() === t) || opts.find(o => t && (String(o).toLowerCase().indexOf(t) === 0 || t.indexOf(String(o).toLowerCase()) === 0)) || ''; };

function buildPrompt(form) {
  const qs = inputs(form);
  const hint = q => {
    if (q.type === 'date') return '   // date, format YYYY-MM-DD';
    if (q.type === 'checkboxes') return '   // an array containing any of: ' + optionsOf(q).map(o => '"' + o + '"').join(', ');
    if (CHOICE[q.type]) return '   // exactly one of: ' + optionsOf(q).map(o => '"' + o + '"').join(', ');
    return '   // ' + q.label;
  };
  return 'I am attaching a photo of a filled-in North Star House form: "' + form.title + '" (handwritten or typed). Read it and reply with ONLY a JSON object, no other text, using exactly these keys. Use an empty string (or an empty array) for anything left blank or unchecked.\n\n{\n'
    + qs.map((q, i) => '  "' + q.id + '": ' + (q.type === 'checkboxes' ? '[]' : '""') + (i < qs.length - 1 ? ',' : '') + hint(q) + (q.section ? ' [' + q.section + ']' : '')).join('\n')
    + '\n}\n\nCopy handwriting exactly as written; do not correct spelling or add anything that is not on the form.';
}
function parseAnswer(form, text) {
  const qs = inputs(form);
  let obj = null;
  const t = String(text || '').replace(/```(?:json)?/gi, '').trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a !== -1 && b > a) { try { obj = JSON.parse(t.slice(a, b + 1)); } catch (e) { obj = null; } }
  if (!obj) { // "Label: value" lines, matched by the question text
    obj = {};
    const plain = s => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
    t.split(/\r?\n/).forEach(line => {
      const m = line.match(/^\s*[-*]?\s*\**([^:]{2,120}?)\**\s*:\s*(.*)$/); if (!m) return;
      const lab = plain(m[1]);
      const q = qs.find(x => plain(x.label) === lab) || qs.find(x => lab.length > 3 && (plain(x.label).indexOf(lab) === 0 || lab.indexOf(plain(x.label)) === 0));
      if (q) obj[q.id] = q.type === 'checkboxes' ? m[2].split(/[,;]/).map(x => x.trim()).filter(Boolean) : m[2].trim();
    });
  }
  const out = {};
  qs.forEach(q => {
    let v = obj[q.id]; if (v == null) return;
    if (q.type === 'checkboxes') {
      const arr = (Array.isArray(v) ? v : String(v).split(/[,;]/)).map(x => matchOpt(x, optionsOf(q)) || String(x).trim()).filter(Boolean);
      if (arr.length) out[q.id] = arr;
    } else if (CHOICE[q.type]) { const o = matchOpt(v, optionsOf(q)); if (o) out[q.id] = o; }
    else if (q.type === 'date') { const d = normDate(v); if (d) out[q.id] = d; }
    else if (String(v).trim()) out[q.id] = String(v).trim();
  });
  return out;
}

// Forms about a person who may already be a volunteer. Before saving, the name / email / phone is checked against the volunteer
// list; a match offers to merge (fill in what the volunteer record is missing) instead of creating a second person.
const VOL_FORMS = [
  { test: t => /volunteer intake/i.test(t), createVolunteer: true, name: 'vi_name', email: 'vi_email', phone: 'vi_phone', address: 'vi_address', dob: 'vi_dob', ecName: 'vi_ec_name', ecRel: 'vi_ec_rel', ecPhone: 'vi_ec_phone', allergy: 'vi_allergy', access: 'vi_access', med: 'vi_med' },
  { test: t => /^volunteer sign up$/i.test(t), first: 'v_first', last: 'v_last', email: 'v_email', phone: 'v_phone' },
];
const lettersOnly = x => String(x || '').toLowerCase().replace(/[^a-z]/g, '');
const digits = x => String(x || '').replace(/\D/g, '').slice(-10);
const blank = x => x == null || String(x).trim() === '' || /^(no|none|n\/a|na|nope|nothing|n)\.?$/i.test(String(x).trim());
function splitName(full) { const t = String(full || '').trim().split(/\s+/).filter(Boolean); return t.length < 2 ? { first: t[0] || '', last: '' } : { first: t.slice(0, -1).join(' '), last: t[t.length - 1] }; }
function personOf(cfg, a) {
  const nm = cfg.name ? splitName(a[cfg.name]) : { first: String(a[cfg.first] || '').trim(), last: String(a[cfg.last] || '').trim() };
  return { first: nm.first, last: nm.last, email: String(a[cfg.email] || '').trim().toLowerCase(), phone: digits(a[cfg.phone]) };
}
// What the form would add to a volunteer record: only fields the record has blank.
function additions(cfg, a, v) {
  const out = [];
  const add = (col, val) => { if (!blank(val) && blank(v[col])) out.push([col, String(val).trim()]); };
  add('Email', a[cfg.email]); add('Phone Number', a[cfg.phone]); add('Address', a[cfg.address]); add('Birthday', a[cfg.dob]);
  if (cfg.ecName && !blank(a[cfg.ecName])) add('Emergency Contact', [a[cfg.ecName], a[cfg.ecRel] ? '(' + a[cfg.ecRel] + ')' : '', a[cfg.ecPhone] ? '- ' + a[cfg.ecPhone] : ''].filter(Boolean).join(' '));
  if (cfg.allergy) add('Allergies', a[cfg.allergy]);
  const sc = [cfg.access && !blank(a[cfg.access]) ? a[cfg.access] : '', cfg.med && !blank(a[cfg.med]) ? 'Medical: ' + a[cfg.med] : ''].filter(Boolean).join('; ');
  if (sc) add('Special Considerations', sc);
  return out;
}
function findMatches(p, vols) {
  const out = [];
  vols.forEach(v => {
    const why = [];
    const vf = lettersOnly(v['First Name']), vl = lettersOnly(v['Last Name']), pf = lettersOnly(p.first), pl = lettersOnly(p.last);
    if (p.email && String(v['Email'] || '').trim().toLowerCase() === p.email) why.push('same email');
    if (p.phone.length === 10 && digits(v['Phone Number']) === p.phone) why.push('same phone');
    if (pf && pl && vf === pf && vl === pl) why.push('same name');
    else if (pl && vl === pl && pf && vf && (vf.indexOf(pf) === 0 || pf.indexOf(vf) === 0)) why.push('similar name');
    if (why.length) out.push({ v, why });
  });
  return out;
}

export function FormInputView({ navigate }) {
  const [forms, setForms] = React.useState(null);
  const [formId, setFormId] = React.useState('');
  const [ans, setAns] = React.useState({});
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState(null);
  const [aiMsg, setAiMsg] = React.useState(null);
  const [dupe, setDupe] = React.useState(null); // { answers, cfg, cands } while a possible duplicate volunteer is being decided

  React.useEffect(() => {
    fetch(SB_URL + '/rest/v1/nsh_forms?select=id,title,category,fields&order=title.asc', { headers: HDR })
      .then(r => r.json()).then(d => setForms(Array.isArray(d) ? d.filter(f => IN_PERSON.indexOf(f.title) !== -1) : [])).catch(() => setForms([]));
  }, []);
  const form = (forms || []).find(f => f.id === formId) || null;
  const qs = inputs(form);
  const set = (id, v) => { setAns(p => ({ ...p, [id]: v })); setMsg(null); };

  function copyPrompt() {
    if (!form) return;
    const t = buildPrompt(form);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => setAiMsg({ text: 'Instructions copied.' })).catch(() => setAiMsg({ bad: true, text: 'Could not copy.' }));
    else setAiMsg({ bad: true, text: 'Copying is not available in this browser.' });
  }
  function fill(text) {
    const got = parseAnswer(form, text);
    const n = Object.keys(got).length;
    if (!n) { setAiMsg({ bad: true, text: 'Nothing from the form was found in what was pasted.' }); return; }
    setAns(p => ({ ...p, ...got })); setMsg(null);
    setAiMsg({ text: 'Filled ' + n + ' field' + (n === 1 ? '' : 's') + '. Check them, then save.' });
  }
  function pasteAnswer() {
    if (!form) return;
    const ask = () => { const t = window.prompt("Paste the AI's answer here:"); if (t) fill(t); };
    if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(fill).catch(ask); else ask();
  }
  function save() {
    if (!form) return;
    const answers = {};
    qs.forEach(q => { const v = ans[q.id]; if (v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)) answers[q.id] = v; });
    // answers of a group question are kept per part id, the way the website stores them
    form.fields.forEach(q => { if (q && q.type === 'group') { const g = {}; (q.parts || []).forEach(p => { if (answers[p.id] !== undefined) { g[p.id] = answers[p.id]; delete answers[p.id]; } }); if (Object.keys(g).length) answers[q.id] = g; } });
    if (!Object.keys(answers).length) { setMsg({ bad: true, text: 'Fill in at least one answer first.' }); return; }
    const missing = qs.filter(q => q.required && (ans[q.id] === undefined || ans[q.id] === '' || (Array.isArray(ans[q.id]) && !ans[q.id].length))).map(q => q.label);
    if (missing.length && !window.confirm('These required answers are blank:\n\n' + missing.slice(0, 8).join('\n') + (missing.length > 8 ? '\n…and ' + (missing.length - 8) + ' more' : '') + '\n\nSave anyway?')) return;
    const cfg = VOL_FORMS.find(c => c.test(form.title));
    if (!cfg) { doSave(answers, null); return; }
    const flat = { ...answers }; // group answers are not used by these forms, so the flat answers are enough
    const person = personOf(cfg, flat);
    if (!person.first && !person.email && !person.phone) { doSave(answers, null); return; }
    setBusy(true); setMsg(null);
    fetch(SB_URL + '/rest/v1/' + encodeURIComponent('2026 Volunteers') + '?select=*&limit=2000', { headers: HDR })
      .then(r => r.json()).then(vols => {
        setBusy(false);
        const cands = findMatches(person, Array.isArray(vols) ? vols : []);
        if (!cands.length) { doSave(answers, null); return; }
        setDupe({ answers, cfg, cands, flat });
      }).catch(() => { setBusy(false); doSave(answers, null); });
  }
  // Re-creates the filled-in form as a Google Doc in the Drive "Volunteer Intake Forms" folder.
  function fileToDrive(answers) {
    const esc = x => String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let sec = '';
    const rows = inputs(form).map(q => {
      const a = answers[q.id], v = Array.isArray(a) ? a.join(', ') : (a == null ? '' : String(a));
      if (/^data:image/.test(v)) return '';
      const head = q.section && q.section !== sec ? (sec = q.section, '<h2>' + esc(q.section) + '</h2>') : '';
      return head + '<p><b>' + esc(q.label) + '</b><br>' + (v ? esc(v).split('\n').join('<br>') : '<i>(blank)</i>') + '</p>';
    }).join('');
    const nm = String(answers.vi_name || 'Unnamed').replace(/[\/:*?"<>|]/g, '').trim();
    // Laid out like the paper Volunteer Intake Form: page 1 the three tables, page 2 the waiver with the signature.
    const val = id => { const a = answers[id]; const v = Array.isArray(a) ? a.join(', ') : (a == null ? '' : String(a)); return v ? esc(v).split('\n').join('<br>') : '&nbsp;'; };
    const dobTxt = (() => { const d = String(answers.vi_dob || ''); const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[2] + '/' + m[3] + '/' + m[1] : d; })();
    const B = 'border:1px solid #000;padding:6px 8px;vertical-align:top;';
    const tbl = rows => '<table style="width:100%;border-collapse:collapse;margin-bottom:14px;">' + rows.map(r => '<tr><td style="' + B + 'width:36%;color:#555;font-size:12pt;">' + r[0] + '</td><td style="' + B + 'font-size:12pt;' + (r[2] ? 'height:' + r[2] + 'px;' : '') + '">' + r[1] + '</td></tr>').join('') + '</table>';
    const h3 = t => '<p style="text-align:center;font-size:13pt;font-weight:bold;margin:16px 0 6px;">' + t + '</p>';
    const intake = '<html><body style="font-family:Georgia,serif;">'
      + '<h1 style="text-align:center;color:#7a5c00;font-size:30pt;margin:10px 0 18px;">Volunteer Intake Form</h1>'
      + h3('Personal Information')
      + tbl([['Full Name:', val('vi_name')], ['Phone Number:', val('vi_phone')], ['Email:', val('vi_email')], ['Address:', val('vi_address')], ['Date of Birth:', dobTxt ? esc(dobTxt) : '&nbsp;']])
      + h3('Emergency Contact Information')
      + tbl([['Primary Contact Name:', val('vi_ec_name')], ['Relationship:', val('vi_ec_rel')], ['Phone Number:', val('vi_ec_phone')]])
      + '<p style="text-align:center;font-size:13pt;margin:16px 0 6px;"><b>Medical Information</b> (Optional but Recommended)</p>'
      + tbl([['Do you have any medical conditions we should be aware of? (e.g., asthma, diabetes, epilepsy)', val('vi_med'), 90], ['Are you allergic to any medications or substances?', val('vi_allergy'), 70], ['Do you require any special accommodations?', val('vi_access'), 70]])
      + '<p style="text-align:center;font-size:10pt;"><b><i>For Office Use Only:</i></b> <i>Received by:</i> ____________________ <i>Processed Date:</i> ______________</p>'
      + '<br style="page-break-before:always">'
      + '<p style="text-align:center;"><img src="https://northstarhouse.github.io/venue/assets/logo.png" width="260"></p>'
      + '<p style="text-align:center;font-size:10pt;color:#555;">P.O Box 1538, Grass Valley, CA 95945<br>www.NorthStarHouse.org &#10022; 530-477-7126</p>'
      + '<p style="font-size:12pt;">Thank you for your generosity and willingness to volunteer at North Star Historic Conservancy! Your efforts help preserve history and create a welcoming space for the community. While we take every precaution to ensure a safe environment, we recognize that some volunteer activities may involve physical tasks, the use of tools or equipment, and outdoor conditions.</p>'
      + '<p style="font-size:12pt;"><b>Waiver and Release of Liability:</b> By signing below, I acknowledge that I am voluntarily participating in these activities and accept responsibility for any risks, injuries, or damages that may arise. I understand that North Star Historic Conservancy, its directors, employees, and affiliates cannot be held liable for any accidents, injuries, illnesses, losses, or damages that may occur while volunteering. I release and discharge North Star Historic Conservancy from any and all claims, liabilities, or demands related to my volunteer work.</p>'
      + '<p style="font-size:12pt;"><b>Medical Treatment Authorization:</b> In the unlikely event of an emergency, I authorize North Star Historic Conservancy representatives to provide or seek necessary medical care on my behalf if I am unable to do so myself. I understand that I am responsible for any associated medical costs.</p>'
      + '<p style="font-size:12pt;"><b>Photo and Media Release:</b> I grant North Star Historic Conservancy permission to use photos or videos that include my image for promotional, educational, and historical documentation purposes.</p>'
      + '<p style="font-size:12pt;"><b>Acknowledgment and Signature:</b> I have read and understand this waiver and release of liability and agree to its terms. I sign this document willingly and acknowledge its legal significance.</p>'
      + '<p style="font-size:12pt;margin-top:36px;">Signature: <u>&nbsp;' + val('vi_sign') + '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u> &nbsp;Date: <u>&nbsp;' + val('vi_sign_date') + '&nbsp;&nbsp;&nbsp;</u></p>'
      + '<p style="font-size:12pt;">Printed Name: <u>&nbsp;' + val('vi_print_name') + '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u></p>'
      + '</body></html>';
    const html = answers.vi_name !== undefined ? intake : '<html><body><h1>' + esc(form.title) + '</h1><p>Entered ' + esc(new Date().toLocaleDateString('en-US')) + '</p>' + rows + '</body></html>';
    return fetch(SB_URL + '/functions/v1/upload-mail', { method: 'POST', headers: HDR, body: JSON.stringify({ action: 'intake', answers, filename: nm + ' - Volunteer Intake Form ' + new Date().toLocaleDateString('en-CA'), html }) })
      .then(r => r.json()).then(j => !!j.success).catch(() => false);
  }
  // Saves the entry; when a volunteer was chosen, first fills their record's blanks from the form.
  function doSave(answers, merge) {
    setBusy(true); setMsg(null); setDupe(null);
    const mergeStep = merge && merge.adds.length
      ? fetch(SB_URL + '/rest/v1/' + encodeURIComponent('2026 Volunteers') + '?id=eq.' + merge.v.id, { method: 'PATCH', headers: { ...HDR, Prefer: 'return=minimal' }, body: JSON.stringify(Object.fromEntries(merge.adds)) }).then(r => { if (!r.ok) throw new Error('Could not update the volunteer record.'); })
      : Promise.resolve();
    const cfg = VOL_FORMS.find(c => c.test(form.title));
    let created = '', filed = null;
    mergeStep.then(() => fetch(SB_URL + '/rest/v1/nsh_form_responses', { method: 'POST', headers: { ...HDR, Prefer: 'return=minimal' }, body: JSON.stringify({ form_id: form.id, answers }) }))
      .then(async r => {
        if (!r.ok) return r;
        if (cfg && cfg.createVolunteer) filed = await fileToDrive(answers);
        // A Volunteer Intake Form for someone who is not yet a volunteer starts their volunteer file.
        if (!merge && cfg && cfg.createVolunteer) {
          const person = personOf(cfg, answers);
          if (person.first) {
            const row = { 'First Name': person.first, 'Last Name': person.last || null, Status: 'Active', CC: 'FALSE', Nametag: 'FALSE' };
            additions(cfg, answers, {}).forEach(x => { row[x[0]] = x[1]; });
            const vr = await fetch(SB_URL + '/rest/v1/' + encodeURIComponent('2026 Volunteers'), { method: 'POST', headers: { ...HDR, Prefer: 'return=minimal' }, body: JSON.stringify(row) });
            created = vr.ok ? (person.first + ' ' + person.last).trim() : '!';
          }
        }
        return r;
      })
      .then(async r => { setBusy(false); if (!r.ok) { const d = await r.json().catch(() => ({})); setMsg({ bad: true, text: 'Could not save: ' + (d.message || r.status) }); return; } setAns({}); setAiMsg(null); setMsg({ bad: created === '!', text: 'Saved to ' + form.title + '.' + (created === '!' ? ' The form was saved, but the volunteer file could not be created.' : created ? ' Started a new volunteer file for ' + created + '.' : '') + (filed === true ? ' A copy of the form was filed in Drive (Volunteer Intake Forms).' : filed === false ? ' The Drive copy could not be made.' : '') + (merge ? (merge.adds.length ? ' Added ' + merge.adds.map(x => x[0]).join(', ') + ' to ' + merge.v['First Name'].trim() + ' ' + (merge.v['Last Name'] || '').trim() + "'s volunteer record." : ' ' + merge.v['First Name'].trim() + ' ' + (merge.v['Last Name'] || '').trim() + ' already had all of this on file.') : '') }); })
      .catch(e => { setBusy(false); setMsg({ bad: true, text: String((e && e.message) || 'Could not save. Try again.') }); });
  }

  const card = { background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 12 };
  const inp = { width: '100%', padding: '8px 10px', border: '0.5px solid #d9cfbe', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit', background: '#fff' };
  const lab = { fontSize: 12, fontWeight: 600, color: '#555', marginBottom: 4, display: 'block' };
  const iconBtn = { background: 'none', border: '0.5px solid #e0d8cc', borderRadius: 7, width: 28, height: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#a89a82', cursor: 'pointer', padding: 0 };

  let lastSection = null;
  return (
    <div style={{ maxWidth: 760 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <button onClick={() => navigate('home')} style={{ background: 'none', border: 'none', fontSize: 16, cursor: 'pointer', color: '#aaa', padding: 0 }}>←</button>
      </div>
      <div style={{ ...card, padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
          <select value={formId} onChange={e => { setFormId(e.target.value); setAns({}); setMsg(null); setAiMsg(null); }} style={{ ...inp, flex: 1 }}>
            <option value="">{forms === null ? 'Loading forms…' : 'Choose a form…'}</option>
            {(forms || []).map(f => <option key={f.id} value={f.id}>{f.title}{f.category ? ' · ' + f.category : ''}</option>)}
          </select>
          {aiMsg && <span style={{ fontSize: 11, color: aiMsg.bad ? '#c0392b' : '#2e7d32', whiteSpace: 'nowrap' }}>{aiMsg.text}</span>}
          <button type="button" onClick={copyPrompt} disabled={!form} aria-label="Copy instructions for AI" style={{ ...iconBtn, opacity: form ? 1 : 0.4 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
          <button type="button" onClick={pasteAnswer} disabled={!form} aria-label="Paste AI answer" style={{ ...iconBtn, opacity: form ? 1 : 0.4 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>
          </button>
        </div>
        {form && qs.map(q => {
          const head = q.section && q.section !== lastSection ? <div style={{ fontSize: 11, fontWeight: 700, color: gold, textTransform: 'uppercase', letterSpacing: 0.8, margin: '16px 0 8px', paddingBottom: 4, borderBottom: '0.5px solid #f0ebe2' }}>{q.section}</div> : null;
          if (q.section) lastSection = q.section;
          const v = ans[q.id];
          const opts = optionsOf(q);
          return <div key={q.id}>{head}
            <div style={{ marginBottom: 12 }}>
              <label style={lab}>{q.label}{q.required ? ' *' : ''}</label>
              {q.hint || q.note ? <div style={{ fontSize: 11, color: '#999', marginBottom: 4 }}>{q.hint || q.note}</div> : null}
              {q.type === 'long_text' ? <textarea rows={3} value={v || ''} onChange={e => set(q.id, e.target.value)} style={{ ...inp, resize: 'vertical' }} />
                : q.type === 'date' ? <input type="date" value={v || ''} onChange={e => set(q.id, e.target.value)} style={{ ...inp, width: 'auto' }} />
                : q.type === 'checkboxes' ? <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>{opts.map(o => { const on = Array.isArray(v) && v.indexOf(o) !== -1; return <label key={o} style={{ fontSize: 13, color: '#333', display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}><input type="checkbox" checked={on} onChange={() => set(q.id, on ? v.filter(x => x !== o) : (Array.isArray(v) ? v : []).concat([o]))} style={{ accentColor: gold }} />{o}</label>; })}</div>
                : CHOICE[q.type] ? <select value={v || ''} onChange={e => set(q.id, e.target.value)} style={inp}><option value="">—</option>{opts.map(o => <option key={o} value={o}>{o}</option>)}</select>
                : <input value={v || ''} onChange={e => set(q.id, e.target.value)} style={inp} />}
            </div>
          </div>;
        })}
        {form && dupe && <div style={{ background: '#fdf6e8', border: '0.5px solid #e8c98a', borderRadius: 10, padding: 14, marginTop: 8, marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#6b4a10', marginBottom: 8 }}>This looks like someone who is already a volunteer</div>
          {dupe.cands.map(c => {
            const adds = additions(dupe.cfg, dupe.flat, c.v);
            const nm = (String(c.v['First Name'] || '').trim() + ' ' + String(c.v['Last Name'] || '').trim()).trim();
            return <div key={c.v.id} style={{ background: '#fff', border: '0.5px solid #eadfc8', borderRadius: 8, padding: '10px 12px', marginBottom: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#2a2420' }}>{nm} <span style={{ fontSize: 11, fontWeight: 400, color: '#999' }}>· {c.v['Status'] || 'no status'} · {c.why.join(', ')}</span></div>
              <div style={{ fontSize: 12, color: '#777', margin: '3px 0 6px' }}>{[c.v['Email'], c.v['Phone Number']].filter(Boolean).join(' · ') || 'No contact info on file'}</div>
              <div style={{ fontSize: 12, color: adds.length ? '#2e6b4f' : '#999', marginBottom: 8 }}>{adds.length ? 'Merging adds: ' + adds.map(x => x[0]).join(', ') + ' (nothing already on file is overwritten)' : 'Their record already has everything on this form.'}</div>
              <button type="button" onClick={() => doSave(dupe.answers, { v: c.v, adds })} style={{ background: gold, color: '#fff', border: 'none', borderRadius: 8, padding: '7px 16px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Merge with {nm}</button>
            </div>;
          })}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => doSave(dupe.answers, null)} style={{ background: '#fff', border: '0.5px solid #d9cfbe', borderRadius: 8, padding: '7px 14px', fontSize: 12, color: '#555', cursor: 'pointer' }}>Different person: save without merging</button>
            <button type="button" onClick={() => setDupe(null)} style={{ background: 'none', border: 'none', fontSize: 12, color: '#999', cursor: 'pointer' }}>Cancel</button>
          </div>
        </div>}
        {form && <div style={{ marginTop: 6, position: 'sticky', bottom: 0, background: '#fff', padding: '10px 0', borderTop: '0.5px solid #eee', zIndex: 5 }}>
          {msg &&<div style={{ fontSize: 12, marginBottom: 8, color: msg.bad ? '#c0392b' : '#2e7d32' }}>{msg.text}</div>}
          <button onClick={save} disabled={busy || !!dupe} style={{ background: gold, color: '#fff', border: 'none', borderRadius: 8, padding: '10px 24px', fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Saving…' : 'Submit form'}</button>
        </div>}
        {!form && forms !== null && <div style={{ fontSize: 13, color: '#aaa', fontStyle: 'italic' }}>Choose the form you are entering. Saved forms show up in Form Responses like any other submission.</div>}
      </div>
    </div>
  );
}
