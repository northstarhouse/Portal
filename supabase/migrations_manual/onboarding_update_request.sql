-- HR can send a submitted packet back with a note ("need a signature on ..."). The packet reopens for the person with
-- everything they already filled in left as it was; the note shows at the top of their packet. Safe to re-run.
alter table public.onboarding_packets add column if not exists update_note text;
alter table public.onboarding_packets add column if not exists update_requested_at timestamptz;
