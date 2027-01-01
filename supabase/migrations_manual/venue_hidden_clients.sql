-- Venue Rentals: clients Haley has hidden from the client lists (only Haley sees the "Hidden (Haley only)" view and can unhide).
-- Applied as migration venue_hidden_clients.
create table if not exists public.venue_hidden_clients (
  response_id uuid primary key,
  hidden_by text,
  hidden_at timestamptz not null default now()
);
alter table public.venue_hidden_clients enable row level security;
drop policy if exists "portal session all venue_hidden_clients" on public.venue_hidden_clients;
create policy "portal session all venue_hidden_clients" on public.venue_hidden_clients
  for all to anon using (has_valid_app_session()) with check (has_valid_app_session());
grant select, insert, update, delete on public.venue_hidden_clients to anon, authenticated;
-- The two older BYLT listings (Oct 1 and Dec 9, 2026).
insert into public.venue_hidden_clients (response_id, hidden_by) values
  ('30d5d62f-85c2-4f18-8ed5-aa379b0f7ab2', 'Haley Wright'),
  ('5e95587e-eab0-4ef4-83e8-604c9d5cf2c2', 'Haley Wright')
on conflict do nothing;
