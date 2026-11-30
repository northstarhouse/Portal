-- Max guests for an event, set on its Event Overview. Shows as the "13/50 tickets" tag; it does not limit ticket sales.
alter table public.event_overview_cards add column if not exists max_guests integer;
