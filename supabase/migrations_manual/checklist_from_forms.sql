-- New Women's History Month forms and Volunteer Sign Up forms land on Haley's My Checklist (media_checklist, source 'form').
-- Ticking the response "handled" on the Forms page ticks the checklist item, and un-handling it re-opens the item.
-- A failure here never blocks a form submission. Safe to run more than once.

create or replace function public.checklist_add_form_response(r public.nsh_form_responses) returns void
language plpgsql security definer set search_path = public as $$
declare f record; nm text; el jsonb;
begin
  select id, title, fields into f from nsh_forms where id = r.form_id;
  if f.id is null then return; end if;
  if f.title !~* '(women.{0,2}s history|volunteer sign.?up)' then return; end if;
  for el in select * from jsonb_array_elements(coalesce(f.fields, '[]'::jsonb)) loop
    if nm is null and (el->>'label') ilike '%name%' and (el->>'label') not ilike '%event%' and (el->>'label') not ilike '%organization%' then
      nm := nullif(trim(coalesce(r.answers->>(el->>'id'), '')), '');
    end if;
  end loop;
  insert into media_checklist (text, due_date, source, source_ref, template_key, details, done, done_at)
  values ('New form: ' || f.title || coalesce(' (' || nm || ')', ''), (r.created_at at time zone 'America/Los_Angeles')::date, 'form', r.id::text, 'response',
          jsonb_build_object('form_id', f.id, 'form_title', f.title, 'response_id', r.id, 'name', nm),
          coalesce(r.status, '') = 'handled', case when coalesce(r.status, '') = 'handled' then now() else null end)
  on conflict do nothing;
end $$;

create or replace function public.trg_checklist_form_response() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    if tg_op = 'INSERT' then
      perform public.checklist_add_form_response(new);
    elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
      update media_checklist set done = (coalesce(new.status, '') = 'handled'),
             done_at = case when coalesce(new.status, '') = 'handled' then now() else null end
       where source = 'form' and source_ref = new.id::text;
    end if;
  exception when others then
    null;
  end;
  return new;
end $$;

drop trigger if exists trg_checklist_form_response on public.nsh_form_responses;
create trigger trg_checklist_form_response after insert or update of status on public.nsh_form_responses
  for each row execute function public.trg_checklist_form_response();

-- Bring in the ones still waiting from the last 30 days.
do $$
declare r public.nsh_form_responses;
begin
  for r in select * from nsh_form_responses where coalesce(status, '') <> 'handled' and created_at > now() - interval '30 days' loop
    perform public.checklist_add_form_response(r);
  end loop;
end $$;
