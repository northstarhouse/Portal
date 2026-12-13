-- Women's History Month partner requests: each request's event scope, flyer/photo/logo files and timeline
-- (Form Received > Marketing Information Received > Flyer Created > Featured on Website). One row per request. Safe to re-run.
create table if not exists public.whm_event_scope (
  response_id text primary key,
  scope jsonb not null default '{}'::jsonb,
  steps jsonb not null default '{}'::jsonb,
  files jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.whm_event_scope enable row level security;
drop policy if exists "staff read whm scope" on public.whm_event_scope;
create policy "staff read whm scope" on public.whm_event_scope for select to anon, authenticated using (public.has_valid_app_session());
drop policy if exists "staff add whm scope" on public.whm_event_scope;
create policy "staff add whm scope" on public.whm_event_scope for insert to anon, authenticated with check (public.has_valid_app_session());
drop policy if exists "staff update whm scope" on public.whm_event_scope;
create policy "staff update whm scope" on public.whm_event_scope for update to anon, authenticated using (public.has_valid_app_session()) with check (public.has_valid_app_session());
grant select, insert, update on public.whm_event_scope to anon, authenticated;
grant all on public.whm_event_scope to service_role;
