// Prints an on-brand, paper-ready version of a form (letterhead, gold rules, write-in lines, tick boxes).
// printForm({ title, description, fields }) opens a print window with the form and starts the print dialog.
// Works for any form shaped like the Form Builder's: fields[] with { type, label, required, options, section, parts }.
const GOLD = '#886c44';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const line = (h) => '<div class="line" style="height:' + (h || 26) + 'px"></div>';
const box = (o, round) => '<div class="opt"><span class="box' + (round ? ' round' : '') + '"></span>' + esc(o) + '</div>';

function control(q) {
  const opts = q.options || [];
  switch (q.type) {
    case 'long_text': return line(30) + line(30) + line(30) + line(30);
    case 'single_choice': return '<div class="opts">' + opts.map(o => box(o, true)).join('') + '</div>';
    case 'multiple_choice':
    case 'checkboxes': return '<div class="opts">' + opts.map(o => box(o, false)).join('') + '</div>';
    case 'yes_no': return '<div class="opts inline">' + box('Yes', false) + box('No', false) + '</div>';
    case 'rating': return '<div class="opts inline">' + [1, 2, 3, 4, 5].map(n => '<div class="opt"><span class="box rate">' + n + '</span></div>').join('') + '<span class="hint">1 = poor · 5 = excellent</span></div>';
    case 'date': return '<div class="line short"></div><span class="hint">Date: ____ / ____ / ________</span>';
    default: return line(26);
  }
}

function labelHtml(q, small) {
  return '<div class="lbl' + (small ? ' small' : '') + '">' + esc(q.label) + (q.required ? ' <span class="req">*</span>' : '') + '</div>';
}

function fieldHtml(q) {
  if (q.type === 'group') return '<div class="q">' + (q.parts || []).map(p => '<div class="part">' + labelHtml(p, true) + control(p) + '</div>').join('') + '</div>';
  return '<div class="q">' + labelHtml(q, false) + control(q) + '</div>';
}

