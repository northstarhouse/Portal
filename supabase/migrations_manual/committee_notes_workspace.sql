-- Run once: supabase db query --linked -f supabase/migrations_manual/committee_notes_workspace.sql
-- Meeting Notes become a workspace: each note keeps its type, owners (volunteer ids), due date, priority, status,
-- volunteers needed and estimated cost until it is sent to an event. Safe to re-run.
alter table public.events_committee_notes add column if not exists meta jsonb not null default '{}'::jsonb;
