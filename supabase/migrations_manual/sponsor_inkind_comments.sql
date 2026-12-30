-- Applied (migration sponsor_inkind_comments). Sponsors > in-kind contributions: staff notes under each item, shown with the writer's profile picture.
create table if not exists public.sponsor_inkind_comments (
  id uuid primary key default gen_random_uuid(),
  inkind_id bigint not null references public."Sponsor In-Kind"(id) on delete cascade,
  author text not null,
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists sponsor_inkind_comments_item_idx on public.sponsor_inkind_comments (inkind_id, created_at);
alter table public.sponsor_inkind_comments enable row level security;
create policy token_can_read on public.sponsor_inkind_comments for select to anon, authenticated using (has_valid_app_session());
create policy token_can_insert on public.sponsor_inkind_comments for insert to anon, authenticated with check (has_valid_app_session());
create policy token_can_update on public.sponsor_inkind_comments for update to anon, authenticated using (has_valid_app_session()) with check (has_valid_app_session());
create policy token_can_delete on public.sponsor_inkind_comments for delete to anon, authenticated using (has_valid_app_session());
grant select, insert, update, delete on public.sponsor_inkind_comments to anon, authenticated;
