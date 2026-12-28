-- Applied (migration money_ledger_venue_manual_no_double_count).
-- An online venue payment is stored in venue_payments AND mirrored as a hand-log entry with id 'pp-<PayPal capture id>' ("Paid online (PayPal)").
-- The Treasurer payments list already skipped the mirror; the Money ledger (Financial Overview) counted both. money_ledger_base's venue_manual
-- branch now skips any hand-log entry whose id matches an online payment, via ledger_venue_pp_ids() (session-gated, security definer).
create or replace function public.ledger_venue_pp_ids()
returns setof text language sql stable security definer set search_path = public as $$
  select 'pp-' || p.paypal_capture_id from public.venue_payments p where p.paypal_capture_id is not null and public.has_valid_app_session();
$$;
grant execute on function public.ledger_venue_pp_ids() to anon, authenticated;
-- ...and the venue_manual select in money_ledger_base gained:
--   and not exists (select 1 from public.ledger_venue_pp_ids() k(pp) where k.pp = (m.value ->> 'id'))
