-- Messages sent from the Portal to a booked client end with a link to their client portal and their venue code.
-- "Booked" = a payment has come in (online, entered by hand, HoneyBook, or marked paid on the schedule), or an Empire Club event (same rule as Current stats).
create or replace function public.venue_client_footer(p_inquiry_id bigint)
returns table(booked boolean, code text)
language sql stable security definer set search_path = public as $$
  select (
      exists (select 1 from venue_payments p where p.inquiry_id = i.id)
      or exists (select 1 from venue_payment_schedule s where s.inquiry_id = i.id and coalesce(s.amount_paid_cents, 0) > 0)
      or coalesce(i.name, '') ilike 'empire club%'
      or exists (
        select 1 from nsh_form_responses r
        cross join lateral jsonb_array_elements(case when jsonb_typeof(r.answers->'__venue_checklist'->'manual_payments') = 'array' then r.answers->'__venue_checklist'->'manual_payments' else '[]'::jsonb end) mp
        where r.id = i.prebooking_form_response_id and coalesce((mp->>'cents')::numeric, 0) > 0)
      or exists (select 1 from public.treasurer_booking_hb_payments(i.id))
    ),
    case when i.event_date is null then null else upper(to_char(i.event_date, 'MON-DD-YYYY')) end
  from venue_inquiries i
  where i.id = p_inquiry_id and has_valid_app_session();
$$;
grant execute on function public.venue_client_footer(bigint) to anon, authenticated;
