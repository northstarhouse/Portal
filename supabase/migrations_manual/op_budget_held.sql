-- Expenses the Admin Financial Overview must not show yet. Op Budget rows are logged as soon as they are set up, so these two kinds are held back:
--   * a vendor's flat fee or share of ticket sales (notes 'auto-vendor:...'): until the event has passed
--   * the alcohol license costs (ABC license fee, sheriff signature): until their checklist step is checked off
-- The rows themselves are not changed or deleted; they stay in the Events Committee's own expense list. money_ledger (the All Money tab)
-- leaves held rows out, and the Financial Overview reads this view to leave them out of its totals. Safe to re-run.
create or replace view public.op_budget_held with (security_invoker = true) as
select b.id
from public."Op Budget" b
where
  (b.notes like 'auto-vendor:%'
   and coalesce(
         (select ec.date from public.events_committee ec where lower(btrim(ec.name)) = lower(btrim(b.event_name)) and ec.date is not null limit 1),
         (select c.event_date::date from public.event_overview_cards c where lower(btrim(c.event_name)) = lower(btrim(b.event_name)) and c.event_date is not null limit 1)
       ) >= (now() at time zone 'America/Los_Angeles')::date)
  or exists (
    select 1
    from public.events_committee ec,
         jsonb_array_elements(case when jsonb_typeof(ec.checklist) = 'array' then ec.checklist else '[]'::jsonb end) t
    where lower(btrim(ec.name)) = lower(btrim(b.event_name))
      and t ->> 'auto' = 'alcohol-license'
      and coalesce((t ->> 'done')::boolean, false) = false
      and ((b.description ~* 'sheriff' and t ->> 'text' ~* 'sheriff')
        or (b.description !~* 'sheriff' and b.description ~* 'abc|money order|alcohol license' and t ->> 'text' ~* 'money order'))
  );
grant select on public.op_budget_held to anon, authenticated;
