import { ContractManager, SigBlock, contractPreviewStyle } from './venue-contracts.jsx';
import { ClientNotes } from './client-notes.jsx';
import { RequestDetailsButton, missingPrebookingItems } from './request-details.jsx';
import { EmailHistory, ComposeToAll } from './email-history.jsx';
import { InquiryFlagNotes } from './flag-notes.jsx';
import { BrickReminderButton } from './brick-reminder.jsx';
import { LatePaymentReminderButton } from './late-payment-reminder.jsx';
import { OrderEditor, orderLines, orderFor, orderTotals } from './venue-order.jsx';
import { openSitePacket, openSamplePacket } from './site-packet.js';
// Client dashboard: reads the imported source snapshot without changing signed
// agreements, invoice schedules, or sending any client communications.
export function venueDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
function shiftDate(date, days) { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
function dayCount(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); }
function dateLabel(date) { return date ? new Date(date.includes('T') ? date : date.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', year: 'numeric' }) : 'Date to confirm'; }
function text(html) { return String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); }
// One spelling per kind of event: "PrivateEvent", "Private event" and "Private Event" are all "Private Event".
function evType(t) { const x = String(t || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim(); return x ? x.replace(/\b\w/g, ch => ch.toUpperCase()) : 'Private Event'; }

function amount(cents, currency = 'USD') { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format((cents || 0) / 100); }

// Payments received outside this system (for clients booked before it existed), kept beside the form response.
// list: [{ id, cents, date: 'YYYY-MM-DD', note, by }]  (by = who logged it, from the Portal sign-in)
export async function saveVenueManualPayments({ baseUrl, apiKey, request = fetch }, responseId, list) {
  if (!responseId || !Array.isArray(list)) throw new Error('Choose a client.');
  const headers = { apikey:apiKey, Authorization:'Bearer '+apiKey, 'Content-Type':'application/json' };
  const resource = baseUrl + '/rest/v1/nsh_form_responses?id=eq.' + encodeURIComponent(responseId);
  async function readResponse(res) {
    if (!res.ok) throw new Error('Payments could not be saved. Please try again.');
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Client record is unavailable or you do not have permission to update it.');
    return rows[0];
  }
  const current = await readResponse(await request(resource+'&select=id,form_id,answers', {headers}));
  if (!['a3a383f7-e1db-4344-9dec-ea879ad3406d','668f27d4-7e2d-4ce6-ba0c-bac5ddf9d8f8'].includes(current.form_id)) throw new Error('This record is not a venue client.');
  const clean = list.map(p => ({ id:String(p.id), cents:Math.round(Number(p.cents)), date:String(p.date || '').slice(0,10), note:String(p.note || '').trim().slice(0,200), ...(p.by ? { by:String(p.by).slice(0,80) } : {}) })).filter(p => p.cents > 0);
  const answers = { ...current.answers, __venue_checklist:{ ...current.answers?.__venue_checklist, manual_payments:clean } };
  const saved = await readResponse(await request(resource+'&form_id=eq.'+encodeURIComponent(current.form_id), {method:'PATCH',headers:{...headers,Prefer:'return=representation'},body:JSON.stringify({answers})}));
  if ((saved.answers?.__venue_checklist?.manual_payments || []).length !== clean.length) throw new Error('Payments were not saved. Please try again.');
  return saved;
}

// Store staff verification beside the form response, separately from the
// immutable HoneyBook snapshot and the actual certificate-upload timestamp.
export async function saveVenueInsuranceVerification({ baseUrl, apiKey, request = fetch }, responseId, verified, note = '') {
  if (!responseId || typeof verified !== 'boolean') throw new Error('Choose a client and verification status.');
  const headers = { apikey:apiKey, Authorization:'Bearer '+apiKey, 'Content-Type':'application/json' };
  const resource = baseUrl + '/rest/v1/nsh_form_responses?id=eq.' + encodeURIComponent(responseId);
  async function readResponse(res) {
    if (!res.ok) throw new Error('Insurance verification could not be saved. Please try again.');
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Client record is unavailable or you do not have permission to update it.');
    return rows[0];
  }
  const current = await readResponse(await request(resource+'&select=id,form_id,answers', {headers}));
  if (!['a3a383f7-e1db-4344-9dec-ea879ad3406d','668f27d4-7e2d-4ce6-ba0c-bac5ddf9d8f8'].includes(current.form_id)) throw new Error('This record is not a venue client.');
  const now = new Date().toISOString();
  const insurance = { verified, verified_at:verified ? now : null, updated_at:now, note:String(note).trim().slice(0,2000) };
  const answers = { ...current.answers, __venue_checklist:{ ...current.answers?.__venue_checklist, insurance } };
  const saved = await readResponse(await request(resource+'&form_id=eq.'+encodeURIComponent(current.form_id), {method:'PATCH',headers:{...headers,Prefer:'return=representation'},body:JSON.stringify({answers})}));
  if (saved.answers?.__venue_checklist?.insurance?.verified !== verified) throw new Error('Verification was not saved. Please try again.');
  return saved;
}

// Clients booked before this date are grandfathered: no agreement to prepare or sign here, they just show as signed.
export const LEGACY_BEFORE = '2026-10-30';
const longDay = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : ''; };
export function buildVenueClient(sub, live = null, today = venueDateKey(), nativeVersions = []) {
  const a = sub.answers || {}, hb = a.__honeybook, p = hb?.project || {};
  const insuranceCheck = a.__venue_checklist?.insurance;
  const insuranceVerified = !!live?.insurance_uploaded_at || (typeof insuranceCheck?.verified === 'boolean' && insuranceCheck.verified);
  const eventDate = live?.event_date || p.project_date || a.sn9urgfr || a.evp_date || null;
  const eventEnd = p.project_end_date || eventDate;
  const responses = hb?.file_responses || [];
  const fileOrder = id => (hb?.files || []).find(f => f.id === id)?.updated_at || '';
  const latest = predicate => responses.filter(predicate).sort((x, y) => fileOrder(y.id).localeCompare(fileOrder(x.id)))[0];
  const invoice = latest(r => r.responses?.payments);
  // Prefer signatures on the selected invoice, rather than an older signed file.
  const contract = invoice?.responses?.signatures ? invoice : latest(r => r.responses?.signatures);
  // Weddings booked natively (no HoneyBook import) get their schedule from
  // venue_payment_schedule instead, generated automatically at booking time.
  const nativeScheduleRows = (live?.venue_payment_schedule || []).slice().sort((x, y) => x.sequence - y.sequence);
  const payments = invoice?.responses?.payments || (nativeScheduleRows.length ? {
    total: { amount: nativeScheduleRows.reduce((s, r) => s + (r.amount_cents || 0), 0), currency: 'USD' },
    amount_paid: { amount: nativeScheduleRows.reduce((s, r) => s + (r.amount_paid_cents || 0), 0) },
    balance_due: { amount: nativeScheduleRows.reduce((s, r) => s + ((r.amount_cents || 0) - (r.amount_paid_cents || 0)), 0) },
    schedule: nativeScheduleRows.map(r => ({ amount: { amount: r.amount_cents, currency: 'USD' }, due_date: r.due_date, paid: r.status === 'paid', paid_at: r.paid_at || null, seq: r.sequence, __nativeLabel: r.label })),
  } : null);
  const nativeAgreement = nativeVersions.filter(v=>v.response_id===sub.id&&!['draft','void'].includes(v.status)).sort((a,b)=>b.version-a.version)[0] || null;
  const signatures = nativeAgreement ? {all_required_signed:nativeAgreement.status==='completed',signatures:(nativeAgreement.recipients||[]).map(s=>({signee_name:s.name,signee_type:s.role==='venue'?'vendor':'client',required:true,signed:s.status==='signed'||s.status==='waived',waived:s.status==='waived',signed_at:s.signed_at||s.waived_at}))} : contract?.responses?.signatures || null;
  const currency = payments?.total?.currency || 'USD';
  // Payments are shown in date order, and the Refundable Security Deposit is always last. Older (HoneyBook) schedules have no
  // names, so their security deposit is the $800 payment at the end of the invoice.
  const rawSchedule = payments?.schedule || [];
  const baseSchedule = rawSchedule.map((payment, index) => {
    const cents = payment.amount?.amount || 0;
    const deposit = /security deposit/i.test(payment.__nativeLabel || '') || (!payment.__nativeLabel && rawSchedule.length > 1 && index === rawSchedule.length - 1 && cents === 80000);
    return { ...payment, cents, currency: payment.amount?.currency || currency, deposit, label: payment.__nativeLabel || (deposit ? 'Refundable Security Deposit' : ''), due: payment.due_date?.slice(0, 10) || null };
  }).sort((x, y) => (x.deposit ? 1 : 0) - (y.deposit ? 1 : 0) || (typeof x.seq === 'number' && typeof y.seq === 'number' ? x.seq - y.seq : 0) || (x.due || '9999').localeCompare(y.due || '9999'));
  baseSchedule.filter(p => !p.label).forEach((p, i) => { p.label = i === 0 ? 'Booking payment' : 'Scheduled payment ' + (i + 1); });
  // Charges added after a HoneyBook invoice (e.g. a wedding rehearsal added from the client page) are extra payments.
  // (Clients on the Portal's own schedule get these as schedule rows instead.)
  const extraCharges = invoice?.responses?.payments && Array.isArray(a.__venue_checklist?.extra_charges) ? a.__venue_checklist.extra_charges.filter(c => c && c.cents > 0) : [];
  extraCharges.forEach(c => baseSchedule.push({ cents: c.cents, currency, deposit: false, label: c.label || 'Additional charge', due: c.due || null, paid: false, extra: true }));
  const extraTotal = extraCharges.reduce((sum, c) => sum + c.cents, 0);
  // Payments logged by hand are applied to the unpaid scheduled payments in date order.
  const manualPayments = Array.isArray(a.__venue_checklist?.manual_payments) ? a.__venue_checklist.manual_payments.filter(p => p && p.cents > 0) : [];
  const manualTotal = manualPayments.reduce((sum, p) => sum + p.cents, 0);
  let manualLeft = manualTotal;
  const manualByDate = manualPayments.slice().sort((x, y) => String(x.date || '').localeCompare(String(y.date || '')));
  let manualUsed = 0;
  const manualDateAt = (upTo) => { let run = 0; for (const p of manualByDate) { run += p.cents; if (run >= upTo) return p.date || null; } return null; };
  const schedule = baseSchedule.map(s => { if (s.paid || !(s.cents > 0) || manualLeft < s.cents) return s; manualLeft -= s.cents; manualUsed += s.cents; return { ...s, paid: true, manual: true, paid_at: manualDateAt(manualUsed) }; });
  const duePayments = schedule.filter(s => !s.paid);
  const legacy = !nativeAgreement && !!sub.created_at && String(sub.created_at).slice(0, 10) < LEGACY_BEFORE;
  const unsigned = legacy ? [] : (signatures?.signatures?.filter(s => s.required && !s.signed) || []);
  // The payment clock starts at signing: nothing is past due until every client has signed (soft holds and unsigned
  // agreements included). The first payment is due right after signing; the rest by their dates.
  const clientSigList = (signatures?.signatures || []).filter(s => s.signee_type !== 'vendor');
  const clientsSigned = legacy || (clientSigList.length > 0 && clientSigList.every(s => s.signed));
  const surveys = responses.filter(r => r.responses?.questionnaire && /(?:wedding|event) info questionnaire/i.test(r.title || ''));
  const surveyComplete = !!live?.questionnaire_form_response_id || surveys.some(r => { const qs = r.responses.questionnaire.questions || []; return qs.some(q => q.answered) && qs.filter(q => q.required).every(q => q.answered); });
  const surveySent = !!live?.questionnaire_sent_at || surveys.length > 0;
  // Everything the couple answered on the day-of questionnaire, for the Site Manager packet.
  const questionnaire = live?.questionnaire_answers && typeof live.questionnaire_answers === 'object' ? live.questionnaire_answers : null;
  const hbQa = responses.filter(r => r.responses?.questionnaire).flatMap(r => (r.responses.questionnaire.questions || []).map(q => ({ label: text(q.question), answer: q.answer })));
  const requirementsDue = eventDate ? shiftDate(eventDate, -30) : null;
  const formContacts = [['7fnabd0i','c9u1sxb4','163otrai','ps4addr1'], ['7leui2ic','pt4mail1','pt4phon1','pt4addr1']].filter(k => a[k[0]]).map((k, i) => ({ id:'form-' + i, full_name:a[k[0]], email:a[k[1]] || '', phone_number:a[k[2]] || '', address:a[k[3]] || '', kind:'client' }));
  // Events pre-booking form: the signer, plus anyone else they listed for portal access or payments (free text: name, address, email, phone).
  if (a.evp_name) {
    const evp = [{ id:'form-0', full_name:a.evp_name, email:a.evp_email || '', phone_number:a.evp_phone || '', address:'', kind:'client' }];
    const extra = String(a.evp_portal || '').trim();
    if (extra) {
      const lines = extra.split(/\n+/).map(x => x.trim()).filter(Boolean);
      const em = (extra.match(/[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+/) || [])[0] || '';
      const ph = (extra.match(/\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/) || [])[0] || '';
      evp.push({ id:'form-1', full_name: lines[0], email: em, phone_number: ph, address: lines.filter(l => l !== lines[0] && l.indexOf(em || '\u0000') === -1 && l.indexOf(ph || '\u0000') === -1).join(', '), kind:'client' });
    }
    formContacts.length = 0; evp.forEach(c => formContacts.push(c));
  }
  const contacts = (hb?.contacts || []).filter(c => c.kind === 'client').concat(hb?.contacts?.some(c => c.kind === 'client') ? [] : formContacts);
  const name = (a.__event_name || p.name || live?.name || a.evp_org || a['7fnabd0i'] || a.evp_name || 'Client').replace(/\s*\([SJ]\)\s*$/i, '').replace(/\s+Wedding\s*$/i, '').trim();
  const email = a.c9u1sxb4 || a.evp_email || contacts[0]?.email;
  const tasks = [];
  // After the event: the only thing left is the final site manager paperwork. Until it's uploaded the event NEEDS ATTENTION.
  const isPast = !!eventEnd && eventEnd >= '2000' && eventEnd < today;
  const needsPaperwork = isPast && !(Array.isArray(a.__venue_checklist?.site_manager_paperwork) && a.__venue_checklist.site_manager_paperwork.length > 0);
  function task(key, title, due, detail, kind) {
    const overdue = !!due && due < today && !(kind === 'payment' && !clientsSigned);
    const soon = !!due && due <= shiftDate(today, 30);
    // Needs attention only when something is behind or actually needs action now: late items, a missing signature, a new
    // pre-booking submission, or the questionnaire once the event is within 60 days. A payment that is simply coming up is not.
    const daysOut = eventDate ? dayCount(today, eventDate) : null;
    const needsAction = overdue || kind === 'signature' || kind === 'booking' || kind === 'paperwork' || (kind === 'survey' && daysOut !== null && daysOut <= 60);
    tasks.push({ key: sub.id + '-' + key, title, due, detail, kind, overdue, urgent: needsAction, rank: key === 'booking' || key.startsWith('countersign-') ? -2 : kind === 'paperwork' ? -1 : overdue ? 0 : kind === 'signature' || kind === 'booking' || kind === 'paperwork' ? 1 : soon ? 2 : 3 });
  }
  for (const payment of duePayments) task('payment-' + schedule.indexOf(payment), 'Collect ' + amount(payment.cents, payment.currency), payment.due, payment.label, 'payment');
  if (nativeAgreement && nativeAgreement.status === 'expired') task('contract-revision','Soft hold expired: release the date',null,'Not signed within 7 days. Release the hold, or send a revised agreement if they still want the date','booking');
  else if (nativeAgreement && nativeAgreement.status === 'declined') task('contract-revision','Prepare revised agreement',null,'Previous request declined','booking');
  else {
    // One task per event, not one per signer: every client still to sign is listed in the one line, and the venue's countersignature is one more.
    const names = list => list.map(x => x.signee_name || 'Required signer').filter((n, i, arr) => arr.indexOf(n) === i).join(' & ');
    const clientsLeft = unsigned.filter(x => x.signee_type !== 'vendor'), venueLeft = unsigned.filter(x => x.signee_type === 'vendor');
    if (clientsLeft.length) task('signature-0', 'Client signature', null, names(clientsLeft) + (nativeAgreement?.expires_at ? ' · sign by ' + new Date(nativeAgreement.expires_at).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' or the soft hold is released' : ''), 'signature');
    if (venueLeft.length && clientsSigned) task('countersign-0', 'Venue countersignature', null, names(venueLeft), 'signature');
  }
  if (!hb && !nativeAgreement && !legacy) task('booking', 'New pre-booking submission', null, (eventDate ? 'Event ' + longDay(eventDate) + ' · ' : '') + 'Review it and prepare the agreement', 'booking');
  if (!isPast && !legacy && !nativeAgreement && hb) { task('agreement', 'Agreement not on file', null, 'Prepare and send the agreement', 'agreement'); const t = tasks[tasks.length - 1]; t.urgent = true; t.rank = -3; }
  if (needsPaperwork) task('sm-paperwork', 'Review & Upload Site Manager Packet', null, 'Event was ' + longDay(eventDate) + ' · upload the FINAL paperwork', 'paperwork');
  if (!isPast && !surveyComplete) task('survey', surveySent ? 'Complete event questionnaire' : 'Event questionnaire', requirementsDue, surveySent ? 'Sent; awaiting required answers' : 'Not yet on file', 'survey');
  if (!isPast && !insuranceVerified) task('insurance', 'Confirm insurance on file', requirementsDue, 'Coverage not verified in the portal', 'insurance');
  if (!eventDate) task('date', 'Confirm event date', null, 'No date recorded', 'booking');
  tasks.sort((x, y) => x.rank - y.rank || (x.due || eventDate || '9999').localeCompare(y.due || eventDate || '9999'));
  const siteManager = a.__venue_checklist?.site_manager?.name || '';
  const eventDay = a.__venue_checklist?.event_day || null;
  const smPaperwork = Array.isArray(a.__venue_checklist?.site_manager_paperwork) ? a.__venue_checklist.site_manager_paperwork : [];
  const smPhotos = Array.isArray(a.__venue_checklist?.site_manager_photos) ? a.__venue_checklist.site_manager_photos : [];
  const portalEmail = a.__venue_checklist?.portal_email || null;
  const feedbackSentAt = live?.feedback_sent_at || null;
  return { id:sub.id, sub, clientsSigned, questionnaireSentAt: live?.questionnaire_sent_at || null, isPast, needsPaperwork, maxGuests:String(a.max_guests||'').trim()||null, name, email, contacts, siteManager, questionnaire, hbQa, feedbackSentAt, eventDay, smPaperwork, smPhotos, portalEmail, timeOnSite: a.__venue_checklist?.time_on_site || null, order: a.__venue_checklist?.order || null, hb, eventDate, eventEnd, nativeAgreement, legacy, agreementMissing: !isPast && !legacy && !signatures, type: a.__event_type ? String(a.__event_type) : sub.form_id === 'a3a383f7-e1db-4344-9dec-ea879ad3406d' || /wedding/i.test(p.name || live?.event_type || sub.form_name || '') ? 'Wedding' : evType(live?.event_type), days:eventDate ? dayCount(today, eventDate) : null, payments, schedule, duePayments, signatures, unsigned, surveyComplete, surveySent, insuranceVerified, insuranceCheck, insuranceUploadedAt:live?.insurance_uploaded_at || null,insuranceDriveUrl:live?.insurance_drive_url || null, brickLines:Array.isArray(live?.brick_lines) ? live.brick_lines : null, brickSubmittedAt:live?.brick_submitted_at || null, requirementsDue, tasks, urgent:tasks.filter(t => t.urgent), currency, total:payments?.total?.amount != null ? payments.total.amount + extraTotal : null, paid:payments ? (payments.amount_paid?.amount ?? 0) + manualTotal : (manualTotal || null), balance:payments?.balance_due?.amount != null ? Math.max(0, payments.balance_due.amount + extraTotal - manualTotal) : null, manualPayments, sourceUrl:hb?.workspace?.id && p.id ? 'https://app.honeybook.com/app/event/' + encodeURIComponent(p.id) + '/workspace/' + encodeURIComponent(hb.workspace.id) + '/activity' : null };
}

const css = `
.vc-dashboard{color:#302e29;font-size:13px;min-width:0}.vc-dashboard button,.vc-dialog button{font:inherit;cursor:pointer}.vc-dashboard button:focus-visible,.vc-dashboard input:focus-visible,.vc-dialog button:focus-visible,.vc-dialog a:focus-visible{outline:2px solid #886c44;outline-offset:3px}.vc-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:18px 0 24px}.vc-stat{background:#fff;border:1px solid #e8e0d5;border-radius:12px;padding:18px}.vc-stat small,.vc-muted{color:#666;font-size:12px;line-height:1.5}.vc-stat strong{display:block;font-family:Cardo,Georgia,serif;font-size:30px;line-height:1.2;margin:8px 0 3px}.vc-layout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:22px;align-items:start}.vc-section-title{font-family:Cardo,Georgia,serif;font-size:20px;font-weight:700;margin:0}.vc-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:16px 0}.vc-toolbar input{border:1px solid #ded7cb;background:white;border-radius:7px;padding:9px 11px;min-width:150px;flex:1;max-width:230px;font:inherit}.vc-filter-select{border:1px solid #ded7cb;background:white;border-radius:7px;padding:9px 11px;font:inherit;font-size:12px;color:#333;cursor:pointer}.vc-filter{border:1px solid #e3dcd0;background:transparent;color:#6f685c;border-radius:20px;padding:7px 11px;font-size:11px!important}.vc-filter[aria-pressed=true]{background:#886c44;border-color:#886c44;color:white}.vc-card{border:1px solid #e6dfd3;border-radius:12px;background:white;margin-bottom:14px;overflow:hidden}.vc-card-head{padding:18px 20px 16px;display:flex;gap:14px;align-items:center;border-bottom:1px solid #ccc}.vc-date{background:#f8f4ed;border:1px solid #ebe2d4;width:49px;flex-shrink:0;border-radius:9px;text-align:center;padding:7px 0}.vc-date small{display:block;color:#886c44;font-size:10px;text-transform:uppercase;font-weight:700}.vc-date strong{display:block;font-family:Cardo,Georgia,serif;font-size:22px;line-height:1.2}.vc-name{font-family:Cardo,Georgia,serif;font-size:19px;font-weight:700;margin:0 0 4px;overflow-wrap:anywhere}.vc-head-main{flex:1;min-width:0}.vc-badges{display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 7px}.vc-badge{display:inline-flex;align-items:center;max-width:100%;padding:3px 10px;border-radius:12px;font:700 10.5px/1.35 system-ui,-apple-system,'Segoe UI',sans-serif;letter-spacing:.06em;text-transform:uppercase;white-space:normal}.vc-badge.red{background:#c0392b;color:#fff;box-shadow:0 1px 0 rgba(120,30,20,.25)}.vc-badge.purple{background:#6a4a9c;color:#fff;box-shadow:0 1px 0 rgba(60,30,100,.25)}
.vc-badge.orange{background:#e8872b;color:#fff;box-shadow:0 1px 0 rgba(140,70,10,.25)}
.vc-badge.tan{background:#f3ead9;color:#886c44;border:1px solid #e4d5b6}.vc-badge.green{background:#edf4ed;color:#426b4a;border:1px solid #cfe0cf}.vc-open{background:none;border:0;color:#886c44;padding:5px;font-weight:600!important;font-size:12px!important;font-style:italic;white-space:nowrap}.vc-card-body{display:grid;grid-template-columns:1.05fr 1.3fr 1fr;gap:22px;padding:17px 20px 20px}.vc-label{font-size:10px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:#555;margin-bottom:9px}.vc-pill{display:inline-block;padding:3px 8px;border-radius:5px;font-size:11px;font-weight:600;background:#eee;color:#333;border:1px solid #ccc;line-height:1.45}.vc-pill.good{background:#edf4ed;color:#426b4a;border-color:#426b4a}.vc-pill.alert{background:#faf0e6;color:#9a5d22;border-color:#9a5d22}.vc-pill.danger{background:#f9eae7;color:#a64f3c;border-color:#a64f3c}.vc-progress{height:5px;background:#f0ece5;border-radius:4px;overflow:hidden;margin:9px 0}.vc-progress span{display:block;height:100%;background:#6b8c6c;border-radius:4px}.vc-payment-amount{font-size:16px;font-weight:600}.vc-line{display:flex;align-items:center;gap:7px;font-size:12px;color:#625e56;margin:7px 0}.vc-dot{width:6px;height:6px;border-radius:50%;flex-shrink:0;background:#aaa}.vc-check{color:#2e7d4f;font-weight:700;font-size:12px;flex-shrink:0}.vc-dot.good{background:#6b8c6c}.vc-card-foot{background:#fcfaf6;border-top:1px solid #f0ebe3;padding:10px 20px;display:flex;justify-content:space-between;gap:10px;font-size:11px;color:#817867}.vc-sidebar{display:flex;flex-direction:column;gap:18px}.vc-side-card{background:#fff;border:1px solid #e6dfd3;border-radius:12px;padding:18px}.vc-side-card.priority{border:2px solid #c0392b}.vc-side-title{font-family:Cardo,Georgia,serif;font-weight:700;font-size:18px;margin:0 0 4px}.vc-side-card.priority .vc-side-title{color:#fff;background:#8a3d3d;margin:-18px -18px 4px;padding:12px 18px;border-radius:10px 10px 0 0}
.vc-side-card.priority .vc-counter{background:#fff;color:#8a3d3d}.vc-side-card.priority .vc-task{border-bottom-color:rgba(192,57,43,0.4)}.vc-task{display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1.5px solid #ddd0c0;padding:14px 0!important;color:inherit}.vc-task:last-child{border-bottom:0}.vc-task.vc-task-purple{background:#f3ecfa;border-bottom:1.5px solid #d8c6ee;width:calc(100% + 36px);margin-left:-18px;margin-right:-18px;padding:14px 18px!important}
.vc-task-head{font-size:12px;font-weight:600;line-height:1.5}.vc-task-name{font-size:12.5px;font-weight:600;color:#4a453e;margin:4px 0;line-height:1.4}.vc-task-date{font-size:10px;color:#886c44}.vc-task-date.late{color:#ad503b}.vc-text-button{background:transparent;border:0;color:#886c44;font-weight:600!important;padding:10px 0!important;font-size:12px!important}.vc-empty{border:1px dashed #dcd3c4;border-radius:10px;padding:30px;text-align:center;color:#817b70;line-height:1.7;background:#fff}.vc-footer-note{font-size:11px;color:#8a8378;line-height:1.6;margin-top:18px}.vc-dialog{border:1px solid #e1d7c8;border-radius:16px;padding:0;width:min(850px,calc(100vw - 28px));max-height:90vh;color:#302e29;box-shadow:0 24px 80px #29211630}.vc-dialog::backdrop{background:#24211e77}.vc-modal-head{display:flex;align-items:start;gap:15px;padding:24px;border-bottom:1px solid #eee7dd;position:relative;background:white}.vc-modal-body{padding:24px}.vc-modal-body h3{font-family:Cardo,Georgia,serif;font-size:18px;margin:24px 0 12px}.vc-modal-body h3:first-child{margin-top:0}.vc-contact-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0}.vc-contact{padding:4px 22px;overflow-wrap:anywhere}.vc-contact:first-child{padding-left:0}.vc-contact:last-child{padding-right:0}.vc-contact+.vc-contact{border-left:1px solid #886c44}.vc-dialog a{color:#886c44}.vc-table{width:100%;border-collapse:collapse;font-size:12px}.vc-table td,.vc-table th{text-align:left;border-bottom:1px solid #eee7dd;padding:10px 6px}.vc-table th{font-size:10px;color:#877b68;text-transform:uppercase;letter-spacing:.5px}.vc-history{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;line-height:1.7;background:#faf8f3;padding:16px;border-radius:8px;max-height:450px;overflow:auto}.vc-modal-body summary{cursor:pointer;color:#886c44;font-size:13px;font-weight:600;padding:14px 0}.vc-counter{background:#c0392b;color:#fff;border-radius:20px;padding:3px 7px;font:700 11px system-ui;margin-left:6px}.vc-modal-section{border:1px solid #e6dfd3;border-radius:10px;padding:16px;margin-top:20px}.vc-modal-body>.vc-modal-section:first-child{margin-top:0}.vc-modal-section-title{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 10px;font-family:Cardo,Georgia,serif;font-size:16px;font-weight:700}.vc-timeline-item{display:flex;gap:12px;position:relative;padding-bottom:16px}.vc-timeline-item:last-child{padding-bottom:0}.vc-timeline-dot{width:12px;height:12px;border-radius:50%;background:#aaa;flex-shrink:0;margin-top:2px;position:relative;z-index:1}.vc-timeline-dot.good{background:#6b8c6c}.vc-timeline-dot.danger{background:#a64f3c}.vc-timeline-line{position:absolute;left:5px;top:14px;bottom:0;width:2px;background:#e6dfd3}.vc-timeline-item:last-child .vc-timeline-line{display:none}.vc-timeline-content{flex:1;min-width:0;padding-bottom:2px}.vc-note-box{background:#faf8f3;border:1px solid #eee7dd;border-radius:7px;padding:10px;font-size:12px;color:#4a453e;white-space:pre-wrap;margin-top:8px}.vc-hstepper{display:flex;align-items:flex-start;padding:16px 24px 18px;gap:0;overflow-x:auto;background:#f8f4ec;border-top:1px solid #eee7dd;border-bottom:1px solid #e6ded0;box-shadow:inset 0 1px 3px rgba(136,108,68,.08)}.vc-hstep{display:flex;flex-direction:column;align-items:center;flex:1;min-width:84px;position:relative}.vc-hstep-dot{width:22px;height:22px;border-radius:50%;background:#f0ece5;border:2px solid #ccc;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:#999;z-index:1;flex-shrink:0}.vc-hstep-dot.good{background:#6b8c6c;border-color:#6b8c6c;color:#fff}.vc-hstep-dot.danger{background:#a64f3c;border-color:#a64f3c;color:#fff}.vc-hstep-line{position:absolute;top:10px;left:-50%;width:100%;height:2px;background:#e6dfd3;z-index:0}.vc-hstep-line.good{background:#6b8c6c}.vc-hstep:first-child .vc-hstep-line{display:none}.vc-hstep-label{font-size:10.5px;font-weight:600;margin-top:6px;text-align:center;line-height:1.3}.vc-hstep-amt{font-size:10px;color:#777;margin-top:2px}
.vc-sidebar{position:sticky;top:110px;max-height:calc(100vh - 130px);overflow-y:auto;overscroll-behavior:contain;padding-right:2px}@media(max-width:1100px){.vc-layout{grid-template-columns:minmax(0,1fr)}.vc-sidebar{display:grid;grid-template-columns:1fr 1fr;position:static;max-height:none;overflow:visible}}@media(max-width:650px){.vc-stats{grid-template-columns:1fr 1fr;gap:8px}.vc-stat{padding:13px}.vc-stat strong{font-size:25px}.vc-card-head{padding:15px 13px;gap:10px;flex-wrap:wrap}.vc-card-body{grid-template-columns:1fr 1fr;gap:18px;padding:16px 13px}.vc-card-body>div:last-child{grid-column:1/-1}.vc-card-foot{padding:10px 13px;flex-wrap:wrap}.vc-sidebar{grid-template-columns:1fr}.vc-name{font-size:17px}.vc-contact-grid{grid-template-columns:1fr}.vc-contact,.vc-contact:first-child,.vc-contact:last-child{padding:10px 0}.vc-contact+.vc-contact{border-left:0;border-top:1px solid #886c44}.vc-modal-head,.vc-modal-body{padding:18px}.vc-toolbar input{max-width:none;width:100%;flex-basis:100%}}
`;

// Assign a site manager to a wedding. Saved on the client's own record, beside the other checklist items.
async function saveSiteManager(responseId, name) {
  if (!responseId) throw new Error('Choose a client.');
  const headers = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' };
  const resource = PB_URL + '/rest/v1/nsh_form_responses?id=eq.' + encodeURIComponent(responseId);
  const cur = await fetch(resource + '&select=id,form_id,answers', { headers });
  const rows = cur.ok ? await cur.json() : null;
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Client record is unavailable or you do not have permission to update it.');
  const who = String(name || '').trim().slice(0, 80);
  const checklist = { ...(rows[0].answers?.__venue_checklist || {}) };
  if (who) checklist.site_manager = { name: who, assigned_at: new Date().toISOString() }; else delete checklist.site_manager;
  const answers = { ...rows[0].answers, __venue_checklist: checklist };
  const res = await fetch(resource + '&form_id=eq.' + encodeURIComponent(rows[0].form_id), { method: 'PATCH', headers: { ...headers, Prefer: 'return=representation' }, body: JSON.stringify({ answers }) });
  const saved = res.ok ? await res.json() : null;
  if (!Array.isArray(saved) || saved.length !== 1) throw new Error('The site manager could not be saved. Please try again.');
  return saved[0];
}

// The site manager's final paperwork from the event: the file goes to the client's Google Drive folder
// (Closing Events Paperwork), is listed on the client's record and is emailed (attached) to media@ and Wyn.
// Returns { record, emailed }.
async function uploadSiteManagerPaperwork(responseId, file, kind) {
  if (!responseId) throw new Error('Choose a client.');
  if (file.size > 10 * 1024 * 1024) throw new Error(file.name + ' is over 10 MB. Please upload a smaller copy.');
  const data = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1] || ''); r.onerror = () => reject(new Error('Could not read ' + file.name + '.')); r.readAsDataURL(file); });
  const res = await fetch(PB_URL + '/functions/v1/' + (kind === 'photo' ? 'site-manager-photos' : 'client-drive-sync'), { method: 'POST', headers: { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'upload_site_manager', response_id: responseId, filename: file.name, mime_type: file.type || 'application/octet-stream', data, kind: kind === 'photo' ? 'photo' : 'paperwork' }) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok || !out.ok || !out.record) throw new Error(out.error || 'The upload did not go through. Please try again.');
  return { record: out.record, emailed: !!out.emailed };
}

