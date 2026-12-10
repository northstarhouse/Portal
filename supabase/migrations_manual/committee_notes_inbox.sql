-- Run once: supabase db query --linked -f supabase/migrations_manual/committee_notes_inbox.sql
-- The Events Committee note-taking area: quick notes taken at a meeting without picking an event first.
-- Each note can carry an optional event and area; assigning it moves it into that event's checklist, timeline,
-- vendors list or follow-ups and removes it from here. Safe to re-run.
create table if not exists events_committee_notes (
  id          uuid default gen_random_uuid() primary key,
  text        text not null,
  event_name  text,
  area        text,
  created_by  text,
  created_at  timestamptz default now()
);

alter table events_committee_notes enable row level security;
drop policy if exists "public read" on events_committee_notes;
drop policy if exists "public insert" on events_committee_notes;
drop policy if exists "public update" on events_committee_notes;
drop policy if exists "public delete" on events_committee_notes;
create policy "public read"   on events_committee_notes for select using (true);
create policy "public insert" on events_committee_notes for insert with check (true);
create policy "public update" on events_committee_notes for update using (true);
create policy "public delete" on events_committee_notes for delete using (true);
