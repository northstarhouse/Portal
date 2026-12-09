-- Lets the Portal's "Fill out a pre-booking form" tool record a pricing arrangement (friend, custom, bylt, donated) for an
-- event it creates by hand, the same way "Send Pre-Booking Form" does. It is matched to the client by email address, so the
-- booking made when the form is saved picks up the custom price / deposit (payment schedule) and the agreement pricing.
-- Safe to re-run.
create or replace function public.record_manual_prebooking_arrangement(
  p_email text, p_name text, p_event_type text, p_arrangement text,
  p_price_cents integer, p_deposit_cents integer, p_by text
) returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if coalesce(trim(p_email), '') = '' then raise exception 'email required'; end if;
  if p_arrangement not in ('standard', 'friend', 'custom', 'bylt', 'donated') then raise exception 'unknown arrangement'; end if;
  insert into prebooking_manual_sends (email, name, event_type, arrangement, custom_price_cents, custom_deposit_cents, sent_by)
  values (lower(trim(p_email)), nullif(trim(p_name), ''), coalesce(nullif(trim(p_event_type), ''), 'Private Event'), p_arrangement,
          p_price_cents, p_deposit_cents, nullif(trim(p_by), ''));
end;
$function$;

grant execute on function public.record_manual_prebooking_arrangement(text, text, text, text, integer, integer, text) to anon, authenticated;
