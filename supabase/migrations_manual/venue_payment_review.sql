-- Applied 2026-11-28. PayPal payments from a venue client (matched by payer email to the client or one of their
-- contacts) that came in outside the Portal checkout, e.g. via the Donate link. Venue Rentals lists them under
-- "PayPal payments to confirm"; Record adds a manual payment (note carries the PayPal transaction id), "Not a venue
-- payment" sets it aside. Only payments from 2026-11-06 on are checked (earlier ones were recorded by hand/HoneyBook).
create table if not exists public.venue_payment_review_dismissed (transaction_id text primary key, dismissed_at timestamptz not null default now());
alter table public.venue_payment_review_dismissed enable row level security;
-- venue_payments_to_review() and venue_payment_review_dismiss(text): security definer, require has_valid_app_session().
-- See the live definitions with: select pg_get_functiondef('public.venue_payments_to_review'::regproc);
