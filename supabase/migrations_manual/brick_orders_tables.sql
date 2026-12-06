-- Brick Orders page: batches of bricks sent to the engraver, and bricks added by hand on the page.
create table if not exists public.brick_engraver_orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  note text,
  keys text[] not null default '{}'
);
alter table public.brick_engraver_orders enable row level security;
drop policy if exists brick_engraver_orders_all on public.brick_engraver_orders;
create policy brick_engraver_orders_all on public.brick_engraver_orders for all to anon, authenticated using (true) with check (true);

create table if not exists public.brick_manual (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  size text,
  lines text[] not null default '{}',
  amount numeric
);
alter table public.brick_manual enable row level security;
drop policy if exists brick_manual_all on public.brick_manual;
create policy brick_manual_all on public.brick_manual for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.brick_engraver_orders, public.brick_manual to anon, authenticated;
