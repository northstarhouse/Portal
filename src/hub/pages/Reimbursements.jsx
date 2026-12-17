// GENERATED from volunteerhub/src/pages/Reimbursements.jsx by scripts/sync-hub-events-committee.mjs. Do not edit here: change it in the Hub, then re-run the script.
import { useState, useEffect, useRef } from 'react';
import { useVol } from '../App.jsx';
import {
  OPERATIONAL_AREAS,
  fetchEventNames,
  fetchMyReimbursements,
  insertReimbursement,
  updateReimbursement,
  deleteReimbursement,
  uploadReceiptFiles,
  parseReceipts,
  logActivity,
} from '../lib/db.js';

const today = () => new Date().toISOString().slice(0, 10);

const STATUS_STYLE = {
  'Draft':                    { bg: '#f0ebe2', fg: '#888' },
  'Submitted':                { bg: '#e6f0fb', fg: '#1d4ed8' },
  'Pending Review':           { bg: '#fdf3e0', fg: '#92600c' },
  'More Information Needed':  { bg: '#fde8e0', fg: '#c2410c' },
  'Approved':                 { bg: '#e3f6ec', fg: '#15803d' },
  'Paid':                     { bg: '#e3f6ec', fg: '#15803d' },
  'Denied':                   { bg: '#fbe4e4', fg: '#c0392b' },
};

function StatusBadge({ status }) {
  const s = STATUS_STYLE[status] || STATUS_STYLE['Submitted'];
  return <span className="badge" style={{ background: s.bg, color: s.fg }}>{status}</span>;
}

const emptyForm = {
  description: '',
  amount: '',
  date: today(),
  operationalArea: OPERATIONAL_AREAS[0],
  eventName: '',
  notes: '',
};

// Construction reimbursements name the project they belong to (stored in event_name, like an event for Events).
const CONSTRUCTION_PROJECTS = ['North Terrace', 'Mudroom', 'Main Stairway', 'Library'];

