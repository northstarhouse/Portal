-- Auction items: donor mailing address, the official item received and its cost, and the donation it was posted as.
alter table public.auction_items add column if not exists donor_address text;
alter table public.auction_items add column if not exists received_item text;
alter table public.auction_items add column if not exists received_cost numeric;
alter table public.auction_items add column if not exists donation_id uuid;
