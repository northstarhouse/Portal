-- Admin > Known Facts: things the team wants on record (facts, answers, reminders), dropped in as plain notes.
create table if not exists public.known_facts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text,
  body text not null,
  category text,
  link text
);
alter table public.known_facts enable row level security;
drop policy if exists known_facts_all on public.known_facts;
create policy known_facts_all on public.known_facts for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.known_facts to anon, authenticated;
