// Starred Emails: emails starred in the staff Gmail show up here (the sync-starred-emails function brings them in), and can
// be answered right in the Portal. Like the venue inbox, but with no templates: just a plain reply, sent from media@ with
// replies coming back to the staff Gmail. Marking one handled moves it out of the way; a reply also marks it handled.
const SB_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', SB_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const HDR = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };
const gold = '#886c44';
const when = iso => iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const who = m => m.from_name || m.from_email || 'Unknown sender';
const reSubject = s => /^re:/i.test(String(s || '')) ? s : 'Re: ' + (s || '(no subject)');

export function StarredEmailsView({ navigate }) {
  const [rows, setRows] = React.useState(null);
  const [openId, setOpenId] = React.useState(null);
  const [showHandled, setShowHandled] = React.useState(false);
  const [reply, setReply] = React.useState({ to: '', subject: '', body: '' });
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState(null);
  const [copied, setCopied] = React.useState(false);

  const load = React.useCallback(() => {
    return fetch(SB_URL + '/rest/v1/media_messages?select=*&order=received_at.desc&limit=300', { headers: HDR })
      .then(r => r.json()).then(d => { setRows(Array.isArray(d) ? d : []); }).catch(() => setRows([]));
  }, []);
  const sync = React.useCallback(() => {
    fetch(SB_URL + '/functions/v1/sync-starred-emails', { method: 'POST', headers: HDR, body: '{}' })
      .then(r => r.json()).then(d => { if (d && d.added) load(); }).catch(() => {});
  }, [load]);
  React.useEffect(() => { load(); sync(); const iv = setInterval(sync, 300000); return () => clearInterval(iv); }, []);

  React.useEffect(() => { const k = e => { if (e.key === 'Escape') setOpenId(null); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  const SELF = 'media@thenorthstarhouse.org';
  // notes you emailed to yourself are not mail to answer, so they never list here
  const incoming = (rows || []).filter(m => m.direction === 'incoming' && String(m.from_email || '').toLowerCase() !== SELF);
  const shown = incoming.filter(m => showHandled || !m.handled_at);
  const open = incoming.find(m => m.id === openId) || null;
  const thread = open ? (rows || []).filter(m => m.thread_id && m.thread_id === open.thread_id).sort((a, b) => String(a.received_at).localeCompare(String(b.received_at))) : [];

  function pick(m) {
    setOpenId(m.id); setMsg(null);
    setReply({ to: m.from_email || '', subject: reSubject(m.subject), body: '' });
  }
  function setHandled(m, on) {
    const patch = { handled_at: on ? new Date().toISOString() : null, handled_by: on ? 'Portal' : null };
    setRows(p => p.map(x => x.id === m.id ? { ...x, ...patch } : x));
    fetch(SB_URL + '/rest/v1/media_messages?id=eq.' + m.id, { method: 'PATCH', headers: { ...HDR, Prefer: 'return=minimal' }, body: JSON.stringify(patch) }).then(() => { if (on) sync(); });
  }
  // Copies the conversation with a ready-made prompt, to paste into Claude or ChatGPT and get a reply drafted.
  function copyForReply(open, thread) {
    const msgs = (thread && thread.length ? thread : [open]).map(t => (t.direction === 'outgoing' ? 'North Star House replied' : 'From ' + who(t) + (t.from_email && t.from_name ? ' <' + t.from_email + '>' : '')) + ' · ' + when(t.received_at) + '\n' + String(t.body || '').trim());
    const text = 'Help me write a reply to the email below. I am the Operations Manager at North Star House, a historic venue in Grass Valley, California. Write as a warm, sweet, compassionate, friendly, caring and genuinely helpful person: kind and personal, never stiff or salesy. Answer everything they asked, and if something is missing from what I have given you, tell me what to check instead of guessing. Keep it clear and not too long, and sign it from the North Star House team.\n\n--- Their email ---\nSubject: ' + (open.subject || '(no subject)') + '\n\n' + msgs.join('\n\n');
    const done = () => { setCopied(true); setTimeout(() => setCopied(false), 2000); };
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(done, () => window.prompt('Copy this:', text)); return; } } catch (e) {}
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { window.prompt('Copy this:', text); }
    ta.remove();
  }
  async function send() {
    if (!open || busy) return;
    const to = reply.to.trim();
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(to)) { setMsg({ bad: true, text: 'Add a valid email address to send to.' }); return; }
    if (!reply.body.trim()) { setMsg({ bad: true, text: 'Write your reply first.' }); return; }
    setBusy(true); setMsg(null);
    try {
      const quoted = '\n\n---\nOn ' + when(open.received_at) + ', ' + who(open) + ' wrote:\n' + String(open.body || '').split('\n').map(l => '> ' + l).join('\n');
      // goes out as a real reply in the same Gmail conversation (see the reply-in-gmail function)
      const r = await fetch(SB_URL + '/functions/v1/reply-in-gmail', { method: 'POST', headers: HDR, body: JSON.stringify({ to, subject: reply.subject.trim() || reSubject(open.subject), body: reply.body.trim() + quoted, thread_id: open.thread_id || '' }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d.error || d.ok === false) throw new Error(d.error || 'The email did not send.');
      await fetch(SB_URL + '/rest/v1/media_messages', { method: 'POST', headers: { ...HDR, Prefer: 'return=minimal' }, body: JSON.stringify({ thread_id: open.thread_id, direction: 'outgoing', subject: reply.subject.trim(), from_name: 'North Star House', from_email: 'media@northstarhouse.org', to_email: to, body: reply.body.trim(), received_at: new Date().toISOString() }) });
      setHandled(open, true);
      setReply(p => ({ ...p, body: '' }));
      setMsg({ text: 'Sent to ' + to + '.' });
      load();
    } catch (e) { setMsg({ bad: true, text: String(e.message || e) }); }
    setBusy(false);
  }

  const card = { background: '#fff', border: '0.5px solid #e8e0d5', borderRadius: 12 };
  const inp = { width: '100%', padding: '8px 10px', border: '0.5px solid #d9cfbe', borderRadius: 8, fontSize: 13, boxSizing: 'border-box', fontFamily: 'inherit' };
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <button onClick={() => navigate('home')} style={{ background: 'none', border: 'none', fontSize: 16, cursor: 'pointer', color: '#aaa', padding: 0 }}>←</button>
        <div style={{ fontSize: 12, color: '#999', flex: 1, minWidth: 200 }}>Emails you star in Gmail appear here. Answer them in the Portal, or open them in Gmail.</div>
        <label style={{ fontSize: 12, color: '#666', display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}><input type="checkbox" checked={showHandled} onChange={e => setShowHandled(e.target.checked)} />Show handled</label>
        <button onClick={() => { sync(); load(); }} style={{ background: 'none', border: '0.5px solid #e0d8cc', borderRadius: 8, padding: '6px 12px', fontSize: 12, color: gold, fontWeight: 600, cursor: 'pointer' }}>Check for new</button>
      </div>
      {rows === null && <div style={{ fontSize: 13, color: '#888' }}>Loading…</div>}
      {rows !== null && shown.length === 0 && <div style={{ fontSize: 13, color: '#aaa', fontStyle: 'italic' }}>Nothing waiting. Star an email in Gmail and it will show up here within a few minutes.</div>}
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ ...card, flex: '1 1 100%', overflow: 'hidden' }}>
          {shown.map(m => (
            <div key={m.id} onClick={() => pick(m)} style={{ padding: '11px 14px', borderTop: '0.5px solid #f0ebe2', cursor: 'pointer', background: openId === m.id ? '#faf5ee' : '#fff', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0, opacity: m.handled_at ? 0.55 : 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ fontSize: 13, fontWeight: 600, color: '#2a2a2a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{who(m)}</span><span style={{ fontSize: 11, color: '#aaa', whiteSpace: 'nowrap' }}>{when(m.received_at)}</span></div>
              <div style={{ fontSize: 12, color: '#555', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.subject || '(no subject)'}</div>
              {m.handled_at && <div style={{ fontSize: 10, color: '#2e7d32', marginTop: 2 }}>✓ Handled</div>}
            </div>
            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              <button onClick={e => { e.stopPropagation(); pick(m); }} style={{ background: gold, color: '#fff', border: 'none', borderRadius: 8, padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Reply</button>
              <button onClick={e => { e.stopPropagation(); setHandled(m, !m.handled_at); }} style={{ background: '#fff', color: m.handled_at ? '#888' : '#2e7d32', border: '0.5px solid #d9cfbe', borderRadius: 8, padding: '6px 12px', fontSize: 12, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>{m.handled_at ? 'Undo' : '✓ Done'}</button>
            </div>
            </div>
          ))}
        </div>
        {open && (
          <div onClick={() => setOpenId(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(30,22,12,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div onClick={e => e.stopPropagation()} style={{ ...card, width: '100%', maxWidth: 820, maxHeight: '92vh', overflowY: 'auto', padding: '22px 26px', boxShadow: '0 12px 40px rgba(0,0,0,0.3)' }}>
            <div style={{ textAlign: 'right', marginBottom: 4 }}><button onClick={() => setOpenId(null)} style={{ background: 'none', border: 'none', fontSize: 13, color: '#888', cursor: 'pointer' }}>Close ✕</button></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'flex-start', marginBottom: 6 }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: '#2a2a2a', fontFamily: "'Cardo', serif" }}>{open.subject || '(no subject)'}</div>
              <button onClick={() => setHandled(open, !open.handled_at)} style={{ background: 'none', border: '0.5px solid #e0d8cc', borderRadius: 8, padding: '5px 10px', fontSize: 11, color: open.handled_at ? '#888' : '#2e7d32', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>{open.handled_at ? 'Mark not handled' : '✓ Mark handled'}</button>
            </div>
            <div style={{ fontSize: 12, color: '#888', marginBottom: 12 }}>From {who(open)}{open.from_email && open.from_name ? ' <' + open.from_email + '>' : ''} · {when(open.received_at)}</div>
            {thread.map(t => (
              <div key={t.id} style={{ padding: '10px 12px', borderRadius: 8, marginBottom: 8, background: t.direction === 'outgoing' ? '#f4efe6' : '#f6f9f6', borderLeft: '3px solid ' + (t.direction === 'outgoing' ? '#c8ad7f' : '#93b399') }}>
                <div style={{ fontSize: 11, color: '#888', marginBottom: 4 }}>{t.direction === 'outgoing' ? 'You replied to ' + (t.to_email || '') : who(t)} · {when(t.received_at)}</div>
                <div style={{ fontSize: 15, color: '#333', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{t.body || '(no text)'}</div>
              </div>
            ))}
            <div style={{ marginTop: 14, borderTop: '0.5px solid #eee', paddingTop: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#2a2a2a', marginBottom: 8 }}>Reply</div>
              <input value={reply.to} onChange={e => setReply({ ...reply, to: e.target.value })} placeholder="To" style={{ ...inp, marginBottom: 8 }} />
              <input value={reply.subject} onChange={e => setReply({ ...reply, subject: e.target.value })} placeholder="Subject" style={{ ...inp, marginBottom: 8 }} />
              <textarea value={reply.body} onChange={e => setReply({ ...reply, body: e.target.value })} rows={7} placeholder="Write your reply…" style={{ ...inp, resize: 'vertical' }} />
              {msg && <div style={{ fontSize: 12, marginTop: 8, color: msg.bad ? '#c0392b' : '#2e7d32' }}>{msg.text}</div>}
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 10, flexWrap: 'wrap' }}>
                <button onClick={send} disabled={busy} style={{ background: gold, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 20px', fontSize: 13, fontWeight: 600, cursor: busy ? 'default' : 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Sending…' : 'Send reply'}</button>
                <button type="button" onClick={() => copyForReply(open, thread)} style={{ background: '#fdfbf7', color: copied ? '#2e7d32' : gold, border: '0.5px solid #e0d8cc', borderRadius: 8, padding: '8px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>{copied ? '✓ Copied' : 'Copy email + reply prompt'}</button>
                {open.thread_id && <a href={'https://mail.google.com/mail/u/0/#all/' + open.thread_id} target="_blank" rel="noreferrer" style={{ fontSize: 12, color: gold }}>Open in Gmail</a>}
                <span style={{ fontSize: 11, color: '#aaa' }}>Sent from media@; answers come back to your Gmail.</span>
              </div>
            </div>
          </div>
          </div>
        )}
      </div>
    </div>
  );
}
