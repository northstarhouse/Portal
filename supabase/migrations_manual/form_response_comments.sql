-- Comments and questions from the leaders on each form submission (Admin > Website Forms). Each shows the first name of
-- whoever wrote it. A question can be marked answered. Safe to re-run.
create table if not exists public.form_response_comments (
  id           bigint generated always as identity primary key,
  response_id  text not null,
  form_id      text not null,
  author       text not null,
  kind         text not null default 'comment' check (kind in ('comment', 'question')),
  text         text not null,
  answered_at  timestamptz,
  answered_by  text,
  created_at   timestamptz not null default now()
);
create index if not exists form_response_comments_response_idx on public.form_response_comments (response_id);
create index if not exists form_response_comments_form_idx on public.form_response_comments (form_id);
alter table public.form_response_comments enable row level security;
drop policy if exists "staff read response comments" on public.form_response_comments;
create policy "staff read response comments" on public.form_response_comments for select to anon, authenticated using (public.has_valid_app_session());
drop policy if exists "staff add response comments" on public.form_response_comments;
create policy "staff add response comments" on public.form_response_comments for insert to anon, authenticated with check (public.has_valid_app_session());
drop policy if exists "staff update response comments" on public.form_response_comments;
create policy "staff update response comments" on public.form_response_comments for update to anon, authenticated using (public.has_valid_app_session()) with check (public.has_valid_app_session());
drop policy if exists "staff delete response comments" on public.form_response_comments;
create policy "staff delete response comments" on public.form_response_comments for delete to anon, authenticated using (public.has_valid_app_session());
grant select, insert, update, delete on public.form_response_comments to anon, authenticated;
grant all on public.form_response_comments to service_role;