function ReimbursementForm({ vol, session, events, editing, onDone, onCancel }) {
  const [form, setForm] = useState(() => editing ? {
    description: editing.description || '',
    amount: editing.amount != null ? String(editing.amount) : '',
    date: editing.date || today(),
    operationalArea: editing.area || OPERATIONAL_AREAS[0],
    eventName: editing.event_name || '',
    projectSel: editing.area === 'Construction' && editing.event_name ? (CONSTRUCTION_PROJECTS.includes(editing.event_name) ? editing.event_name : 'Other') : '',
    notes: editing.notes || '',
  } : { ...emptyForm, projectSel: '' });
  const [files, setFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [isInKind, setIsInKind] = useState(editing?.type === 'In-Kind');
  const fileInputRef = useRef(null);

  const isEvents = form.operationalArea === 'Events';
  const isConstruction = form.operationalArea === 'Construction';
  const canSubmit = form.description.trim()
    && Number(form.amount) > 0
    && form.date
    && (!isEvents || form.eventName)
    && (!isConstruction || (form.projectSel && (form.projectSel !== 'Other' || form.eventName.trim())));

  function buildPayload(status) {
    const fullName = `${vol['First Name'] || ''} ${vol['Last Name'] || ''}`.trim();
    return {
      area: form.operationalArea,
      event_name: (isEvents || isConstruction) ? form.eventName.trim() : null,
      type: isInKind ? 'In-Kind' : 'Purchase',
      description: form.description.trim(),
      amount: parseFloat(form.amount) || 0,
      date: form.date,
      notes: form.notes.trim() || null,
      volunteer_name: fullName,
      volunteer_auth_user_id: session.user.id,
      volunteer_id: vol.id,
      needs_reimbursement: isInKind ? false : status !== 'Draft',
      status,
      submitted_at: status === 'Draft' ? null : new Date().toISOString(),
    };
  }

  async function handleSave(status) {
    if (status !== 'Draft' && !canSubmit) return;
    setSaving(true); setErr('');
    try {
      let row = editing;
      const payload = buildPayload(status);

      if (editing) {
        const res = await updateReimbursement(editing.id, payload);
        if (res.error) throw new Error(res.error);
        row = res.row || { ...editing, ...payload };
      } else {
        const res = await insertReimbursement(payload);
        if (res.error) throw new Error(res.error);
        row = res.row;
      }

      if (files.length && row) {
        // add to what is already attached instead of replacing it
        const newUrls = parseReceipts(await uploadReceiptFiles(files, vol.id));
        const allUrls = parseReceipts((row && row.receipt_url) || (editing && editing.receipt_url)).concat(newUrls);
        const receiptVal = allUrls.length === 1 ? allUrls[0] : JSON.stringify(allUrls);
        const res2 = await updateReimbursement(row.id, { receipt_url: receiptVal });
        if (!res2.error && res2.row) row = res2.row;
      }

      if (status !== 'Draft') {
        const fullName = `${vol['First Name'] || ''} ${vol['Last Name'] || ''}`.trim();
        const amt = (parseFloat(form.amount) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        logActivity({
          vol,
          authUserId: session.user.id,
          action: isInKind ? 'in_kind_donation_logged' : 'reimbursement_submitted',
          description: isInKind
            ? `${fullName || 'A volunteer'} logged a $${amt} in-kind donation (${form.operationalArea})`
            : `${fullName || 'A volunteer'} submitted a $${amt} reimbursement request (${form.operationalArea})`,
        });
      }

      setSaving(false);
      onDone(row);
    } catch (e) {
      setErr(e.message || 'Failed to save. Please try again.');
      setSaving(false);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>
          {editing ? 'Edit Reimbursement Request' : 'New Reimbursement Request'}
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--muted)', fontWeight: 500, cursor: 'pointer', flexShrink: 0, textAlign: 'right' }}>
          <span>Mark as In-Kind Donation</span>
          <input type="checkbox" checked={isInKind} onChange={e => setIsInKind(e.target.checked)} style={{ accentColor: 'var(--gold)', width: 14, height: 14 }} />
        </label>
      </div>
      {!isInKind && (
        <div style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.5, marginBottom: 14 }}>
          When you submit this request, it goes directly to our treasurer. She will issue a check and mail it to the address on file. Please make sure your mailing address is up to date in your profile before submitting.
        </div>
      )}
      {isInKind && (
        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 12, marginTop: -8 }}>
          In-kind donations are logged for the record — no reimbursement will be issued.
        </div>
      )}

      <div style={{ marginBottom: 10 }}>
        <div className="label">Expense Description</div>
        <input className="input" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
          placeholder="What was the purchase or expense for?" />
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
        <div style={{ flex: 1 }}>
          <div className="label">Amount</div>
          <input className="input" type="number" step="0.01" min="0" value={form.amount}
            onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} placeholder="0.00" />
        </div>
        <div style={{ flex: 1 }}>
          <div className="label">Date of Purchase</div>
          <input className="input" type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
        </div>
      </div>

      <div style={{ marginBottom: 10 }}>
        <div className="label">Operational Area</div>
        <select className="input" style={{ appearance: 'auto' }} value={form.operationalArea}
          onChange={e => setForm(f => ({ ...f, operationalArea: e.target.value, eventName: '', projectSel: '' }))}>
          {OPERATIONAL_AREAS.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      {isConstruction && (
        <div style={{ marginBottom: 10 }}>
          <div className="label">Project</div>
          <select className="input" style={{ appearance: 'auto' }} value={form.projectSel}
            onChange={e => { const v = e.target.value; setForm(f => ({ ...f, projectSel: v, eventName: v === 'Other' ? '' : v })); }}>
            <option value="">Choose a project…</option>
            {CONSTRUCTION_PROJECTS.map(n => <option key={n} value={n}>{n}</option>)}
            <option value="Other">Other</option>
          </select>
          {form.projectSel === 'Other' && (
            <input className="input" style={{ marginTop: 6 }} value={form.eventName}
              onChange={e => setForm(f => ({ ...f, eventName: e.target.value }))} placeholder="Which project?" />
          )}
        </div>
      )}

      {isEvents && (
        <div style={{ marginBottom: 10 }}>
          <div className="label">Event</div>
          <input className="input" list="reimb-event-options" value={form.eventName}
            onChange={e => setForm(f => ({ ...f, eventName: e.target.value }))}
            placeholder="e.g. Spring Gala" />
          <datalist id="reimb-event-options">
            {events.map(name => <option key={name} value={name} />)}
          </datalist>
        </div>
      )}

      <div style={{ marginBottom: 10 }}>
        <div className="label">Receipts &amp; Attachments</div>
        <input ref={fileInputRef} type="file" accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.heic" multiple
          onChange={e => setFiles(Array.from(e.target.files || []))} style={{ display: 'none' }} />
        <button type="button" onClick={() => fileInputRef.current?.click()} style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          border: '1.5px dashed var(--gold)', borderRadius: 10, padding: '14px', background: 'var(--light)',
          color: 'var(--gold)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          {files.length > 0 ? `${files.length} file${files.length !== 1 ? 's' : ''} selected — tap to change` : 'Tap to Upload Receipts or Attachments'}
        </button>
        {editing?.receipt_url && files.length === 0 && (
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>
            {parseReceipts(editing.receipt_url).length} file(s) already attached. Choosing new files will add more.
          </div>
        )}
      </div>

      <div style={{ marginBottom: 12 }}>
        <div className="label">Additional Notes (optional)</div>
        <textarea className="input" rows={3} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
          placeholder="Any extra context for reviewers" style={{ resize: 'vertical' }} />
      </div>

      {err && <div style={{ color: '#c0392b', fontSize: 12, marginBottom: 10 }}>{err}</div>}

      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={onCancel} disabled={saving}>Cancel</button>
        <button type="button" className="btn-ghost" style={{ flex: 1 }} onClick={() => handleSave('Draft')} disabled={saving || !form.description.trim()}>
          {saving ? 'Saving…' : 'Save as Draft'}
        </button>
        <button type="button" className="btn-gold" style={{ flex: 2 }} onClick={() => handleSave('Submitted')} disabled={saving || !canSubmit}>
          {saving ? 'Submitting…' : isInKind ? 'Log In-Kind Donation' : 'Submit Request'}
        </button>
      </div>
    </div>
  );
}

