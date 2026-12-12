-- Money that came in and was added to an operational area's budget for a year
-- (Admin > Operational Budgets > Edit details). Total budget = starting budget + these additions.
create table if not exists operational_area_budget_adds (
  id uuid primary key default gen_random_uuid(),
  area text not null,
  year integer not null,
  amount numeric not null,
  note text,
  added_on date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists operational_area_budget_adds_area_year on operational_area_budget_adds (area, year);

alter table operational_area_budget_adds enable row level security;

create policy "public read"   on operational_area_budget_adds for select using (true);
create policy "public insert" on operational_area_budget_adds for insert with check (true);
create policy "public update" on operational_area_budget_adds for update using (true);
create policy "public delete" on operational_area_budget_adds for delete using (true);
