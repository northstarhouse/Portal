-- Keep what PayPal sent about what a payment is for (item description/options, custom field, note) so donor messages can be shown.
alter table public.paypal_transactions add column if not exists extra jsonb;
