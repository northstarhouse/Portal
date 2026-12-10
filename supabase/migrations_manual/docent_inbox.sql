-- Run once: supabase db query --linked -f Claude/north-star-portal/supabase/migrations_manual/docent_inbox.sql
-- Correspondence for the Docents mailbox (docents@thenorthstarhouse.org), shown in the Volunteer Hub.
-- Nothing reads or writes this table directly from a browser: the docent-inbox function (which checks the Hub sign-in) does.
create table if not exists public.docent_messages (
  id bigint generated always as identity primary key,
  gmail_id text unique,                 -- set for mail pulled from Gmail; null for replies sent from the Hub
  direction text not null check (direction in ('incoming', 'outgoing')),
  person_email text not null,           -- the other person in the conversation
  person_name text,
  subject text,
  body text not null,
  sent_by text,                         -- Hub volunteer who sent an outgoing message
  created_at timestamptz not null default now()
);
create index if not exists docent_messages_person_idx on public.docent_messages (person_email, created_at);
alter table public.docent_messages enable row level security;
notify pgrst, 'reload schema';
