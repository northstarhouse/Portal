-- Budgets by year for each operational area (Admin > Operational Budgets).
-- The original operational_area_budgets.budget column stays the current year's budget, so nothing else breaks.
create table if not exists operational_area_year_budgets (
  area text not null,
  year integer not null,
  budget numeric,
  primary key (area, year)
);

alter table operational_area_year_budgets enable row level security;

create policy "public read"   on operational_area_year_budgets for select using (true);
create policy "public insert" on operational_area_year_budgets for insert with check (true);
create policy "public update" on operational_area_year_budgets for update using (true);
create policy "public delete" on operational_area_year_budgets for delete using (true);

-- Start the current year from the budgets already on file.
insert into operational_area_year_budgets (area, year, budget)
select area, extract(year from now())::int, budget
from operational_area_budgets
where budget is not null
on conflict do nothing;
