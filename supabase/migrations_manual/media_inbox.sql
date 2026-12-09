-- Starred emails from the staff Gmail, kept in the Portal so they can be read and answered there (like the venue inbox,
-- but with no templates). Incoming rows come from the sync-starred-emails function; replies sent from the Portal are
-- saved as outgoing rows. Safe to re-run.
create table if not exists public.media_messages (
  id uuid primary key default gen_random_uuid(),
  gmail_id text unique,
  thread_id text,
  direction text not null default 'incoming',
  subject text,
  from_name text,
  from_email text,
  to_email text,
  body text,
  received_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by text,
  created_at timestamptz not null default now()
);
alter table public.media_messages enable row level security;
drop policy if exists "media_messages staff all" on public.media_messages;
create policy "media_messages staff all" on public.media_messages for all to anon, authenticated using (true) with check (true);
create index if not exists media_messages_received_idx on public.media_messages (received_at desc);
