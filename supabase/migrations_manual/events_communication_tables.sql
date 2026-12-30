-- Applied (migration events_communication_tables). Events Communication: an exact copy of Dev / Venue Communication for the Events Team.
create table if not exists public."Events Voting Items" (like public."Dev Voting Items" including all);
create table if not exists public."Events-Votes" (like public."Dev-Votes" including all);
alter table public."Events Voting Items" enable row level security;
alter table public."Events-Votes" enable row level security;
do $$
declare t text;
begin
  foreach t in array array['Events Voting Items','Events-Votes'] loop
    execute format('create policy token_can_read on public.%I for select to anon, authenticated using (has_valid_app_session())', t);
    execute format('create policy token_can_insert on public.%I for insert to anon, authenticated with check (has_valid_app_session())', t);
    execute format('create policy token_can_update on public.%I for update to anon, authenticated using (has_valid_app_session()) with check (has_valid_app_session())', t);
    execute format('create policy token_can_delete on public.%I for delete to anon, authenticated using (has_valid_app_session())', t);
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
  end loop;
end $$;
-- One-time copy (already run): the 2 open Hub items (events_vote_items) became Events Voting Items; their 185 per-part votes became "On "<part>": Yes. note" comments in Events-Votes.