function ReimbursementRow({ item, vol, onEdit, onWithdraw, onChanged }) {
  const receipts = parseReceipts(item.receipt_url);
  const canEdit = item.status === 'Draft' || item.status === 'More Information Needed';
  const canDelete = item.status !== 'Paid';
  const canAttach = item.status !== 'Paid';
  const attachRef = useRef(null);
  const [adding, setAdding] = useState(false);

  // Adds more files to a request that is already submitted (without opening the edit form).
  async function handleAttach(e) {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (!picked.length) return;
    setAdding(true);
    try {
      const urls = parseReceipts(await uploadReceiptFiles(picked, vol.id));
      const all = receipts.concat(urls);
      const res = await updateReimbursement(item.id, { receipt_url: all.length === 1 ? all[0] : JSON.stringify(all) });
      if (res.error) throw new Error(res.error);
      if (onChanged) onChanged();
    } catch (err) {
      alert('Could not add the attachment: ' + (err.message || err));
    }
    setAdding(false);
  }

  return (
    <div className="card" style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>{item.description || '—'}</div>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
            {item.event_name || item.area} · {item.date}
          </div>
        </div>
        <div style={{ fontSize: 15, fontWeight: 700, flexShrink: 0 }}>
          ${(parseFloat(item.amount) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
        {item.type === 'In-Kind' && <span className="badge" style={{ background: '#f0ebe2', color: 'var(--gold)' }}>In-Kind Donation</span>}
        <StatusBadge status={item.status} />
        {receipts.length > 0 && (
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>{receipts.length} attachment{receipts.length !== 1 ? 's' : ''}</span>
        )}
      </div>

      {item.notes && (
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8, fontStyle: 'italic' }}>"{item.notes}"</div>
      )}

      {item.status === 'More Information Needed' && item.reviewer_notes && (
        <div style={{ fontSize: 12, color: '#c2410c', background: '#fde8e0', borderRadius: 8, padding: '8px 10px', marginTop: 8 }}>
          <strong>Reviewer:</strong> {item.reviewer_notes}
        </div>
      )}
      {item.status === 'Denied' && item.reviewer_notes && (
        <div style={{ fontSize: 12, color: '#c0392b', background: '#fbe4e4', borderRadius: 8, padding: '8px 10px', marginTop: 8 }}>
          <strong>Reason:</strong> {item.reviewer_notes}
        </div>
      )}

      {(canEdit || canDelete || canAttach || receipts.length > 0) && (
        <div style={{ display: 'flex', gap: 14, marginTop: 10, flexWrap: 'wrap' }}>
          {receipts.map((url, i) => (
            <a key={i} href={url} target="_blank" rel="noreferrer" style={{ fontSize: 11, color: 'var(--gold)' }}>View attachment{receipts.length > 1 ? ` ${i + 1}` : ''}</a>
          ))}
          {canAttach && (
            <>
              <input ref={attachRef} type="file" multiple accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.heic" onChange={handleAttach} style={{ display: 'none' }} />
              <button onClick={() => attachRef.current?.click()} disabled={adding} style={{ background: 'none', border: 'none', color: 'var(--gold)', fontSize: 11, cursor: adding ? 'default' : 'pointer', padding: 0, fontWeight: 600 }}>{adding ? 'Uploading…' : '+ Add attachment'}</button>
            </>
          )}
          {canEdit && <button onClick={() => onEdit(item)} style={{ background: 'none', border: 'none', color: 'var(--gold)', fontSize: 11, cursor: 'pointer', padding: 0 }}>Edit</button>}
          {canDelete && <button onClick={() => onWithdraw(item)} style={{ background: 'none', border: 'none', color: '#c0392b', fontSize: 11, cursor: 'pointer', padding: 0 }}>Delete</button>}
        </div>
      )}
    </div>
  );
}

