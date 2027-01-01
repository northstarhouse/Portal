// Messages sent from the Portal to a booked client end with a link to their client portal and their venue code.
const SB_URL = 'https://uvzwhhwzelaelfhfkvdb.supabase.co', SB_KEY = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';
const PORTAL = 'https://venue.northstarhouse.org/';
const esc = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// { text, html } to add at the bottom of the message; both empty when the client is not booked yet (or has no event date).
export async function clientPortalFooter(inquiryId) {
  const none = { text: '', html: '' };
  const id = Number(inquiryId);
  if (!id) return none;
  try {
    const r = await fetch(SB_URL + '/rest/v1/rpc/venue_client_footer', { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_inquiry_id: id }) });
    if (!r.ok) return none;
    const rows = await r.json();
    const f = Array.isArray(rows) ? rows[0] : null;
    if (!f || !f.booked || !f.code) return none;
    const text = '\n\nYour client portal: ' + PORTAL + '\nYour venue code: ' + f.code;
    const html = '<div style="margin:24px 0 0;padding:16px;background:#fff;border:1px solid #e5ddcf;text-align:center;font-family:Helvetica,Arial,sans-serif;">'
      + '<div style="font-size:12px;color:#888;margin-bottom:4px;">Your venue code</div>'
      + '<div style="font-size:22px;font-weight:bold;letter-spacing:3px;color:#2a2420;">' + esc(f.code) + '</div>'
      + '<div style="margin-top:12px;"><a href="' + PORTAL + '" style="display:inline-block;background:#886c44;color:#fff;text-decoration:none;font-weight:bold;font-size:14px;padding:11px 22px;">Open Your Client Portal</a></div></div>';
    return { text, html };
  } catch (_e) { return none; }
}
