alter table public.auction_items add column if not exists attachments jsonb not null default '[]'::jsonb;
