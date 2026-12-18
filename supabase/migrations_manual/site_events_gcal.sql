-- Remembers which Google Calendar entry belongs to each website event, so edits move it and unpublishing removes it.
alter table public.site_events add column if not exists gcal_event_id text;
