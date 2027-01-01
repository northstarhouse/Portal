-- Treasurer > Payments: "Attach to..." for a PayPal payment that is in PayPal but not tied to a Portal record.
-- A payment can be linked to one of a venue client's HoneyBook-recorded payments (already counted in the money lists; the link adds the PayPal fee and net),
-- or recorded as a new payment on that client when nothing was recorded yet.
create table if not exists public.paypal_links (
  transaction_id text primary key,
  inquiry_id bigint not null,
  hb_ord int,
  note text,
  linked_by text,
  created_at timestamptz not null default now()
);
alter table public.paypal_links enable row level security;

-- A client's paid HoneyBook payments (same numbering the money lists use), and whether a PayPal payment is already linked to each.
create or replace function public.treasurer_booking_hb_payments(p_inquiry_id bigint)
returns table(ord int, n int, amount numeric, paid_on date, linked boolean)
language sql security definer set search_path = public as $$
  select s.ord::int, s.n::int, ((s.item->'amount'->>'amount')::numeric / 100.0),
         coalesce(((s.item->>'paid_at')::timestamptz at time zone 'America/Los_Angeles')::date, nullif(s.item->>'due_date', '')::date, i.created_at::date),
         exists (select 1 from public.paypal_links pl where pl.inquiry_id = i.id and pl.hb_ord = s.ord)
  from venue_inquiries i
  join nsh_form_responses r on r.id = i.prebooking_form_response_id
  cross join lateral (
    select fr from jsonb_array_elements(coalesce(r.answers->'__honeybook'->'file_responses', '[]'::jsonb)) fr
    where jsonb_typeof(fr->'responses'->'payments') = 'object'
    order by coalesce((select f->>'updated_at' from jsonb_array_elements(coalesce(r.answers->'__honeybook'->'files', '[]'::jsonb)) f where f->>'id' = fr->>'id' limit 1), '') desc
    limit 1
  ) inv
  cross join lateral (
    select x.item, row_number() over (order by coalesce(x.item->>'due_date', '9999')) as ord, count(*) over () as n
    from jsonb_array_elements(coalesce(inv.fr->'responses'->'payments'->'schedule', '[]'::jsonb)) as x(item)
  ) s
  where i.id = p_inquiry_id and has_valid_app_session()
    and coalesce((s.item->>'paid')::boolean, false) and coalesce((s.item->'amount'->>'amount')::numeric, 0) > 0
  order by s.ord;
$$;

