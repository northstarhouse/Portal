// GENERATED from volunteerhub/src/lib/orderTeam.js by scripts/sync-hub-events-committee.mjs. Do not edit here: change it in the Hub, then re-run the script.
import { supabase } from '../supabase.js';

// Saves the team name and captain on a quiz/trivia night order, as the signed-in Hub volunteer (update-order-team function).
const URL = "https://uvzwhhwzelaelfhfkvdb.supabase.co";
const KEY = "sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do";

export async function saveOrderTeam(id, team_name, captain) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${URL}/functions/v1/update-order-team`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${data.session?.access_token || KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, team_name, captain }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.ok) throw new Error(j.error || 'Could not save');
  return j.answers;
}
