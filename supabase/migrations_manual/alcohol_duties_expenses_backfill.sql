-- Alcohol license steps that were checked off (they happened) but never got their expense recorded: add the expense.
-- A checked-off step counts if it has a cost; sheriff signature -> "Sheriff signature for alcohol license", money order / ABC fee ->
-- "ABC alcohol license fee (money order)". Nothing is added if the event already has that expense. Safe to re-run.
insert into public."Op Budget" (event_name, area, type, status, date, description, amount)
select ec.name, 'Events', 'Purchase', 'Submitted', (now() at time zone 'America/Los_Angeles')::date,
       case when t ->> 'text' ~* 'sheriff' then 'Sheriff signature for alcohol license' else 'ABC alcohol license fee (money order)' end,
       case when coalesce((t ->> 'actual')::numeric, 0) > 0 then (t ->> 'actual')::numeric else (t ->> 'estimated')::numeric end
from public.events_committee ec,
     jsonb_array_elements(case when jsonb_typeof(ec.checklist) = 'array' then ec.checklist else '[]'::jsonb end) t
where t ->> 'auto' = 'alcohol-license'
  and coalesce((t ->> 'done')::boolean, false)
  and coalesce((t ->> 'estimated')::numeric, 0) + coalesce((t ->> 'actual')::numeric, 0) > 0
  and not exists (
    select 1 from public."Op Budget" b
    where lower(btrim(b.event_name)) = lower(btrim(ec.name))
      and ((t ->> 'text' ~* 'sheriff' and b.description ~* 'sheriff')
        or (t ->> 'text' !~* 'sheriff' and b.description !~* 'sheriff' and b.description ~* 'abc|money order|alcohol license')));
