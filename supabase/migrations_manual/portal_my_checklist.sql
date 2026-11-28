-- Haley's My Checklist on the Portal Overview (applied 2026-11-28).
-- The Portal uses its own app session (x-app-token), so portal_my_checklist checks the session belongs to
-- media@thenorthstarhouse.org before reading or changing media_checklist. The marketing auto-task generator
-- itself lives in volunteerhub/supabase-marketing-autotasks.sql.
create or replace function public.portal_my_checklist(p_action text default 'list', p_id uuid default null, p_text text default null, p_due date default null)
returns jsonb language plpgsql security definer set search_path = public as $$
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
  return coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from media_checklist c where c.archived_at is null), '[]'::jsonb);
end; $$;

create or replace function public.generate_marketing_tasks_internal() returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform set_config('nsh.marketing_trusted', 'on', true);
  return public.generate_marketing_tasks();
end; $$;
revoke all on function public.generate_marketing_tasks_internal() from public, anon, authenticated;
revoke all on function public.portal_my_checklist(text, uuid, text, date) from public;
grant execute on function public.portal_my_checklist(text, uuid, text, date) to anon, authenticated;
-- generate_marketing_tasks() also accepts current_setting('nsh.marketing_trusted', true) = 'on' in its guard.