export function printForm(form) {
  if (form && String(form.slug || '').toLowerCase() === 'volunteer-intake') return printVolunteerIntake(form);
  const groups = [];
  (form.fields || []).forEach(f => {
    const last = groups[groups.length - 1];
    if (f.section && last && last.section === f.section) last.fields.push(f);
    else groups.push({ section: f.section || null, fields: [f] });
  });
  const logo = new URL('assets/logo.png', document.baseURI).href;
  const body = groups.map(g => (g.section ? '<h2>' + esc(g.section) + '</h2>' : '') + g.fields.map(fieldHtml).join('')).join('');
  const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(form.title || 'Form') + ' - North Star House</title><style>' +
    '@page{size:letter;margin:0.6in 0.7in}' +
    '*{box-sizing:border-box}body{font-family:Georgia,"Times New Roman",serif;color:#2c2418;margin:0;font-size:12.5pt;line-height:1.35}' +
    '.head{display:flex;align-items:center;gap:16px;border-bottom:2px solid ' + GOLD + ';padding-bottom:12px;margin-bottom:6px}' +
    '.head img{height:58px;width:auto}.org{font-size:15pt;font-weight:700;letter-spacing:.04em;color:' + GOLD + '}.sub{font-size:9.5pt;color:#7a6d57;margin-top:2px}' +
    '.rule{border-top:.5pt solid #d8cdb8;margin:0 0 16px}' +
    'h1{font-size:23pt;margin:14px 0 6px;font-weight:700}.desc{font-size:11pt;color:#5e5443;margin:0 0 16px;white-space:pre-wrap}' +
    'h2{font-size:12pt;color:' + GOLD + ';text-transform:uppercase;letter-spacing:.08em;border-bottom:.75pt solid ' + GOLD + ';padding-bottom:3px;margin:20px 0 12px}' +
    '.q{margin:0 0 14px;break-inside:avoid}.lbl{font-weight:700;font-size:11.5pt;margin-bottom:2px}.lbl.small{font-weight:400;font-size:10.5pt;color:#5e5443}.req{color:#b3261e}' +
    '.part{margin-bottom:8px}.line{border-bottom:.75pt solid #8a7e6b;width:100%}.line.short{width:45%;height:26px}' +
    '.opts{display:flex;flex-direction:column;gap:6px;margin-top:6px}.opts.inline{flex-direction:row;gap:22px;align-items:center}' +
    '.opt{display:flex;align-items:center;gap:8px;font-size:11pt}.box{display:inline-block;width:13px;height:13px;border:1.2px solid #4a3b24;border-radius:2px;flex-shrink:0}.box.round{border-radius:50%}' +
    '.box.rate{width:28px;height:28px;text-align:center;line-height:26px;font-size:10.5pt;font-weight:700}.hint{font-size:9.5pt;color:#7a6d57;margin-left:8px}' +
    '.foot{margin-top:26px;padding-top:8px;border-top:.5pt solid #d8cdb8;font-size:9pt;color:#7a6d57;display:flex;justify-content:space-between}' +
    '</style></head><body>' +
    '<div class="head"><img src="' + esc(logo) + '" alt=""><div><div class="org">NORTH STAR HOUSE</div><div class="sub">12075 Auburn Road, Grass Valley, CA 95949 &nbsp;·&nbsp; northstarhouse.org</div></div></div>' +
    '<h1>' + esc(form.title || 'Form') + '</h1>' + (form.description ? '<div class="desc">' + esc(form.description) + '</div>' : '<div class="rule"></div>') +
    body +
    '<div class="foot"><span>North Star House · Please return the completed form to a staff member.</span><span>Printed ' + new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + '</span></div>' +
    '<script>window.onload=function(){var i=document.images[0];function go(){setTimeout(function(){window.focus();window.print();},150);}if(i&&!i.complete){i.onload=go;i.onerror=go;}else go();};<\/script>' +
    '</body></html>';
  const w = window.open('', '_blank');
  if (!w) { alert('Your browser blocked the print window. Allow pop-ups for this site and try again.'); return; }
  w.document.open(); w.document.write(html); w.document.close();
}