// ── "We've updated our booking system" email for clients booked in the old system ──
// One email to everyone on the booking: their venue code (the event date, like OCT-03-2027) and a button to the client portal.
const VENUE_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const CLIENT_PORTAL_URL = 'https://venue.northstarhouse.org/';
const venueCodeFor = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m && VENUE_MONTHS[+m[2] - 1] ? VENUE_MONTHS[+m[2] - 1] + '-' + m[3] + '-' + m[1] : ''; };
const escMail = (t) => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const joinAmp = (list) => list.length <= 1 ? (list[0] || 'there') : list.slice(0, -1).join(', ') + ' & ' + list[list.length - 1];
function buildPortalEmail(client, onlyEmail) {
  const code = venueCodeFor(client.eventDate);
  if (!code) return { error: 'This client has no event date yet, so there is no venue code to send.' };
  const isEmail = (x) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(String(x || '').trim());
  const people = (client.contacts || []).filter((c) => isEmail(c.email));
  if (!people.length && isEmail(client.email)) people.push({ full_name: '', email: client.email });
  if (onlyEmail) { const keep = people.filter((c) => String(c.email).trim().toLowerCase() === String(onlyEmail).trim().toLowerCase()); people.length = 0; if (keep.length) people.push(...keep); else if (isEmail(onlyEmail)) people.push({ full_name: '', email: onlyEmail }); }
  const to = [...new Set(people.map((c) => String(c.email).trim().toLowerCase()))];
  if (!to.length) return { error: 'There is no email address on file for this client.' };
  // First names: "Julia Yousif" -> Julia. A name written "Last, First" is turned around first.
  const firstOf = (full) => { const n = String(full || '').trim(); const w = (n.includes(',') ? n.split(',')[1] : n).trim().split(/\s+/)[0] || ''; return /^[A-Za-z][A-Za-z'.-]*$/.test(w) ? w : ''; };
  const seen = new Set(), names = [];
  people.forEach((c) => { const f = firstOf(c.full_name); if (f && !seen.has(f.toLowerCase())) { seen.add(f.toLowerCase()); names.push(f); } });
  const who = joinAmp(names);
  const yr = (String(client.eventDate || '').match(/^(\d{4})/) || [])[1] || '2027';
  const hello = names.length ? 'Hello ' + (names.length === 1 ? names[0] : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]) + ',' : 'Hello,';
  const subject = 'Introducing Your Updated North Star House Client Portal';
  const feats = [
    ['Manage Payments', 'View your payment schedule, check your remaining balance and make payments online.'],
    ['Upload Event Insurance', 'Submit your certificate of insurance directly through the portal.'],
    ['Complete Your Event Questionnaire', 'Provide important information about your event, vendors and arrangements.'],
    ['View Upcoming Appointments', 'Access information about your scheduled venue walk-through and other planning appointments.'],
    ['Manage Your Event Details', 'Review your event information and keep track of outstanding planning requirements.'],
    ['Communicate With Our Team', 'Send messages and questions directly through the portal.'],
    ['Personalize Your Legacy Brick', 'Submit your inscription details, if applicable.'],
  ];
  const p = (t) => '<p style="margin:0 0 18px;font-family:Helvetica,Arial,sans-serif;font-size:15px;color:#555;line-height:1.6;text-align:left;">' + t + '</p>';
  const h = (t) => '<h2 style="margin:8px 0 12px;font-family:Georgia,\'Times New Roman\',serif;font-size:19px;font-weight:400;color:#2a2420;text-align:left;">' + t + '</h2>';
  const html = '<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;">Meet our updated client portal: payments, insurance, your questionnaire and more in one place.</div>'
    + '<div style="background:#e6ded0;padding:32px 16px;font-family:Georgia,\'Times New Roman\',serif;"><div style="max-width:560px;margin:0 auto;background:#fdfbf7;overflow:hidden;"><div style="height:14px;background:#886c44;"></div><div style="padding:44px 40px 36px;text-align:center;">'
    + '<div style="font-family:Helvetica,Arial,sans-serif;font-size:12px;letter-spacing:1px;color:#886c44;font-weight:bold;margin-bottom:14px;">North Star House</div>'
    + '<h1 style="margin:0 0 24px;font-size:30px;font-weight:400;color:#2a2420;">Your Updated Client Portal</h1><div style="border-top:1px solid #e5ddcf;width:60%;margin:0 auto 24px;"></div>'
    + p(escMail(hello))
    + p('As we prepare for an exciting new year at North Star House, we&rsquo;re pleased to introduce our updated client portal! We&rsquo;ve made several improvements to simplify the planning process, improve communication and provide a central location for everything related to your upcoming event.')
    + '<div style="border-top:2px solid #886c44;margin:6px 0 20px;"></div>'
    + h('What You Can Do in Your Client Portal')
    + feats.map((f) => p('<strong style="color:#2a2420;">' + f[0] + ':</strong> ' + f[1])).join('')
    + '<div style="border:2px solid #886c44;padding:26px 20px 12px;margin:0 0 24px;text-align:center;background:#fdfbf7;">'
    + '<h2 style="margin:0 0 18px;font-family:Georgia,\'Times New Roman\',serif;font-size:19px;font-weight:400;color:#2a2420;text-align:center;">Accessing Your New Client Portal</h2>'
    + '<div style="margin:0 0 22px;padding:16px;background:#fff;border:1px solid #e5ddcf;text-align:center;"><div style="font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#888;margin-bottom:6px;">Your venue code is</div><div style="font-family:Helvetica,Arial,sans-serif;font-size:26px;font-weight:bold;letter-spacing:3px;color:#2a2420;">' + escMail(code) + '</div></div>'
    + '<a href="' + CLIENT_PORTAL_URL + '" style="display:inline-block;background:#886c44;color:#fff;text-decoration:none;font-family:Helvetica,Arial,sans-serif;font-weight:bold;font-size:15px;padding:16px 32px;margin:0 0 18px;">Access Your Client Portal</a></div>'
    + p('We encourage you to bookmark this page and refer to it throughout your planning process. Our goal is to make your experience with North Star House as organized, accessible and enjoyable as possible.')
    + p('Should you have any questions or need assistance accessing your portal, please don&rsquo;t hesitate to reach out.')
    + p('We&rsquo;re looking forward to celebrating with you in ' + escMail(yr) + ' and appreciate the opportunity to be part of your special occasion!')
    + p('<strong style="color:#2a2420;">Warmly,<br>The North Star House Team</strong>')
    + '</div></div></div>';
  const text = hello + '\n\nAs we prepare for an exciting new year at North Star House, we\u2019re pleased to introduce our updated client portal! We\u2019ve made several improvements to simplify the planning process, improve communication and provide a central location for everything related to your upcoming event.\n\nWhat You Can Do in Your Client Portal\n\n'
    + feats.map((f) => f[0] + ': ' + f[1]).join('\n\n')
    + '\n\nAccessing Your New Client Portal\n\nYour venue code is: ' + code + '\n\nClick here to access your client portal: ' + CLIENT_PORTAL_URL + '\n\nWe encourage you to bookmark this page and refer to it throughout your planning process. Our goal is to make your experience with North Star House as organized, accessible and enjoyable as possible.\n\nShould you have any questions or need assistance accessing your portal, please don\u2019t hesitate to reach out.\n\nWe\u2019re looking forward to celebrating with you in ' + yr + ' and appreciate the opportunity to be part of your special occasion!\n\nWarmly,\nThe North Star House Team';
  return { to, names, who, code, subject, html, text };
}

// Remember that it was sent (on the client's own record, beside the other checklist items), so nobody sends it twice by accident.
async function savePortalEmail(responseId, info) {
  if (!responseId) throw new Error('Choose a client.');
  const headers = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' };
  const resource = PB_URL + '/rest/v1/nsh_form_responses?id=eq.' + encodeURIComponent(responseId);
  const cur = await fetch(resource + '&select=id,form_id,answers', { headers });
  const rows = cur.ok ? await cur.json() : null;
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Client record is unavailable or you do not have permission to update it.');
  const checklist = { ...(rows[0].answers?.__venue_checklist || {}), portal_email: { sent_at: new Date().toISOString(), to: info.to } };
  const answers = { ...rows[0].answers, __venue_checklist: checklist };
  const res = await fetch(resource + '&form_id=eq.' + encodeURIComponent(rows[0].form_id), { method: 'PATCH', headers: { ...headers, Prefer: 'return=representation' }, body: JSON.stringify({ answers }) });
  const saved = res.ok ? await res.json() : null;
  if (!Array.isArray(saved) || saved.length !== 1) throw new Error('could not record it');
  return saved[0];
}

// Event-day times for billing: when the last guest actually left, and when the site manager left (they are often different).
// Saved on the client's own record beside the other checklist items. Times are 'HH:MM' (24 hour); empty clears one.
async function saveEventDay(responseId, times) {
  if (!responseId) throw new Error('Choose a client.');
  const headers = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' };
  const resource = PB_URL + '/rest/v1/nsh_form_responses?id=eq.' + encodeURIComponent(responseId);
  const cur = await fetch(resource + '&select=id,form_id,answers', { headers });
  const rows = cur.ok ? await cur.json() : null;
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Client record is unavailable or you do not have permission to update it.');
  const ok = (t) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || '')) ? String(t) : '');
  const day = { guests_out: ok(times.guests_out), sm_out: ok(times.sm_out), saved_at: new Date().toISOString() };
  const checklist = { ...(rows[0].answers?.__venue_checklist || {}) };
  if (day.guests_out || day.sm_out) checklist.event_day = day; else delete checklist.event_day;
  const answers = { ...rows[0].answers, __venue_checklist: checklist };
  const res = await fetch(resource + '&form_id=eq.' + encodeURIComponent(rows[0].form_id), { method: 'PATCH', headers: { ...headers, Prefer: 'return=representation' }, body: JSON.stringify({ answers }) });
  const saved = res.ok ? await res.json() : null;
  if (!Array.isArray(saved) || saved.length !== 1) throw new Error('The times could not be saved. Please try again.');
  return saved[0];
}

// A list of every upcoming wedding with a site manager dropdown on each, and an export.
function SiteManagersPage({ clients, today, onBack, onAssign }) {
  const [managers, setManagers] = React.useState(null);
  const [newName, setNewName] = React.useState('');
  const [busy, setBusy] = React.useState('');
  const [err, setErr] = React.useState('');
  const H = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' };
  const loadManagers = () => fetch(PB_URL + '/rest/v1/venue_site_managers?select=name&order=name', { headers: H }).then(r => r.ok ? r.json() : []).then(rows => setManagers((rows || []).map(x => x.name))).catch(() => setManagers([]));
  React.useEffect(() => { loadManagers(); }, []);
  const weddings = clients.filter(c => c.type === 'Wedding' && c.eventDate && c.eventDate >= today).sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const options = name => { const list = managers || []; return name && !list.includes(name) ? [name, ...list] : list; };
  async function assign(c, name) {
    setBusy(c.id); setErr('');
    try { await onAssign(c.id, name); } catch (e) { setErr(e.message || 'Could not save.'); } finally { setBusy(''); }
  }
  async function addManager(e) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setErr('');
    const r = await fetch(PB_URL + '/rest/v1/venue_site_managers', { method: 'POST', headers: { ...H, Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify({ name }) });
    if (!r.ok) { setErr('Could not add that name.'); return; }
    setNewName(''); loadManagers();
  }
  async function removeManager(name) {
    if (!window.confirm('Remove ' + name + ' from the list? Weddings already assigned to them keep their name.')) return;
    await fetch(PB_URL + '/rest/v1/venue_site_managers?name=eq.' + encodeURIComponent(name), { method: 'DELETE', headers: H });
    loadManagers();
  }
  function exportList() {
    const cell = v => { const t = String(v == null ? '' : v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const rows = [['Event date', 'Client', 'Event', 'Site manager', 'Phone', 'Email']].concat(weddings.map(c => [
      longDay(c.eventDate), c.name, c.type, c.siteManager || 'Unassigned',
      (c.contacts && c.contacts[0] && c.contacts[0].phone) || '', c.email || '',
    ]));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map(r => r.map(cell).join(',')).join(String.fromCharCode(10))], { type: 'text/csv' }));
    a.download = 'site-managers-' + today + '.csv';
    a.click();
  }
  const field = { padding: '7px 10px', border: '0.5px solid #e0d8cc', borderRadius: 8, fontSize: 13, fontFamily: 'inherit', background: '#fff' };
  return <div>
    <button className="vc-text-button" onClick={onBack} style={{marginBottom:12}}>← Back to clients</button>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap',marginBottom:6}}>
      <h2 style={{margin:0,fontFamily:'Cardo,Georgia,serif',fontSize:24}}>Assign Site Managers</h2>
      <span style={{display:'inline-flex',gap:10,alignItems:'center'}}><a onClick={openSamplePacket} style={{color:'#886c44',fontWeight:600,textDecoration:'underline',cursor:'pointer',fontSize:13}}>Preview with sample data</a><button onClick={exportList} disabled={!weddings.length} style={{background:'#886c44',color:'#fff',border:'none',borderRadius:8,padding:'8px 16px',fontWeight:600}}>Export list</button></span>
    </div>
    <p className="vc-muted" style={{marginTop:0}}>Every upcoming wedding. Choose a site manager for each one and it is saved to the client's profile.</p>
    {err && <p role="status" className="vc-pill alert">{err}</p>}
    <div style={{background:'#fff',border:'1px solid #eee7dd',borderRadius:12,overflowX:'auto'}}>
      {managers === null ? <p className="vc-muted" style={{padding:16}}>Loading…</p> : weddings.length === 0 ? <p className="vc-muted" style={{padding:16}}>No upcoming weddings.</p> :
        <table style={{width:'100%',borderCollapse:'collapse'}}>
          <thead><tr style={{textAlign:'left',color:'#888',fontSize:11,textTransform:'uppercase',letterSpacing:.4}}>{['Date','Couple','Site manager','Packet'].map(h => <th key={h} style={{padding:'10px 14px',borderBottom:'1px solid #eee7dd'}}>{h}</th>)}</tr></thead>
          <tbody>{weddings.map(c => <tr key={c.id} style={{borderBottom:'1px solid #f3eee5'}}>
            <td style={{padding:'10px 14px',whiteSpace:'nowrap'}}>{longDay(c.eventDate)}</td>
            <td style={{padding:'10px 14px',fontWeight:600}}>{c.name}</td>
            <td style={{padding:'10px 14px'}}><select value={c.siteManager || ''} disabled={busy === c.id} onChange={e => assign(c, e.target.value)} aria-label={'Site manager for ' + c.name} style={{...field,minWidth:170,color:c.siteManager?'#2a2420':'#999'}}>
              <option value="">Unassigned</option>
              {options(c.siteManager).map(n => <option key={n} value={n}>{n}</option>)}
            </select></td>
            <td style={{padding:'10px 14px',whiteSpace:'nowrap'}}><a onClick={() => openSitePacket(c)} style={{color:'#886c44',fontWeight:700,textDecoration:'underline',cursor:'pointer'}}>Print</a>{!c.surveyComplete && <span className="vc-muted" style={{marginLeft:8,fontSize:11}}>questionnaire not in yet</span>}</td>
          </tr>)}</tbody>
        </table>}
    </div>
    <div style={{marginTop:16}}>
      <div className="vc-label" style={{marginBottom:6}}>Site managers in the list</div>
      <div style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center'}}>
        {(managers || []).map(n => <span key={n} style={{display:'inline-flex',alignItems:'center',gap:6,background:'#f3ead9',color:'#6b5d4a',borderRadius:14,padding:'4px 10px',fontSize:12,fontWeight:600}}>{n}<a onClick={() => removeManager(n)} title={'Remove ' + n} style={{cursor:'pointer',color:'#b3402a'}}>✕</a></span>)}
        <form onSubmit={addManager} style={{display:'inline-flex',gap:6}}>
          <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Add a name" style={{...field,width:150}} />
          <button type="submit" style={{background:'none',border:'0.5px solid #e0d8cc',borderRadius:8,padding:'6px 12px',fontWeight:600,color:'#886c44'}}>Add</button>
        </form>
      </div>
    </div>
  </div>;
}

// The pre-booking form the couple filled in, shown question by question (read-only) in their file.
const PB_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', PB_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
function PreBookingFormView({ client, open, setOpen }) {
  const [fields, setFields] = React.useState(null);
  React.useEffect(() => {
    if (!open || fields || !client.sub?.form_id) return;
    fetch(PB_URL + '/rest/v1/nsh_forms?select=title,fields&id=eq.' + encodeURIComponent(client.sub.form_id), { headers: { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY } })
      .then(r => r.ok ? r.json() : []).then(rows => setFields(Array.isArray(rows?.[0]?.fields) ? rows[0].fields : [])).catch(() => setFields([]));
  }, [open]);
  const a = client.sub?.answers || {};
  const show = v => Array.isArray(v) ? v.filter(x => x !== '' && x != null).map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(', ') : (v && typeof v === 'object') ? Object.entries(v).filter(([, x]) => x !== '' && x != null).map(([k, x]) => k + ': ' + x).join(', ') : v === true ? 'Yes' : v === false ? 'No' : String(v ?? '').trim();
  const sections = [];
  (fields || []).forEach(f => {
    const value = show(a[f.id]);
    if (!value || f.type === 'heading' || f.type === 'divider') return;
    const name = f.section || 'Details';
    let sec = sections.find(x => x.name === name);
    if (!sec) { sec = { name, rows: [] }; sections.push(sec); }
    sec.rows.push({ label: f.label || f.id, value });
  });
  if (!client.sub?.answers) return null;
  return <div>
    {open && (fields === null ? <p className="vc-muted">Loading…</p> : !sections.length ? <p className="vc-muted">No answers on file.</p> : sections.map(sec => <div key={sec.name} style={{marginTop:12}}>
      <div style={{fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:1,color:'#886c44',marginBottom:6}}>{sec.name}</div>
      {sec.rows.map((r, i) => <div key={i} style={{display:'flex',gap:12,padding:'6px 0',borderTop:'1px solid #f0ebe2'}}><div style={{flex:'0 0 38%',color:'#888'}}>{r.label}</div><div style={{flex:1,whiteSpace:'pre-wrap',wordBreak:'break-word'}}>{r.value}</div></div>)}
    </div>))}
  </div>;
}