export default function Reimbursements() {
  const { volunteer, session } = useVol();
  const [items, setItems] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  function load() {
    setLoading(true);
    fetchMyReimbursements(session.user.id).then(rows => {
      setItems(rows);
      setLoading(false);
    }).catch(() => setLoading(false));
  }

  useEffect(() => {
    load();
    fetchEventNames().then(setEvents);
  }, []);

  function handleDone(row) {
    setShowForm(false);
    setEditing(null);
    load();
  }

  function handleEdit(item) {
    setEditing(item);
    setShowForm(true);
  }

  async function handleWithdraw(item) {
    const msg = item.status === 'Draft'
      ? 'Delete this draft request?'
      : 'Delete this reimbursement request? This cannot be undone.';
    if (!confirm(msg)) return;
    await deleteReimbursement(item.id);
    load();
  }

  const totalPending = items
    .filter(i => ['Submitted', 'Pending Review', 'More Information Needed', 'Approved'].includes(i.status))
    .reduce((s, i) => s + (parseFloat(i.amount) || 0), 0);

  const fullName = `${volunteer['First Name'] || ''} ${volunteer['Last Name'] || ''}`.trim();

  return (
    <div>
      <div style={{ padding: '22px 18px 14px', borderBottom: '0.5px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', background: '#fff' }}>
        <div>
          <div style={{ fontSize: 11, color: 'var(--gold)', textTransform: 'uppercase', letterSpacing: 0.8, fontWeight: 500, marginBottom: 2 }}>Expenses</div>
          <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "'Cardo','Georgia',serif", color: 'var(--gold)' }}>Reimbursements</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          {(fullName || volunteer['Address']) && (
            <div style={{ border: '0.5px solid var(--border)', borderRadius: 10, padding: '8px 12px', marginBottom: 8, textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 500, marginBottom: 5 }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <path d="m2 6 10 7 10-7" />
                </svg>
                Reimbursements will be sent to:
              </div>
              {fullName && <div style={{ fontSize: 13, fontWeight: 600 }}>{fullName}</div>}
              {volunteer['Address'] && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 1 }}>{volunteer['Address']}</div>}
            </div>
          )}
        </div>
      </div>

      <div style={{ padding: '14px 14px 24px' }}>
        {!showForm && (
          <div className="card" style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.5, marginBottom: 14 }}>
            When you submit a reimbursement request, it goes directly to our treasurer. She will issue a check and mail it to the address on file. Please make sure your mailing address is up to date in your profile before submitting.
          </div>
        )}
        {!showForm && (
          <button className="btn-gold" style={{ width: '100%', marginBottom: 14 }} onClick={() => { setEditing(null); setShowForm(true); }}>+ New Request</button>
        )}

        {showForm && (
          <ReimbursementForm
            vol={volunteer}
            session={session}
            events={events}
            editing={editing}
            onDone={handleDone}
            onCancel={() => { setShowForm(false); setEditing(null); }}
          />
        )}

        {!loading && totalPending > 0 && (
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>
            ${totalPending.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} pending across your submitted requests
          </div>
        )}

        {!loading && items.length > 0 && (
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.8, margin: '4px 0 10px' }}>Past Requests</div>
        )}
        {loading ? (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--muted)', fontSize: 13 }}>Loading…</div>
        ) : items.length === 0 && !showForm ? (
          <div className="card" style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
            You haven't submitted any reimbursement requests yet.
          </div>
        ) : (
          items.map(item => (
            <ReimbursementRow key={item.id} item={item} vol={volunteer} onEdit={handleEdit} onWithdraw={handleWithdraw} onChanged={load} />
          ))
        )}
      </div>
    </div>
  );
}