-- Tie a PayPal payment to a client. p_hb_ord = which HoneyBook payment it is; null = record it as a new payment on that client.
create or replace function public.treasurer_attach_paypal(p_transaction_id text, p_inquiry_id bigint, p_hb_ord int, p_by text, p_note text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare t record; inq record; code text;
begin
  if not has_valid_app_session() then raise exception 'Please sign in again.'; end if;
  select * into t from paypal_transactions where transaction_id = p_transaction_id;
  if not found then raise exception 'That PayPal payment was not found.'; end if;
  select * into inq from venue_inquiries where id = p_inquiry_id;
  if not found then raise exception 'That client was not found.'; end if;
  if exists (select 1 from paypal_links where transaction_id = p_transaction_id)
     or exists (select 1 from venue_payments where paypal_capture_id = p_transaction_id)
     or exists (select 1 from donations where paypal_transaction_id = p_transaction_id)
     or exists (select 1 from ticket_orders where paypal_capture_id = p_transaction_id)
     or exists (select 1 from treasurer_entries where paypal_transaction_id = p_transaction_id) then
    raise exception 'That payment is already attached to a record.';
  end if;
  if p_hb_ord is null then
    code := upper(to_char(inq.event_date, 'MON-DD-YYYY'));
    insert into venue_payments (inquiry_id, venue_code, amount_cents, paypal_order_id, paypal_capture_id, payer_name, payer_email, created_at, paypal_fee, net_amount, installment_note)
    values (p_inquiry_id, code, round(t.gross * 100)::int, 'attached-' || t.transaction_id, t.transaction_id, t.payer_name, t.payer_email, t.occurred_at, t.fee, t.net, nullif(btrim(coalesce(p_note, '')), ''));
    return jsonb_build_object('mode', 'recorded');
  end if;
  if exists (select 1 from paypal_links where inquiry_id = p_inquiry_id and hb_ord = p_hb_ord) then
    raise exception 'A PayPal payment is already linked to that payment.';
  end if;
  insert into paypal_links (transaction_id, inquiry_id, hb_ord, note, linked_by) values (p_transaction_id, p_inquiry_id, p_hb_ord, nullif(btrim(coalesce(p_note, '')), ''), p_by);
  return jsonb_build_object('mode', 'linked');
end $$;
grant execute on function public.treasurer_booking_hb_payments(bigint) to anon, authenticated;
grant execute on function public.treasurer_attach_paypal(text, bigint, int, text, text) to anon, authenticated;

create or replace function public.treasurer_unmatched_paypal()
 returns table(transaction_id text, paid_on date, payer_name text, payer_email text, gross numeric, fee numeric, net numeric, description text)
 language sql security definer set search_path to 'public' as $function$
  select t.transaction_id, t.paid_on, t.payer_name, t.payer_email, t.gross, t.fee, t.net,
         nullif(concat_ws(' · ', t.items, t.subject, t.note), '')
  from paypal_transactions t
  where has_valid_app_session()
    and not exists (select 1 from ticket_orders o where o.paypal_capture_id = t.transaction_id)
    and not exists (select 1 from venue_payments p where p.paypal_capture_id = t.transaction_id)
    and not exists (select 1 from donations d where d.paypal_transaction_id = t.transaction_id)
    and not exists (select 1 from donations d where d.check_number = t.transaction_id)
    and not exists (select 1 from treasurer_entries e where e.paypal_transaction_id = t.transaction_id)
    and not exists (select 1 from paypal_links l where l.transaction_id = t.transaction_id)
  order by t.paid_on desc;
$function$;

CREATE OR REPLACE FUNCTION public.treasurer_payments_all()
 RETURNS TABLE(payment_key text, paid_on date, source text, category text, payer text, detail text, amount numeric, fee numeric, net numeric, method text, reference text, fee_estimated boolean)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select * from (
    -- Donations, memberships, sponsorships, bricks recorded in the Portal
    select 'don:' || d.id::text, d.date, (case when d.type ilike '%brick%' then 'Bricks' else 'Donations & Memberships' end)::text, coalesce(d.type, 'Donation'),
           coalesce(dn.formal_name, 'Unknown donor'),
           nullif(concat_ws(' · ', d.event_name, d.sponsorship_level, d.membership_level, d.donation_notes), ''),
           coalesce(d.amount, 0)::numeric, coalesce(d.paypal_fee, o.paypal_fee), coalesce(d.net_amount, o.net_amount),
           (case when d.check_drive_url is not null or d.payment_type ilike 'check%' then 'Check' else coalesce(d.payment_type, 'Unknown') end),
           coalesce(d.check_number, d.paypal_transaction_id, o.paypal_capture_id), false
    from donations d
    left join donors dn on dn.id = d.donor_id
    left join ticket_orders o on o.id = d.source_ticket_order_id
    where coalesce(d.amount, 0) > 0

    union all
    -- Website PayPal orders (tickets, and donations/memberships/bricks not already in `donations`)
    select 'ord:' || o.id::text, (o.created_at at time zone 'America/Los_Angeles')::date, (case when o.kind = 'brick' then 'Bricks' when o.kind = 'paid' then 'Event Tickets' else 'Website' end)::text,
           case o.kind when 'paid' then 'Tickets' when 'donation' then 'Donation' when 'membership' then 'Membership' when 'brick' then 'Brick' else initcap(o.kind) end,
           coalesce(nullif(o.paypal_payer_name, ''), o.buyer_name, 'Unknown'),
           nullif(concat_ws(' · ', o.event_title, o.event_date), ''),
           coalesce(o.amount, 0)::numeric, o.paypal_fee, o.net_amount, case when o.paypal_capture_id is null then initcap(coalesce(nullif(o.source, ''), 'Cash')) else 'PayPal' end, coalesce(o.paypal_capture_id, o.note), false
    from ticket_orders o
    where o.status = 'completed' and coalesce(o.amount, 0) > 0
      and not exists (select 1 from donations d where d.source_ticket_order_id = o.id)

    union all
    -- Cash and checks entered by hand on the Treasurer page
    select 'man:' || e.id::text, e.paid_on, e.source, 'Entered by hand'::text, e.payer, e.note, e.amount, e.paypal_fee, e.net_amount, e.method, coalesce(e.paypal_transaction_id, e.check_number), (e.fee_estimated and e.paypal_transaction_id is null)
    from treasurer_entries e

    union all
    -- Venue rental payments made online (PayPal)
    select 'vp:' || p.id::text, (p.created_at at time zone 'America/Los_Angeles')::date, 'Venue Rental'::text, 'Rental payment',
           coalesce(i.name, p.payer_name, 'Venue client'),
           nullif(concat_ws(' · ', i.event_type, to_char(i.event_date, 'Mon FMDD, YYYY')), ''),
           (p.amount_cents / 100.0)::numeric, p.paypal_fee, p.net_amount, 'PayPal', concat_ws(' · ', p.installment_note, p.paypal_capture_id), false
    from venue_payments p
    left join venue_inquiries i on i.id = p.inquiry_id

    union all
    -- Venue rental payments HoneyBook recorded as paid (clients booked before the Portal took payments), on the date HoneyBook paid them
    select 'hb:' || i.id::text || ':' || (s.ord)::text,
           coalesce(((s.item->>'paid_at')::timestamptz at time zone 'America/Los_Angeles')::date, nullif(s.item->>'due_date', '')::date, i.created_at::date),
           'Venue Rental'::text, 'Rental payment', coalesce(i.name, 'Venue client'),
           nullif(concat_ws(' · ', i.event_type, to_char(i.event_date, 'Mon FMDD, YYYY')), ''),
           ((s.item->'amount'->>'amount')::numeric / 100.0), pt.fee, pt.net, (case when pl.transaction_id is not null then 'PayPal' else 'HoneyBook' end)::text,
           'Payment ' || s.ord || ' of ' || s.n || ' · HoneyBook' || coalesce(' · ' || pl.transaction_id, ''), false
    from venue_inquiries i
    join nsh_form_responses r on r.id = i.prebooking_form_response_id
    cross join lateral (
      select fr from jsonb_array_elements(coalesce(r.answers->'__honeybook'->'file_responses', '[]'::jsonb)) fr
      where jsonb_typeof(fr->'responses'->'payments') = 'object'
      order by coalesce((select f->>'updated_at' from jsonb_array_elements(coalesce(r.answers->'__honeybook'->'files', '[]'::jsonb)) f where f->>'id' = fr->>'id' limit 1), '') desc
      limit 1
    ) inv
    cross join lateral (
      select x.item, row_number() over (order by coalesce(x.item->>'due_date', '9999')) as ord, count(*) over () as n
      from jsonb_array_elements(coalesce(inv.fr->'responses'->'payments'->'schedule', '[]'::jsonb)) as x(item)
    ) s
    left join public.paypal_links pl on pl.inquiry_id = i.id and pl.hb_ord = s.ord
    left join public.paypal_transactions pt on pt.transaction_id = pl.transaction_id
    where coalesce((s.item->>'paid')::boolean, false) and coalesce((s.item->'amount'->>'amount')::numeric, 0) > 0

    union all
    -- Venue rental payments logged by hand (check, cash, paid before the new system)
    select 'vm:' || i.id::text || ':' || (mp->>'id'), coalesce((mp->>'date')::date, i.created_at::date), 'Venue Rental'::text, 'Rental payment',
           coalesce(i.name, 'Venue client'),
           nullif(concat_ws(' · ', i.event_type, to_char(i.event_date, 'Mon FMDD, YYYY'), mp->>'note'), ''),
           ((mp->>'cents')::numeric / 100.0), null::numeric, null::numeric, 'Recorded by hand', mp->>'id', false
    from venue_inquiries i
    join nsh_form_responses r on r.id = i.prebooking_form_response_id
    cross join lateral jsonb_array_elements(case when jsonb_typeof(r.answers->'__venue_checklist'->'manual_payments') = 'array' then r.answers->'__venue_checklist'->'manual_payments' else '[]'::jsonb end) mp
    where coalesce((mp->>'cents')::numeric, 0) > 0
      and not exists (select 1 from venue_payments p where 'pp-' || p.paypal_capture_id = mp->>'id')
  ) x(payment_key, paid_on, source, category, payer, detail, amount, fee, net, method, reference, fee_estimated)

  order by paid_on desc nulls last;
$function$;
