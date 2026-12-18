-- My Checklist, round 3:
--   1. Retire the auto-generated marketing checklist (event / monthly / quarterly items) -- unfinished ones are deleted,
--      finished ones are kept as history, and nothing new is generated. (Deleting fires none of the sync triggers.)
--   2. Every pending thank-you becomes a checklist item (source 'thanks'): unthanked donations / memberships / in-kind gifts,
--      and current sponsors whose first gift of the sponsor year has no thank-you. Items tick themselves off once the
--      thank-you is logged in the Portal, using the same rule the Portal uses for "thanked".
-- Runs daily with the weekly job and on every My Checklist load / Hub refresh.
begin;

-- 1. retire the marketing generator ------------------------------------------------------------
delete from media_checklist where source in ('event', 'monthly', 'quarterly') and not done;

create or replace function public.generate_marketing_tasks() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  return jsonb_build_object('created', 0, 'retired', true);   -- kept as a no-op so the Portal, Hub and site-event trigger keep working
end; $$;

do $$ begin
  if exists (select 1 from cron.job where jobname = 'generate-marketing-tasks') then perform cron.unschedule('generate-marketing-tasks'); end if;
end $$;

-- 2. thank-you items ----------------------------------------------------------------------------
-- "Thanked" for a sponsor = the 'Thank you note sent' benefit is ticked, or an acknowledgment is logged on/after the first gift of that sponsor year.
create or replace function public.sponsor_thanked(p_sponsor bigint, p_year text) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((select s.benefits_checklist ->> 'Thank you note sent' = 'true' from "Sponsors" s where s.id = p_sponsor), false)
      or exists (
        select 1 from "Sponsor Acknowledgments" a
        where a.sponsor_id = p_sponsor and a.date is not null
          and a.date >= coalesce((select min(k.date) from "Sponsor In-Kind" k
                                   where k.sponsor_id = p_sponsor and k.date is not null
                                     and coalesce(k.sponsor_year::text, left(k.date::text, 4)) = p_year),
                                 (p_year || '-01-01')::date));
$$;
revoke all on function public.sponsor_thanked(bigint, text) from public, anon, authenticated;

create or replace function public.generate_thankyou_items_internal() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  yr text := extract(year from (now() at time zone 'America/Los_Angeles'))::int::text;
  r record; n_ins int := 0; n_done int := 0; due date;
begin
  -- donations, memberships and in-kind gifts that have not been thanked yet
  for r in
    select d.id, d.date, d.amount, d.type, d.in_kind_description,
           coalesce(nullif(trim(o.formal_name), ''), 'A donor') as donor
      from donations d left join donors o on o.id = d.donor_id
     where d.date >= date '2026-01-01'
       and d.acknowledged is not true
       and coalesce(d.acknowledgment_status, '') not in ('printed', 'mailed', 'email_sent', 'done')
  loop
    due := r.date + 7;
    insert into media_checklist (text, due_date, generated_due, source, source_ref, template_key, details, catch_up)
    values ('Thank-you note: ' || r.donor || ' – ' ||
              case when r.type ilike 'in-kind%' then coalesce(nullif(left(r.in_kind_description, 40), ''), 'in-kind gift')
                   else '$' || to_char(coalesce(r.amount, 0), 'FM999,999,990.00') || ' ' || lower(coalesce(nullif(r.type, ''), 'gift')) end
              || ' (' || to_char(r.date, 'Mon FMDD') || ')',
            greatest(due, today), due, 'thanks', 'donation:' || r.id::text, 'donation',
            jsonb_build_object('donation_id', r.id, 'donor', r.donor, 'amount', r.amount, 'gift_type', r.type, 'gift_date', r.date),
            due < today)
    on conflict (source, source_ref, template_key) where source is not null do nothing;
    if found then n_ins := n_ins + 1; end if;
  end loop;

  -- current sponsors whose first gift of the sponsor year has no thank-you
  for r in
    select s.id, s."Business Name" as biz, y.ly,
           coalesce((select min(k.date) from "Sponsor In-Kind" k where k.sponsor_id = s.id and k.date is not null
                      and coalesce(k.sponsor_year::text, left(k.date::text, 4)) = y.ly), (y.ly || '-01-01')::date) as first_gift
      from "Sponsors" s
      join lateral (select max(coalesce(k.sponsor_year::text, left(k.date::text, 4))) as ly
                      from "Sponsor In-Kind" k where k.sponsor_id = s.id) y on y.ly is not null and y.ly >= yr
     where not public.sponsor_thanked(s.id, y.ly)
  loop
    due := r.first_gift + 7;
    insert into media_checklist (text, due_date, generated_due, source, source_ref, template_key, details, catch_up)
    values ('Thank-you note: ' || coalesce(nullif(trim(r.biz), ''), 'Sponsor') || ' – sponsorship (' || r.ly || ')',
            greatest(due, today), due, 'thanks', 'sponsor:' || r.id::text || ':' || r.ly, 'sponsor',
            jsonb_build_object('sponsor_id', r.id, 'business', r.biz, 'sponsor_year', r.ly), due < today)
    on conflict (source, source_ref, template_key) where source is not null do nothing;
    if found then n_ins := n_ins + 1; end if;
  end loop;

  -- tick off items whose thank-you has since been logged
  update media_checklist c set done = true, done_at = now()
   where c.source = 'thanks' and not c.done and c.archived_at is null and (
         (c.template_key = 'donation' and exists (
            select 1 from donations d where d.id::text = c.details ->> 'donation_id'
              and (d.acknowledged is true or coalesce(d.acknowledgment_status, '') in ('printed', 'mailed', 'email_sent', 'done'))))
      or (c.template_key = 'sponsor' and public.sponsor_thanked((c.details ->> 'sponsor_id')::bigint, c.details ->> 'sponsor_year')));
  get diagnostics n_done = row_count;

  return jsonb_build_object('created', n_ins, 'closed', n_done);
end; $$;
revoke all on function public.generate_thankyou_items_internal() from public, anon, authenticated;

-- 3. run it with the weekly generator (that one already runs daily and on every checklist load / Hub refresh)
create or replace function public.generate_weekly_checklist_items_internal() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  dow smallint := extract(isodow from (now() at time zone 'America/Los_Angeles'))::smallint;
  r record; n_ins int := 0; thanks jsonb;
begin
  for r in select * from media_checklist_repeats where active and dow = any(weekdays) loop
    insert into media_checklist (text, due_date, generated_due, source, source_ref, template_key)
    values (r.text, today, today, 'weekly', r.id::text, today::text)
    on conflict (source, source_ref, template_key) where source is not null do nothing;
    if found then n_ins := n_ins + 1; end if;
  end loop;
  update media_checklist c set archived_at = now()
    where c.source = 'weekly' and not c.done and c.archived_at is null
      and (c.template_key < today::text
           or not exists (select 1 from media_checklist_repeats x where x.id::text = c.source_ref and x.active and dow = any(x.weekdays)));
  thanks := public.generate_thankyou_items_internal();
  return jsonb_build_object('created', n_ins, 'thanks', thanks);
end; $$;

commit;
