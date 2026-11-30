-- Waitlist for sold-out events (website "Join the waitlist"). The website writes with its service key; staff read it in
-- Event Overviews (Guest List > Waitlist) with a signed-in Portal session. Safe to re-run.
create table if not exists public.event_waitlist (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  event_slug text not null,
  event_title text not null,
  event_date text,
  name text not null,
  email text not null,
  phone text,
  guests integer not null default 1,
  status text not null default 'waiting',   -- waiting | offered | joined | removed
  notified_at timestamptz
);
create unique index if not exists event_waitlist_one_per_person on public.event_waitlist (event_slug, lower(email)) where status = 'waiting';
alter table public.event_waitlist enable row level security;
drop policy if exists "staff read waitlist" on public.event_waitlist;
create policy "staff read waitlist" on public.event_waitlist for select to anon, authenticated using (public.has_valid_app_session());
drop policy if exists "staff update waitlist" on public.event_waitlist;
create policy "staff update waitlist" on public.event_waitlist for update to anon, authenticated using (public.has_valid_app_session()) with check (public.has_valid_app_session());
grant select, update on public.event_waitlist to anon, authenticated;
grant all on public.event_waitlist to service_role;
