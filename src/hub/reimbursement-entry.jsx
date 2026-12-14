// The Volunteer Hub's "Submit Reimbursement" page, running inside the Portal: same page, same table (Op Budget), same receipts.
// The page is mirrored in from the Hub (pages/Reimbursements.jsx). It needs the signed-in volunteer and their Volunteer Hub login id,
// because a reimbursement is saved against that id. Both come from the volunteer record that matches the Portal login email.
import Reimbursements from './pages/Reimbursements.jsx';
import { VolContext } from './App.jsx';
import hubCss from './hubStyles.js';

const URL_ = 'https://uvzwhhwzelaelfhfkvdb.supabase.co';
const KEY_ = 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do';

export default function HubReimbursements({ navigate }) {
  const [state, setState] = React.useState({ loading: true, vol: null });
  React.useEffect(function() {
    let email = '';
    try { email = (localStorage.getItem('nsh-app-email') || '').trim(); } catch (e) { /* no storage */ }
    if (!email) { setState({ loading: false, vol: null }); return; }
    let live = true;
    fetch(URL_ + '/rest/v1/' + encodeURIComponent('2026 Volunteers') + '?select=*&Email=ilike.' + encodeURIComponent(email) + '&limit=1', {
      headers: { apikey: KEY_, Authorization: 'Bearer ' + KEY_ },
    }).then(function(r) { return r.ok ? r.json() : []; })
      .then(function(rows) { if (live) setState({ loading: false, vol: rows && rows[0] ? rows[0] : null }); })
      .catch(function() { if (live) setState({ loading: false, vol: null }); });
    return function() { live = false; };
  }, []);

  const vol = state.vol;
  const value = React.useMemo(function() {
    if (!vol || !vol.auth_user_id) return null;
    return {
      signedInVolunteer: vol,
      volunteer: vol,
      session: { user: { id: vol.auth_user_id } },
      currentCommitteeEvent: null,
      setCurrentCommitteeEvent: function() {},
      setView: function() {},
      navigate: navigate,
    };
  }, [vol, navigate]);

  const note = { background: '#fff', border: '0.5px solid #e6dfd3', borderRadius: 12, padding: '18px 20px', fontSize: 14, color: '#5a5246', maxWidth: 560 };
  if (state.loading) return <div style={{ color: '#999', fontSize: 14 }}>Loading…</div>;
  if (!vol) return <div style={note}>We could not find your volunteer record from your Portal login, so a reimbursement cannot be saved under your name yet. Please ask Haley to check the email on your volunteer profile.</div>;
  if (!value) return <div style={note}>Your volunteer record is not linked to a Volunteer Hub login yet. Sign in to the Volunteer Hub once (volunteerhub.northstarhouse.org), then come back here and the page will work.</div>;
  return (
    <div className="hub-scope" style={{ margin: '-4px -4px 0' }}>
      <style>{hubCss}</style>
      <VolContext.Provider value={value}>
        <Reimbursements />
      </VolContext.Provider>
    </div>
  );
}
