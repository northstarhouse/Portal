-- Women's History Month events (pushed from the WHM form, or typed as that event type) do not get the automatic "Send in to the Grass Valley Chamber Newsletter" task
-- (not every one of them will go to the Chamber), and the task is taken off the ones that already have it. Safe to re-run.
create or replace function public.trg_chamber_newsletter_task() returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  v_due date;
  v_item jsonb;
  v_list jsonb;
  v_has boolean;
begin
  if new.date is null or new.status in ('cancelled', 'completed') then return new; end if;
  if coalesce(new.purpose, '') ilike '%women%history%' or coalesce(new.website->'details', '{}'::jsonb) ? 'whmSource' then return new; end if;
  v_due := chamber_submit_date(new.date);
  v_list := coalesce(new.checklist, '[]'::jsonb);
  select exists (select 1 from jsonb_array_elements(v_list) e where e->>'id' = 'chamber-news') into v_has;

  if v_has then
    -- date changed: move the due date, unless the task is already done
    if tg_op = 'UPDATE' and old.date is distinct from new.date then
      select coalesce(jsonb_agg(case when e->>'id' = 'chamber-news' and coalesce((e->>'done')::boolean, false) = false
                                     then jsonb_set(e, '{due}', to_jsonb(v_due::text)) else e end), '[]'::jsonb)
        into v_list from jsonb_array_elements(v_list) e;
      new.checklist := v_list;
    end if;
  elsif v_due >= current_date and (tg_op = 'INSERT' or old.date is null or old.date is distinct from new.date) then
    v_item := jsonb_build_object(
      'id', 'chamber-news',
      'text', 'Send in to the Grass Valley Chamber Newsletter',
      'category', 'Marketing', 'done', false, 'due', v_due::text,
      'assignee', 'Haley Wright', 'assigneeId', 22, 'assignedIds', jsonb_build_array(22), 'people', '[]'::jsonb,
      'estimated', 0, 'actual', 0, 'priority', '',
      'notes', 'Added automatically. The newsletter runs about two weeks before the event, so it goes in on the Monday two Mondays before. Use Draft email on the Grass Valley Chamber Newsletter channel in Marketing.');
    new.checklist := v_list || jsonb_build_array(v_item);
  end if;
  return new;
end;
$function$;

update public.events_committee e set checklist = coalesce((
  select jsonb_agg(t order by ord) from jsonb_array_elements(e.checklist) with ordinality x(t, ord) where t->>'id' <> 'chamber-news'), '[]'::jsonb)
where (coalesce(e.purpose, '') ilike '%women%history%' or coalesce(e.website->'details', '{}'::jsonb) ? 'whmSource') and e.checklist @> '[{"id":"chamber-news"}]'::jsonb;
