-- Comments on Ideas & Initiatives. Each comment shows the first name of whoever wrote it. Safe to re-run.
create table if not exists public.idea_comments (
  id          bigint generated always as identity primary key,
  idea_id     bigint not null,
  author      text not null,
  text        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists idea_comments_idea_id_idx on public.idea_comments (idea_id);
alter table public.idea_comments enable row level security;
drop policy if exists "staff read idea comments" on public.idea_comments;
create policy "staff read idea comments" on public.idea_comments for select to anon, authenticated using (public.has_valid_app_session());
drop policy if exists "staff add idea comments" on public.idea_comments;
create policy "staff add idea comments" on public.idea_comments for insert to anon, authenticated with check (public.has_valid_app_session());
drop policy if exists "staff delete idea comments" on public.idea_comments;
create policy "staff delete idea comments" on public.idea_comments for delete to anon, authenticated using (public.has_valid_app_session());
grant select, insert, delete on public.idea_comments to anon, authenticated;
grant all on public.idea_comments to service_role;
