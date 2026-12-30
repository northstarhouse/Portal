-- Applied (migration venue_rehearsals_time_label): rehearsal hours text shown on the client's venue page and Portal client card.
alter table public.venue_rehearsals add column if not exists time_label text;
