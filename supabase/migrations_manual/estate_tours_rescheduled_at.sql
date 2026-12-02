-- Marks a tour that was moved to a new date or time, so the Inquiries list can say "Rescheduled".
-- Run this BEFORE deploying the updated reschedule-estate-tour function.
alter table public.estate_tours add column if not exists rescheduled_at timestamptz;