// Volunteer Intake Form: prints like the paper original (gold title, boxed two-column tables, then a letterhead page with the
// waiver and signature lines). printForm() hands the form with slug "volunteer-intake" to this.
export function printVolunteerIntake(form) {
  const GOLDTITLE = '#7f6000';
  const base = (p) => new URL(p, document.baseURI).href;
  const rows = (labels, tall) => '<table class="t">' + labels.map(l => '<tr class="' + (tall ? 'tall' : '') + '"><td class="k">' + l + '</td><td class="v"></td></tr>').join('') + '</table>';
  const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(form.title || 'Volunteer Intake Form') + ' - North Star House</title>' +
    '<link href="https://fonts.googleapis.com/css2?family=Cardo:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet"><style>' +
    '@page{size:letter;margin:0.7in 0.8in}*{box-sizing:border-box}' +
    'body{font-family:Cardo,Georgia,"Times New Roman",serif;color:#222;margin:0;font-size:12.5pt;line-height:1.4}' +
    '.page{page-break-after:always}.page:last-child{page-break-after:auto}' +
    'h1{font-size:30pt;color:' + GOLDTITLE + ';text-align:center;margin:30px 0 22px;font-weight:700}' +
    'h2{font-size:13pt;text-align:center;margin:20px 0 8px;font-weight:700}h2 small{font-weight:400;font-size:13pt}' +
    '.t{width:100%;border-collapse:collapse;table-layout:fixed}.t td{border:1px solid #000;padding:0 8px;height:33px;vertical-align:middle;font-size:12pt}' +
    '.t td.k{width:44%;color:#555}.t tr.tall td{height:96px;vertical-align:middle;color:#222;line-height:1.3}' +
    '.office{margin:10px 0 0;text-align:right;font-size:10pt;font-style:italic}.office b{font-weight:700}' +
    '.letterhead{display:flex;align-items:center;gap:18px;margin:6px 0 24px}.letterhead img{width:215px;height:140px;object-fit:cover;border:3px solid #8a6d3b}' +
    '.lh{flex:1;text-align:center}.lh .name{font-size:19pt;letter-spacing:.04em;color:#8a6d3b;font-variant:small-caps;font-weight:700}' +
    '.lh .est{font-size:11pt;color:#8a6d3b;margin:2px 0 10px}.lh .addr{font-size:10.5pt;color:#444}' +
    '.w p{margin:0 0 14px}.sig{margin-top:44px}.sig div{margin-bottom:16px}' +
    '</style></head><body>' +
    '<div class="page"><h1>Volunteer Intake Form</h1>' +
    '<h2>Personal Information</h2>' + rows(['Full Name:', 'Phone Number:', 'Email:', 'Address:', 'Date of Birth:']) +
    '<h2>Emergency Contact Information</h2>' + rows(['Primary Contact Name:', 'Relationship:', 'Phone Number:']) +
    '<h2>Medical Information <small>(Optional but Recommended)</small></h2>' +
    rows(['Do you have any medical conditions we should be aware of? (e.g., asthma, diabetes, epilepsy)', 'Are you allergic to any medications or substances?', 'Do you require any special accommodations?'], true) +
    '<div class="office"><b>For Office Use Only:</b> Received by: ____________________ &nbsp; Processed Date: ______________</div></div>' +
    '<div class="page"><div class="letterhead"><img src="' + esc(base('assets/header-house.jpg')) + '" alt=""><div class="lh"><div class="name">North Star Historic Conservancy</div><div class="est">Julia Morgan - Est 1905</div><div class="addr">P.O Box 1538, Grass Valley, CA 95945<br>www.NorthStarHouse.org &#10022; 530-477-7126</div></div></div>' +
    '<div class="w"><p>Thank you for your generosity and willingness to volunteer at North Star Historic Conservancy! Your efforts help preserve history and create a welcoming space for the community. While we take every precaution to ensure a safe environment, we recognize that some volunteer activities may involve physical tasks, the use of tools or equipment, and outdoor conditions.</p>' +
    '<p><b>Waiver and Release of Liability:</b> By signing below, I acknowledge that I am voluntarily participating in these activities and accept responsibility for any risks, injuries, or damages that may arise. I understand that North Star Historic Conservancy, its directors, employees, and affiliates cannot be held liable for any accidents, injuries, illnesses, losses, or damages that may occur while volunteering. I release and discharge North Star Historic Conservancy from any and all claims, liabilities, or demands related to my volunteer work.</p>' +
    '<p><b>Medical Treatment Authorization:</b> In the unlikely event of an emergency, I authorize North Star Historic Conservancy representatives to provide or seek necessary medical care on my behalf if I am unable to do so myself. I understand that I am responsible for any associated medical costs.</p>' +
    '<p><b>Photo and Media Release:</b> I grant North Star Historic Conservancy permission to use photos or videos that include my image for promotional, educational, and historical documentation purposes.</p>' +
    '<p><b>Acknowledgment and Signature:</b> I have read and understand this waiver and release of liability and agree to its terms. I sign this document willingly and acknowledge its legal significance.</p></div>' +
    '<div class="sig"><div>Signature: ____________________________ &nbsp; Date: ______________</div><div>Printed Name: ____________________________</div></div></div>' +
    '<script>window.onload=function(){var go=function(){setTimeout(function(){window.focus();window.print();},200)};var imgs=[].slice.call(document.images).filter(function(i){return !i.complete});var n=imgs.length;var ready=function(){(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(go)};if(!n)ready();else imgs.forEach(function(i){i.onload=i.onerror=function(){if(--n===0)ready()}})};<\/script>' +
    '</body></html>';
  const w = window.open('', '_blank');
  if (!w) { alert('Your browser blocked the print window. Allow pop-ups for this site and try again.'); return; }
  w.document.open(); w.document.write(html); w.document.close();
}
