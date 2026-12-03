-- Form Submissions > Donations: every online donation (PayPal), with the donor's note, dedication and details.
-- Only readable by a signed-in Portal session (same gate as the Treasurer RPCs).
drop function if exists public.donation_submissions();
create or replace function public.donation_submissions()
returns table(transaction_id text, occurred_at timestamptz, payer_name text, payer_email text, gross numeric, net numeric, status text, subject text, items text, note text, extra jsonb)
language sql
security definer
set search_path to 'public'
as $$
  select t.transaction_id, t.occurred_at, t.payer_name, t.payer_email, t.gross, t.net, t.status, t.subject, t.items::text, t.note, t.extra
  from paypal_transactions t
  where has_valid_app_session()
    and (coalesce(t.items::text, '') ilike 'donation%' or coalesce(t.subject, '') ilike 'donation%')
  order by t.occurred_at desc;
$$;
grant execute on function public.donation_submissions() to anon, authenticated;
