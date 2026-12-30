-- Applied (migration auction_item_comments). Auction items: notes are updates written as comments by team members. Existing notes were copied in as each item's first comment.
create table if not exists public.auction_item_comments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.auction_items(id) on delete cascade,
  author text not null,
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists auction_item_comments_item_idx on public.auction_item_comments (item_id, created_at);
alter table public.auction_item_comments enable row level security;
create policy token_can_read on public.auction_item_comments for select to anon, authenticated using (has_valid_app_session());
create policy token_can_insert on public.auction_item_comments for insert to anon, authenticated with check (has_valid_app_session());
create policy token_can_update on public.auction_item_comments for update to anon, authenticated using (has_valid_app_session()) with check (has_valid_app_session());
create policy token_can_delete on public.auction_item_comments for delete to anon, authenticated using (has_valid_app_session());
grant select, insert, update, delete on public.auction_item_comments to anon, authenticated;