function InsuranceVerification({ client, onVerify }) {
  const [note,setNote] = React.useState(client.insuranceCheck?.note || '');
  const [editingNote,setEditingNote] = React.useState(false);
  const [saving,setSaving] = React.useState(false), [error,setError] = React.useState(''), [saved,setSaved] = React.useState(false);
  async function save(verified, nextNote) {
    if (saving) return;
    setSaving(true);setError('');setSaved(false);
    try { await onVerify(client.id,verified,nextNote===undefined?note:nextNote);setSaved(true);setEditingNote(false); }
    catch(e) { setError(e.message || 'Could not save insurance verification.'); }
    finally { setSaving(false); }
  }
  return <div>
    <p className="vc-muted" style={{marginTop:0}}>{client.insuranceUploadedAt ? 'Uploaded '+dateLabel(client.insuranceUploadedAt)+' by the client.' : client.insuranceVerified ? (client.insuranceCheck?.verified_at ? 'Verified '+dateLabel(client.insuranceCheck.verified_at)+'.' : 'Certificate received '+dateLabel(client.insuranceUploadedAt)+'.') : 'After reviewing the certificate, mark it verified here—even if it was received by email or in HoneyBook.'}</p>
    {client.insuranceUploadedAt && client.insuranceDriveUrl && <p><a href={client.insuranceDriveUrl} target="_blank" rel="noopener noreferrer">View in client folder on Google Drive ↗</a></p>}
    {!client.insuranceUploadedAt && client.sourceUrl && <p><a href={client.sourceUrl} target="_blank" rel="noopener noreferrer">Review documents in HoneyBook ↗</a></p>}
    {editingNote ? (
      <>
        <textarea aria-label="Insurance verification note" autoFocus value={note} onChange={e=>{setNote(e.target.value);setSaved(false);}} disabled={saving} maxLength={2000} rows={2} placeholder="For example: certificate received by email; reviewed coverage and event date." style={{display:'block',width:'100%',marginTop:4,border:'1px solid #ded7cb',borderRadius:7,padding:10,font:'inherit',resize:'vertical'}}/>
        <div style={{display:'flex',gap:8,marginTop:8}}>
          <button type="button" disabled={saving} onClick={()=>save(client.insuranceVerified,note)} style={{border:'none',borderRadius:7,padding:'7px 13px',background:'#886c44',color:'#fff',fontSize:12,fontWeight:600,opacity:saving?.6:1}}>{saving?'Saving…':'Save note'}</button>
          <button type="button" disabled={saving} onClick={()=>{setEditingNote(false);setNote(client.insuranceCheck?.note||'');}} style={{border:'1px solid #ded7cb',borderRadius:7,padding:'7px 13px',background:'#fff',color:'#6f685c',fontSize:12}}>Cancel</button>
        </div>
      </>
    ) : (
      <>
        {note && <div className="vc-note-box">{note}</div>}
        <button type="button" onClick={()=>setEditingNote(true)} style={{marginTop:8,border:'1px solid #e0d8cc',borderRadius:6,padding:'5px 10px',background:'#fff',color:'#886c44',fontSize:11,fontWeight:600}}>{note?'Edit note':'+ Add note'}</button>
      </>
    )}
    {!client.insuranceUploadedAt && <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',marginTop:12}}><button type="button" disabled={saving || !onVerify} onClick={()=>save(!client.insuranceVerified)} style={{border:client.insuranceVerified?'1px solid #ded7cb':'1px solid #886c44',borderRadius:7,padding:'9px 13px',background:client.insuranceVerified?'white':'#886c44',color:client.insuranceVerified?'#6f685c':'white',opacity:saving?.6:1}}>{saving?'Saving…':client.insuranceVerified?'Undo verification':'Mark insurance verified'}</button>{saved&&<span role="status" className="vc-muted">{client.insuranceVerified?'Verification saved.':'Verification removed.'}</span>}</div>}
    {error&&<p role="alert" style={{fontSize:12,color:'#a64f3c',marginBottom:0}}>{error}</p>}
  </div>;
}

// Clients booked before this system: payments received elsewhere are logged here by hand.
function ManualPayments({ client, onSave }) {
  const [amt,setAmt] = React.useState(''), [date,setDate] = React.useState(venueDateKey()), [note,setNote] = React.useState('');
  const [busy,setBusy] = React.useState(false), [err,setErr] = React.useState('');
  const list = (client.manualPayments || []).slice().sort((x, y) => String(x.date || '').localeCompare(String(y.date || '')));
  async function save(next) { setBusy(true); setErr(''); try { await onSave(client.id, next); } catch(e) { setErr(e.message || 'Could not save.'); } finally { setBusy(false); } }
  async function add(e) {
    e.preventDefault();
    const cents = Math.round(parseFloat(String(amt).replace(/[^0-9.]/g,'')) * 100);
    if (!(cents > 0)) { setErr('Enter the amount received.'); return; }
    const by = await fetch(PB_URL + '/rest/v1/rpc/app_session_name', { method:'POST', headers:{ apikey:PB_KEY, Authorization:'Bearer '+PB_KEY, 'Content-Type':'application/json' }, body:'{}' }).then(r => r.ok ? r.json() : '').catch(() => '');
    await save([...list, { id:String(Date.now()), cents, date, note, by: typeof by === 'string' ? by : '' }]);
    setAmt(''); setNote('');
  }
  const inp = {border:'1px solid #ded7cb',borderRadius:7,padding:'8px 10px',font:'inherit',background:'#fff'};
  return <div style={{marginTop:14,paddingTop:12,borderTop:'1px solid #eee7dd'}}>
    <div className="vc-label" style={{marginBottom:6}}>Payments received (logged by hand)</div>
    {list.length===0 ? <p className="vc-muted" style={{margin:'0 0 8px'}}>None logged yet. Add a payment when one comes in; it is applied to the next unpaid payment.</p> : list.map(p => <div key={p.id} className="vc-line" style={{justifyContent:'space-between'}}>
      <span>{amount(p.cents,'USD')} · {dateLabel(p.date)}{p.note?' · '+p.note:''}</span>
      <button type="button" disabled={busy} onClick={()=>{ if (window.confirm('Remove this logged payment?')) save(list.filter(x=>x.id!==p.id)); }} style={{border:'none',background:'none',color:'#a64f3c',fontSize:12}}>Remove</button>
    </div>)}
    <form onSubmit={add} style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',marginTop:8}}>
      <input aria-label="Amount received" inputMode="decimal" placeholder="Amount ($)" value={amt} onChange={e=>setAmt(e.target.value)} style={{...inp,width:120}}/>
      <input aria-label="Date received" type="date" value={date} onChange={e=>setDate(e.target.value)} style={inp}/>
      <input aria-label="Note" placeholder="Note (optional)" value={note} onChange={e=>setNote(e.target.value)} style={{...inp,flex:1,minWidth:140}}/>
      <button type="submit" disabled={busy} style={{border:'none',borderRadius:7,padding:'9px 14px',background:'#886c44',color:'#fff',fontSize:12,fontWeight:600}}>{busy?'Saving…':'Log payment'}</button>
    </form>
    {err&&<p role="alert" style={{fontSize:12,color:'#a64f3c',marginBottom:0}}>{err}</p>}
  </div>;
}

// The answers to any form, question by question, using the form's own questions and section headings.
function FormAnswers({ formId, answers }) {
  const [fields, setFields] = React.useState(null);
  React.useEffect(() => {
    let off = false;
    fetch(PB_URL + '/rest/v1/nsh_forms?select=fields&id=eq.' + encodeURIComponent(formId), { headers: { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY } })
      .then(r => r.ok ? r.json() : []).then(rows => { if (!off) setFields(Array.isArray(rows?.[0]?.fields) ? rows[0].fields : []); }).catch(() => { if (!off) setFields([]); });
    return () => { off = true; };
  }, [formId]);
  const show = v => Array.isArray(v) ? v.filter(x => x !== '' && x != null).map(String).join(', ') : v === true ? 'Yes' : v === false ? 'No' : String(v ?? '').trim();
  const sections = [];
  (fields || []).forEach(f => {
    const value = show((answers || {})[f.id]);
    if (!value || f.type === 'heading' || f.type === 'divider') return;
    const name = f.section || 'Answers';
    let sec = sections.find(x => x.name === name);
    if (!sec) { sec = { name, rows: [] }; sections.push(sec); }
    sec.rows.push({ label: f.label || f.id, value });
  });
  if (fields === null) return <p className="vc-muted" style={{margin:0}}>Loading…</p>;
  if (!sections.length) return <p className="vc-muted" style={{margin:0}}>No answers yet.</p>;
  return <div>{sections.map(sec => <div key={sec.name} style={{marginTop:10}}>
    <div style={{fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:1,color:'#886c44',marginBottom:6}}>{sec.name}</div>
    {sec.rows.map((r, i) => <div key={i} style={{display:'flex',gap:12,padding:'6px 0',borderTop:'1px solid #f0ebe2'}}><div style={{flex:'0 0 38%',color:'#888'}}>{r.label}</div><div style={{flex:1,whiteSpace:'pre-wrap',wordBreak:'break-word'}}>{r.value}</div></div>)}
  </div>)}</div>;
}
const QUESTIONNAIRE_FORM = 'e9be06b9-6788-41bc-a78a-28e02b8b749a', FEEDBACK_FORM = '5ebe4961-d50e-47f1-9071-e81c2ada6233', FEEDBACK_EMAIL_FIELD = 'w2yhaoaf';

// One row per requirement (pre-booking form, insurance, wedding brick): its name, whether it is done, and click to expand.
function ExpandRow({ id, title, pill, tone, open, onToggle, children }) {
  return <div id={id} style={{borderTop:'1px solid #f0ebe2'}}>
    <button type="button" onClick={onToggle} aria-expanded={!!open} style={{display:'flex',width:'100%',alignItems:'center',gap:10,background:'none',border:0,padding:'11px 2px',textAlign:'left'}}>
      <span style={{flex:1,fontWeight:600,color:'#2a2420',fontSize:14}}>{title}</span>
      <span className={'vc-pill '+tone} style={{display:'inline-block',width:124,textAlign:'center',boxSizing:'border-box',whiteSpace:'nowrap'}}>{pill}</span>
      <span aria-hidden="true" style={{color:'#886c44',fontSize:13,width:14,textAlign:'center'}}>{open ? '▾' : '▸'}</span>
    </button>
    {open && <div style={{padding:'0 2px 14px'}}>{children}</div>}
  </div>;
}
function RequirementsGroup({ client, onVerify, formOpen, setFormOpen, onDelete }) {
  const [insOpen, setInsOpen] = React.useState(false), [brickOpen, setBrickOpen] = React.useState(false);
  const [preOpen, setPreOpen] = React.useState(false), [postOpen, setPostOpen] = React.useState(false);
  // The post-event (final feedback) response, matched to the couple by the email they gave on it.
  const [feedback, setFeedback] = React.useState(undefined);
  React.useEffect(() => {
    let off = false;
    const emails = [...new Set([client.email, ...(client.contacts || []).map(c => c.email)].filter(Boolean).map(e => String(e).trim().toLowerCase().replace(/[,()"]/g, '')))];
    if (!emails.length) { setFeedback(null); return; }
    const or = '(' + emails.map(e => 'answers->>' + FEEDBACK_EMAIL_FIELD + '.ilike.' + e).join(',') + ')';
    fetch(PB_URL + '/rest/v1/nsh_form_responses?select=answers,created_at&form_id=eq.' + FEEDBACK_FORM + '&order=created_at.desc&limit=1&or=' + encodeURIComponent(or), { headers: { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY } })
      .then(r => r.ok ? r.json() : []).then(rows => { if (!off) setFeedback(rows && rows[0] ? rows[0] : null); }).catch(() => { if (!off) setFeedback(null); });
    return () => { off = true; };
  }, [client.id]);
  const hbAnswered = (client.hbQa || []).filter(x => String(x.answer || '').trim());
  const pre = client.surveyComplete ? ['Complete', 'good'] : client.surveySent ? ['Sent', ''] : ['Not sent', client.days !== null && client.days <= 60 ? 'alert' : ''];
  const post = feedback ? ['Received', 'good'] : client.feedbackSentAt ? ['Sent', ''] : (client.days !== null && client.days > 0) ? ['After the event', ''] : ['Not sent', 'alert'];
  const hasForm = !!client.sub?.answers && Object.keys(client.sub.answers).some(k => !k.startsWith('__'));
  const missingPb = hasForm && !client.nativeAgreement && !client.hb && !client.isPast && missingPrebookingItems(client).some(i => !i.optional);
  const brickDone = !!client.brickLines?.some(l => String(l).trim());
  return <div className="vc-modal-section">
    <div className="vc-modal-section-title">Forms &amp; Requirements</div>
    {client.sub?.answers && <ExpandRow id="vc-prebooking" title="Pre-booking form" tone={missingPb ? 'alert' : hasForm ? 'good' : ''} pill={missingPb ? 'Missing details' : hasForm ? 'Filled out' : 'Imported record'} open={formOpen} onToggle={() => setFormOpen(!formOpen)}>
      <PreBookingFormView client={client} open={formOpen} setOpen={setFormOpen}/>
      {!client.nativeAgreement&&!client.hb&&!client.isPast&&<RequestDetailsButton client={client}/>}
    </ExpandRow>}
    <ExpandRow id="vc-insurance" title="Insurance" tone={client.insuranceVerified ? 'good' : 'alert'} pill={client.insuranceVerified ? 'Verified' : 'Not verified'} open={insOpen} onToggle={() => setInsOpen(!insOpen)}>
      <InsuranceVerification client={client} onVerify={onVerify}/>
    </ExpandRow>
    {client.type === 'Wedding' && <ExpandRow id="vc-brick" title="Wedding brick" tone={brickDone ? 'good' : 'alert'} pill={brickDone ? 'Submitted' : 'Not submitted'} open={brickOpen} onToggle={() => setBrickOpen(!brickOpen)}>
      {brickDone ? <><div style={{fontFamily:'Cardo,Georgia,serif',letterSpacing:2,lineHeight:1.9,background:'#faf8f3',border:'1px solid #eee7dd',borderRadius:7,padding:'10px 14px'}}>{client.brickLines.map((l,i) => <div key={i}>{l || ' '}</div>)}</div>{client.brickSubmittedAt && <p className="vc-muted" style={{marginBottom:0}}>Submitted {dateLabel(client.brickSubmittedAt.slice(0,10))}</p>}</> : <p className="vc-muted" style={{margin:0}}>The client chooses 3 lines of up to 20 characters on their event page.</p>}
    </ExpandRow>}
    <ExpandRow id="vc-preevent" title="Pre-event form" tone={pre[1]} pill={pre[0]} open={preOpen} onToggle={() => setPreOpen(!preOpen)}>
      {client.questionnaire ? <FormAnswers formId={QUESTIONNAIRE_FORM} answers={client.questionnaire}/>
        : hbAnswered.length ? <div>{hbAnswered.map((x, i) => <div key={i} style={{display:'flex',gap:12,padding:'6px 0',borderTop:'1px solid #f0ebe2'}}><div style={{flex:'0 0 38%',color:'#888'}}>{x.label}</div><div style={{flex:1,whiteSpace:'pre-wrap',wordBreak:'break-word'}}>{String(x.answer)}</div></div>)}</div>
        : <p className="vc-muted" style={{margin:0}}>{client.surveySent ? 'Sent. The couple fills it in on their event page.' : 'Not sent yet. The couple fills it in on their event page.'}</p>}
    </ExpandRow>
    <ExpandRow id="vc-postevent" title="Post-event form" tone={post[1]} pill={post[0]} open={postOpen} onToggle={() => setPostOpen(!postOpen)}>
      {feedback ? <><FormAnswers formId={FEEDBACK_FORM} answers={feedback.answers}/><p className="vc-muted" style={{marginBottom:0}}>Received {dateLabel(String(feedback.created_at).slice(0,10))}</p></>
        : <p className="vc-muted" style={{margin:0}}>{client.feedbackSentAt ? 'The feedback form was sent ' + dateLabel(String(client.feedbackSentAt).slice(0,10)) + '. No response yet.' : 'The feedback form is emailed to the couple after their event.'}</p>}
    </ExpandRow>
  </div>;
}

// The post-event (final feedback) response, matched to the couple by the email they gave on it. Reports what it found
// to the timeline (onFound) so the step can show Received / Sent.
function PostEventFeedback({ client, onFound }) {
  const [feedback, setFeedback] = React.useState(undefined);
  React.useEffect(() => {
    let off = false;
    const emails = [...new Set([client.email, ...(client.contacts || []).map(c => c.email)].filter(Boolean).map(e => String(e).trim().toLowerCase().replace(/[,()"]/g, '')))];
    if (!emails.length) { setFeedback(null); onFound && onFound(null); return; }
    const or = '(' + emails.map(e => 'answers->>' + FEEDBACK_EMAIL_FIELD + '.ilike.' + e).join(',') + ')';
    fetch(PB_URL + '/rest/v1/nsh_form_responses?select=answers,created_at&form_id=eq.' + FEEDBACK_FORM + '&order=created_at.desc&limit=1&or=' + encodeURIComponent(or), { headers: { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY } })
      .then(r => r.ok ? r.json() : []).then(rows => { if (off) return; const f = rows && rows[0] ? rows[0] : null; setFeedback(f); onFound && onFound(f); }).catch(() => { if (!off) { setFeedback(null); onFound && onFound(null); } });
    return () => { off = true; };
  }, [client.id]);
  if (feedback === undefined) return <p className="vc-muted" style={{margin:0}}>Loading…</p>;
  return feedback ? <><FormAnswers formId={FEEDBACK_FORM} answers={feedback.answers}/><p className="vc-muted" style={{marginBottom:0}}>Received {dateLabel(String(feedback.created_at).slice(0,10))}</p></>
    : <p className="vc-muted" style={{margin:0}}>{client.feedbackSentAt ? 'The feedback form was sent ' + dateLabel(String(client.feedbackSentAt).slice(0,10)) + '. No response yet.' : 'The feedback form is emailed to the couple after their event.'}</p>;
}

// Staff edit the pre-booking form answers (the couple's own submission). Saved onto the same record as the event name and
// type (nsh_form_responses.answers); keys that start with __ (name, type, checklist, payments...) are never touched here
// except the event name and type, which are included at the top.
async function saveFormAnswers(id, changes) {
  const H = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' };
  const cur = await fetch(PB_URL + '/rest/v1/nsh_form_responses?select=answers&id=eq.' + id, { headers: H }).then(r => r.ok ? r.json() : Promise.reject(new Error('Could not load the client.')));
  if (!cur[0]) throw new Error('Client not found.');
  const answers = { ...(cur[0].answers || {}) };
  Object.keys(changes).forEach(k => {
    const v = changes[k];
    if (v === '' || v == null || (Array.isArray(v) && !v.length)) delete answers[k]; else answers[k] = v;
  });
  const r = await fetch(PB_URL + '/rest/v1/nsh_form_responses?id=eq.' + id, { method: 'PATCH', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify({ answers }) });
  if (!r.ok) throw new Error('Could not save the form info.');
  const rows = await r.json();
  if (!rows[0]) throw new Error('Could not save the form info. Try signing out and back in.');
  return rows[0];
}

function PreBookingEditor({ client, onSave, onClose }) {
  const [fields, setFields] = React.useState(null);
  const [edits, setEdits] = React.useState({});
  const [busy, setBusy] = React.useState(false), [err, setErr] = React.useState('');
  const a = client.sub?.answers || {};
  React.useEffect(() => {
    if (!client.sub?.form_id) { setFields([]); return; }
    fetch(PB_URL + '/rest/v1/nsh_forms?select=fields&id=eq.' + encodeURIComponent(client.sub.form_id), { headers: { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY } })
      .then(r => r.ok ? r.json() : []).then(rows => setFields(Array.isArray(rows?.[0]?.fields) ? rows[0].fields : [])).catch(() => setFields([]));
  }, []);
  const asText = v => Array.isArray(v) ? v.map(x => typeof x === 'object' ? JSON.stringify(x) : String(x)).join(', ') : (v && typeof v === 'object') ? JSON.stringify(v) : v === true ? 'Yes' : v === false ? 'No' : v == null ? '' : String(v);
  const get = k => (k in edits ? edits[k] : asText(a[k]));
  const set = (k, v) => setEdits(prev => ({ ...prev, [k]: v }));
  const inputStyle = { width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid #d9cfbe', borderRadius: 6, fontSize: 14, fontFamily: 'inherit' };
  const sections = [];
  (fields || []).forEach(f => {
    if (f.type === 'heading' || f.type === 'divider') return;
    const name = f.section || 'Details';
    let sec = sections.find(x => x.name === name);
    if (!sec) { sec = { name, rows: [] }; sections.push(sec); }
    sec.rows.push(f);
  });
  const control = f => {
    const orig = a[f.id], v = get(f.id), plain = !(orig && typeof orig === 'object' && !Array.isArray(orig));
    if (!plain) return <div className="vc-muted" style={{fontSize:13}}>{asText(orig)} (set up another way, so it can't be edited here)</div>;
    if (f.type === 'long_text') return <textarea rows={3} value={v} onChange={e => set(f.id, e.target.value)} style={inputStyle}/>;
    if (f.type === 'date') return <input type="date" value={v} onChange={e => set(f.id, e.target.value)} style={inputStyle}/>;
    if (Array.isArray(f.options) && f.options.length && !Array.isArray(orig)) {
      const opts = f.options.map(o => typeof o === 'object' ? (o.label || o.value) : o);
      return <select value={v} onChange={e => set(f.id, e.target.value)} style={inputStyle}><option value=""></option>{v && opts.indexOf(v) === -1 && <option value={v}>{v}</option>}{opts.map(o => <option key={o} value={o}>{o}</option>)}</select>;
    }
    return <input type="text" value={v} onChange={e => set(f.id, e.target.value)} style={inputStyle}/>;
  };
  async function save() {
    setBusy(true); setErr('');
    try {
      const changes = {};
      Object.keys(edits).forEach(k => {
        const orig = a[k], val = edits[k];
        if (val === asText(orig)) return;
        changes[k] = Array.isArray(orig) ? val.split(',').map(x => x.trim()).filter(Boolean) : (typeof orig === 'boolean' ? val : val.trim());
      });
      if (Object.keys(changes).length) await onSave(client.id, changes);
      onClose();
    } catch (e) { setErr(e.message || 'Could not save.'); setBusy(false); }
  }
  return <div role="dialog" aria-modal="true" aria-label="Edit pre-booking form info" onClick={e => { if (e.target === e.currentTarget) onClose(); }} style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.45)',zIndex:3000,display:'flex',alignItems:'center',justifyContent:'center',padding:16}}>
    <div style={{background:'#fff',borderRadius:12,maxWidth:640,width:'100%',maxHeight:'90vh',overflowY:'auto',padding:'20px 24px'}}>
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:4}}><h3 style={{margin:0,fontFamily:'Cardo,Georgia,serif',fontSize:22,color:'#2a2420'}}>Edit form info</h3><button type="button" onClick={onClose} style={{border:'none',background:'none',color:'#886c44',fontWeight:600,fontSize:14,cursor:'pointer'}}>Close ×</button></div>
      <p className="vc-muted" style={{marginTop:0}}>Changes are saved on {client.name}'s record. Changing an email or name here does not change who a contract or the portal email was already sent to.</p>
      <div style={{fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:1,color:'#886c44',margin:'14px 0 6px'}}>Event</div>
      <label style={{display:'block',fontSize:12,color:'#888',marginBottom:3}}>Event name (empty goes back to the original name)</label>
      <input type="text" value={get('__event_name')} onChange={e => set('__event_name', e.target.value)} style={inputStyle}/>
      <label style={{display:'block',fontSize:12,color:'#888',margin:'10px 0 3px'}}>Event type</label>
      <select value={get('__event_type')} onChange={e => set('__event_type', e.target.value)} style={inputStyle}><option value="">Automatic (from the form)</option>{EVENT_TYPE_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}</select>
      {fields === null ? <p className="vc-muted">Loading the form…</p> : sections.map(sec => <div key={sec.name}>
        <div style={{fontSize:11,fontWeight:700,textTransform:'uppercase',letterSpacing:1,color:'#886c44',margin:'18px 0 6px'}}>{sec.name}</div>
        {sec.rows.map(f => <div key={f.id} style={{marginBottom:10}}><label style={{display:'block',fontSize:12,color:'#888',marginBottom:3}}>{f.label || f.id}</label>{control(f)}</div>)}
      </div>)}
      {err && <p role="alert" style={{color:'#a04545',fontSize:13}}>{err}</p>}
      <div style={{display:'flex',gap:10,justifyContent:'flex-end',marginTop:18}}>
        <button type="button" onClick={onClose} disabled={busy} style={{background:'#fff',color:'#886c44',border:'1px solid #886c44',borderRadius:8,padding:'9px 18px',fontWeight:600,cursor:'pointer'}}>Cancel</button>
        <button type="button" onClick={save} disabled={busy || !Object.keys(edits).length} style={{background:'#886c44',color:'#fff',border:'none',borderRadius:8,padding:'9px 22px',fontWeight:600,cursor:'pointer',opacity:busy||!Object.keys(edits).length?0.6:1}}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </div>
  </div>;
}


export const EVENT_TYPE_OPTIONS =['Wedding', 'Private Event', 'Public Event', 'Non-Profit Event', 'Memorial', 'Corporate Event', 'Other'];
// Staff can set the event type by hand (answers.__event_type); empty goes back to the type worked out from the form.
async function saveEventType(id, type) {
  const H = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' };
  const cur = await fetch(PB_URL + '/rest/v1/nsh_form_responses?select=answers&id=eq.' + id, { headers: H }).then(r => r.ok ? r.json() : Promise.reject(new Error('Could not load the client.')));
  if (!cur[0]) throw new Error('Client not found.');
  const answers = { ...(cur[0].answers || {}) };
  if (type) answers.__event_type = type; else delete answers.__event_type;
  const r = await fetch(PB_URL + '/rest/v1/nsh_form_responses?id=eq.' + id, { method: 'PATCH', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify({ answers }) });
  if (!r.ok) throw new Error('Could not save the event type.');
  const rows = await r.json();
  if (!rows[0]) throw new Error('Could not save the event type. Try signing out and back in.');
  return rows[0];
}

async function saveEventName(id, name) {
  const H = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' };
  const cur = await fetch(PB_URL + '/rest/v1/nsh_form_responses?select=answers&id=eq.' + id, { headers: H }).then(r => r.ok ? r.json() : Promise.reject(new Error('Could not load the client.')));
  if (!cur[0]) throw new Error('Client not found.');
  const answers = { ...(cur[0].answers || {}) };
  if (name) answers.__event_name = name; else delete answers.__event_name;
  const r = await fetch(PB_URL + '/rest/v1/nsh_form_responses?id=eq.' + id, { method: 'PATCH', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify({ answers }) });
  if (!r.ok) throw new Error('Could not save the name.');
  const rows = await r.json();
  return rows[0];
}

// In a client's View details: choose the site manager (same list and saved the same way as the Assign Site Managers page).
function SiteManagerPicker({ client, onAssign, bare }) {
  const [managers, setManagers] = React.useState(null), [busy, setBusy] = React.useState(false), [msg, setMsg] = React.useState(null);
  React.useEffect(() => { fetch(PB_URL + '/rest/v1/venue_site_managers?select=name&order=name', { headers: { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY } }).then(r => r.ok ? r.json() : []).then(rows => setManagers((rows || []).map(x => x.name))).catch(() => setManagers([])); }, []);
  const names = (managers || []).slice(); if (client.siteManager && names.indexOf(client.siteManager) === -1) names.unshift(client.siteManager);
  return <div className={bare ? '' : 'vc-modal-section'}>
    {bare ? <div style={{fontSize:12,fontWeight:600,color:'#555',marginBottom:6}}>Site manager</div> : <div className="vc-modal-section-title"><span>Site manager</span>{client.siteManager ? <span className="vc-pill good">{client.siteManager}</span> : <span className="vc-pill alert">Unassigned</span>}</div>}
    <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap'}}>
      <select value={client.siteManager || ''} disabled={busy || managers === null} aria-label={'Site manager for ' + client.name} onChange={async e => { setBusy(true); setMsg(null); try { await onAssign(client.id, e.target.value); setMsg({ bad: false, text: e.target.value ? 'Saved.' : 'Site manager removed.' }); } catch (err) { setMsg({ bad: true, text: err.message || 'Could not save.' }); } finally { setBusy(false); } }}
        style={{border:'1px solid #ded7cb',background:'#fff',borderRadius:7,padding:'8px 10px',fontSize:13,minWidth:200}}>
        <option value="">{managers === null ? 'Loading…' : 'Unassigned'}</option>
        {names.map(n => <option key={n} value={n}>{n}</option>)}
      </select>
      {busy && <span className="vc-muted">Saving…</span>}
      {msg && <span role="status" style={{fontSize:12,color:msg.bad?'#b3261e':'#2e7d32'}}>{msg.text}</span>}
    </div>
  </div>;
}

// Event-day out times: an hour (10 AM through 11 PM; events end by 11 PM) and minutes limited to
// 00 / 15 / 30 / 45. Value is "HH:MM" (24h); an existing off-grid value stays listed.
const OUT_HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const OUT_MINUTES = ['00', '15', '30', '45'];
const outHourLabel = h => ((h % 12) || 12) + ' ' + (h >= 12 ? 'PM' : 'AM');
function OutTimeSelect({ value, onChange, style, label }) {
  const [hh, mm] = (value || '').slice(0, 5).split(':');
  const hour = hh ? parseInt(hh, 10) : '';
  const minute = mm || '00';
  const hours = hour !== '' && !OUT_HOURS.includes(hour) ? [hour, ...OUT_HOURS] : OUT_HOURS;
  const minutes = OUT_MINUTES.includes(minute) ? OUT_MINUTES : [minute, ...OUT_MINUTES];
  const set = (h, m) => onChange(h === '' ? '' : String(h).padStart(2, '0') + ':' + m);
  const sel = { ...style, width: 'auto', minWidth: 0 };
  return <span style={{display:'inline-flex',alignItems:'center',gap:4}}>
    <select aria-label={label + ' hour'} value={hour} onChange={e => set(e.target.value === '' ? '' : parseInt(e.target.value, 10), minute)} style={sel}>
      <option value="">Hour</option>
      {hours.map(h => <option key={h} value={h}>{outHourLabel(h)}</option>)}
    </select>
    <span aria-hidden="true" style={{color:'#999'}}>:</span>
    <select aria-label={label + ' minutes'} value={minute} onChange={e => set(hour === '' ? 22 : hour, e.target.value)} style={sel}>
      {minutes.map(m => <option key={m} value={m}>{m}</option>)}
    </select>
  </span>;
}

function ClientDetail({ client, onClose, onDelete, onRename, onRetype, onSaveAnswers, onAssignSite, onSaveEventDay, onSavePortalEmail, onUploadPaperwork, onVerify, onSavePayments, onOrderSaved, agreementApi, onContractsChange, messages, onHandleMessage }) {
  const ref = React.useRef(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [typeEdit, setTypeEdit] = React.useState(false);
  const [formEdit, setFormEdit] = React.useState(false);
  const [agrOpen, setAgrOpen] = React.useState(false);
  const [smBusy, setSmBusy] = React.useState(false);
  const [smMsg, setSmMsg] = React.useState(null);
  const [dayTimes, setDayTimes] = React.useState({ guests_out: client.eventDay?.guests_out || '', sm_out: client.eventDay?.sm_out || '' });
  const [dayBusy, setDayBusy] = React.useState(false);
  const [dayMsg, setDayMsg] = React.useState(null);
  const [mailBusy, setMailBusy] = React.useState(false);
  // Opens the email exactly as the client will get it, with who it goes to, without sending anything.
  function previewPortalEmail() {
    const t = buildPortalEmail(client);
    if (t.error) { alert(t.error); return; }
    const w = window.open('', '_blank');
    if (!w) { alert('Allow pop-ups to see the preview.'); return; }
    w.document.open();
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Preview: ' + escMail(t.subject) + '</title></head><body style="margin:0;font-family:Helvetica,Arial,sans-serif;">'
      + '<div style="background:#fff;border-bottom:1px solid #ddd;padding:10px 16px;font-size:13px;color:#555;"><strong>To:</strong> ' + escMail(t.to.join(', ')) + ' &nbsp;·&nbsp; <strong>From:</strong> venue@northstarhouse.org &nbsp;·&nbsp; <strong>Subject:</strong> ' + escMail(t.subject) + '</div>'
      + t.html + '</body></html>');
    w.document.close();
  }
  async function sendPortalEmail() {
    if (mailBusy) return;
    const t = buildPortalEmail(client);
    if (t.error) { alert(t.error); return; }
    const prior = client.portalEmail && client.portalEmail.sent_at;
    const ask = (prior ? 'This was already sent on ' + dateLabel(prior) + '. Send it again to ' : 'Email the client portal link and venue code to ') + t.who + ' (' + t.to.join(', ') + ')? Their venue code is ' + t.code + '.';
    if (!window.confirm(ask)) return;
    setMailBusy(true);
    try {
      const r = await fetch(PB_URL + '/functions/v1/send-email', { method: 'POST', headers: { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: t.to, subject: t.subject, body: t.text, html: t.html, sender: 'North Star House', fromEmail: 'venue@northstarhouse.org' }) });
      if (!r.ok) throw new Error('The email could not be sent. Please try again.');
      fetch(PB_URL + '/rest/v1/activity_log', { method: 'POST', headers: { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ description: 'Client Portal Email Sent: ' + t.who + ' (' + t.code + ')', action: 'client_portal_email', tag: 'Venue Rentals' }) }).catch(() => {});
      let recorded = true;
      try { if (onSavePortalEmail) await onSavePortalEmail(client.id, { to: t.to }); } catch (e) { recorded = false; }
      alert('Sent to ' + t.to.join(', ') + '.' + (recorded ? '' : ' (It could not be marked as sent on their profile.)'));
    } catch (e) { alert(e.message || 'The email could not be sent.'); } finally { setMailBusy(false); }
  }
  // Sends the portal link and venue code again to one person who has not signed yet, and files it in the email history.
  async function resendPortalAccess(name, email) {
    if (mailBusy) return;
    const mail = email || ((client.contacts || []).find(c => String(c.full_name || '').trim().toLowerCase() === String(name || '').trim().toLowerCase()) || {}).email;
    if (!mail) { alert('There is no email address on file for ' + (name || 'this person') + '.'); return; }
    const t = buildPortalEmail(client, mail);
    if (t.error) { alert(t.error); return; }
    if (!window.confirm('Resend portal access to ' + (name || t.who) + ' (' + t.to.join(', ') + ')? Their venue code is ' + t.code + '.')) return;
    setMailBusy(true);
    try {
      const H = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' };
      const r = await fetch(PB_URL + '/functions/v1/send-email', { method: 'POST', headers: H, body: JSON.stringify({ to: t.to, subject: t.subject, body: t.text, html: t.html, sender: 'North Star House', fromEmail: 'venue@northstarhouse.org' }) });
      if (!r.ok) throw new Error('The email could not be sent. Please try again.');
      const stamp = new Date().toISOString();
      fetch(PB_URL + '/rest/v1/venue_messages', { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ event_uid: 'client:' + client.id, event_title: client.name, subject: 'Portal access resent to ' + (name || t.to[0]), body: t.text, from_name: 'North Star House', from_email: 'venue@northstarhouse.org', direction: 'outgoing', handled_at: stamp }) }).catch(() => {});
      fetch(PB_URL + '/rest/v1/activity_log', { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ description: 'Portal access resent to ' + (name || t.to[0]) + ' (' + t.code + ')', action: 'client_portal_email', tag: 'Venue Rentals' }) }).catch(() => {});
      alert('Sent to ' + t.to.join(', ') + '.');
    } catch (e) { alert(e.message || 'The email could not be sent.'); } finally { setMailBusy(false); }
  }
  const [tl, setTl] = React.useState({ tour: null, sentAt: null, loaded: false });
  // The tour and the "client guide + pre-booking form" email, found by the couple's email addresses.
  React.useEffect(() => {
    let off = false;
    const emails = [...new Set([client.email, ...(client.contacts || []).map(c => c.email)].filter(Boolean).map(e => String(e).trim().toLowerCase().replace(/[,()"]/g, '')))];
    if (!emails.length) { setTl({ tour: null, sentAt: null, loaded: true }); return; }
    const H = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY };
    const get = url => fetch(PB_URL + url, { headers: H }).then(r => r.ok ? r.json() : []).catch(() => []);
    Promise.all([
      get('/rest/v1/estate_tours?select=date,status,guide_name,prebooking_form_sent_at&status=eq.booked&order=date.desc&limit=5&or=' + encodeURIComponent('(' + emails.map(e => 'visitor_email.ilike.' + e).join(',') + ')')),
      get('/rest/v1/prebooking_form_sends?select=sent_at&order=sent_at.desc&limit=1&or=' + encodeURIComponent('(' + emails.map(e => 'email.ilike.' + e).join(',') + ')')),
      get('/rest/v1/prebooking_manual_sends?select=sent_at&order=sent_at.desc&limit=1&or=' + encodeURIComponent('(' + emails.map(e => 'email.ilike.' + e).join(',') + ')')),
      get('/rest/v1/nsh_form_responses?select=created_at&form_id=eq.' + FEEDBACK_FORM + '&order=created_at.desc&limit=1&or=' + encodeURIComponent('(' + emails.map(e => 'answers->>' + FEEDBACK_EMAIL_FIELD + '.ilike.' + e).join(',') + ')')),
    ]).then(([tours, sends, manual, fb]) => {
      if (off) return;
      setTl({ feedbackAt: fb[0]?.created_at || null, tour: tours[0] || null, sentAt: sends[0]?.sent_at || manual[0]?.sent_at || (tours.find(t => t.prebooking_form_sent_at) || {}).prebooking_form_sent_at || null, loaded: true });
    });
    return () => { off = true; };
  }, [client.id]);
  const today = venueDateKey();
  const steps = [];
  const step = (label, done, when, extra, late, body) => steps.push({ key: 's' + steps.length + ':' + label, label, done: !!done, when, extra, late: !!late, body: body || null });
  const [openStep, setOpenStep] = React.useState(null);
  const contractBody = !agreementApi ? null : client.legacy ? <p className="vc-muted" style={{margin:0}}>Booked before this system. The signed agreement is on file, so nothing is managed here.</p> : <ContractManager client={client} api={agreementApi} onChange={onContractsChange}/>;
  const nextUnpaid = (client.schedule || []).find(x => !x.paid);
  // Each payment's own step: Paid, or (for the next payment due) mark it paid / log a payment. Payments apply in order.
  const paymentBody = (p) => p.paid ? <p className="vc-muted" style={{margin:0}}>✓ Paid{p.manual ? ' (logged by hand)' : ''}.</p>
    : !onSavePayments ? null
    : nextUnpaid && p !== nextUnpaid ? <p className="vc-muted" style={{margin:0}}>Payments are applied in order. Mark {nextUnpaid.label} paid first.</p>
    : <div><button type="button" onClick={async()=>{if(!window.confirm('Mark '+p.label+' ('+amount(p.cents,p.currency)+') as paid? Nobody is notified.'))return;try{await onSavePayments(client.id,[...(client.manualPayments||[]),{id:String(Date.now()),cents:p.cents,date:venueDateKey(),note:p.label}]);}catch(e){alert(e.message||'Could not save.');}}} style={{marginBottom:10,border:'1px solid #886c44',borderRadius:6,padding:'6px 14px',background:'#fff',color:'#886c44',fontSize:12,fontWeight:600}}>Mark {p.label} ({amount(p.cents,p.currency)}) as paid</button><ManualPayments client={client} onSave={onSavePayments}/></div>;
  const hbAnswered = (client.hbQa || []).filter(x => String(x.answer || '').trim());
  const brickDone = !!client.brickLines?.some(l => String(l).trim());
  const paperworkBody = onUploadPaperwork ? <div>
        <p className="vc-muted" style={{margin:'0 0 10px'}}>Upload the site manager's final paperwork after the event (checklist, notes, any incident report). Scans and phone photos are fine. Files are saved to this client's folder in Google Drive and emailed to media@thenorthstarhouse.org and wyn.spiller@gmail.com.</p>
        {client.smPaperwork.map((f, i) => <div key={f.file_id || i} style={{display:'flex',justifyContent:'space-between',gap:10,padding:'6px 0',borderTop:i?'1px solid #f0ebe2':'none',fontSize:13}}>
          <a href={f.url} target="_blank" rel="noopener noreferrer" style={{color:'#886c44',fontWeight:600,wordBreak:'break-word'}}>{String(f.name || '').replace(/^(FINAL - )?Site Manager Paperwork - /, '')} ↗</a>
          <span className="vc-muted" style={{whiteSpace:'nowrap'}}>{f.uploaded_at ? dateLabel(f.uploaded_at) : ''}</span>
        </div>)}
        {(client.eventDate && client.eventDate <= venueDateKey()) ? <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',marginTop:10}}>
          <label style={{background:'#886c44',color:'#fff',borderRadius:8,padding:'9px 16px',fontWeight:600,cursor:smBusy?'default':'pointer',opacity:smBusy?0.6:1}}>
            {smBusy ? 'Uploading…' : 'Upload paperwork'}
            <input type="file" multiple accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.txt" disabled={smBusy} style={{display:'none'}} onChange={async e => {
              const files = [...(e.target.files || [])]; e.target.value = '';
              if (!files.length) return;
              setSmBusy(true); setSmMsg(null);
              let done = 0, unsent = 0;
              try { for (const f of files) { if (!(await onUploadPaperwork(client.id, f))) unsent++; done++; } setSmMsg({ bad: unsent > 0, text: (done === 1 ? 'Uploaded' : done + ' files uploaded') + (unsent ? ', but ' + (unsent === done ? 'the email' : unsent + ' email' + (unsent > 1 ? 's' : '')) + ' to media@ and Wyn did not send. The file is saved in Drive.' : ' and emailed to media@ and Wyn.') }); }
              catch (err) { setSmMsg({ bad: true, text: (done ? done + ' uploaded, then: ' : '') + (err.message || 'Upload failed.') }); }
              finally { setSmBusy(false); }
            }}/>
          </label>
          {client.smPaperwork[0]?.folder_url && <a href={client.smPaperwork[0].folder_url} target="_blank" rel="noopener noreferrer" style={{color:'#886c44',fontSize:13}}>Open client folder in Drive ↗</a>}
          {smMsg && <span role="status" style={{fontSize:12,color:smMsg.bad?'#b3261e':'#2e7d32'}}>{smMsg.text}</span>}
        </div> : <p className="vc-muted" style={{margin:'8px 0 0'}}>Upload opens on the event day.</p>}
        {client.smPaperwork.length > 0 && <div style={{marginTop:16,paddingTop:12,borderTop:'1px solid #f0ebe2'}}>
          <div className="vc-label">Supporting photographs</div>
          {(client.smPhotos || []).map((f, i) => <div key={f.file_id || i} style={{display:'flex',justifyContent:'space-between',gap:10,padding:'6px 0',borderTop:i?'1px solid #f0ebe2':'none',fontSize:13}}>
            <a href={f.url} target="_blank" rel="noopener noreferrer" style={{color:'#886c44',fontWeight:600,wordBreak:'break-word'}}>{String(f.name || '').replace(/^Site Manager Photo - /, '')} ↗</a>
            <span className="vc-muted" style={{whiteSpace:'nowrap'}}>{f.uploaded_at ? dateLabel(f.uploaded_at) : ''}</span>
          </div>)}
          <label style={{display:'inline-block',marginTop:8,background:'#fff',color:'#3d6b38',border:'1px solid #3d6b38',borderRadius:8,padding:'8px 14px',fontWeight:600,fontSize:13,cursor:smBusy?'default':'pointer',opacity:smBusy?0.6:1}}>
            {smBusy ? 'Uploading…' : 'Upload supporting photos'}
            <input type="file" multiple accept="image/*" disabled={smBusy} style={{display:'none'}} onChange={async e => {
              const files = [...(e.target.files || [])]; e.target.value = '';
              if (!files.length) return;
              setSmBusy(true); setSmMsg(null);
              let done = 0;
              try { for (const f of files) { await onUploadPaperwork(client.id, f, 'photo'); done++; } setSmMsg({ bad: false, text: done === 1 ? 'Photo uploaded.' : done + ' photos uploaded.' }); }
              catch (err) { setSmMsg({ bad: true, text: (done ? done + ' uploaded, then: ' : '') + (err.message || 'Upload failed.') }); }
              finally { setSmBusy(false); }
            }}/>
          </label>
        </div>}
  </div> : null;
  const tourPast = !!tl.tour && tl.tour.date <= today;
  step('Toured venue', tourPast, tl.tour ? (tourPast ? dateLabel(tl.tour.date) : 'Tour booked ' + dateLabel(tl.tour.date)) + (tl.tour.guide_name ? ' \u00b7 ' + tl.tour.guide_name : '') : (tl.loaded ? 'No tour on file' : ''));
  step(/wedding/i.test(client.type||'')?'Received Client Guide and Pre-Booking Form':'Received Pre-Booking Form', !!tl.sentAt || !!client.sub?.created_at, tl.sentAt ? 'Sent ' + dateLabel(tl.sentAt) : (tl.loaded ? 'Send date not on file' : ''));
  const hasForm = !!client.sub?.answers && Object.keys(client.sub.answers).some(k => !k.startsWith('__'));
  step('Filled out Pre-Booking Form', !!client.sub?.created_at, client.sub?.created_at ? dateLabel(client.sub.created_at) : '', null, false, hasForm ? <><PreBookingFormView client={client} open={true} setOpen={setFormOpen}/>{!client.nativeAgreement&&!client.hb&&!client.isPast&&<RequestDetailsButton client={client}/>}</> : null);
  const sigs = client.signatures?.signatures || [];
  const clientSigs = sigs.filter(x => x.signee_type !== 'vendor'), venueSigs = sigs.filter(x => x.signee_type === 'vendor');
  const lastSigned = list => list.map(x => x.signed_at).filter(Boolean).sort().pop();
  step(client.legacy || client.nativeAgreement ? 'Agreement sent' : 'Populate agreement', client.legacy || !!client.nativeAgreement, client.legacy ? 'Signed before the new system' : client.nativeAgreement?.issued_at ? dateLabel(client.nativeAgreement.issued_at) : 'Not sent yet', null, false, contractBody);
  const clientsSigned = client.legacy || (clientSigs.length > 0 && clientSigs.every(x => x.signed));
  step('Clients signed', clientsSigned, client.legacy ? (lastSigned(clientSigs) ? dateLabel(lastSigned(clientSigs)) : 'Signed before the new system') : clientsSigned ? (lastSigned(clientSigs) ? dateLabel(lastSigned(clientSigs)) : 'Signed') : clientSigs.length ? clientSigs.filter(x => x.signed).length + ' of ' + clientSigs.length + ' signed' : 'Waiting on the agreement', null, false, clientSigs.length ? <div><style>{contractPreviewStyle}</style>{clientSigs.map((x, i) => { const r = (client.nativeAgreement?.recipients || []).find(y => y.role !== 'venue' && y.name === x.signee_name) || {}; return <div key={i} style={{marginBottom:10,position:'relative'}}><SigBlock s={{ name: x.signee_name, email: r.email, role: 'client', status: x.waived ? 'waived' : x.signed ? 'signed' : 'pending', signed_at: x.signed_at, signed_name: r.signed_name, waived_at: r.waived_at, waived_reason: r.waived_reason }}/>{!x.signed && <button type="button" disabled={mailBusy} onClick={() => resendPortalAccess(x.signee_name, r.email)} style={{position:'absolute',right:18,bottom:14,background:'none',border:0,padding:0,color:'#886c44',fontStyle:'italic',fontSize:13,cursor:'pointer',opacity:mailBusy?.6:1}}>{mailBusy ? 'Sending…' : 'Resend portal access'}</button>}</div>; })}{!clientsSigned && client.nativeAgreement?.expires_at && <p className="vc-muted" style={{margin:0}}>Sign by {new Date(client.nativeAgreement.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. Reminders are sent from the Agreement step.</p>}</div> : null);
  const venueSigned = client.legacy || (venueSigs.length > 0 && venueSigs.every(x => x.signed));
  step('Venue countersigned', venueSigned, client.legacy ? (lastSigned(venueSigs) ? dateLabel(lastSigned(venueSigs)) : 'Signed before the new system') : venueSigned ? (lastSigned(venueSigs) ? dateLabel(lastSigned(venueSigs)) : 'Signed') : clientsSigned ? 'Waiting on the venue' : 'Waiting on the clients', null, false, contractBody);
  const paidLabel = (p) => p.paid_at ? 'Paid: ' + dateLabel(String(p.paid_at)) : 'Paid';
  (client.schedule || []).forEach((p, i) => {
    // The first payment is due the moment both clients have signed, not on a calendar date.
    if (i === 0 && !client.legacy) {
      step(p.label + ' · ' + amount(p.cents, p.currency), p.paid, p.paid ? paidLabel(p) : clientsSigned ? 'Due now' : 'Due when both clients sign', null, !p.paid && clientsSigned, paymentBody(p));
      return;
    }
    const late = !p.paid && p.due && p.due < today && client.clientsSigned;
    step(p.label + ' · ' + amount(p.cents, p.currency), p.paid, p.paid ? paidLabel(p) : !client.clientsSigned && p.due && p.due < today ? 'Due once the clients sign' : p.due ? (late ? 'Past due · ' : 'Due ') + dateLabel(p.due) : 'Awaiting payment', null, late, late ? <><LatePaymentReminderButton client={client} payment={p}/>{paymentBody(p)}</> : paymentBody(p));
  });
  step('Insurance verified', client.insuranceVerified, client.insuranceVerified ? 'Verified' : client.insuranceUploadedAt ? 'Uploaded ' + dateLabel(client.insuranceUploadedAt) + ', needs checking' : 'Not uploaded yet', null, false, <InsuranceVerification client={client} onVerify={onVerify}/>);
  const qSend = client.eventDate ? shiftDate(client.eventDate, -60) : null;
  const qWhen = client.surveyComplete ? 'Completed' : client.surveySent ? (client.questionnaireSentAt ? 'Sent ' + dateLabel(String(client.questionnaireSentAt).slice(0, 10)) + ', awaiting answers' : 'Sent, awaiting answers') : !qSend ? 'Not sent yet' : !client.clientsSigned ? 'Reminder send out: ' + dateLabel(qSend > today ? qSend : today) : qSend <= today ? 'Reminder send out: ' + dateLabel(today) : 'Reminder send out: ' + dateLabel(qSend);
  step('Event questionnaire', client.surveyComplete, qWhen, null, !client.surveyComplete && client.requirementsDue && client.requirementsDue < today,
    client.questionnaire ? <FormAnswers formId={QUESTIONNAIRE_FORM} answers={client.questionnaire}/>
      : hbAnswered.length ? <div>{hbAnswered.map((x, i) => <div key={i} style={{display:'flex',gap:12,padding:'6px 0',borderTop:'1px solid #f0ebe2'}}><div style={{flex:'0 0 38%',color:'#888'}}>{x.label}</div><div style={{flex:1,whiteSpace:'pre-wrap',wordBreak:'break-word'}}>{String(x.answer)}</div></div>)}</div>
      : <p className="vc-muted" style={{margin:0}}>{client.surveySent ? 'Sent. The couple fills it in on their event page.' : 'Not sent yet. The couple fills it in on their event page.'}</p>);
  step('Site Manager Packet', client.surveyComplete, client.surveyComplete ? (client.siteManager ? 'Ready to print · ' + client.siteManager : 'Ready to print, no site manager assigned yet') : 'Waiting on the questionnaire', null, false, <div style={{display:'flex',gap:16,alignItems:'flex-end',flexWrap:'wrap'}}>{onAssignSite && <SiteManagerPicker client={client} onAssign={onAssignSite} bare/>}<button type="button" onClick={() => openSitePacket(client)} style={{background:'#886c44',color:'#fff',border:0,borderRadius:8,padding:'9px 16px',fontWeight:600}}>{client.surveyComplete ? 'Print Site Manager Packet' : 'Print packet (questionnaire not complete yet)'}</button></div>);
  // Only weddings include an engraved brick (not private events, nonprofits or memorials).
  if (client.type === 'Wedding') step('Wedding brick',!!client.brickSubmittedAt || (client.brickLines || []).length > 0, client.brickSubmittedAt ? dateLabel(client.brickSubmittedAt) : 'Not submitted yet', null, false, brickDone ? <><div style={{fontFamily:'Cardo,Georgia,serif',letterSpacing:2,lineHeight:1.9,background:'#faf8f3',border:'1px solid #eee7dd',borderRadius:7,padding:'10px 14px'}}>{client.brickLines.map((l,i) => <div key={i}>{l || ' '}</div>)}</div></> : <><p className="vc-muted" style={{margin:0}}>The client chooses 3 lines of up to 20 characters on their event page.</p><BrickReminderButton client={client}/></>);
  if (client.eventDate) step('Event day', client.days !== null && client.days <= 0, dateLabel(client.eventDate) + (client.timeOnSite?.start ? ' · on site ' + client.timeOnSite.start + ' to ' + client.timeOnSite.end : ''));
  if (client.eventDate) step('Review & Upload Site Manager Packet', client.smPaperwork.length > 0, client.smPaperwork.length ? client.smPaperwork.length + ' file' + (client.smPaperwork.length > 1 ? 's' : '') + ' uploaded' : client.days !== null && client.days <= 0 ? 'Not uploaded yet' : 'After the event', null, false, paperworkBody);
  step('Post-event feedback', !!tl.feedbackAt, tl.feedbackAt ? 'Received ' + dateLabel(String(tl.feedbackAt).slice(0, 10)) : client.feedbackSentAt ? 'Sent ' + dateLabel(String(client.feedbackSentAt).slice(0, 10)) + ', no response yet' : (client.eventEnd || client.eventDate) ? 'Sends about ' + dateLabel(shiftDate(String(client.eventEnd || client.eventDate).slice(0, 10), 8)) : 'After the event', null, false, <PostEventFeedback client={client}/>);
  React.useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => { if (dialog.open) dialog.close(); }; }, []);
  return <dialog ref={ref} className="vc-dialog" aria-labelledby="vc-client-title" onCancel={onClose} onClick={e => { if(e.target === ref.current) onClose(); }}>
    <div className="vc-modal-head"><div style={{flex:1}}><h2 id="vc-client-title" className="vc-name" style={{fontSize:25,margin:0}}>{client.name}</h2>{client.rehearsal&&<div style={{marginTop:4,fontSize:13,color:'#6b5d4a'}}>Rehearsal: <strong style={{color:'#2a2420'}}>{dateLabel(client.rehearsal.rehearsal_date)}</strong>{client.rehearsal.time_label?', '+client.rehearsal.time_label:''} (the day before the wedding)</div>}{client.siteManager&&<div style={{marginTop:4,fontSize:13,color:'#6b5d4a'}}>Site manager: <strong style={{color:'#2a2420'}}>{client.siteManager}</strong></div>}<div style={{fontFamily:'Cardo,Georgia,serif',fontSize:22,fontWeight:700,color:'#886c44',marginTop:6}}>{client.type ? client.type + ' · ' : ''}{dateLabel(client.eventDate)}</div><button type="button" onClick={()=>openSitePacket(client)} style={{background:'#fff',color:'#886c44',border:'0.5px solid #886c44',borderRadius:8,padding:'7px 14px',fontWeight:600,whiteSpace:'nowrap',marginTop:12}}>Print Site Manager Packet</button></div><div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:10,flexShrink:0}}><div style={{display:'flex',alignItems:'center',justifyContent:'flex-end',gap:4,flexWrap:'wrap'}}>{onSaveAnswers&&client.sub?.answers&&<a onClick={()=>setFormEdit(true)} style={{marginRight:12,cursor:'pointer',color:'#886c44',fontSize:12,fontWeight:600,textDecoration:'underline'}}>Edit form info</a>}{onDelete&&(!client.nativeAgreement||client.nativeAgreement.status==='expired')&&!client.hb&&client.sub?.answers&&<a onClick={async()=>{if(!confirm('Delete the pre-booking form submission from '+client.name+'? This removes the client from the Portal along with '+(client.nativeAgreement?'the expired agreement and its history':'any unsent contract drafts')+'. It cannot be undone.'))return;const pw=window.prompt('Enter the delete password:');if(pw===null)return;try{await onDelete(client.id,pw);}catch(e){alert(e.message||'Could not delete.');}}} style={{marginRight:12,cursor:'pointer',color:'#a64f3c',fontSize:12,fontWeight:600,textDecoration:'underline'}}>Delete submission</a>}<button className="vc-open" onClick={onClose} aria-label="Close client details">Close ×</button></div><div style={{display:'flex',gap:8,alignItems:'center',justifyContent:'flex-end',flexWrap:'wrap'}}><button type="button" onClick={previewPortalEmail} title="Preview the portal email before it is sent" aria-label="Preview portal email" style={{background:'#fff',color:'#886c44',border:'0.5px solid #886c44',borderRadius:8,padding:'7px 14px',fontWeight:600,whiteSpace:'nowrap',display:'inline-flex',alignItems:'center'}}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button><button type="button" disabled={mailBusy} onClick={sendPortalEmail} title="Email the client portal link and their venue code (for clients booked in the old system)" style={{background:'#fff',color:'#886c44',border:'0.5px solid #886c44',borderRadius:8,padding:'7px 14px',fontWeight:600,whiteSpace:'nowrap',opacity:mailBusy?0.6:1}}>{mailBusy?'Sending…':'Email Portal Access'}</button></div>{client.portalEmail&&client.portalEmail.sent_at&&<div style={{fontSize:11,color:'#2e6b4f',marginTop:-6}}>✓ Portal email sent {dateLabel(client.portalEmail.sent_at)}</div>}</div></div>
    {client.payments && <div className="vc-hstepper" aria-label="Payment timeline">
      {client.schedule.map((s,i) => {
        const pastDue = s.due && s.due < venueDateKey() && !s.paid && client.clientsSigned;
        const state = s.paid ? 'good' : pastDue ? 'danger' : '';
        return <div className="vc-hstep" key={i}>
          <span className={'vc-hstep-line '+state}/>
          <span className={'vc-hstep-dot '+state}>{s.paid ? '✓' : (i+1)}</span>
          <div className="vc-hstep-label">{s.label}</div>
          <div className="vc-hstep-amt">{amount(s.cents,s.currency)}</div>
        </div>;
      })}
      <div className="vc-hstep">
        <span className={"vc-hstep-line "+((client.schedule||[]).length && client.schedule.every(s=>s.paid)?"good":"")}/>
        <span className="vc-hstep-dot" style={{background:'#886c44',borderColor:'#886c44',color:'#fff'}}>$</span>
        <div className="vc-hstep-label">Total</div>
        <div className="vc-hstep-amt" style={{fontWeight:700,color:'#4a453e'}}>{amount(client.total,client.currency)}</div>
      </div>
    </div>}
    <div className="vc-modal-body">
      {client.arrangement==='bylt'&&<div className="vc-modal-section" style={{background:'#faf4e6',border:'1px solid #ecdcb8'}}>
        <div className="vc-modal-section-title">BYLT special arrangement</div>
        <p className="vc-muted" style={{margin:0}}>This group has a different agreement and payment plan. Those aren't set up in the Portal yet, so prepare them separately rather than sending the standard agreement.</p>
      </div>}
      <div className="vc-modal-section" style={{background:'#fdfaf4'}}>
        <div className="vc-modal-section-title">Internal Notes <span className="vc-muted" style={{fontFamily:'system-ui',fontWeight:400,fontSize:11}}>Staff only · also shown on Following</span></div>
        <ClientNotes emails={[client.email, ...(client.contacts || []).map(c => c.email)]} />
        <div style={{marginTop:12}}><InquiryFlagNotes who={client.email || ('id-' + client.id)} /></div>
      </div>
      <div className="vc-modal-section">
        <div className="vc-modal-section-title">Contacts</div>
        <div className="vc-contact-grid">{(client.contacts.length ? client.contacts : [{full_name:client.name,email:client.email}]).map((c,i) => <div key={c.id || i} className="vc-contact"><strong>{c.full_name}</strong><div className="vc-muted">{c.email && <a href={'mailto:'+c.email}>{c.email}</a>}</div><div className="vc-muted">{c.phone_number || 'Phone not recorded'}</div>{c.address && <div className="vc-muted">{c.address}</div>}</div>)}</div>
      </div>
      {/* Event-day times section removed from the client profile (Nov 2026); saved times stay on the record. */}
      {false && onSaveEventDay && <div className="vc-modal-section">
        <div className="vc-modal-section-title">Event-day times (for billing)</div>
        <p className="vc-muted" style={{margin:'0 0 10px'}}>From the site manager's sheet. Guests' out time and the site manager's out time are often different; bill extra hours from the guests' out time.</p>
        {(() => {
          const mins = (t) => { const m = /^(\d\d):(\d\d)$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
          const g = mins(dayTimes.guests_out), sm = mins(dayTimes.sm_out);
          const pretty = (t) => { const m = mins(t); if (m === null) return ''; const h = Math.floor(m / 60); return (h % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + ' ' + (h < 12 ? 'AM' : 'PM'); };
          const inp = { border: '1px solid #ded7cb', background: '#fff', borderRadius: 7, padding: '8px 10px', font: 'inherit' };
          const dirty = dayTimes.guests_out !== (client.eventDay?.guests_out || '') || dayTimes.sm_out !== (client.eventDay?.sm_out || '');
          return <>
            <div style={{display:'flex',gap:16,flexWrap:'wrap',alignItems:'flex-end'}}>
              <label style={{fontSize:12,color:'#666',display:'flex',flexDirection:'column',gap:4}}>Guests' actual out time<OutTimeSelect label="Guests' actual out time" value={dayTimes.guests_out} onChange={v => { setDayTimes({...dayTimes, guests_out: v}); setDayMsg(null); }} style={inp}/></label>
              <label style={{fontSize:12,color:'#666',display:'flex',flexDirection:'column',gap:4}}>Site manager out time<OutTimeSelect label="Site manager out time" value={dayTimes.sm_out} onChange={v => { setDayTimes({...dayTimes, sm_out: v}); setDayMsg(null); }} style={inp}/></label>
              <button type="button" disabled={dayBusy || !dirty} onClick={async () => { setDayBusy(true); setDayMsg(null); try { await onSaveEventDay(client.id, dayTimes); setDayMsg({ bad: false, text: 'Saved.' }); } catch (e) { setDayMsg({ bad: true, text: e.message || 'Could not save.' }); } finally { setDayBusy(false); } }} style={{background:'#886c44',color:'#fff',border:0,borderRadius:8,padding:'9px 16px',fontWeight:600,opacity:dayBusy||!dirty?0.6:1}}>{dayBusy ? 'Saving…' : 'Save times'}</button>
              {dayMsg && <span style={{fontSize:12,color:dayMsg.bad?'#b3261e':'#2e7d32'}}>{dayMsg.text}</span>}
            </div>
            {g !== null && sm !== null && g !== sm && <p className="vc-muted" style={{margin:'10px 0 0'}}>Guests left at {pretty(dayTimes.guests_out)}; the site manager left at {pretty(dayTimes.sm_out)} ({Math.abs(sm - g)} min {sm > g ? 'later' : 'earlier'}). Use the guests' time for billing.</p>}
          </>;
        })()}
      </div>}
      <div className="vc-modal-section">
        <div className="vc-modal-section-title">Timeline of Steps</div>
        {steps.map((st, i) => <div key={st.key} style={{borderTop:i?'1px solid #f0ebe2':'none'}}><div role={st.body?'button':undefined} tabIndex={st.body?0:undefined} aria-expanded={st.body?openStep===st.key:undefined} onClick={st.body?()=>setOpenStep(openStep===st.key?null:st.key):undefined} onKeyDown={st.body?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setOpenStep(openStep===st.key?null:st.key);}}:undefined} style={{display:'flex',alignItems:'center',gap:10,padding:'8px 0',cursor:st.body?'pointer':'default'}}>
          <span aria-hidden="true" style={{flex:'0 0 20px',height:20,borderRadius:'50%',display:'grid',placeItems:'center',fontSize:12,fontWeight:700,background:st.done?'#2e7d32':'#fff',color:'#fff',border:st.done?'none':'1.5px solid '+(st.late?'#c0392b':'#cfc6b6')}}>{st.done?'✓':''}</span>
          <div style={{flex:1,fontWeight:600,color:st.done?'#2a2420':'#555'}}>{st.label}{st.extra ? <span style={{fontWeight:400}}> – {st.extra}</span> : null}</div>
          <div style={{textAlign:'right',fontSize:12,color:st.late?'#c0392b':st.done?'#2e7d32':'#888'}}>{st.when}</div>
          <span aria-hidden="true" style={{color:'#886c44',fontSize:13,width:14,textAlign:'center'}}>{st.body ? (openStep===st.key ? '▾' : '▸') : ''}</span>
        </div>{st.body && openStep===st.key && <div style={{padding:'4px 0 16px 30px'}}>{st.body}</div>}</div>)}
      </div>
      <div className="vc-modal-section">
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap',marginBottom:6}}><div className="vc-modal-section-title" style={{margin:0}}>Email history</div><ComposeToAll client={client}/></div>
        <EmailHistory client={client} api={agreementApi} messages={messages} guideSentAt={tl.sentAt} onHandleMessage={onHandleMessage}/>
      </div>
      {(client.sub.internal_notes || client.hb || client.sourceUrl) && <div className="vc-modal-section">
        <details><summary>Original forms, documents &amp; email history</summary><p className="vc-muted">The source record is preserved here for reference.</p><div className="vc-history">{client.sub.internal_notes || 'No history recorded.'}</div></details>
        {client.sourceUrl && <p style={{marginBottom:0}}><a href={client.sourceUrl} target="_blank" rel="noopener noreferrer">Open original HoneyBook project ↗</a></p>}
      </div>}
    </div>
    {formEdit&&<PreBookingEditor client={client} onSave={onSaveAnswers} onClose={()=>setFormEdit(false)}/>}
  </dialog>;
}

// Tools > "Current stats": a snapshot of the current (not yet finished) bookings, from the same client records the cards use.
// Tools > Upcoming Events List: just every upcoming event, name and date, in date order. Click one to open its profile.
function UpcomingEventsList({ clients, onOpen, onClose, title = 'Upcoming Events', empty = 'No upcoming events.', after }) {
  const ref = React.useRef(null);
  React.useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => { if (dialog.open) dialog.close(); }; }, []);
  const rows = clients.slice().sort((a, b) => (a.eventDate || '9999').localeCompare(b.eventDate || '9999') || String(a.name).localeCompare(String(b.name)));
  const day = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'Date to confirm'; };
  return <dialog ref={ref} className="vc-dialog" aria-label={title} onCancel={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
    <div className="vc-modal-head"><div style={{flex:1}}><h2 className="vc-name" style={{fontSize:25,margin:0}}>{title}</h2><div className="vc-muted" style={{marginTop:4}}>{rows.length} {rows.length === 1 ? 'event' : 'events'}, in date order. Click one to open it.</div></div><button className="vc-open" onClick={onClose} aria-label="Close the list">Close ×</button></div>
    <div className="vc-modal-body" style={{padding:'4px 24px 20px'}}>
      {rows.length === 0 ? <p className="vc-muted">{empty}</p> : rows.map(c => <button key={c.id} type="button" onClick={() => onOpen(c)} style={{display:'flex',gap:16,alignItems:'baseline',width:'100%',textAlign:'left',background:'none',border:0,borderBottom:'1px solid #eee7dd',padding:'12px 4px',color:'inherit'}}>
        <span style={{width:158,flexShrink:0,fontWeight:700,color:'#886c44',fontSize:13}}>{day(c.eventDate)}</span>
        <span style={{flex:1,minWidth:0,overflowWrap:'anywhere',fontFamily:'Cardo,Georgia,serif',fontSize:17,fontWeight:700}}>{c.name}{after && after(c) ? <span style={{fontFamily:'inherit',fontSize:13,fontWeight:500,color:'#8a8478',marginLeft:8}}>{'\u00b7 Tour: ' + after(c)}</span> : null}</span>
        <span className="vc-muted" style={{flexShrink:0}}>{c.type}</span>
      </button>)}
    </div>
  </dialog>;
}

// Tools > Portal Access List: every client who booked in the old system, and whether the new client portal email has been sent.
// "Send" emails the portal link and venue code (same email as the button in the client's details) and marks it sent on their profile.
async function deliverPortalEmail(client, onSavePortalEmail) {
  const t = buildPortalEmail(client);
  if (t.error) throw new Error(t.error);
  const H = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' };
  const r = await fetch(PB_URL + '/functions/v1/send-email', { method: 'POST', headers: H, body: JSON.stringify({ to: t.to, subject: t.subject, body: t.text, html: t.html, sender: 'North Star House', fromEmail: 'venue@northstarhouse.org' }) });
  if (!r.ok) throw new Error('The email could not be sent. Please try again.');
  fetch(PB_URL + '/rest/v1/activity_log', { method: 'POST', headers: { ...H, Prefer: 'return=minimal' }, body: JSON.stringify({ description: 'Client Portal Email Sent: ' + t.who + ' (' + t.code + ')', action: 'client_portal_email', tag: 'Venue Rentals' }) }).catch(() => {});
  let recorded = true;
  try { if (onSavePortalEmail) await onSavePortalEmail(client.id, { to: t.to }); } catch (e) { recorded = false; }
  return { to: t.to, recorded };
}
function PortalAccessList({ clients, onOpen, onClose, onRecord }) {
  const ref = React.useRef(null);
  React.useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => { if (dialog.open) dialog.close(); }; }, []);
  const [when, setWhen] = React.useState('upcoming'), [st, setSt] = React.useState('all'), [q, setQ] = React.useState(''), [busyId, setBusyId] = React.useState(null);
  const isEmail = (x) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(String(x || '').trim());
  const day = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date to confirm'; };
  const all = clients.slice().sort((a, b) => (a.eventDate || '9999').localeCompare(b.eventDate || '9999') || String(a.name).localeCompare(String(b.name))).map((c) => {
    const emails = [...new Set((c.contacts || []).map((p) => String(p.email || '').trim().toLowerCase()).filter(isEmail))];
    if (!emails.length && isEmail(c.email)) emails.push(String(c.email).trim().toLowerCase());
    const sent = c.portalEmail && c.portalEmail.sent_at ? c.portalEmail.sent_at : null;
    return { c, emails, sent, code: venueCodeFor(c.eventDate), unsigned: !c.clientsSigned && !(c.paid > 0) };
  });
  const needle = q.trim().toLowerCase();
  const scoped = all.filter((r) => (when === 'all' || (when === 'upcoming') === !r.c.isPast) && (!needle || (String(r.c.name) + ' ' + r.emails.join(' ') + ' ' + r.code).toLowerCase().includes(needle)));
  const nSent = scoped.filter((r) => r.sent).length;
  const shown = scoped.filter((r) => st === 'all' || (st === 'sent') === !!r.sent);
  async function send(r) {
    if (busyId) return;
    const t = buildPortalEmail(r.c);
    if (t.error) { alert(t.error); return; }
    if (!window.confirm((r.sent ? 'This was already sent on ' + dateLabel(r.sent) + '. Send it again to ' : 'Email the client portal link and venue code to ') + t.who + ' (' + t.to.join(', ') + ')? Their venue code is ' + t.code + '.')) return;
    setBusyId(r.c.id);
    try { const out = await deliverPortalEmail(r.c, onRecord); alert('Sent to ' + out.to.join(', ') + '.' + (out.recorded ? '' : ' (It could not be marked as sent on their profile.)')); }
    catch (e) { alert(e.message || 'The email could not be sent.'); } finally { setBusyId(null); }
  }
  function download() {
    downloadCsv('NSH-portal-access-' + venueDateKey() + '.xlsx', ['Event Date', 'Client', 'Upcoming/Past', 'Emails', 'Venue Code', 'Portal Access Sent', 'Sent On', 'Sent To'],
      shown.map((r) => [day(r.c.eventDate), r.c.name, r.c.isPast ? 'Past' : 'Upcoming', r.emails.join(', '), r.code, r.sent ? 'Yes' : 'No', r.sent ? day(r.sent) : '', r.sent && r.c.portalEmail.to ? [].concat(r.c.portalEmail.to).join(', ') : '']));
  }
  const pill = (on) => ({ padding: '4px 11px', borderRadius: 14, border: '1px solid ' + (on ? '#886c44' : '#e1d7c8'), background: on ? '#886c44' : '#fff', color: on ? '#fff' : '#6b6358', fontSize: 12, fontWeight: 600 });
  return <dialog ref={ref} className="vc-dialog" aria-label="Portal access list" onCancel={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
    <div className="vc-modal-head"><div style={{ flex: 1 }}><h2 className="vc-name" style={{ fontSize: 25, margin: 0 }}>Portal Access List</h2><div className="vc-muted" style={{ marginTop: 4 }}>Clients who booked in the old system. {nSent} of {scoped.length} have been sent the new client portal.</div></div><button className="vc-open" onClick={onClose} aria-label="Close the list">Close ×</button></div>
    <div style={{ padding: '14px 24px 4px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or code" style={{ flex: '1 1 200px', minWidth: 160, padding: '6px 10px', border: '1px solid #e1d7c8', borderRadius: 8, fontSize: 12.5 }} />
      {[['upcoming', 'Upcoming'], ['past', 'Past'], ['all', 'All dates']].map((o) => <button key={o[0]} type="button" onClick={() => setWhen(o[0])} style={pill(when === o[0])}>{o[1]}</button>)}
      <span style={{ width: 1, height: 18, background: '#e1d7c8' }} />
      {[['all', 'All (' + scoped.length + ')'], ['unsent', 'Not sent (' + (scoped.length - nSent) + ')'], ['sent', 'Sent (' + nSent + ')']].map((o) => <button key={o[0]} type="button" onClick={() => setSt(o[0])} style={pill(st === o[0])}>{o[1]}</button>)}
      <button type="button" className="vc-open" onClick={download} disabled={!shown.length}>Download spreadsheet</button>
    </div>
    <div className="vc-modal-body" style={{ padding: '4px 24px 20px' }}>
      {shown.length === 0 ? <p className="vc-muted">No clients match.</p> : shown.map((r) => <div key={r.c.id} style={{ display: 'flex', gap: 14, alignItems: 'center', borderBottom: '1px solid #eee7dd', padding: '11px 4px', flexWrap: 'wrap' }}>
        <span style={{ width: 104, flexShrink: 0, fontWeight: 700, color: '#886c44', fontSize: 12.5 }}>{day(r.c.eventDate)}</span>
        <button type="button" onClick={() => onOpen(r.c)} style={{ flex: '1 1 220px', minWidth: 0, textAlign: 'left', background: 'none', border: 0, padding: 0, color: 'inherit' }}>
          <span style={{ display: 'block', overflowWrap: 'anywhere', fontFamily: 'Cardo,Georgia,serif', fontSize: 16, fontWeight: 700 }}>{r.c.name}{r.unsigned && <span className="vc-muted" style={{ fontFamily: 'system-ui,sans-serif', fontSize: 11, fontWeight: 600, marginLeft: 8 }}>Not signed yet</span>}</span>
          <span className="vc-muted" style={{ display: 'block', fontSize: 11.5, overflowWrap: 'anywhere' }}>{r.emails.length ? r.emails.join(', ') : 'No email on file'}{r.code ? ' · ' + r.code : ''}</span>
        </button>
        <span style={{ width: 118, flexShrink: 0, fontSize: 12, fontWeight: 700, color: r.sent ? '#3d6b38' : r.emails.length ? '#8a3d3d' : '#9a9186' }}>{r.sent ? 'Sent ' + day(r.sent) : r.emails.length ? 'Not sent' : 'No email'}</span>
        <button type="button" className="vc-open" disabled={!r.emails.length || !r.code || !!busyId} onClick={() => send(r)} style={{ border: '1px solid #d8c9ac', borderRadius: 8, padding: '4px 12px', opacity: (!r.emails.length || !r.code) ? .4 : 1 }}>{busyId === r.c.id ? 'Sending…' : r.sent ? 'Resend' : 'Send'}</button>
      </div>)}
    </div>
  </dialog>;
}

// Tools > Bookings & payments: every booking (upcoming and past) with what was invoiced, paid and is still owed.
// Download as spreadsheets for QuickBooks (one row per booking, or one row per scheduled payment), or print the list.
function bookingStatus(c, today) {
  if (c.total == null && !(c.schedule || []).length) return 'No invoice on file';
  const total = c.total != null ? c.total : (c.schedule || []).reduce((t, s) => t + (s.cents || 0), 0);
  const paid = c.paid || 0;
  if (total > 0 && paid >= total) return 'Paid in full';
  const late = c.clientsSigned && (c.duePayments || []).some(p => p.due && p.due < today);
  if (paid > 0) return late ? 'Partially paid - past due' : 'Partially paid';
  return late ? 'Unpaid - past due' : 'Unpaid';
}
// The invoice itself: what the client ordered, at what price (their saved order / final invoice, or one suggested from the
// booking: HoneyBook invoice lines, or the Portal booking's rental, deposit and add-ons). See venue-order.jsx.
function invoiceLines(c) { return orderLines(c); }
// Officially closed out = the event has happened, the final site manager paperwork is filed, and nothing is still owed.
function closeOut(c, status) {
  if (!c.isPast) return 'Not yet held';
  const missing = [];
  if (c.needsPaperwork) missing.push('final paperwork');
  if (status !== 'Paid in full') missing.push('payment');
  return missing.length ? 'Open: needs ' + missing.join(' + ') : 'Closed out';
}
function bookingRows(clients, today) {
  return clients.slice().sort((a, b) => (a.eventDate || '9999').localeCompare(b.eventDate || '9999') || String(a.name).localeCompare(String(b.name))).map(c => {
    // Invoice amounts come from what the client ordered (their saved order, or the one suggested from the booking), not
    // from the payment schedule (Wyn: estimates are built from the order and become the invoice when the event closes).
    const order = orderFor(c), ot = orderTotals(order.items);
    const total = ot.total, deposit = ot.deposit;
    const paid = c.paid || 0;
    const balance = Math.max(0, total - paid);
    const depositPaid = deposit ? (balance <= 0 ? deposit : Math.min(deposit, Math.max(0, paid - Math.max(0, total - deposit)))) : 0;
    const next = (c.duePayments || [])[0];
    const contact = (c.contacts || [])[0] || {};
    const people = []; (c.contacts || []).forEach(p => { if (p.full_name && !people.some(x => x.name.toLowerCase() === String(p.full_name).trim().toLowerCase())) people.push({ name: String(p.full_name).trim(), email: p.email || '' }); });
    return { c, order, total, deposit, depositPaid, paid, balance, status: bookingStatus(c, today), closed: closeOut(c, bookingStatus(c, today)), next, phone: contact.phone_number || '', who: people.length ? people.map(p => p.name).join(' & ') : (contact.full_name || ''), people, email: c.email || contact.email || '', when: c.isPast ? 'Past' : 'Upcoming' };
  });
}
const dollars = cents => Math.round(cents || 0) / 100;
// Real Excel workbook (not CSV): columns sized to fit, dates and phone numbers kept as text, money as numbers QuickBooks can import.
// Tools > Brick Wording List: every client (weddings include a brick) and whether their engraving wording has been submitted.
function BrickWordingList({ clients, onOpen, onClose }) {
  const ref = React.useRef(null);
  React.useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => { if (dialog.open) dialog.close(); }; }, []);
  const [when, setWhen] = React.useState('upcoming'), [bk, setBk] = React.useState('all'), [q, setQ] = React.useState(''), [others, setOthers] = React.useState(false);
  const isEmail = (x) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(String(x || '').trim());
  const day = (iso) => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date to confirm'; };
  const all = clients.slice().sort((a, b) => (a.eventDate || '9999').localeCompare(b.eventDate || '9999') || String(a.name).localeCompare(String(b.name))).map((c) => {
    const emails = [...new Set((c.contacts || []).map((p) => String(p.email || '').trim().toLowerCase()).filter(isEmail))];
    if (!emails.length && isEmail(c.email)) emails.push(String(c.email).trim().toLowerCase());
    const applies = c.type === 'Wedding', lines = (c.brickLines || []).map((x) => String(x || '').trim()).filter(Boolean), at = c.brickSubmittedAt || null;
    return { c, emails, applies, lines, at, done: !!at || lines.length > 0 };
  });
  const needle = q.trim().toLowerCase();
  const scoped = all.filter((r) => (others || r.applies) && (when === 'all' || (when === 'upcoming') === !r.c.isPast) && (!needle || (String(r.c.name) + ' ' + r.emails.join(' ') + ' ' + r.lines.join(' ')).toLowerCase().includes(needle)));
  const nDone = scoped.filter((r) => r.applies && r.done).length, nNone = scoped.filter((r) => r.applies && !r.done).length;
  const shown = scoped.filter((r) => bk === 'all' || (r.applies && (bk === 'done') === r.done));
  function download() {
    downloadCsv('NSH-brick-wording-' + venueDateKey() + '.xlsx', ['Event Date', 'Client', 'Upcoming/Past', 'Emails', 'Brick Wording Submitted', 'Submitted On', 'Line 1', 'Line 2', 'Line 3'],
      shown.map((r) => [day(r.c.eventDate), r.c.name, r.c.isPast ? 'Past' : 'Upcoming', r.emails.join(', '), r.applies ? (r.done ? 'Yes' : 'No') : 'n/a (no brick)', r.at ? day(r.at) : '', r.lines[0] || '', r.lines[1] || '', r.lines[2] || '']));
  }
  const pill = (on) => ({ padding: '4px 11px', borderRadius: 14, border: '1px solid ' + (on ? '#886c44' : '#e1d7c8'), background: on ? '#886c44' : '#fff', color: on ? '#fff' : '#6b6358', fontSize: 12, fontWeight: 600 });
  return <dialog ref={ref} className="vc-dialog" aria-label="Brick wording list" onCancel={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
    <div className="vc-modal-head"><div style={{ flex: 1 }}><h2 className="vc-name" style={{ fontSize: 25, margin: 0 }}>Brick Wording List</h2><div className="vc-muted" style={{ marginTop: 4 }}>{nDone} of {nDone + nNone} couples have submitted their brick wording.</div></div><button className="vc-open" onClick={onClose} aria-label="Close the list">Close ×</button></div>
    <div style={{ padding: '14px 24px 4px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or wording" style={{ flex: '1 1 200px', minWidth: 160, padding: '6px 10px', border: '1px solid #e1d7c8', borderRadius: 8, fontSize: 12.5 }} />
      {[['upcoming', 'Upcoming'], ['past', 'Past'], ['all', 'All dates']].map((o) => <button key={o[0]} type="button" onClick={() => setWhen(o[0])} style={pill(when === o[0])}>{o[1]}</button>)}
      <span style={{ width: 1, height: 18, background: '#e1d7c8' }} />
      {[['all', 'All'], ['none', 'Not submitted (' + nNone + ')'], ['done', 'Submitted (' + nDone + ')']].map((o) => <button key={o[0]} type="button" onClick={() => setBk(o[0])} style={pill(bk === o[0])}>{o[1]}</button>)}
      <label style={{ fontSize: 12, color: '#6b6358', display: 'flex', alignItems: 'center', gap: 5 }}><input type="checkbox" checked={others} onChange={(e) => setOthers(e.target.checked)} /> Include events with no brick</label>
      <button type="button" className="vc-open" onClick={download} disabled={!shown.length}>Download spreadsheet</button>
    </div>
    <div className="vc-modal-body" style={{ padding: '4px 24px 20px' }}>
      {shown.length === 0 ? <p className="vc-muted">No clients match.</p> : shown.map((r) => <div key={r.c.id} style={{ display: 'flex', gap: 14, alignItems: 'flex-start', borderBottom: '1px solid #eee7dd', padding: '11px 4px', flexWrap: 'wrap' }}>
        <span style={{ width: 104, flexShrink: 0, fontWeight: 700, color: '#886c44', fontSize: 12.5, paddingTop: 2 }}>{day(r.c.eventDate)}</span>
        <button type="button" onClick={() => onOpen(r.c)} style={{ flex: '1 1 220px', minWidth: 0, textAlign: 'left', background: 'none', border: 0, padding: 0, color: 'inherit' }}>
          <span style={{ display: 'block', overflowWrap: 'anywhere', fontFamily: 'Cardo,Georgia,serif', fontSize: 16, fontWeight: 700 }}>{r.c.name}</span>
          <span className="vc-muted" style={{ display: 'block', fontSize: 11.5, overflowWrap: 'anywhere' }}>{r.emails.length ? r.emails.join(', ') : 'No email on file'}</span>
          {r.lines.length > 0 && <span style={{ display: 'block', fontSize: 12.5, color: '#5c5143', marginTop: 4, overflowWrap: 'anywhere' }}>{r.lines.join('  /  ')}</span>}
        </button>
        <span style={{ width: 150, flexShrink: 0, fontSize: 12, fontWeight: 700, paddingTop: 2, color: !r.applies ? '#b3aa9c' : r.done ? '#3d6b38' : '#8a3d3d' }}>{!r.applies ? 'No brick' : r.done ? 'Submitted' + (r.at ? ' ' + day(r.at) : '') : 'Not submitted'}</span>
      </div>)}
    </div>
  </dialog>;
}

function downloadCsv(filename, header, lines) {
  const X = window.XLSX; if (!X) { alert('The spreadsheet tool has not loaded. Please refresh and try again.'); return; }
  const aoa = [header].concat(lines.map(r => r.map(x => x == null ? '' : x)));
  const ws = X.utils.aoa_to_sheet(aoa);
  ws['!cols'] = header.map((h, i) => ({ wch: Math.min(42, Math.max(String(h).length, ...lines.map(r => String(r[i] == null ? '' : r[i]).length)) + 2) }));
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Sheet1'); X.writeFile(wb, filename.replace(/.csv$/, '.xlsx'));
}
export function BookingsExport({ clients, onClose, onOpen, inline }) {
  const [toolsOpen, setToolsOpen] = React.useState(false);
  const today = venueDateKey();
  const [year, setYear] = React.useState(String(Math.max(Number(today.slice(0, 4)), 2027))); // opens on 2027; 'all' = every year
  const [when, setWhen] = React.useState('all'), [pay, setPay] = React.useState('all'), [q, setQ] = React.useState(''), [closedF, setClosedF] = React.useState('all'), [openId, setOpenId] = React.useState(null);
  // Left out until they are real bookings: nobody who has neither signed nor paid anything yet.
  const all = bookingRows(clients.filter(c => c.clientsSigned || (c.paid || 0) > 0), today);
  const yearOptions = [...new Set([String(Math.max(Number(today.slice(0, 4)), 2027)), ...all.map(r => String(r.c.eventDate || '').slice(0, 4)).filter(y => /^\d{4}$/.test(y))])].sort();
  const rows = all.filter(r => (year === 'all' || String(r.c.eventDate || '').slice(0, 4) === year) && (when === 'all' || (when === 'upcoming') === !r.c.isPast) && (pay === 'all' || (pay === 'paid' ? r.status === 'Paid in full' : pay === 'unpaid' ? r.status !== 'Paid in full' : r.status.indexOf('past due') !== -1)) && (closedF === 'all' || (closedF === 'closed') === (r.closed === 'Closed out')) && (!q || (r.c.name + ' ' + r.email + ' ' + r.who + ' ' + r.c.eventDate).toLowerCase().includes(q.toLowerCase())));
  const sum = f => rows.reduce((t, r) => t + f(r), 0);
  const money = c => amount(c, 'USD');
  const day = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[2] + '/' + m[3] + '/' + m[1] : ''; };
  const stamp = today;
  function exportBookings() {
    downloadCsv('NSH-event-bookings-' + stamp + '.xlsx',
      ['Event', 'Event Date', 'Type', 'Upcoming/Past', 'Client Name', 'Client Email', 'Client Phone', 'Payment Status', 'Closed Out', 'Invoice Total', 'Refundable Deposit', 'Refundable Deposit Paid', 'Invoice Total Without Deposit', 'Amount Paid', 'Balance Due', 'Next Payment Due', 'Next Payment Amount'],
      rows.map(r => [r.c.name, day(r.c.eventDate), r.c.type, r.when, r.who, r.email, r.phone, r.status, r.closed, dollars(r.total), dollars(r.deposit), dollars(r.depositPaid), dollars(Math.max(0, r.total - r.deposit)), dollars(r.paid), dollars(r.balance), r.next ? day(r.next.due) : '', r.next ? dollars(r.next.cents) : '']));
  }
  // Estimates for QuickBooks (Wyn): one estimate per event, numbered by its venue code, one line per thing ordered
  // (e.g. SAT Wedding, Security Deposit, Extra Hours, Rehearsal, Brick). Payments are posted against it, and when the
  // event closes it is marked final in the client's Order step and becomes the invoice.
  function exportInvoices() {
    const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const code = iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? MON[+m[2] - 1] + '-' + m[3] + '-' + m[1] : ''; };
    const lines = [];
    rows.forEach(r => {
      const est = r.order.status === 'final' ? 'Invoice' : 'Estimate';
      const made = day(String(r.order.updated_at || r.c.sub?.created_at || today).slice(0, 10));
      invoiceLines(r.c).forEach(l => lines.push([code(r.c.eventDate), est, r.who || r.c.name, r.email, made, day(r.c.eventDate), r.c.name, l.item, l.desc, l.qty, dollars(l.unit), dollars(l.amount), l.deposit ? 'Yes' : 'No', dollars(r.total), dollars(r.paid), dollars(r.balance), r.order.suggested ? 'Suggested from the booking, not checked yet' : '']));
    });
    downloadCsv('NSH-estimates-' + stamp + '.xlsx', ['Estimate No', 'Estimate or Invoice', 'Customer', 'Customer Email', 'Estimate Date', 'Event Date', 'Event', 'Product/Service', 'Description', 'Qty', 'Rate', 'Amount', 'Refundable Deposit', 'Total', 'Paid So Far', 'Balance', 'Note'], lines);
  }
  function exportPayments() {
    const lines = [];
    rows.forEach(r => (r.c.schedule || []).forEach(s => lines.push([r.c.name, day(r.c.eventDate), r.c.type, r.who, r.email, s.label, day(s.due), dollars(s.cents), s.paid ? 'Paid' : 'Unpaid', s.deposit ? 'Yes' : 'No', s.manual ? 'Logged by hand' : ''])));
    downloadCsv('NSH-event-payments-' + stamp + '.xlsx', ['Event', 'Event Date', 'Type', 'Client Name', 'Client Email', 'Payment', 'Due Date', 'Amount', 'Status', 'Refundable Deposit', 'Note'], lines);
  }
  function printList() {
    const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const w = window.open('', '_blank'); if (!w) { alert('Allow pop-ups to print this list.'); return; }
    w.document.write('<!doctype html><title>Event bookings</title><style>body{font:12px system-ui,sans-serif;margin:24px;color:#222}h1{font:700 20px Georgia,serif;margin:0 0 4px}td,th{border-bottom:1px solid #ddd;padding:6px 8px;text-align:left}th{font-size:10px;text-transform:uppercase;color:#777}.r{text-align:right}table{border-collapse:collapse;width:100%}</style><h1>North Star House event bookings</h1><div style="color:#777;margin-bottom:12px">As of ' + esc(day(today)) + ' · ' + rows.length + ' events · Invoiced ' + esc(money(sum(r => r.total))) + ' · Paid ' + esc(money(sum(r => r.paid))) + ' · Owed ' + esc(money(sum(r => r.balance))) + '</div><table><thead><tr><th>Event date</th><th>Event</th><th>Type</th><th>Client</th><th>Status</th><th>Closed out</th><th class="r">Invoice</th><th class="r">Paid</th><th class="r">Balance</th><th style="border-left:2px solid #999">Next payment</th></tr></thead><tbody>' +
      rows.map(r => '<tr><td>' + esc(day(r.c.eventDate)) + '</td><td>' + esc(r.c.name) + '</td><td>' + esc(r.c.type) + '</td><td>' + (r.people.length ? r.people.map(p => esc(p.name)).join('<br>') : esc(r.who)) + '</td><td>' + esc(r.status) + '</td><td>' + esc(r.closed) + '</td><td class="r">' + esc(money(r.total)) + '</td><td class="r">' + esc(money(r.paid)) + '</td><td class="r">' + esc(money(r.balance)) + '</td><td style="border-left:2px solid #999">' + (r.next ? esc((r.next.due ? day(r.next.due) : 'No date') + ' · ' + money(r.next.cents)) : '') + '</td></tr>').join('') + '</tbody></table>');
    w.document.close(); setTimeout(() => w.print(), 300);
  }
  const SANS = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const sel = { border: '1px solid #ded7cb', background: '#fff', borderRadius: 7, padding: '8px 10px', fontFamily: SANS, fontSize: 12 };
  const btn = (primary) => ({ background: primary ? '#886c44' : '#fff', color: primary ? '#fff' : '#886c44', border: '1px solid #886c44', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 600, fontFamily: SANS, cursor: 'pointer' });
  const th = { textAlign: 'left', fontSize: 10, color: '#877b68', textTransform: 'uppercase', letterSpacing: .5, padding: '6px 8px', borderBottom: '1px solid #e6dfd3' };
  const td = { padding: '10px 8px', borderBottom: '1px solid #f0ebe0', verticalAlign: 'top' };
  const tone = s => s === 'Paid in full' ? { background: '#edf4ed', color: '#426b4a' } : s.indexOf('past due') !== -1 ? { background: '#f9eae7', color: '#a64f3c' } : s === 'No invoice on file' ? { background: '#eee', color: '#555' } : { background: '#faf0e6', color: '#9a5d22' };
  const outer = inline ? { fontFamily: SANS } : { position: 'fixed', inset: 0, background: 'rgba(40,30,15,.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8 };
  const innerBox = inline ? { fontFamily: SANS, background: '#fff', borderRadius: 12, border: '0.5px solid #e8e0d5', padding: 18 } : { fontFamily: SANS, background: '#fff', borderRadius: 14, maxWidth: 'none', width: '100%', maxHeight: '96vh', overflowY: 'auto', padding: 22 };
  return <div onClick={e => { if (!inline && e.target === e.currentTarget) onClose(); }} style={outer}>
    <div role={inline ? undefined : 'dialog'} aria-label="Bookings and payments" style={innerBox}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
        <div style={{ fontSize: 20, fontWeight: 700, color: '#2a2a2a', fontFamily: 'Cardo,serif' }}>Bookings &amp; payments</div>
        {!inline && <a onClick={onClose} style={{ cursor: 'pointer', color: '#886c44', fontSize: 13, fontWeight: 600 }}>Close ×</a>}
      </div>
      <div style={{ fontSize: 13, color: '#888', marginBottom: 14 }}>Every signed or paid booking with what was invoiced, what is paid and what is still owed. Download it for QuickBooks, or print it.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
        <select value={year} onChange={e => setYear(e.target.value)} style={sel} aria-label="Year"><option value="all">All years</option>{yearOptions.map(y => <option key={y} value={y}>{y}</option>)}</select>
        <select value={when} onChange={e => setWhen(e.target.value)} style={sel}><option value="all">Upcoming and past</option><option value="upcoming">Upcoming only</option><option value="past">Past only</option></select>
        <select value={pay} onChange={e => setPay(e.target.value)} style={sel}><option value="all">Paid and unpaid</option><option value="paid">Paid in full</option><option value="unpaid">Not fully paid</option><option value="late">Past due</option></select>
        <select value={closedF} onChange={e => setClosedF(e.target.value)} style={sel}><option value="all">Closed and open</option><option value="closed">Closed out</option><option value="open">Not closed out</option></select>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, email, date…" style={{ ...sel, flex: 1, minWidth: 140, maxWidth: 260 }} />
        <span style={{ flex: 1 }} />
        <div style={{ position: 'relative' }}>
          {toolsOpen && <div onClick={() => setToolsOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />}
          <button type="button" style={{ ...btn(true), display: 'inline-flex', alignItems: 'center', gap: 8 }} onClick={() => setToolsOpen(o => !o)} aria-haspopup="menu" aria-expanded={toolsOpen}>Tools <span style={{ fontSize: 10, opacity: 0.8 }}>{toolsOpen ? '▲' : '▼'}</span></button>
          {toolsOpen && <div role="menu" style={{ position: 'absolute', right: 0, top: 'calc(100% + 6px)', zIndex: 50, background: '#fff', border: '0.5px solid #e0d8cc', borderRadius: 10, boxShadow: '0 8px 24px rgba(60,45,20,0.16)', padding: '6px 0', minWidth: 270 }}>
            {[
              ['⬇  Estimates for QuickBooks', exportInvoices, 'One estimate per event, one line per thing ordered (SAT Wedding, security deposit, extra hours, rehearsal, brick), with what is paid and owed'],
              ['⬇  Bookings summary', exportBookings, 'One row per event: totals, paid, balance, next payment'],
              ['⬇  Payment lines', exportPayments, 'One row per scheduled payment (deposit, installments, security deposit)'],
              ['🖨  Print list', printList, 'Print this list'],
            ].map(([label, fn, tip]) => <button key={label} role="menuitem" type="button" title={tip} disabled={!rows.length} onClick={() => { setToolsOpen(false); fn(); }}
              style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: '9px 16px', fontSize: 13.5, color: rows.length ? '#3a3226' : '#bbb', cursor: rows.length ? 'pointer' : 'default', fontFamily: 'inherit' }}
              onMouseEnter={e => { if (rows.length) e.currentTarget.style.background = '#faf6ec'; }} onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}>{label}</button>)}
          </div>}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 13, marginBottom: 10 }}>
        <span><b>{rows.length}</b> events</span><span>Invoiced <b>{money(sum(r => r.total))}</b></span><span>Paid <b style={{ color: '#426b4a' }}>{money(sum(r => r.paid))}</b></span><span>Still owed <b style={{ color: '#9a5d22' }}>{money(sum(r => r.balance))}</b></span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, tableLayout: 'auto' }}>
          <thead><tr><th style={th}>Event date</th><th style={th}>Event</th><th style={th}>Client</th><th style={th}>Status</th><th style={{ ...th, textAlign: 'right' }}>Invoice</th><th style={{ ...th, textAlign: 'right' }}>Paid</th><th style={{ ...th, textAlign: 'right' }}>Balance</th></tr></thead>
          <tbody>{rows.length === 0 ? <tr><td style={td} colSpan={7}>No bookings match.</td></tr> : rows.map(r => <React.Fragment key={r.c.id}><tr onClick={() => setOpenId(openId === r.c.id ? null : r.c.id)} style={{ cursor: 'pointer', background: openId === r.c.id ? '#fbf8f2' : undefined, opacity: r.c.isPast && openId !== r.c.id ? 0.5 : 1, filter: r.c.isPast && openId !== r.c.id ? 'grayscale(1)' : undefined }}>
            <td style={{ ...td, whiteSpace: 'nowrap', fontWeight: 600, color: '#886c44' }}>{openId === r.c.id ? '▾ ' : '▸ '}{day(r.c.eventDate) || 'TBD'}</td>
            <td style={{ ...td, minWidth: 150, maxWidth: 240 }}><div style={{ fontWeight: 600 }}>{r.c.name}</div><div style={{ color: '#888', fontSize: 11.5, marginTop: 1 }}>{r.c.type}</div></td>
            <td style={{ ...td, minWidth: 150, maxWidth: 230 }}>{r.people.length ? r.people.map((p, i) => <div key={i} style={{ marginBottom: i < r.people.length - 1 ? 4 : 0 }}>{p.name}{p.email && <div style={{ color: '#999', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={p.email}>{p.email}</div>}</div>) : <div>{r.who}<div style={{ color: '#999', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.email}>{r.email}</div></div>}</td>
            <td style={{ ...td, whiteSpace: 'nowrap' }}><div><span style={{ ...tone(r.status), display: 'inline-block', padding: '2px 9px', borderRadius: 5, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>{r.status}</span></div><div style={{ marginTop: 4 }}><span style={{ ...(r.closed === 'Closed out' ? { background: '#edf4ed', color: '#426b4a' } : r.closed === 'Not yet held' ? { background: '#eee', color: '#555' } : { background: '#faf0e6', color: '#9a5d22' }), display: 'inline-block', padding: '2px 9px', borderRadius: 5, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>{r.closed === 'Closed out' ? '✓ Closed out' : r.closed}</span></div></td>
            <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{money(r.total)}</td><td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap' }}>{money(r.paid)}</td><td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600 }}>{money(r.balance)}</td>
          </tr>{openId === r.c.id && <tr><td colSpan={7} style={{ padding: '4px 8px 16px 28px', background: '#fbf8f2', borderBottom: '1px solid #e6dfd3' }}>
            {(() => { const L = invoiceLines(r.c); const sub = L.reduce((t, l) => t + l.amount, 0); return L.length === 0 ? <div className="vc-muted">No invoice on file for this booking yet.</div> : <table style={{ width: '100%', maxWidth: 820, borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead><tr><th style={th}>Item</th><th style={th}>Description</th><th style={{ ...th, textAlign: 'right' }}>Qty</th><th style={{ ...th, textAlign: 'right' }}>Price</th><th style={{ ...th, textAlign: 'right' }}>Amount</th></tr></thead>
              <tbody>{L.map((l, i) => <tr key={i}><td style={{ ...td, paddingLeft: l.child ? 24 : 8, fontWeight: l.child ? 400 : 600 }}>{l.child ? '↳ ' : ''}{l.item}{l.deposit && !/refundable/i.test(l.item + ' ' + (l.desc || '')) ? ' (refundable)' : ''}</td><td style={{ ...td, color: '#666' }}>{l.desc}</td><td style={{ ...td, textAlign: 'right' }}>{l.qty}</td><td style={{ ...td, textAlign: 'right' }}>{money(l.unit)}</td><td style={{ ...td, textAlign: 'right' }}>{money(l.amount)}</td></tr>)}
                <tr><td style={{ ...td, fontWeight: 700 }} colSpan={4}>Invoice total</td><td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{money(r.total)}</td></tr>
                <tr><td style={td} colSpan={4}>Paid</td><td style={{ ...td, textAlign: 'right', color: '#426b4a' }}>{money(r.paid)}</td></tr>
                <tr><td style={{ ...td, fontWeight: 700 }} colSpan={4}>Balance due</td><td style={{ ...td, textAlign: 'right', fontWeight: 700 }}>{money(r.balance)}</td></tr></tbody>
            </table>; })()}
            {(r.c.schedule || []).length > 0 && <table style={{ width: '100%', maxWidth: 820, borderCollapse: 'collapse', fontSize: 12.5, marginTop: 12 }}>
              <thead><tr><th style={th}>Payment schedule</th><th style={th}>Due</th><th style={{ ...th, textAlign: 'right' }}>Amount</th><th style={th}>Status</th></tr></thead>
              <tbody>{r.c.schedule.map((p, i) => <tr key={i}><td style={td}>{p.label}</td><td style={td}>{p.due ? day(p.due) : 'No date'}</td><td style={{ ...td, textAlign: 'right' }}>{money(p.cents)}</td><td style={{ ...td, color: p.paid ? '#426b4a' : '#9a5d22', fontWeight: 600 }}>{p.paid ? '✓ Paid' : 'Due'}</td></tr>)}</tbody>
            </table>}
            <button type="button" style={{ ...btn(false), marginTop: 10 }} onClick={() => onOpen(r.c)}>Open booking →</button>
          </td></tr>}</React.Fragment>)}</tbody>
        </table>
      </div>
      <div className="vc-muted" style={{ marginTop: 12 }}>"Invoice" is what the client ordered, including the refundable security deposit. Click a row to see the items; edit them in the client's Order step, and mark it final when the event closes.</div>
    </div>
  </div>;
}

// Bookings vs availability, month by month (Derek's request). "Expected" days = the weekdays we
// believe we should be able to book every time (default Sat + Sun, adjustable, remembered per
// browser); "all days" = every day of the month. Booked = distinct days with a booked event
// (a multi-day event counts each of its days). "Last year by this date" = how many of that month's
// days last year were already booked on this same calendar date, i.e. are we ahead of pace.
// A gold four-point star: the bullet in front of each Current stats section heading.
const StatStar = () => <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M12 1.5c.7 6.2 4.3 9.8 10.5 10.5-6.2.7-9.8 4.3-10.5 10.5C11.3 16.3 7.7 12.7 1.5 12 7.7 11.3 11.3 7.7 12 1.5z" fill="#a88b52"/></svg>;
// A plain line chart (no library): one line per series across the months. A null value leaves a gap in that line.
// series: [{ label, color, values: [12 numbers or null], strong }]. Hover (or tap) a point to see its number.
function MonthLineChart({ labels, series }) {
  const W = 760, H = 340, L = 44, R = 20, T = 20, B = 44;
  const all = series.flatMap(s => s.values).filter(v => v != null);
  const top = Math.max(4, ...all), step = top <= 8 ? 2 : top <= 20 ? 5 : 10, yMax = Math.ceil(top / step) * step;
  const x = i => L + (i * (W - L - R)) / (labels.length - 1);
  const y = v => T + (1 - v / yMax) * (H - T - B);
  const ticks = []; for (let v = 0; v <= yMax; v += step) ticks.push(v);
  const [tip, setTip] = React.useState(null);
  return <div>
    <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', margin: '0 0 6px 2px', fontSize: 13, fontWeight: 600 }}>
      {series.map(s => <span key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: s.strong ? '#4a3b24' : '#7a7368' }}>
        <span style={{ width: 22, height: 0, borderTop: (s.strong ? 4 : 2.5) + 'px solid ' + s.color, borderRadius: 2 }} />{s.label}</span>)}
    </div>
    <svg viewBox={'0 0 ' + W + ' ' + H} role="img" aria-label="Events booked each month, by year" style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}>
      {ticks.map(v => <g key={v}>
        <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? '#d8cfbf' : '#ebe5da'} strokeWidth="1" />
        <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#8a8478">{v}</text>
      </g>)}
      {labels.map((m, i) => <text key={m} x={x(i)} y={H - 16} textAnchor="middle" fontSize="12" fill="#8a8478">{m.slice(0, 3)}</text>)}
      {series.map(s => {
        const segs = []; let cur = [];
        s.values.forEach((v, i) => { if (v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([x(i), y(v)]); });
        if (cur.length) segs.push(cur);
        return <g key={s.label}>
          {segs.map((seg, k) => <polyline key={k} points={seg.map(q => q.join(',')).join(' ')} fill="none" stroke={s.color} strokeWidth={s.strong ? 3.5 : 2.2} strokeLinejoin="round" strokeLinecap="round" />)}
          {s.values.map((v, i) => v == null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={s.strong ? 5 : 3.5} fill={s.strong ? s.color : '#fff'} stroke={s.color} strokeWidth="2"
            onMouseEnter={() => setTip({ i, s: s.label, v })} onMouseLeave={() => setTip(null)} onClick={() => setTip(t => t && t.i === i && t.s === s.label ? null : { i, s: s.label, v })} style={{ cursor: 'pointer' }}><title>{s.label + ' · ' + labels[i] + ': ' + v}</title></circle>)}
        </g>;
      })}
      {tip && (() => { const cx = x(tip.i), cy = y(tip.v), w = 150, bx = Math.min(Math.max(cx - w / 2, L), W - R - w);
        return <g pointerEvents="none"><rect x={bx} y={Math.max(0, cy - 48)} width={w} height="34" rx="8" fill="#2c2418" /><text x={bx + w / 2} y={Math.max(0, cy - 48) + 21} textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">{tip.s + ' · ' + labels[tip.i].slice(0, 3) + ': ' + tip.v}</text></g>; })()}
    </svg>
  </div>;
}
const AV_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
function AvailabilityStats({ clients, year, title }) {
  const today = venueDateKey();
  const thisYear = Number(today.slice(0, 4));
  const [typeFilter, setTypeFilter] = React.useState('all'); // 'all' = every event type
  const [view, setView] = React.useState('table'); // 'table' | 'graph'
  const [pop, setPop] = React.useState(null); // month number whose booked events are open in the popup (-1 = the whole year)
  const typeNames = [...new Set(clients.map(c => c.type).filter(Boolean))].sort((a, b) => (a === 'Wedding' ? -1 : b === 'Wedding' ? 1 : a.localeCompare(b)));
  // Always offer Nonprofit (matches any nonprofit-type event) and Rehearsals (counts only, from the venue team's yearly numbers).
  const typeOptions = typeNames.some(t => typeBucket(t) === 'Nonprofit') ? typeNames : [...typeNames, 'Nonprofit'];
  const isReh = typeFilter === REHEARSALS;
  const typeMatch = c => typeFilter === 'all' || c.type === typeFilter || (typeFilter === 'Nonprofit' && typeBucket(c.type || '') === 'Nonprofit');
  // Every booked day -> the earliest date it was booked (when the pre-booking came in), or null if unknown.
  const booked = {};
  clients.forEach(c => {
    if (!c.eventDate || c.eventDate < '2000') return;
    if (!typeMatch(c)) return;
    const madeOn = String(c.sub?.created_at || '').slice(0, 10) || null;
    let d = c.eventDate, guard = 0;
    const end = c.eventEnd && c.eventEnd >= c.eventDate ? c.eventEnd : c.eventDate;
    while (d <= end && guard++ < 14) { if (!(d in booked) || (madeOn && (!booked[d] || madeOn < booked[d]))) booked[d] = madeOn; d = shiftDate(d, 1); }
  });
  const years = Object.keys(booked).map(d => Number(d.slice(0, 4)));
  const minYear = Math.min(thisYear - 1, ...years), maxYear = Math.max(thisYear + 1, ...years);
  const pad = n => String(n).padStart(2, '0');
  const sameDayLastYear = shiftDate(today, -365);
  const monthRow = (y, m) => {
    const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    let bookedDays = 0, bookedByNow = 0, avail = 0, bookedAvail = 0; // avail = the month's Fridays, Saturdays and Sundays
    for (let i = 1; i <= days; i++) {
      const key = y + '-' + pad(m + 1) + '-' + pad(i);
      const dow = new Date(key + 'T12:00:00Z').getUTCDay(), isFSS = dow === 5 || dow === 6 || dow === 0;
      if (isFSS) avail++;
      if (key in booked) { bookedDays++; if (isFSS) bookedAvail++; if (booked[key] && booked[key] <= sameDayLastYear) bookedByNow++; }
    }
    return { days, bookedDays, bookedByNow, avail, bookedAvail };
  };
  const rows = AV_MONTHS.map((name, m) => ({ name, m, cur: monthRow(year, m), }));
  const tot = k => rows.reduce((t, r) => t + r.cur[k], 0);
  const pct = (a, b) => b ? Math.round((a / b) * 100) + '%' : '—';
  const SANS = 'inherit'; // the Portal's own font, same as the rest of Venue Rentals
  const th = { textAlign: 'center', fontSize: 12, color: '#8a8478', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', padding: '6px 8px 10px', verticalAlign: 'bottom' };
  const td = { textAlign: 'center', padding: '11px 8px', borderTop: '1px solid #ebe5da', whiteSpace: 'nowrap', fontSize: 15, color: '#2a2a2a' };
  const tdTot = { ...td, borderTop: '2px solid #e6d9bd', fontWeight: 700 };
  const bar = (a, b) => { const p = b ? Math.min(100, (a / b) * 100) : 0; return <div style={{ height: 5, background: '#f0ebe0', borderRadius: 3, marginTop: 3 }}><div style={{ width: p + '%', height: 5, borderRadius: 3, background: b && a >= b ? '#2e7d32' : '#b58a3c' }} /></div>; };
  const chip = on => ({ border: '1px solid ' + (on ? '#886c44' : '#e0d8cc'), background: on ? '#886c44' : '#fff', color: on ? '#fff' : '#886c44', borderRadius: 999, padding: '3px 9px', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: SANS });
  return <div>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 6, marginBottom: 10 }}>
      <div className="vc-cs-h" style={{ fontFamily: 'Cardo,serif', fontSize: 25, fontWeight: 700, color: '#4a4742', display: 'flex', alignItems: 'center', gap: 12 }}><StatStar />{title}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <button type="button" onClick={() => setView(v => v === 'graph' ? 'table' : 'graph')} style={{ border: '1px solid #886c44', borderRadius: 999, padding: '4px 14px', fontSize: 12, fontWeight: 600, color: view === 'graph' ? '#fff' : '#886c44', background: view === 'graph' ? '#886c44' : '#fff', fontFamily: 'inherit', cursor: 'pointer' }}>{view === 'graph' ? 'View as table' : 'View in line graph'}</button>
      <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} aria-label="Event type" style={{ border: '1px solid #886c44', borderRadius: 999, padding: '4px 12px', fontSize: 12, fontWeight: 600, color: '#886c44', background: '#fff', fontFamily: 'inherit', cursor: 'pointer' }}>
        <option value="all">All events</option>
        {typeOptions.map(t => <option key={t} value={t}>{t}</option>)}
        <option value={REHEARSALS}>Rehearsals</option>
      </select>
      </div>
    </div>
    {(() => {
      // The two earlier years come from the venue team's yearly numbers when we have them (BOOKED_FIXED), otherwise from the portal's bookings.
      const eventsIn = (y, m) => clients.filter(c => typeMatch(c) && String(c.eventDate || '').slice(0, 7) === y + '-' + pad(m + 1)).length;
      // The venue team's yearly numbers do not include the Empire Club events, so those are added on top for the months they fall in.
      const empireIn = (y, m) => clients.filter(c => typeMatch(c) && /^\s*empire club/i.test(c.name || '') && String(c.eventDate || '').slice(0, 7) === y + '-' + pad(m + 1)).length;
      // null = this year's numbers are not split by type yet, so there is nothing honest to show for the chosen type.
      const rehIn = (y, m) => BOOKED_REHEARSALS_MONTHLY[y] ? BOOKED_REHEARSALS_MONTHLY[y][m] : null;
      const fixedIn = (y, m) => typeFilter === 'all' ? BOOKED_FIXED[y][m] : BOOKED_FIXED_TYPES[y] ? BOOKED_FIXED_TYPES[y][typeBucket(typeFilter)][m] : null;
      const prevVal = (y, r) => isReh ? rehIn(y, r.m) : BOOKED_FIXED[y] ? (fixedIn(y, r.m) == null ? null : fixedIn(y, r.m) + empireIn(y, r.m)) : eventsIn(y, r.m);
      const sumOrNull = list => list.some(v => v == null) ? null : list.reduce((t, v) => t + v, 0);
      const prevTot = y => isReh ? (BOOKED_REHEARSALS[y] != null ? BOOKED_REHEARSALS[y] : null) : sumOrNull(rows.map(r => prevVal(y, r)));
      const show = v => v == null ? '—' : v;
      const diff = (a, b) => (a == null || b == null) ? <span style={{ color: '#bbb' }}>—</span> : deltaText(a - b);
      const diffColor = (a, b) => (a == null || b == null) ? '#bbb' : deltaColor(a - b);
      const curVal = r => isReh ? rehIn(year, r.m) : BOOKED_FIXED[year] ? (fixedIn(year, r.m) == null ? null : fixedIn(year, r.m) + empireIn(year, r.m)) : eventsIn(year, r.m);
      const curTot = isReh ? (BOOKED_REHEARSALS[year] != null ? BOOKED_REHEARSALS[year] : null) : sumOrNull(rows.map(r => curVal(r)));
      const deltaText = d => <><span style={{ display: 'inline-block', width: '0.8em', textAlign: 'right' }}>{d > 0 ? '+' : d < 0 ? '−' : ''}</span><span style={{ display: 'inline-block', width: '1.4em', textAlign: 'left' }}>{Math.abs(d)}</span></>;
      const deltaColor = d => d > 0 ? '#2e7d32' : d < 0 ? '#b3261e' : '#999';
      if (view === 'graph') return <MonthLineChart labels={AV_MONTHS} series={[
        { label: String(year - 2), color: '#c62828', values: rows.map(r => prevVal(year - 2, r)) },
        { label: String(year - 1), color: '#e8871e', values: rows.map(r => prevVal(year - 1, r)) },
        { label: String(year), color: '#2e7d32', strong: true, values: rows.map(r => curVal(r)) },
      ]} />;
      return <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
        <thead><tr>
          <th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Month</th>
          <th style={{ ...th, color: '#999', textAlign: 'center', whiteSpace: 'nowrap' }}>{year - 2} booked</th>
          <th style={{ ...th, color: '#999', textAlign: 'center', whiteSpace: 'nowrap' }}>{year - 1} booked</th>
          <th style={{ ...th, textAlign: 'center', whiteSpace: 'nowrap' }}>{year} booked</th>
          <th style={{ ...th, textAlign: 'center', whiteSpace: 'nowrap' }}>{year} vs {year - 1}</th>
        </tr></thead>
        <tbody>
          {rows.map(r => <tr key={r.m}>
            <td style={{ ...td, textAlign: 'left', paddingLeft: 0, fontWeight: 600 }}>{r.name}</td>
            <td style={{ ...td, textAlign: 'center', color: '#888' }}>{show(prevVal(year - 2, r))}</td>
            <td style={{ ...td, textAlign: 'center', color: '#888' }}>{show(prevVal(year - 1, r))}</td>
            <td style={{ ...td, textAlign: 'center', fontWeight: 700, color: '#4a3b24' }}><span role="button" tabIndex={0} title={'See the events booked in ' + r.name} onClick={() => setPop(r.m)} onKeyDown={e => { if (e.key === 'Enter') setPop(r.m); }} style={{ cursor: 'pointer', borderBottom: '1px dotted #886c44', padding: '0 4px' }}>{show(curVal(r))}</span></td>
            <td style={{ ...td, textAlign: 'center', fontWeight: 600, color: diffColor(curVal(r), prevVal(year - 1, r)) }}>{diff(curVal(r), prevVal(year - 1, r))}</td>
          </tr>)}
          <tr>
            <td style={{ ...tdTot, textAlign: 'left', paddingLeft: 0 }}>Year</td>
            <td style={{ ...tdTot, textAlign: 'center', color: '#888' }}>{show(prevTot(year - 2))}</td>
            <td style={{ ...tdTot, textAlign: 'center', color: '#888' }}>{show(prevTot(year - 1))}</td>
            <td style={{ ...tdTot, textAlign: 'center', color: '#4a3b24' }}><span role="button" tabIndex={0} title={'See every event booked in ' + year} onClick={() => setPop(-1)} onKeyDown={e => { if (e.key === 'Enter') setPop(-1); }} style={{ cursor: 'pointer', borderBottom: '1px dotted #886c44', padding: '0 4px' }}>{show(curTot)}</span></td>
            <td style={{ ...tdTot, textAlign: 'center', color: diffColor(curTot, prevTot(year - 1)) }}>{diff(curTot, prevTot(year - 1))}</td>
          </tr>
          {/* Rehearsals are only known as a yearly total (BOOKED_REHEARSALS), so these rows show "—" for other years and when a type is picked. */}
          {(() => {
            const reh = y => typeFilter === 'all' && BOOKED_REHEARSALS[y] != null ? BOOKED_REHEARSALS[y] : null;
            const yearTot = y => y === year ? curTot : prevTot(y);
            const cell = (v, y) => <td key={y} style={{ ...td, textAlign: 'center', color: y === year ? '#4a3b24' : '#888', fontSize: 14 }}>{v == null ? '—' : v}</td>;
            const ys = [year - 2, year - 1, year];
            // The yearly number from the venue team is HoneyBook only, so bookings that exist only in the Portal (no HoneyBook import) are added on top: their invoice total, refundable deposit included.
            const portalOnly = y => { const list = clients.filter(c => !c.hb && c.total > 0 && String(c.eventDate || '').slice(0, 4) === String(y)); return { n: list.length, dollars: list.reduce((t, c) => t + c.total, 0) / 100 }; };
            // The current and coming years have no fixed number: they are the live total of every booking's invoice (HoneyBook and Portal), so they change as bookings and payments change.
            const liveYear = y => BOOKED_REVENUE[y] == null && y >= new Date().getFullYear();
            const liveAll = y => { const list = clients.filter(c => c.total > 0 && String(c.eventDate || '').slice(0, 4) === String(y)); return { n: list.length, dollars: list.reduce((t, c) => t + c.total, 0) / 100 }; };
            const rev = y => typeFilter !== 'all' ? null : BOOKED_REVENUE[y] != null ? BOOKED_REVENUE[y] + portalOnly(y).dollars : liveYear(y) && liveAll(y).n > 0 ? liveAll(y).dollars : null;
            const revTip = y => rev(y) == null ? undefined : liveYear(y) ? 'All ' + y + ' bookings so far (' + liveAll(y).n + '), invoice totals with refundable deposits. Updates as bookings change.' : 'HoneyBook ' + '$' + BOOKED_REVENUE[y].toLocaleString('en-US') + ' + Portal-only bookings $' + Math.round(portalOnly(y).dollars).toLocaleString('en-US') + ' (' + portalOnly(y).n + ')';
            const usd = v => v == null ? null : '$' + Math.round(v).toLocaleString('en-US');
            const revUp = rev(year) != null && rev(year - 1) != null ? rev(year) >= rev(year - 1) : null;
            const revRow = ys.some(y => rev(y) != null) ? <tr>
                <td style={{ ...td, textAlign: 'left', paddingLeft: 0, fontWeight: 700, fontSize: 14 }}>Rental revenue<div style={{ fontSize: 11, fontWeight: 400, color: '#999' }}>includes refundable deposits</div></td>
                {ys.map(y => <td key={y} title={revTip(y)} style={{ ...td, textAlign: 'center', color: y === year ? '#4a3b24' : '#888', fontSize: 14 }}>{rev(y) == null ? '—' : usd(rev(y))}</td>)}
                <td style={{ ...td, textAlign: 'center', fontSize: 14, fontWeight: 600, color: revUp == null ? '#bbb' : revUp ? '#2e7d32' : '#b3261e' }}>{revUp == null ? '—' : (revUp ? '+' : '−') + usd(Math.abs(rev(year) - rev(year - 1)))}</td>
              </tr> : null;
            if (!ys.some(y => reh(y) != null)) return revRow;
            return <>
              <tr>
                <td style={{ ...td, textAlign: 'left', paddingLeft: 0, fontWeight: 600, fontSize: 14 }}>Rehearsals</td>
                {ys.map(y => cell(reh(y), y))}
                <td style={td} />
              </tr>
              <tr>
                <td style={{ ...td, textAlign: 'left', paddingLeft: 0, fontWeight: 700, fontSize: 14 }}>Total</td>
                {ys.map(y => cell(reh(y) != null ? yearTot(y) + reh(y) : null, y))}
                <td style={td} />
              </tr>
              {revRow}
            </>;
          })()}
        </tbody>
      </table>
      </div>;
    })()}
    {pop !== null && !isReh && (() => {
      const list = clients.filter(c => typeMatch(c) && c.eventDate && String(c.eventDate).slice(0, 4) === String(year) && (pop === -1 || Number(String(c.eventDate).slice(5, 7)) === pop + 1))
        .sort((a, b) => String(a.eventDate).localeCompare(String(b.eventDate)));
      const expected = pop === -1 ? rows.reduce((t, r) => t + (BOOKED_FIXED[year] ? BOOKED_FIXED[year][r.m] : 0), 0) : (BOOKED_FIXED[year] ? BOOKED_FIXED[year][pop] : list.length);
      return <div role="dialog" aria-modal="true" onClick={() => setPop(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(30,24,16,0.45)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
        <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, maxWidth: 520, width: '100%', maxHeight: '80vh', overflowY: 'auto', padding: '20px 22px', boxShadow: '0 12px 40px rgba(0,0,0,0.25)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ fontFamily: 'Cardo,serif', fontSize: 24, fontWeight: 700, color: '#4a4742' }}>{pop === -1 ? 'Events booked in ' + year : 'Events booked · ' + AV_MONTHS[pop] + ' ' + year}</div>
            <button type="button" className="vc-open" onClick={() => setPop(null)} aria-label="Close">Close ×</button>
          </div>
          <div style={{ fontSize: 12, color: '#8a8478', margin: '4px 0 10px' }}>{list.length} {list.length === 1 ? 'event' : 'events'}{typeFilter !== 'all' ? ' · ' + typeFilter : ''}</div>
          {(() => { const arr = BOOKED_REHEARSALS_MONTHLY[year]; const n = typeFilter !== 'all' || !arr ? 0 : pop === -1 ? arr.reduce((t, v) => t + v, 0) : arr[pop]; return n > 0 ? <div style={{ fontSize: 12, color: '#886c44', fontWeight: 600, marginBottom: 8 }}>Plus {n} {n === 1 ? 'rehearsal' : 'rehearsals'} {pop === -1 ? 'this year' : 'this month'}</div> : null; })()}
          {list.length === 0 ? <div style={{ color: '#999', fontSize: 14, padding: '14px 0' }}>No events on file in the Portal for this month.</div> : list.map(c => <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderTop: '1px solid #ebe5da' }}>
            <div><div style={{ fontWeight: 600, color: '#2a2a2a', fontSize: 14 }}>{c.name}</div>{c.type ? <div style={{ fontSize: 12, color: '#8a8478' }}>{c.type}</div> : null}</div>
            <div style={{ color: '#886c44', fontWeight: 600, fontSize: 13, whiteSpace: 'nowrap' }}>{dateLabel(c.eventDate)}</div>
          </div>)}
          {expected > list.length && typeFilter === 'all' ? <div style={{ fontSize: 11.5, color: '#999', marginTop: 10 }}>The venue team's yearly count is {expected}; the Portal only holds the {list.length} listed here.</div> : null}
        </div>
      </div>;
    })()}
  </div>;
}

// Booked events by the month the event is held, for past years. Supplied by the venue team (the Portal only holds 2026 events from
// September on), so these are fixed. Twelve numbers, January to December. To add another year, add a line: 2024: [Jan, Feb, ... Dec].
const BOOKED_FIXED = { 2024: [0, 0, 0, 2, 8, 1, 3, 0, 8, 6, 0, 2], 2025: [0, 0, 0, 1, 9, 9, 4, 2, 7, 4, 1, 1], 2026: [1, 2, 0, 4, 8, 9, 1, 1, 5, 4, 2, 0] };
// The same yearly numbers split by type, so the event-type filter works for these years. Each row adds up to the month's number above.
const BOOKED_FIXED_TYPES = { 2024: {
  Weddings:          [0, 0, 0, 1, 5, 1, 2, 0, 6, 5, 0, 0],
  'Private parties': [0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1],
  Nonprofit:         [0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1],
  Concerts:          [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Other:             [0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 0, 0],
}, 2026: {
  Weddings:          [0, 0, 0, 2, 8, 5, 0, 0, 5, 4, 1, 0],
  'Private parties': [1, 2, 0, 1, 0, 2, 1, 1, 0, 0, 1, 0], // includes the two "Other" events, which were private events
  Nonprofit:         [0, 0, 0, 1, 0, 2, 0, 0, 0, 0, 0, 0],
  Concerts:          [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Other:             [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
}, 2025: {
  Weddings:          [0, 0, 0, 1, 7, 6, 2, 1, 5, 4, 1, 0],
  'Private parties': [0, 0, 0, 0, 0, 2, 2, 0, 1, 0, 0, 1], // includes the two "Other" events, which were private events
  Nonprofit:         [0, 0, 0, 0, 2, 1, 0, 1, 1, 0, 0, 0],
  Concerts:          [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  Other:             [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
} };
// Which of those rows a Portal event type belongs to.
const typeBucket = t => /wedding/i.test(t) ? 'Weddings' : /non[- ]?profit/i.test(t) ? 'Nonprofit' : /concert/i.test(t) ? 'Concerts' : /private|party/i.test(t) ? 'Private parties' : 'Other';
// Identifiable rehearsals per year (a yearly total only; not split by month). Shown under the Year row for the years listed here.
// Rental revenue per year, including the refundable deposits (from the venue team). Shown under the Year row for the years listed.
const BOOKED_REVENUE = { 2025: 143829, 2026: 151842 };
const REHEARSALS = '__rehearsals__'; // the event-type drop-down value for the rehearsals view
const BOOKED_REHEARSALS = { 2024: 7, 2025: 8, 2026: 5, 2027: 3 };
// Rehearsals by month where known (shown in a month's list as "plus N rehearsals"). January to December.
const BOOKED_REHEARSALS_MONTHLY = { 2027: [0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0], 2025: [0, 0, 0, 0, 1, 2, 0, 0, 1, 3, 1, 0], 2026: [0, 0, 0, 0, 1, 2, 0, 0, 0, 1, 1, 0] };
const BOOKED_GOAL_YEAR = 2026; // each month's goal for the live year is that month's number here: meet it or go over it
const BOOKED_LIVE_YEAR = 2027; // counted live from the Portal's booked events
const BOOKED_SINCE = '2026-09-01'; // the "Events booked" count starts here: when the Portal replaced HoneyBook
// A client marked __booked_via_honeybook booked in HoneyBook, so it is not counted among the bookings made in the Portal.
const bookedOn = c => (c.sub && c.sub.answers && c.sub.answers.__booked_via_honeybook) ? '' : String((c.hb && c.hb.project && c.hb.project.created_at) || (c.sub && c.sub.created_at) || '').slice(0, 10);
const BOOKED_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Homepage Current Stats: events booked this calendar year, and their income without the refundable security deposits.
// Booked = a payment has come in (Empire Club events always count). Same rules as the top band of Venue Rentals > Current stats.
// Empire Club events stay green (nothing to chase) until 5 months before the event; after that the usual colors apply.
function empireGreen(c, today) {
  if (!/^\s*empire club/i.test(c.name || '') || !c.eventDate || !today) return false;
  const d = new Date(c.eventDate + 'T12:00:00'); d.setMonth(d.getMonth() - 5);
  const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return today < key;
}

export function venueYearSummary(clients) {
  const year = venueDateKey().slice(0, 4);
  const sum = (arr, f) => arr.reduce((t, x) => t + (f(x) || 0), 0);
  const booked = (clients || []).filter(c => ((c.paid || 0) > 0 || /^\s*empire club/i.test(c.name || '')) && c.eventDate && c.eventDate.slice(0, 4) === year);
  const net = c => { const sched = c.schedule || []; const total = c.total != null ? c.total : sum(sched, s => s.cents); return Math.max(0, total - sum(sched.filter(s => s.deposit), s => s.cents)); };
  const empire = booked.filter(c => /^\s*empire club/i.test(c.name || '')).length;
  const fixed = BOOKED_FIXED[Number(year)];
  const count = fixed ? fixed.reduce((t, v) => t + v, 0) + empire : booked.length;
  // Income without the refundable deposits. Where the venue team gives the year's gross rental revenue, it is that minus $800 for each event (plus any Portal-only bookings, minus their own deposits); otherwise the Portal's paid events without deposits.
  const portalOnly = (clients || []).filter(c => !c.hb && c.total > 0 && c.eventDate && c.eventDate.slice(0, 4) === year);
  const income = BOOKED_REVENUE[Number(year)] != null ? (BOOKED_REVENUE[Number(year)] - 800 * count) * 100 + sum(portalOnly, net) : sum(booked, net);
  return { year, count, income };
}

export function ClientStats({ clients, allClients, onClose, onOpenClient }) {
  const [listOf, setListOf] = React.useState(null); // { title, clients }: the booked clients behind a number, shown as a list
  const thisYearNow = Number(venueDateKey().slice(0, 4));
  const [year, setYear] = React.useState(Math.max(thisYearNow, 2027)); // opens on 2027
  const eventYears = (allClients || clients).map(c => Number(String(c.eventDate || '').slice(0, 4))).filter(y => y > 2000);
  const minYear = Math.min(thisYearNow - 1, ...eventYears), maxYear = Math.max(thisYearNow + 1, ...eventYears);
  const sum = (arr, f) => arr.reduce((t, x) => t + (f(x) || 0), 0);
  const money = c => amount(c, 'USD');
  const [extra, setExtra] = React.useState(null);
  React.useEffect(() => {
    let off = false;
    const H = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY };
    const get = path => fetch(PB_URL + '/rest/v1/' + path, { headers: H }).then(r => r.ok ? r.json() : []).catch(() => []);
    (async () => {
      const forms = (await get('nsh_forms?select=id,title')).filter(f => /inquiry/i.test(f.title || ''));
      const byId = {}; forms.forEach(f => { byId[f.id] = f.title; });
      const inq = forms.length ? await get('nsh_form_responses?select=form_id,created_at&order=created_at.desc&limit=5000&form_id=in.(' + forms.map(f => f.id).join(',') + ')') : [];
      const tours = await get('estate_tours?select=status,date,toured_at,guide_name,visitor_email&limit=5000');
      if (!off) setExtra({ byId, inq: Array.isArray(inq) ? inq : [], tours: Array.isArray(tours) ? tours : [] });
    })();
    return () => { off = true; };
  }, []);
  const todayKey = venueDateKey();
  const monthAgo = shiftDate(todayKey, -30); // the "last 30 days" window
  const tourCount = f => extra ? extra.tours.filter(f).length : null;
  const inqTypes = [];
  if (extra) extra.inq.forEach(r => { const name = String(extra.byId[r.form_id] || 'Inquiry').replace(/\s*(Inquiry|Inquiries)\s*(Form)?\s*$/i, '').trim() || 'Inquiry'; let t = inqTypes.find(x => x.name === name); if (!t) { t = { name, n: 0, recent: 0 }; inqTypes.push(t); } t.n++; if (String(r.created_at).slice(0, 10) >= monthAgo) t.recent++; });
  inqTypes.sort((a, b) => b.n - a.n);
  const info = c => {
    const sched = c.schedule || [];
    const total = c.total != null ? c.total : sum(sched, s => s.cents);
    const deposit = sum(sched.filter(s => s.deposit), s => s.cents);
    const depositPaid = sum(sched.filter(s => s.deposit && s.paid), s => s.cents);
    const paid = c.paid || 0;
    return { total, deposit, paid, noDeposit: Math.max(0, total - deposit), paidNoDeposit: Math.max(0, paid - depositPaid), depositPaid };
  };
  // Booked = at least one payment has come in. A soft hold that has not paid is not counted anywhere on this page.
  // The Empire Club events are always counted as booked: they are confirmed but the club is slow to pay.
  const isBooked = c => (c.paid || 0) > 0 || /^s*empire club/i.test(c.name || '');
  const bookedAll = (allClients || clients).filter(isBooked);
  // Actual bookings by kind of event, lined up with the inquiry types below (a kind with bookings but no inquiries still gets its own row).
  const typeKey = v => /wedding/i.test(v) ? 'w' : /non[- ]?profit/i.test(v) ? 'n' : /memorial/i.test(v) ? 'm' : /public/i.test(v) ? 'pub' : /private|party/i.test(v) ? 'pri' : 'e';
  // Booked since the Portal replaced HoneyBook (BOOKED_SINCE): the same count as Events Booked under Tour Performance.
  const bookedFromTours = bookedAll.filter(c => bookedOn(c) >= BOOKED_SINCE);
  // Who gave the client's tour (matched by email to the tracked tours); blank when there is no tour on record.
  const guideFor = c => { const set = c.sub && c.sub.answers && String(c.sub.answers.__tour_guide || '').trim(); if (set) return set; const emails = [c.email].concat((c.contacts || []).map(x => x.email)).map(v => String(v || '').trim().toLowerCase()).filter(Boolean); const t = extra ? extra.tours.filter(t => t.status === 'booked' && t.date && emails.includes(String(t.visitor_email || '').trim().toLowerCase())).sort((a, b) => b.date.localeCompare(a.date))[0] : null; const g = t ? String(t.guide_name || '').trim() : ''; return !g || /^default$/i.test(g) ? '' : g; };
  const bookedByType = {};
  bookedFromTours.forEach(c => { const k = typeKey(c.type || ''); if (!bookedByType[k]) bookedByType[k] = { n: 0, label: c.type || 'Other', list: [] }; bookedByType[k].n++; bookedByType[k].list.push(c); });
  const inqRows = inqTypes.map(t => ({ ...t, booked: (bookedByType[typeKey(t.name)] || { n: 0 }).n, list: (bookedByType[typeKey(t.name)] || { list: [] }).list }));
  Object.keys(bookedByType).forEach(k => { if (!inqTypes.some(t => typeKey(t.name) === k)) inqRows.push({ name: bookedByType[k].label, n: 0, recent: 0, booked: bookedByType[k].n, list: bookedByType[k].list }); });
  // Everything in the money cards, the by-type table and the availability table is the paid events dated in the chosen year.
  const bookedYear = bookedAll.filter(c => c.eventDate && c.eventDate.slice(0, 4) === String(year));
  const rows = bookedYear.map(c => ({ c, i: info(c) }));
  const all = { n: rows.length, total: sum(rows, r => r.i.total), deposit: sum(rows, r => r.i.deposit), paid: sum(rows, r => r.i.paid), noDeposit: sum(rows, r => r.i.noDeposit), paidNoDeposit: sum(rows, r => r.i.paidNoDeposit), depositPaid: sum(rows, r => r.i.depositPaid) };
  const types = [];
  rows.forEach(r => { let t = types.find(x => x.name === r.c.type); if (!t) { t = { name: r.c.type, n: 0, total: 0, noDeposit: 0 }; types.push(t); } t.n++; t.total += r.i.total; t.noDeposit += r.i.noDeposit; });
  types.sort((a, b) => b.n - a.n);
  const missing = rows.filter(r => !r.i.total).length;
  // The current calendar year, always shown at the top whichever year is picked below.
  // Count: the venue team's yearly numbers (plus Empire Club events) where we have them, else the Portal's paid events. Income: the Portal's paid events dated this year.
  const cyRows = bookedAll.filter(c => c.eventDate && c.eventDate.slice(0, 4) === String(thisYearNow)).map(c => info(c));
  const cyEmpire = bookedAll.filter(c => /^\s*empire club/i.test(c.name || '') && c.eventDate && c.eventDate.slice(0, 4) === String(thisYearNow)).length;
  const cyCount = BOOKED_FIXED[thisYearNow] ? BOOKED_FIXED[thisYearNow].reduce((t, v) => t + v, 0) + cyEmpire : cyRows.length;
  // Total income: the venue team's gross for the year (refundable deposits included) plus Portal-only bookings, else the Portal's paid events.
  const cyPortalOnly = clients.filter(c => !c.hb && c.total > 0 && String(c.eventDate || '').slice(0, 4) === String(thisYearNow));
  const cyTotal = BOOKED_REVENUE[thisYearNow] != null ? BOOKED_REVENUE[thisYearNow] * 100 + sum(cyPortalOnly, c => c.total) : sum(cyRows, i => i.total), cyPaid = sum(cyRows, i => i.paid);
  const SANS = 'inherit'; // the Portal's own font, same as the rest of Venue Rentals
  const box = { border: '1px solid #e6d9bd', borderRadius: 12, padding: '14px 16px', background: '#f6efe1', fontFamily: SANS };
  const big = { fontFamily: SANS, fontSize: 26, fontWeight: 700, color: '#4a3b24', letterSpacing: '-0.5px', lineHeight: 1.2 };
  const lab = { fontFamily: SANS, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#886c44', marginBottom: 4 };
  const th = { textAlign: 'center', fontSize: 12, color: '#8a8478', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', padding: '6px 8px 10px' };
  const td = { textAlign: 'center', padding: '12px 8px', borderTop: '1px solid #ebe5da', fontSize: 15, color: '#2a2a2a' };
  return <div onClick={e => { if (e.target === e.currentTarget) onClose(); }} style={{ position: 'fixed', inset: 0, background: 'rgba(40,30,15,.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} className="vc-cs-wrap">
    <style>{`.vc-statband > :nth-child(n+2){margin-left:32px}.vc-statband > table{width:calc(100% - 32px) !important}.vc-statband-wrap > div > :nth-child(n+2){margin-left:32px}.vc-statband-wrap > div > :nth-child(n+2) table{width:100%}@media(max-width:640px){.vc-cs-wrap{padding:0!important;align-items:stretch!important}.vc-cs{max-height:none!important;height:100%;border-radius:0!important;padding:16px 16px calc(16px + env(safe-area-inset-bottom))!important;-webkit-overflow-scrolling:touch}.vc-cs .vc-statband{margin-left:-16px!important;margin-right:-16px!important;padding:24px 16px 26px!important}.vc-cs .vc-cs-last{margin-bottom:-16px!important}.vc-cs .vc-statband > :nth-child(n+2),.vc-cs .vc-statband-wrap > div > :nth-child(n+2){margin-left:0!important}.vc-cs .vc-statband > table{width:100%!important}.vc-cs-title{font-size:26px!important}.vc-cs-h{font-size:21px!important;gap:8px!important;line-height:1.2}.vc-cs-grid{gap:20px 14px!important}.vc-cs-big{font-size:24px!important;overflow-wrap:anywhere}.vc-cs-tiles{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:20px 14px!important}.vc-cs table{font-size:13px!important}.vc-cs th{font-size:10px!important;padding:4px 3px 8px!important;white-space:normal!important;letter-spacing:.02em!important;line-height:1.3}.vc-cs td{font-size:14px!important;padding:10px 3px!important}.vc-cs th:first-child,.vc-cs td:first-child{padding-left:0!important}}@media(max-width:380px){.vc-cs-grid{grid-template-columns:1fr!important}}`}</style>
    <div role="dialog" aria-label="Current stats" className="vc-cs" style={{ fontFamily: SANS, background: '#fff', borderRadius: 14, maxWidth: 900, width: '100%', maxHeight: '92vh', overflowY: 'auto', padding: 22 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
        <div className="vc-cs-title" style={{ fontSize: 30, fontWeight: 700, color: '#886c44', fontFamily: 'Cardo,serif' }}>Current stats</div>
        <a onClick={onClose} style={{ cursor: 'pointer', color: '#886c44', fontSize: 13, fontWeight: 600 }}>Close ×</a>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 6px' }}>
        <select value={year} onChange={e => setYear(Number(e.target.value))} aria-label="Year" style={{ border: '1px solid #886c44', borderRadius: 999, padding: '5px 14px', fontSize: 15, fontWeight: 700, color: '#4a3b24', background: '#fff', fontFamily: 'inherit', cursor: 'pointer' }}>{Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i).map(y => <option key={y} value={y}>{y}</option>)}</select>
        <span style={{ fontSize: 12.5, color: '#8a8478' }}>Paid, confirmed events dated in {year}</span>
      </div>
      <div className="vc-statband" style={{ background: '#f7f4ef', margin: '0 -22px', padding: '30px 22px 32px', borderTop: '1px solid rgba(136,108,68,0.3)' }}>
      <div className="vc-cs-h" style={{ fontFamily: 'Cardo,serif', fontSize: 25, fontWeight: 700, color: '#886c44', display: 'flex', alignItems: 'center', gap: 12, marginTop: 0, marginBottom: 14 }}><StatStar />Bookings &amp; Revenue · {year}</div>
      <div className="vc-cs-grid" style={{ padding: '6px 0 2px', display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: '14px 24px' }}>
        <div><div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em', color: '#8a8478' }}>Bookings</div><div className="vc-cs-big" style={{ fontSize: 24, fontFamily: 'Cardo,serif', fontWeight: 700, color: '#2c2418', lineHeight: 1.1, marginTop: 4 }}>{all.n}</div></div>
        <div><div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em', color: '#8a8478' }}>Total booked</div><div className="vc-cs-big" style={{ fontSize: 24, fontFamily: 'Cardo,serif', fontWeight: 700, color: '#2c2418', lineHeight: 1.1, marginTop: 4 }}>{money(all.total)}</div><div className="vc-muted" style={{ fontSize: 12 }}>with deposits</div></div>
        <div><div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em', color: '#8a8478' }}>Collected so far</div><div className="vc-cs-big" style={{ fontSize: 24, fontFamily: 'Cardo,serif', fontWeight: 700, color: '#2c2418', lineHeight: 1.1, marginTop: 4 }}>{money(all.paid)}</div><div className="vc-muted" style={{ fontSize: 12 }}>{money(all.paidNoDeposit)} without deposits</div></div>
        <div><div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em', color: '#8a8478' }}>Earnings without deposits</div><div className="vc-cs-big" style={{ fontSize: 24, fontFamily: 'Cardo,serif', fontWeight: 700, color: '#2c2418', lineHeight: 1.1, marginTop: 4 }}>{money(all.noDeposit)}</div><div className="vc-muted" style={{ fontSize: 12 }}>{money(all.deposit)} in refundable deposits removed</div></div>
      </div>
      </div>
      <div className="vc-statband vc-statband-wrap" style={{ background: '#ffffff', margin: '0 -22px', padding: '30px 22px 32px', borderTop: '1px solid rgba(136,108,68,0.3)' }}>
      <AvailabilityStats clients={bookedAll} year={year} title="Booking Overview - Comparison by Year" />
      </div>
      <div className="vc-statband" style={{ background: '#f7f4ef', margin: '0 -22px', padding: '30px 22px 32px', borderTop: '1px solid rgba(136,108,68,0.3)' }}>
      <div className="vc-cs-h" style={{ fontFamily: 'Cardo,serif', fontSize: 25, fontWeight: 700, color: '#886c44', display: 'flex', alignItems: 'center', gap: 12, marginTop: 0, marginBottom: 14 }}><StatStar />By Type of Event</div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
        <thead><tr><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Type</th><th style={{ ...th, textAlign: 'center' }}>Bookings</th><th style={{ ...th, textAlign: 'center' }}>Without deposits</th><th style={{ ...th, textAlign: 'center' }}>With deposits</th></tr></thead>
        <tbody>{types.map(t => <tr key={t.name}><td style={{ ...td, textAlign: 'left', paddingLeft: 0, fontWeight: 600 }}>{t.name}</td><td style={{ ...td, textAlign: 'center' }}>{t.n}</td><td style={{ ...td, textAlign: 'center' }}>{money(t.noDeposit)}</td><td style={{ ...td, textAlign: 'center' }}>{money(t.total)}</td></tr>)}</tbody>
      </table>
      </div>
      <div className="vc-statband" style={{ background: '#ffffff', margin: '0 -22px', padding: '30px 22px 32px', borderTop: '1px solid rgba(136,108,68,0.3)' }}>
      <div className="vc-cs-h" style={{ fontFamily: 'Cardo,serif', fontSize: 25, fontWeight: 700, color: '#4a4742', display: 'flex', alignItems: 'center', gap: 12, marginTop: 0, marginBottom: 14 }}><StatStar />Tour Performance</div>
      {!extra ? <div className="vc-muted">Loading…</div> : (() => {
        const toured = t => !!t.toured_at || t.date < todayKey;
        const upcoming = tourCount(t => t.status === 'booked' && t.date >= todayKey && !t.toured_at);
        const completed = tourCount(t => t.status === 'booked' && toured(t));
        const booked = bookedAll.filter(c => bookedOn(c) >= BOOKED_SINCE).length;
        const rate = completed ? (booked / completed * 100).toFixed(1) + '%' : '—';
        const waiting = tourCount(t => t.status === 'requested');
        const tile = (icon, label, value, green) => <div key={label}><div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, fontWeight: 600, color: '#7a7368' }}>{icon}{label}</div><div className="vc-cs-big" style={{ fontSize: 36, fontFamily: 'Cardo,serif', fontWeight: 700, color: '#2c2418', lineHeight: 1.1, marginTop: 8 }}>{value}</div></div>;
        return <>
          <div className="vc-cs-tiles" style={{ padding: '6px 0 2px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: '24px 20px' }}>
            {tile(<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#886c44" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>, 'Completed Tours', completed)}
            {tile(<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#886c44" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10" cy="7" r="3.5"/><path d="M3 21v-1a6 6 0 0 1 9-5"/><path d="m16 17 4 4m0-4-4 4"/></svg>, 'No-Shows', tourCount(t => t.status === 'no_show'))}
            {tile(<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#886c44" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="m10 13 4 4m0-4-4 4"/></svg>, 'Cancelled', tourCount(t => t.status === 'cancelled'))}
            {tile(<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#886c44" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="m9 15 2.5 2.5L16 13"/></svg>, 'Events Booked', booked, true)}
          </div>
          {(() => {
            // Tours given, by coordinator and month: a booked tour counts once it has been marked toured or its date has passed.
            const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
            const who = g => { const n = String(g || '').trim(); return !n || /^default$/i.test(n) ? 'Unassigned' : n; };
            const done = extra.tours.filter(t => t.status === 'booked' && t.date && toured(t));
            const byMonth = {}, totals = {};
            done.forEach(t => { const m = t.date.slice(0, 7), g = who(t.guide_name); (byMonth[m] = byMonth[m] || {})[g] = (byMonth[m][g] || 0) + 1; totals[g] = (totals[g] || 0) + 1; });
            const names = Object.keys(totals).filter(n => n !== 'Unassigned').sort((a, b) => (a === 'Unassigned') - (b === 'Unassigned') || totals[b] - totals[a] || a.localeCompare(b));
            const months = Object.keys(byMonth).sort().reverse();
            if (!months.length) return null;
            const cell = { ...td, textAlign: 'center' };
            return <div style={{ marginTop: 26 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: '#7a7368', marginBottom: 6 }}>Tours given by coordinator, each month</div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
                <thead><tr><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Month</th>{names.map(n => <th key={n} style={{ ...th, textAlign: 'center' }}>{n}</th>)}<th style={{ ...th, textAlign: 'center' }}>Total</th></tr></thead>
                <tbody>
                  {months.map(m => <tr key={m}><td style={{ ...td, paddingLeft: 0, fontWeight: 600 }}>{MON[Number(m.slice(5, 7)) - 1]} {m.slice(0, 4)}</td>{names.map(n => <td key={n} style={cell}>{byMonth[m][n] || <span style={{ color: '#b8b0a0' }}>0</span>}</td>)}<td style={{ ...cell, fontWeight: 700 }}>{names.reduce((a, n) => a + (byMonth[m][n] || 0), 0)}</td></tr>)}
                  <tr><td style={{ ...td, paddingLeft: 0, fontWeight: 700, borderTop: '2px solid #e6dfd3' }}>All time</td>{names.map(n => <td key={n} style={{ ...cell, fontWeight: 700, borderTop: '2px solid #e6dfd3' }}>{totals[n]}</td>)}<td style={{ ...cell, fontWeight: 700, borderTop: '2px solid #e6dfd3' }}>{names.reduce((a, n) => a + totals[n], 0)}</td></tr>
                </tbody>
              </table>
            </div>;
          })()}
        </>;
      })()}
      </div>
      <div className="vc-statband" style={{ background: '#f7f4ef', margin: '0 -22px', padding: '30px 22px 32px', borderTop: '1px solid rgba(136,108,68,0.3)' }}>
      <div className="vc-cs-h" style={{ fontFamily: 'Cardo,serif', fontSize: 25, fontWeight: 700, color: '#886c44', display: 'flex', alignItems: 'center', gap: 12, marginTop: 0, marginBottom: 14 }}><StatStar />Tours vs Bookings, {thisYearNow}</div>
      {!extra ? <div className="vc-muted">Loading…</div> : (() => {
        // Everyone who toured from January to today, counted once (in the month of their first tour this year), and how many of them have booked.
        // A visitor counts as booked when their email matches a paid booking, whichever month they toured or booked in.
        const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
        const em = v => String(v || '').trim().toLowerCase();
        const bookedEm = new Set();
        bookedAll.forEach(c => [c.email].concat((c.contacts || []).map(x => x.email)).forEach(e => { if (em(e)) bookedEm.add(em(e)); }));
        const yr = String(thisYearNow), nowMonth = Number(todayKey.slice(5, 7));
        const done = extra.tours.filter(t => t.status === 'booked' && t.date && t.date.slice(0, 4) === yr && (!!t.toured_at || t.date < todayKey)).sort((a, b) => a.date.localeCompare(b.date));
        const seen = {}, months = [];
        for (let m = 1; m <= nowMonth; m++) months.push({ m, toured: 0, booked: 0 });
        done.forEach((t, i) => {
          const e = em(t.visitor_email), key = e || ('no-email-' + i);
          if (seen[key]) return;
          seen[key] = true;
          const row = months[Number(t.date.slice(5, 7)) - 1];
          if (!row) return;
          row.toured++;
          if (e && bookedEm.has(e)) row.booked++;
        });
        const toured = months.reduce((n, r) => n + r.toured, 0), booked = months.reduce((n, r) => n + r.booked, 0);
        const pct = (b, t) => t ? (b / t * 100).toFixed(1) + '%' : '\u2014';
        const bigTile = (label, value, green) => <div key={label}><div style={{ fontSize: 14, fontWeight: 600, color: '#7a7368' }}>{label}</div><div className="vc-cs-big" style={{ fontSize: 36, fontFamily: 'Cardo,serif', fontWeight: 700, color: green ? '#2e7d32' : '#2c2418', lineHeight: 1.1, marginTop: 8 }}>{value}</div></div>;
        return <>
          <div className="vc-cs-tiles" style={{ padding: '6px 0 2px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: '24px 20px' }}>
            {bigTile('Visitors Toured', toured)}
            {bigTile('Booked', booked, true)}
            {bigTile('Tour to Booking Rate', pct(booked, toured))}
          </div>
          <div style={{ marginTop: 26 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: '#7a7368', marginBottom: 6 }}>By month of tour, January to {MON[nowMonth - 1]}</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
              <thead><tr><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Month</th><th style={th}>Toured</th><th style={th}>Booked</th><th style={th}>Rate</th></tr></thead>
              <tbody>
                {months.map(r => <tr key={r.m}><td style={{ ...td, textAlign: 'left', paddingLeft: 0, fontWeight: 600 }}>{MON[r.m - 1]}</td><td style={td}>{r.toured}</td><td style={td}>{r.booked}</td><td style={td}>{pct(r.booked, r.toured)}</td></tr>)}
                <tr><td style={{ ...td, textAlign: 'left', paddingLeft: 0, fontWeight: 700, borderTop: '2px solid #e6dfd3' }}>All year</td><td style={{ ...td, fontWeight: 700, borderTop: '2px solid #e6dfd3' }}>{toured}</td><td style={{ ...td, fontWeight: 700, borderTop: '2px solid #e6dfd3' }}>{booked}</td><td style={{ ...td, fontWeight: 700, borderTop: '2px solid #e6dfd3' }}>{pct(booked, toured)}</td></tr>
              </tbody>
            </table>
            <div className="vc-muted" style={{ marginTop: 10, fontSize: 12 }}>Each visitor is counted once, in the month of their first tour this year. A visitor counts as booked when their email matches a paid booking, so recent months can still rise as people decide.</div>
          </div>
        </>;
      })()}
      </div>
      <div className="vc-statband vc-cs-last" style={{ background: '#fff', margin: '0 -22px -22px', padding: '30px 22px 32px', borderTop: '1px solid rgba(136,108,68,0.3)' }}>
      <div className="vc-cs-h" style={{ fontFamily: 'Cardo,serif', fontSize: 25, fontWeight: 700, color: '#886c44', display: 'flex', alignItems: 'center', gap: 12, marginTop: 0, marginBottom: 14 }}><StatStar />Inquiries &amp; Lead Generation</div>
      {!extra ? <div className="vc-muted">Loading…</div> : <>
        <div style={{ padding: '6px 0 2px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 20, marginBottom: 12 }}>
          <div><div style={{ fontSize: 13, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em', color: '#8a8478' }}>All-time inquiries</div><div className="vc-cs-big" style={{ fontSize: 38, fontFamily: 'Cardo,serif', fontWeight: 700, color: '#2c2418', lineHeight: 1.1, marginTop: 4 }}>{extra.inq.length}</div></div>
          <div><div style={{ fontSize: 13, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em', color: '#8a8478' }}>Last 30 days</div><div className="vc-cs-big" style={{ fontSize: 38, fontFamily: 'Cardo,serif', fontWeight: 700, color: '#2c2418', lineHeight: 1.1, marginTop: 4 }}>{extra.inq.filter(r => String(r.created_at).slice(0, 10) >= monthAgo).length}</div></div>
          <div><div style={{ fontSize: 13, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.02em', color: '#8a8478' }}>Actual bookings</div><div className="vc-cs-big" style={{ fontSize: 38, fontFamily: 'Cardo,serif', fontWeight: 700, color: '#2e7d32', lineHeight: 1.1, marginTop: 4 }}>{bookedFromTours.length > 0 ? <button type="button" title="See the list" onClick={() => setListOf({ title: 'Actual bookings', clients: bookedFromTours })} style={{ all: 'inherit', cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'rgba(46,125,50,0.35)', textUnderlineOffset: 5 }}>{bookedFromTours.length}</button> : bookedFromTours.length}</div></div>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }}>
          <thead><tr><th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Type</th><th style={th}>All time</th><th style={th}>Last 30 days</th><th style={th}>Booked</th></tr></thead>
          <tbody>{inqRows.map(t => <tr key={t.name}><td style={{ ...td, textAlign: 'left', paddingLeft: 0, fontWeight: 600 }}>{t.name}</td><td style={td}>{t.n}</td><td style={td}>{t.recent}</td><td style={{ ...td, color: t.booked ? '#2e7d32' : undefined, fontWeight: t.booked ? 700 : undefined }}>{t.booked ? <button type="button" title="See the list" onClick={() => setListOf({ title: t.name + ' bookings', clients: t.list })} style={{ background: 'none', border: 0, padding: 0, font: 'inherit', fontWeight: 700, color: 'inherit', cursor: 'pointer', textDecoration: 'underline', textDecorationColor: 'rgba(46,125,50,0.35)', textUnderlineOffset: 4 }}>{t.booked}</button> : t.booked}</td></tr>)}</tbody>
        </table>
        <div className="vc-muted" style={{ marginTop: 10, fontSize: 12 }}>Booked counts clients who booked since {dateLabel(BOOKED_SINCE)}, when the Portal replaced HoneyBook. It is the same number as Events Booked under Tour Performance.</div>
      </>}
      </div>
      {missing > 0 && <div className="vc-muted" style={{ marginTop: 14 }}>{missing} {missing === 1 ? 'booking has' : 'bookings have'} no payment schedule on file yet, so {missing === 1 ? 'it is' : 'they are'} counted as $0.</div>}
    </div>
    {listOf && <UpcomingEventsList title={listOf.title} empty="No bookings." after={guideFor} clients={listOf.clients} onOpen={c => { setListOf(null); if (onOpenClient) onOpenClient(c); }} onClose={() => setListOf(null)} />}
  </div>;
}

// On a past event's card: upload the FINAL site manager paperwork without opening the client (same upload as in View details).
function CardPaperworkUpload({ client, onUpload }) {
  const [busy, setBusy] = React.useState(false), [msg, setMsg] = React.useState(null);
  const pw = Array.isArray(client.smPaperwork) ? client.smPaperwork : [];
  const viewUrl = pw.length === 1 ? pw[0].url : (pw[0] && (pw[0].folder_url || pw[0].url)) || null;
  return <div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:4,flexShrink:0,maxWidth:310}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'flex-end',flexWrap:'wrap',gap:8}}>
    {viewUrl && <a href={viewUrl} target="_blank" rel="noopener noreferrer" title={pw.length > 1 ? 'View paperwork: open the client folder with all ' + pw.length + ' files' : 'View the uploaded paperwork'} aria-label="View paperwork" style={{width:32,height:32,borderRadius:'50%',border:'1px solid #3d6b38',background:'#fff',color:'#3d6b38',display:'inline-flex',alignItems:'center',justifyContent:'center',flexShrink:0,textDecoration:'none'}}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg></a>}
    <label style={{background:client.needsPaperwork?'#c0392b':'#fff',color:client.needsPaperwork?'#fff':'#3d6b38',border:'1px solid '+(client.needsPaperwork?'#c0392b':'#3d6b38'),borderRadius:8,padding:'7px 12px',fontSize:12,fontWeight:600,whiteSpace:'nowrap',cursor:busy?'default':'pointer',opacity:busy?0.6:1,display:'inline-flex',alignItems:'center',gap:7}}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>{busy ? 'Uploading…' : client.needsPaperwork ? 'Upload final SM paperwork' : 'Upload more paperwork'}
      <input type="file" multiple accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.txt" disabled={busy} style={{display:'none'}} onChange={async e => {
        const files = [...(e.target.files || [])]; e.target.value = '';
        if (!files.length) return;
        setBusy(true); setMsg(null);
        let done = 0, unsent = 0;
        try { for (const f of files) { if (!(await onUpload(client.id, f))) unsent++; done++; } setMsg({ bad: unsent > 0, text: (done === 1 ? 'Uploaded' : done + ' files uploaded') + (unsent ? ' (email did not send; saved in Drive)' : ' and emailed') }); }
        catch (err) { setMsg({ bad: true, text: (done ? done + ' uploaded, then: ' : '') + (err.message || 'Upload failed.') }); }
        finally { setBusy(false); }
      }}/>
    </label>
    {pw.length > 0 && <label style={{background:'#fff',color:'#3d6b38',border:'1px solid #3d6b38',borderRadius:8,padding:'7px 12px',fontSize:12,fontWeight:600,whiteSpace:'nowrap',cursor:busy?'default':'pointer',opacity:busy?0.6:1,display:'inline-flex',alignItems:'center',gap:7}} title="Upload supporting photographs from the event (saved in the client's Drive folder)">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>{busy ? 'Uploading…' : (Array.isArray(client.smPhotos) && client.smPhotos.length ? 'Upload more photos (' + client.smPhotos.length + ')' : 'Upload supporting photos')}
      <input type="file" multiple accept="image/*" disabled={busy} style={{display:'none'}} onChange={async e => {
        const files = [...(e.target.files || [])]; e.target.value = '';
        if (!files.length) return;
        setBusy(true); setMsg(null);
        let done = 0;
        try { for (const f of files) { await onUpload(client.id, f, 'photo'); done++; } setMsg({ bad: false, text: done === 1 ? 'Photo uploaded' : done + ' photos uploaded' }); }
        catch (err) { setMsg({ bad: true, text: (done ? done + ' uploaded, then: ' : '') + (err.message || 'Upload failed.') }); }
        finally { setBusy(false); }
      }}/>
    </label>}
    </div>
    {msg && <span role="status" style={{fontSize:11,color:msg.bad?'#b3261e':'#2e7d32'}}>{msg.text}</span>}
  </div>;
}

// PayPal payments from venue clients that came in outside the Portal's checkout (for example the Donate link), so they
// were not matched to a booking automatically. Record adds it to that client's payments; Not a venue payment sets it aside.
function PaymentsToReview({ onRecorded }) {
  const [rows, setRows] = React.useState([]), [busy, setBusy] = React.useState(''), [err, setErr] = React.useState('');
  const H = { apikey: PB_KEY, Authorization: 'Bearer ' + PB_KEY, 'Content-Type': 'application/json' };
  const load = React.useCallback(() => {
    fetch(PB_URL + '/rest/v1/rpc/venue_payments_to_review', { method: 'POST', headers: H, body: '{}' })
      .then(r => r.ok ? r.json() : []).then(d => setRows(Array.isArray(d) ? d : [])).catch(() => setRows([]));
  }, []);
  React.useEffect(() => { load(); }, [load]);
  if (!rows.length) return null;
  const money = n => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const day = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  async function record(r) {
    setBusy(r.transaction_id); setErr('');
    try {
      const cur = await fetch(PB_URL + '/rest/v1/nsh_form_responses?id=eq.' + encodeURIComponent(r.response_id) + '&select=answers', { headers: H }).then(x => x.json());
      const list = (cur && cur[0] && cur[0].answers && cur[0].answers.__venue_checklist && cur[0].answers.__venue_checklist.manual_payments) || [];
      let by = ''; try { by = (localStorage.getItem('nsh-app-email') || '').trim(); } catch (e) {}
      const next = list.concat([{ id: String(Date.now()), cents: Math.round(Number(r.gross) * 100), date: r.paid_on, note: 'PayPal payment outside the Portal checkout, transaction ' + r.transaction_id + (r.note ? ' (' + String(r.note).slice(0, 80) + ')' : ''), ...(by ? { by } : {}) }]);
      const saved = await saveVenueManualPayments({ baseUrl: PB_URL, apiKey: PB_KEY }, r.response_id, next);
      setRows(prev => prev.filter(x => x.transaction_id !== r.transaction_id));
      if (onRecorded) onRecorded(r.response_id, saved);
    } catch (e) { setErr(e.message || 'Could not record that payment.'); }
    setBusy('');
  }
  async function dismiss(r) {
    if (!window.confirm('Set this PayPal payment aside as not a venue payment?')) return;
    setBusy(r.transaction_id);
    await fetch(PB_URL + '/rest/v1/rpc/venue_payment_review_dismiss', { method: 'POST', headers: H, body: JSON.stringify({ p_transaction_id: r.transaction_id }) }).catch(() => {});
    setRows(prev => prev.filter(x => x.transaction_id !== r.transaction_id)); setBusy('');
  }
  return <div role="region" aria-label="PayPal payments to confirm" style={{ background: '#fbf6ec', border: '1px solid #e5d3a3', borderRadius: 12, padding: '12px 16px', margin: '0 0 16px' }}>
    <div style={{ fontSize: 12, fontWeight: 700, color: '#7a5a1e', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 4 }}>PayPal payments to confirm</div>
    <div style={{ fontSize: 12.5, color: '#6b5d4a', marginBottom: 8 }}>These came from a client's email address but not through their Portal payment link, so they were not added to the booking.</div>
    {err && <div style={{ color: '#a04545', fontSize: 12, marginBottom: 6 }}>{err}</div>}
    {rows.map(r => <div key={r.transaction_id} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', padding: '8px 0', borderTop: '0.5px solid #eadfca' }}>
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#2a2a2a' }}>{money(r.gross)} from {r.payer_name || r.payer_email} <span style={{ fontWeight: 400, color: '#8a8478', fontSize: 12.5 }}>· {day(r.paid_on)}</span></div>
        <div style={{ fontSize: 12.5, color: '#6b5d4a' }}>{r.client_name}{r.note ? <span style={{ fontStyle: 'italic' }}> · "{r.note}"</span> : null}</div>
      </div>
      <button type="button" disabled={busy === r.transaction_id} onClick={() => record(r)} style={{ background: '#886c44', color: '#fff', border: 'none', borderRadius: 999, padding: '7px 16px', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>{busy === r.transaction_id ? 'Saving…' : 'Record payment'}</button>
      <button type="button" disabled={busy === r.transaction_id} onClick={() => dismiss(r)} style={{ background: 'none', color: '#8a8478', border: '0.5px solid #d8ccb4', borderRadius: 999, padding: '7px 14px', fontSize: 12, cursor: 'pointer' }}>Not a venue payment</button>
    </div>)}
  </div>;
}

export function VenueClientDashboard({ canHide, statsOpen, onCloseStats, listOpen, onCloseList, bookingsOpen, onCloseBookings, portalOpen, onClosePortal, brickOpen, onCloseBrick, showSite: showSiteProp, setShowSite: setShowSiteProp, submissions, loadEvents, saveInsurance, savePayments, agreementApi, filter, setFilter, query, setQuery, messages, currentMessages, onHandleMessage, onOpenMessages }) {
  const [events,setEvents] = React.useState([]), [error,setError] = React.useState('');
  const [localSite,setLocalSite] = React.useState(false);
  const showSite = showSiteProp !== undefined ? showSiteProp : localSite;
  const setShowSite = setShowSiteProp || setLocalSite;
  const clientMessages = currentMessages || (messages||[]).filter(m=>m.direction!=='outgoing'&&!m.handled_at);
  const [savedResponses,setSavedResponses] = React.useState({});
  const [nativeVersions,setNativeVersions] = React.useState([]);
  React.useEffect(()=>{let cancelled=false;function refresh(){if(agreementApi)agreementApi('summary').then(rows=>{if(!cancelled)setNativeVersions(rows);}).catch(()=>{if(!cancelled)setError('Live agreement status is unavailable. Showing the saved client records.');});}refresh();const timer=setInterval(refresh,60000);window.addEventListener('focus',refresh);return()=>{cancelled=true;clearInterval(timer);window.removeEventListener('focus',refresh);};},[agreementApi]);
  const [allTasks,setAllTasks] = React.useState(false), [selected,setSelected] = React.useState(null);
  React.useEffect(() => { let cancelled=false; loadEvents().then(rows => {if(!cancelled)setEvents(rows);}).catch(() => {if(!cancelled)setError('Live requirement updates are unavailable. Showing the saved client records.');}); return()=>{cancelled=true;}; }, [loadEvents]);
  const today = venueDateKey();
  // Groups sent the pre-booking form by hand with a special arrangement (BYLT), found again by their email address.
  const [arrangements,setArrangements] = React.useState({});
  React.useEffect(()=>{let off=false;fetch(PB_URL+'/rest/v1/prebooking_manual_sends?select=email,arrangement&order=sent_at.desc&limit=500',{headers:{apikey:PB_KEY,Authorization:'Bearer '+PB_KEY}}).then(r=>r.ok?r.json():[]).then(rows=>{if(off)return;const m={};(rows||[]).forEach(x=>{const k=String(x.email||'').toLowerCase();if(k&&(!m[k]||x.arrangement==='bylt'||x.arrangement==='donated'))m[k]=x.arrangement;});setArrangements(m);}).catch(()=>{});return()=>{off=true;};},[]);
  // Staff notes kept on a client (venue_client_notes, by email). Cards show a Note flag when there is one; reloaded when a client profile is closed so a note just added shows up.
  const [clientNotes,setClientNotes] = React.useState({});
  React.useEffect(()=>{let off=false;fetch(PB_URL+'/rest/v1/venue_client_notes?select=email,body,created_at&order=created_at.desc&limit=2000',{headers:{apikey:PB_KEY,Authorization:'Bearer '+PB_KEY}}).then(r=>r.ok?r.json():[]).then(rows=>{if(off)return;const m={};(Array.isArray(rows)?rows:[]).forEach(n=>{const k=String(n.email||'').trim().toLowerCase();if(k)(m[k]=m[k]||[]).push(n);});setClientNotes(m);}).catch(()=>{});return()=>{off=true;};},[selected]);
  // Confirmed rehearsals (the day before a wedding, booked with it or added later), shown on the client card and profile.
  const [rehearsals,setRehearsals] = React.useState({});
  React.useEffect(()=>{let off=false;fetch(PB_URL+'/rest/v1/venue_rehearsals?select=inquiry_id,rehearsal_date,time_label,status&status=eq.confirmed',{headers:{apikey:PB_KEY,Authorization:'Bearer '+PB_KEY}}).then(r=>r.ok?r.json():[]).then(rows=>{if(off)return;const m={};(Array.isArray(rows)?rows:[]).forEach(x=>{m[x.inquiry_id]=x;});setRehearsals(m);}).catch(()=>{});return()=>{off=true;};},[]);
  const notesFor = c => { const seen = new Set(), out = []; [c.email, ...(c.contacts||[]).map(x=>x.email)].filter(Boolean).forEach(e=>{const k=String(e).trim().toLowerCase();if(seen.has(k))return;seen.add(k);(clientNotes[k]||[]).forEach(n=>out.push(n));}); return out.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))); };
  const withArrangement = c => {
    const emails = [c.email, ...(c.contacts||[]).map(x=>x.email)].filter(Boolean).map(e=>String(e).trim().toLowerCase());
    const arrangement = emails.map(e=>arrangements[e]).find(a=>a&&a!=='standard') || null;
    if (arrangement === 'donated') return {...c, arrangement};
    if (arrangement !== 'bylt') return c;
    // A BYLT group has a different agreement and payment plan, so the usual "prepare the agreement" step is worded for that.
    const tasks = c.tasks.map(t => t.kind==='booking' ? {...t, title:'BYLT pre-booking submission', detail:(c.eventDate?'Event '+longDay(c.eventDate)+' · ':'')+'Review it. Their agreement and payments are arranged separately.'} : t);
    // A BYLT group owes the $300 rental fee (no deposit, no installments). Without a recorded schedule, show that $300 as due.
    let money300 = {};
    if (!c.payments) { const got=(c.manualPayments||[]).reduce((t,x)=>t+(x.cents||0),0), row={cents:30000,currency:c.currency||'USD',deposit:false,label:'BYLT rental fee',due:null,paid:got>=30000}; money300={payments:{synthetic:true},schedule:[row],duePayments:row.paid?[]:[row],total:30000,paid:got,balance:Math.max(0,30000-got)}; }
    return {...c, ...money300, arrangement, tasks, urgent: tasks.filter(t=>t.urgent), isNewSubmission: tasks.some(t=>/-booking$/.test(t.key)), agreementMissing: !c.isPast && !c.legacy && !c.signatures, needsCountersign: tasks.some(t=>/-countersign-/.test(t.key))};
  };
  const withRehearsal = (c,subId) => { const ev = events.find(e=>e.prebooking_form_response_id===subId); const r = ev && rehearsals[ev.id]; return r ? {...c, rehearsal:r} : c; };
  const [deletedIds,setDeletedIds] = React.useState([]);
  // Clients hidden from every list (venue_hidden_clients). Only Haley sees them again, under the "Hidden" filter, and can unhide.
  const [hiddenIds,setHiddenIds] = React.useState([]);
  React.useEffect(()=>{let off=false;fetch(PB_URL+'/rest/v1/venue_hidden_clients?select=response_id&limit=1000',{headers:{apikey:PB_KEY,Authorization:'Bearer '+PB_KEY}}).then(r=>r.ok?r.json():[]).then(rows=>{if(!off)setHiddenIds((rows||[]).map(x=>x.response_id));}).catch(()=>{});return()=>{off=true;};},[]);
  async function unhideClient(id){
    const r = await fetch(PB_URL+'/rest/v1/venue_hidden_clients?response_id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:{apikey:PB_KEY,Authorization:'Bearer '+PB_KEY}});
    if (r.ok) setHiddenIds(prev=>prev.filter(x=>x!==id)); else setError('Could not unhide that client. Please try again.');
  }
  const mkClient = sub => withRehearsal(withArrangement(buildVenueClient(savedResponses[sub.id] ? {...sub,...savedResponses[sub.id]} : sub,events.find(e=>e.prebooking_form_response_id===sub.id),today,nativeVersions)),sub.id);
  const sortClients = (a,b)=>(b.isNewSubmission?1:0)-(a.isNewSubmission?1:0) || (a.isNewSubmission&&b.isNewSubmission ? String(b.sub&&b.sub.created_at||'').localeCompare(String(a.sub&&a.sub.created_at||'')) : (a.eventDate || '9999').localeCompare(b.eventDate || '9999'));
  const liveSubs = (submissions || []).filter(sub => !deletedIds.includes(sub.id));
  const clients = liveSubs.filter(sub => !hiddenIds.includes(sub.id)).map(mkClient).sort(sortClients);
  const hiddenClients = canHide ? liveSubs.filter(sub => hiddenIds.includes(sub.id)).map(mkClient).sort(sortClients) : [];
  const allClients = clients;
  // Past events (newest first) live under the "Past events" view; everything else is upcoming.
  const pastClients = allClients.filter(c => c.isPast).sort((a,b) => String(b.eventEnd||'').localeCompare(String(a.eventEnd||'')));
  const upcomingClients = allClients.filter(c => !c.isPast);
  const messageTasks = clientMessages.map(m=>({key:'msg-'+m.id,title:'New message from '+(m.from_name||'a client'),detail:String(m.body||'').replace(/\s+/g,' ').slice(0,70)+(String(m.body||'').length>70?'…':''),due:null,overdue:false,urgent:true,rank:0,kind:'message',client:{name:m.event_title||m.from_name||'Client',eventDate:null},action:()=>{const cid=String(m.event_uid||'').replace('client:','');if(submissions&&submissions.some(s=>s.id===cid))setSelected(cid);else if(onOpenMessages)onOpenMessages();}}));
  const urgent = messageTasks.concat(allClients.flatMap(client=>client.urgent.map(task=>({...task,client})))).sort((a,b)=>a.rank-b.rank || (a.due || a.client.eventDate || '9999').localeCompare(b.due || b.client.eventDate || '9999'));
  const upcoming = upcomingClients.flatMap(client=>client.tasks.filter(t=>t.due && t.due>=today).map(task=>({...task,client}))).sort((a,b)=>a.due.localeCompare(b.due));
  const dueSoon = upcomingClients.flatMap(c=>c.duePayments).filter(p=>p.due && p.due<=shiftDate(today,30));
  // A typed search looks through every client, past and upcoming, whatever the filter is set to.
  const matches = (filter==='hidden' ? hiddenClients : query ? allClients : filter==='past' ? pastClients : (filter==='attention'||filter==='notes') ? allClients : upcomingClients).filter(c=>(!!query||filter!=='attention'||c.urgent.length>0)&&(!!query||filter!=='notes'||notesFor(c).length>0)&&(!query || (c.name+' '+c.email+' '+c.eventDate).toLowerCase().includes(query.toLowerCase())));
  // "Most recent": every client, newest pre-booking form first.
  const newFirst = (a,b)=>(b.agreementMissing?1:0)-(a.agreementMissing?1:0) || (b.needsPaperwork?1:0)-(a.needsPaperwork?1:0) || (b.isNewSubmission||b.needsCountersign?1:0)-(a.isNewSubmission||a.needsCountersign?1:0);
  const recent = (filter==='recent' ? matches.slice().sort((a,b)=>newFirst(a,b) || String(b.sub&&b.sub.created_at||'').localeCompare(String(a.sub&&a.sub.created_at||''))) : matches.slice().sort(newFirst));
  const shown = (!!query||filter==='viewall'||filter==='recent'||filter==='past'||filter==='attention'||filter==='notes'||filter==='hidden') ? recent : recent.slice(0,4);
  const open = c => setSelected(c.id);
  // opened from an Activity Log entry
  React.useEffect(() => { const id = window.__nshOpenClient; if (id && submissions && submissions.some(sub => sub.id === id)) { setSelected(id); window.__nshOpenClient = null; } }, [submissions]);
  const selectedClient = allClients.find(c=>c.id===selected);
  async function recordPayments(id,list) {
    if (!savePayments) throw new Error('Saving payments is unavailable. Please reload and try again.');
    const record = await savePayments(id,list);
    setSavedResponses(prev=>({...prev,[id]:record}));
  }
  async function retypeClient(id,type) {
    const record = await saveEventType(id,type);
    setSavedResponses(prev=>({...prev,[id]:record}));
  }
  // Delete a pre-booking submission (and any unsent contract drafts). The database refuses once an agreement was sent.
  async function deleteSubmission(id, password) {
    const r = await fetch(PB_URL+'/rest/v1/rpc/delete_prebooking_submission',{method:'POST',headers:{apikey:PB_KEY,Authorization:'Bearer '+PB_KEY,'Content-Type':'application/json'},body:JSON.stringify({p_id:id,p_password:password})});
    if (!r.ok) { let m=''; try { m=(await r.json()).message||''; } catch(e) {} throw new Error(m||'Could not delete the submission.'); }
    setDeletedIds(prev=>[...prev,id]); setSelected(null);
  }
  async function editAnswers(id,changes) {
    const record = await saveFormAnswers(id,changes);
    setSavedResponses(prev=>({...prev,[id]:record}));
  }
  async function renameClient(id,name) {
    const record = await saveEventName(id,name);
    setSavedResponses(prev=>({...prev,[id]:record}));
  }
  async function assignSite(id,name) {
    const record = await saveSiteManager(id,name);
    setSavedResponses(prev=>({...prev,[id]:record}));
  }
  async function recordPortalEmail(id,info) {
    const record = await savePortalEmail(id,info);
    setSavedResponses(prev=>({...prev,[id]:record}));
  }
  async function recordEventDay(id,times) {
    const record = await saveEventDay(id,times);
    setSavedResponses(prev=>({...prev,[id]:record}));
  }
  async function uploadPaperwork(id,file,kind) {
    const { record, emailed } = await uploadSiteManagerPaperwork(id,file,kind);
    setSavedResponses(prev=>({...prev,[id]:record}));
    return emailed;
  }
  async function verifyInsurance(id,verified,note) {
    if (!saveInsurance) throw new Error('Insurance verification is unavailable. Please reload and try again.');
    const record = await saveInsurance(id,verified,note);
    setSavedResponses(prev=>({...prev,[id]:record}));
  }
  return <div className="vc-dashboard" style={{gridColumn:'1 / -1'}}>
    <style>{css}</style>
    {error && <p role="status" className="vc-pill alert">{error}</p>}
    {showSite ? <SiteManagersPage clients={upcomingClients} today={today} onBack={()=>setShowSite(false)} onAssign={assignSite}/> : <>
    <PaymentsToReview onRecorded={(id, saved)=>setSavedResponses(prev=>({...prev,[id]:{...(prev[id]||{}),answers:saved.answers}}))}/>
    <div className="vc-layout"><section aria-label="Upcoming client events">
      {submissions===null ? <div role="status" className="vc-empty">Loading client events…</div> : shown.length===0 ? <div className="vc-empty">{filter==='hidden'?'No hidden clients.':filter==='past'?'No past events yet.':filter==='attention'&&!query?'Nothing needs your attention right now.':filter==='notes'&&!query?'No clients have staff notes yet.':clients.length?'No events match this view.':'No upcoming client events yet.'}{clients.length>0&&<div><button className="vc-text-button" onClick={()=>{setQuery('');setFilter('all');}}>Show all upcoming events</button></div>}</div> : shown.map(c=>{
        const pastDue=c.clientsSigned&&c.duePayments.find(p=>p.due && p.due<today), next=c.duePayments[0];
        return <article key={c.id} className="vc-card" data-venue-state={c.isPast ? (c.needsPaperwork ? "overdue" : "ready") : empireGreen(c, today) ? "ready" : (!c.legacy && !c.signatures && !(c.nativeAgreement && ['declined','expired'].includes(c.nativeAgreement.status))) ? "hold" : (!c.legacy && c.nativeAgreement && !['declined','expired'].includes(c.nativeAgreement.status) && !c.clientsSigned && !c.tasks.some(t=>t.overdue)) ? "hold" : (c.tasks.some(t=>t.overdue) || c.unsigned.length>0 || (c.nativeAgreement && ['declined','expired'].includes(c.nativeAgreement.status)) || (!c.legacy && !c.nativeAgreement) || (c.clientsSigned && !c.legacy && c.schedule.length>0 && !c.schedule[0].paid)) ? "overdue" : (c.days!==null && c.days<=60 && !c.surveyComplete) ? "attention" : "ready"}><div className="vc-card-head"><div className="vc-date"><small>{c.eventDate ? new Date(c.eventDate+'T12:00:00').toLocaleDateString('en-US',{month:'short'}) : 'Date'}</small><strong>{c.eventDate?Number(c.eventDate.slice(8,10)):'?'}</strong></div><div className="vc-head-main"><h3 className="vc-name">{c.name}</h3>{c.rehearsal&&<div style={{fontSize:12,color:'#6b5d4a',marginTop:2}}>Rehearsal <strong style={{color:'#2a2420'}}>{dateLabel(c.rehearsal.rehearsal_date)}</strong></div>}{(c.agreementMissing||c.isNewSubmission||c.needsCountersign||c.arrangement==='donated'||c.isPast||notesFor(c).length>0)&&<div className="vc-badges">{c.agreementMissing&&<span title="No agreement on file yet: open the event to generate it" role="button" tabIndex={0} onClick={()=>open(c)} onKeyDown={e=>{if(e.key==='Enter')open(c)}} className="vc-badge purple" style={{cursor:'pointer'}}>Generate Contract</span>}{notesFor(c).length>0&&<span title={'Staff note: '+String(notesFor(c)[0].body||'').slice(0,240)+(notesFor(c).length>1?'  (+'+(notesFor(c).length-1)+' more)':'')+'. Click to open the client.'} role="button" tabIndex={0} onClick={()=>open(c)} onKeyDown={e=>{if(e.key==='Enter')open(c)}} className="vc-badge orange" style={{cursor:'pointer'}}>Internal Notes Added</span>}{c.isNewSubmission&&<span title="New pre-booking form: review it and prepare the agreement" className="vc-badge red">NEW PREBOOKING FORM SUBMITTED BY {String((c.contacts&&c.contacts[0]&&c.contacts[0].full_name)||c.name).toUpperCase()} – CREATE CONTRACT</span>}{c.needsCountersign&&<span title="The agreement is waiting on the venue's countersignature" className="vc-badge red">VENUE COUNTERSIGNATURE NEEDED</span>}{c.arrangement==='donated'&&<span className="vc-badge tan">Donated</span>}{c.isPast&&(c.needsPaperwork?<span title="Upload the FINAL site manager paperwork to clear this" className="vc-badge red">Final paperwork needed</span>:<span className="vc-badge green">✓ Paperwork filed</span>)}</div>}<div className="vc-muted">{dateLabel(c.eventDate)}{c.eventEnd && c.eventEnd!==c.eventDate?' – '+dateLabel(c.eventEnd):''} · {c.type}{c.isPast?' · Past event':c.days!==null?' · '+(c.days>0?c.days+' days away':c.days===0?'Today':'In progress'):''}</div></div><div style={{display:'flex',flexDirection:'column',alignItems:'flex-end',gap:6,flexShrink:0}}><button className="vc-open" onClick={()=>open(c)} aria-label={'View details for '+c.name}>View details</button>{c.isPast&&<CardPaperworkUpload client={c} onUpload={uploadPaperwork}/>}</div></div>
          <div className="vc-card-body" style={c.isPast?{gridTemplateColumns:'1fr 1.3fr'}:undefined}><div><div className="vc-label">Agreement</div><span className={'vc-pill '+(c.legacy ? 'good' : c.signatures ? c.unsigned.length?(c.unsigned.some(s=>s.signee_type==='vendor')?'danger':'alert'):'good':'')}>{c.nativeAgreement && ['declined','expired'].includes(c.nativeAgreement.status) ? (c.nativeAgreement.status==='declined'?'Revision declined':'Signing request expired') : c.legacy ? 'Signed' : c.signatures ? c.unsigned.length?'Signature pending':'Fully signed':'Not on file'}</span>{c.unsigned.map((s,i)=><div key={i} className="vc-muted" style={{marginTop:5}}>{s.signee_type==='vendor'?'Venue':'Client'} · {s.signee_name}</div>)}</div>
          <div><div className="vc-label">Payments</div>{c.payments ? <><div className="vc-payment-amount">{amount(c.paid,c.currency)} <span className="vc-muted">of {amount(c.total,c.currency)}</span></div><div className="vc-progress" role="progressbar" aria-label="Invoice paid" aria-valuemin={0} aria-valuemax={100} aria-valuenow={c.total ? Math.round(c.paid/c.total*100):0}><span style={{width:Math.max(0,Math.min(100,c.total?c.paid/c.total*100:0))+'%'}}/></div><div className="vc-muted">{c.balance===0?'Paid in full':amount(c.balance,c.currency)+' remaining'}</div>{pastDue&&<span className="vc-pill danger" style={{marginTop:7}}>Payment past due</span>}</> : <div className="vc-muted">Schedule not yet recorded</div>}</div>
          {!c.isPast&&<div><div className="vc-label">Final details</div><div className="vc-line"><span className={'vc-dot '+(c.surveyComplete?'good':'')}/>{c.surveyComplete?'Questionnaire complete':c.surveySent?'Questionnaire in progress':'Questionnaire to collect'}</div><div className="vc-line"><span className={'vc-dot '+(c.insuranceVerified?'good':'')}/>{c.insuranceVerified?'Insurance on file':'Insurance to verify'}</div></div>}</div>
          <div className="vc-card-foot" style={(!next && c.payments && c.surveyComplete && c.insuranceVerified && c.unsigned.length===0) ? {justifyContent:'flex-end'} : undefined}>{(!next && c.payments && c.surveyComplete && c.insuranceVerified && c.unsigned.length===0) ? <span>✓ All Requirements Met</span> : <><span>{next ? (pastDue?'Past due: ':'Next payment: ')+amount(next.cents,next.currency)+(next.due?' · '+dateLabel(next.due):'') : c.payments?'✓ All Payments Collected':'Review booking paperwork'}</span><span>{c.isPast ? '' : c.surveyComplete && c.insuranceVerified ? '✓ All Details Collected' : c.requirementsDue?'Final details due '+dateLabel(c.requirementsDue):'Event date to confirm'}</span></>}</div>
          {filter==='hidden'&&canHide&&<div style={{padding:'0 16px 12px'}}><button type="button" className="vc-text-button" onClick={e=>{e.stopPropagation();unhideClient(c.id);}}>Unhide this client</button></div>}
        </article>;
      })}
    </section><aside className="vc-sidebar" aria-label="Client priorities">
      <section className="vc-side-card priority"><h2 className="vc-side-title">Needs your attention <span className="vc-counter">{submissions===null?'—':urgent.length}</span></h2>{submissions===null?<p className="vc-muted">Loading priorities…</p>:urgent.length===0?<p className="vc-muted">No urgent items recorded.</p>:(allTasks?urgent:urgent.slice(0,6)).map(t=><button className={'vc-task'+((t.kind==='agreement'||/-booking$/.test(t.key))?' vc-task-purple':'')} key={t.key} onClick={()=>t.action?t.action():open(t.client)}><div className="vc-task-head" style={(t.kind==='agreement'||/-booking$/.test(t.key))?{color:'#6a4a9c'}:undefined}>{t.title}</div><div className="vc-task-name">{t.client.name}</div><div className={'vc-task-date '+(t.overdue?'late':'')}>{t.due?(t.overdue?'Past due · ':'Due ')+dateLabel(t.due):t.detail}</div></button>)}{urgent.length>6&&<button className="vc-text-button" onClick={()=>setAllTasks(!allTasks)}>{allTasks?'Show fewer priorities':'See all '+urgent.length+' priorities ↓'}</button>}</section>
    </aside></div>
    </>}
    {statsOpen&&<ClientStats clients={upcomingClients} allClients={allClients} onClose={onCloseStats} onOpenClient={c=>{onCloseStats();setSelected(c.id);}}/>}
    {portalOpen&&<PortalAccessList clients={allClients.filter(c=>c.legacy)} onClose={onClosePortal} onOpen={c=>{onClosePortal();setSelected(c.id);}} onRecord={recordPortalEmail}/>}
    {brickOpen&&<BrickWordingList clients={allClients} onClose={onCloseBrick} onOpen={c=>{onCloseBrick();setSelected(c.id);}}/>}
    {bookingsOpen&&<BookingsExport clients={allClients} onClose={onCloseBookings} onOpen={c=>{onCloseBookings();setSelected(c.id);}}/>}
    {listOpen&&<UpcomingEventsList clients={upcomingClients} onClose={onCloseList} onOpen={c=>{onCloseList();setSelected(c.id);}}/>}
    {selectedClient&&<ClientDetail key={selectedClient.id} client={selectedClient} messages={(messages||[]).filter(m=>m.event_uid==='client:'+selectedClient.id).slice().reverse()} onHandleMessage={onHandleMessage} onClose={()=>{setSelected(null);if(window.__nshReturnToMessages){window.__nshReturnToMessages=false;if(onOpenMessages)onOpenMessages();}}} onVerify={verifyInsurance} onSaveEventDay={recordEventDay} onSavePortalEmail={recordPortalEmail} onUploadPaperwork={uploadPaperwork} onAssignSite={assignSite} onSavePayments={recordPayments} onOrderSaved={(id,record)=>setSavedResponses(prev=>({...prev,[id]:record}))} onRename={renameClient} onRetype={retypeClient} onSaveAnswers={editAnswers} onDelete={deleteSubmission} agreementApi={agreementApi} onContractsChange={rows=>setNativeVersions(prev=>[...prev.filter(v=>v.response_id!==selectedClient.id),...rows])}/>}
  </div>;
}
