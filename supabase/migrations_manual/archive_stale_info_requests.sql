-- Venue Rentals: when we ask a new inquiry for more pre-booking details and they have not redone it within 7 days, their card goes away.
-- "Goes away" = archived_at is set (the Venue Rentals list only shows archived_at is null); nothing is deleted, and clearing archived_at
-- brings the card back. A card is only archived when ALL of these hold:
--   * the latest "Requested more pre-booking details" email went out more than 7 days ago
--   * they have not sent a reply since, and have not sent in a newer pre-booking form with the same email address
--   * nothing is paid, no agreement has been issued, and it is not a HoneyBook client (so only a brand-new inquiry that never went further)
-- Runs every morning (pg_cron). Safe to re-run.
create or replace function public.archive_stale_info_requests()
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0; email text;
begin
  for r in
    select f.id, f.answers, max(m.created_at) as asked_at
    from public.nsh_form_responses f
    join public.venue_messages m on m.event_uid = 'client:' || f.id and m.direction = 'outgoing' and m.subject ilike 'Requested more pre-booking%'
    where f.archived_at is null
      and f.form_id in ('a3a383f7-e1db-4344-9dec-ea879ad3406d'::uuid, '668f27d4-7e2d-4ce6-ba0c-bac5ddf9d8f8'::uuid)
      and not (f.answers ? '__honeybook')
    group by f.id, f.answers
    having max(m.created_at) < now() - interval '7 days'
  loop
    continue when exists (select 1 from public.venue_messages x where x.event_uid = 'client:' || r.id and x.direction = 'incoming' and x.created_at > r.asked_at);
    continue when public.venue_response_paid(r.id);
    continue when exists (select 1 from public.venue_agreement_versions v where v.response_id = r.id and v.status not in ('draft', 'void'));
    email := lower(btrim(coalesce(r.answers ->> 'c9u1sxb4', r.answers ->> 'evp_email', '')));
    continue when email <> '' and exists (
      select 1 from public.nsh_form_responses g
      where g.id <> r.id and g.form_id in ('a3a383f7-e1db-4344-9dec-ea879ad3406d'::uuid, '668f27d4-7e2d-4ce6-ba0c-bac5ddf9d8f8'::uuid)
        and g.created_at > r.asked_at
        and lower(btrim(coalesce(g.answers ->> 'c9u1sxb4', g.answers ->> 'evp_email', ''))) = email);
    update public.nsh_form_responses set archived_at = now(),
        answers = jsonb_set(coalesce(answers, '{}'::jsonb), '{__venue_checklist}',
                  coalesce(answers -> '__venue_checklist', '{}'::jsonb) || jsonb_build_object('auto_archived',
                    jsonb_build_object('at', now(), 'reason', 'No answer to the request for more pre-booking details within 7 days', 'request_sent_at', r.asked_at)))
      where id = r.id;
    insert into public.activity_log (description, action, tag, detail)
      values ('Venue inquiry hidden: no answer to the request for more details within 7 days', 'prebooking_auto_archived', 'Venue',
              jsonb_build_object('response_id', r.id, 'request_sent_at', r.asked_at));
    n := n + 1;
  end loop;
  return n;
end; $$;
revoke all on function public.archive_stale_info_requests() from public, anon, authenticated;

select cron.unschedule('archive-stale-info-requests') where exists (select 1 from cron.job where jobname = 'archive-stale-info-requests');
select cron.schedule('archive-stale-info-requests', '10 14 * * *', 'select public.archive_stale_info_requests()');
