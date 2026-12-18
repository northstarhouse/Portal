-- Repeating items for the media checklist (Haley's "My Checklist" in the Portal + Volunteer Hub).
-- A repeat rule = some text + the weekdays it recurs (ISO: 1 Mon ... 7 Sun; default Tue + Thu).
-- Each matching day, one real checklist row is created (source 'weekly'), once per rule per day.
-- Anything from an earlier day that was never ticked is archived, so Tuesday's list never piles up on Thursday's.
-- Nothing here changes existing checklist rows or the marketing generator.

create table if not exists public.media_checklist_repeats (
  id          uuid primary key default gen_random_uuid(),
  text        text not null check (length(trim(text)) > 0),
  weekdays    smallint[] not null default '{2,4}' check (cardinality(weekdays) > 0 and weekdays <@ array[1,2,3,4,5,6,7]::smallint[]),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
alter table public.media_checklist_repeats enable row level security;
drop policy if exists "media checklist repeats owner" on public.media_checklist_repeats;
create policy "media checklist repeats owner" on public.media_checklist_repeats for all to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'media@thenorthstarhouse.org')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'media@thenorthstarhouse.org');

-- Creates today's items (idempotent) and archives unticked items from earlier days or from removed/paused rules.
create or replace function public.generate_weekly_checklist_items_internal()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  today date := (now() at time zone 'America/Los_Angeles')::date;
  dow smallint := extract(isodow from (now() at time zone 'America/Los_Angeles'))::smallint;
  r record; n_ins int := 0;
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
  return jsonb_build_object('created', n_ins);
end; $$;
revoke all on function public.generate_weekly_checklist_items_internal() from public, anon, authenticated;

-- For the Volunteer Hub and the daily job: same guard as generate_marketing_tasks().
create or replace function public.generate_weekly_checklist_items()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not (lower(coalesce(auth.jwt() ->> 'email', '')) = 'media@thenorthstarhouse.org'
          or coalesce(auth.jwt() ->> 'role', '') = 'service_role'
          or session_user in ('postgres', 'supabase_admin')) then
    raise exception 'not allowed';
  end if;
  return generate_weekly_checklist_items_internal();
end; $$;
revoke all on function public.generate_weekly_checklist_items() from public, anon;
grant execute on function public.generate_weekly_checklist_items() to authenticated, service_role;

-- Portal: manage the rules (same app-token check as portal_my_checklist).
create or replace function public.portal_my_repeats(p_action text default 'list', p_id uuid default null, p_text text default null, p_days int[] default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_token text; v_email text; v_days smallint[];
begin
  v_token := current_setting('request.headers', true)::json->>'x-app-token';
  select lower(email) into v_email from app_sessions where token = v_token and expires_at > now();
  if coalesce(v_email, '') <> 'media@thenorthstarhouse.org' then raise exception 'not allowed'; end if;

  if p_action = 'add' and nullif(trim(p_text), '') is not null then
    v_days := coalesce((select array_agg(distinct d::smallint order by d::smallint) from unnest(p_days) d where d between 1 and 7), '{2,4}'::smallint[]);
    insert into media_checklist_repeats (text, weekdays) values (trim(p_text), v_days);
    perform generate_weekly_checklist_items_internal();
  elsif p_action = 'remove' then
    delete from media_checklist_repeats where id = p_id;
    perform generate_weekly_checklist_items_internal();
  end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from media_checklist_repeats x), '[]'::jsonb);
end; $$;
grant execute on function public.portal_my_repeats(text, uuid, text, int[]) to anon, authenticated;

-- Portal list/refresh also create today's repeating items (idempotent), so they show up even before the daily job.
create or replace function public.portal_my_checklist(p_action text default 'list', p_id uuid default null, p_text text default null, p_due date default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_token text; v_email text; r media_checklist;
begin
  v_token := current_setting('request.headers', true)::json->>'x-app-token';
  select lower(email) into v_email from app_sessions where token = v_token and expires_at > now();
  if coalesce(v_email, '') <> 'media@thenorthstarhouse.org' then raise exception 'not allowed'; end if;

  if p_action = 'add' and nullif(trim(p_text), '') is not null then
    insert into media_checklist (text, due_date) values (trim(p_text), p_due);
  elsif p_action = 'toggle' then
    update media_checklist set done = not done, done_at = case when done then null else now() end where id = p_id;
  elsif p_action = 'remove' then
    select * into r from media_checklist where id = p_id;
    if r.source is not null then update media_checklist set archived_at = now() where id = p_id;
    else delete from media_checklist where id = p_id; end if;
  elsif p_action = 'refresh' then
    perform generate_marketing_tasks_internal();
  end if;
  perform generate_weekly_checklist_items_internal();

  return coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from media_checklist c where c.archived_at is null), '[]'::jsonb);
end; $$;

-- Daily, a few minutes after the marketing job (14:05 UTC) = early morning Pacific.
do $$ begin
  if not exists (select 1 from cron.job where jobname = 'media-checklist-weekly') then
    perform cron.schedule('media-checklist-weekly', '6 14 * * *', 'select public.generate_weekly_checklist_items()');
  end if;
end $$;
