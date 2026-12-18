-- Women's History Month: post activity to the initiative's Updates tab automatically.
-- New partner request, status change on a request, and event pushed to Events Committee.
create or replace function public.whm_post_update(p_text text, p_date date default current_date)
returns void language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  select id into v_id from public."Ideas" where title = 'Women''s History Month' order by id limit 1;
  if v_id is null then return; end if;
  if exists (select 1 from public.idea_updates where idea_id = v_id and text = p_text) then return; end if;
  insert into public.idea_updates (idea_id, update_date, text) values (v_id, coalesce(p_date, current_date), p_text);
end $$;

create or replace function public.whm_req_label(a jsonb) returns text language sql immutable as $$
  select coalesce(nullif(a->>'whm_org',''), nullif(a->>'whm_contact',''), 'A partner')
    || case when coalesce(a->>'whm_date1','') ~ '^\d{4}-\d{2}-\d{2}' then ' (' || to_char((a->>'whm_date1')::date, 'Mon FMDD, YYYY') || ')' else '' end
$$;

create or replace function public.whm_on_request_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.form_id = '7bad29bb-eb90-495d-b4fd-9ebc0f3f34ff' then
    perform public.whm_post_update('New partner request: ' || public.whm_req_label(new.answers), coalesce(new.created_at::date, current_date));
  end if;
  return new;
end $$;

create or replace function public.whm_on_request_status() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.form_id = '7bad29bb-eb90-495d-b4fd-9ebc0f3f34ff' and new.status is distinct from old.status and new.status is not null then
    perform public.whm_post_update('Request from ' || public.whm_req_label(new.answers) || ' marked ' || new.status, current_date);
  end if;
  return new;
end $$;

create or replace function public.whm_on_event_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.purpose = 'Women''s History Month' then
    perform public.whm_post_update('Event added to Events Committee: ' || coalesce(new.name,'(unnamed)') || case when new.date is not null then ' on ' || to_char(new.date::date, 'Mon FMDD, YYYY') else '' end, current_date);
  end if;
  return new;
end $$;

drop trigger if exists whm_request_insert on public.nsh_form_responses;
create trigger whm_request_insert after insert on public.nsh_form_responses for each row execute function public.whm_on_request_insert();
drop trigger if exists whm_request_status on public.nsh_form_responses;
create trigger whm_request_status after update of status on public.nsh_form_responses for each row execute function public.whm_on_request_status();
drop trigger if exists whm_event_insert on public.events_committee;
create trigger whm_event_insert after insert on public.events_committee for each row execute function public.whm_on_event_insert();

-- Backfill what already exists
select public.whm_post_update('New partner request: ' || public.whm_req_label(answers), created_at::date)
  from public.nsh_form_responses where form_id = '7bad29bb-eb90-495d-b4fd-9ebc0f3f34ff' order by created_at;
select public.whm_post_update('Event added to Events Committee: ' || coalesce(name,'(unnamed)') || case when date is not null then ' on ' || to_char(date::date, 'Mon FMDD, YYYY') else '' end, created_at::date)
  from public.events_committee where purpose = 'Women''s History Month' order by created_at;
