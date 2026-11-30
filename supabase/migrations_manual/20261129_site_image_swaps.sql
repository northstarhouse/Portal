-- Website Photos (Portal > Admin): every photo swap, so it can be shown and undone.
-- Written only by the website worker with the service key; no public access.
create table if not exists public.site_image_swaps (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  page_path text not null,
  page_key text not null,
  parts text[] not null default '{}',
  old_url text,
  new_url text not null,
  old_alt text,
  new_alt text,
  places int not null default 1,
  swapped_by text,
  undone_at timestamptz,
  is_undo boolean not null default false
);
create index if not exists site_image_swaps_page_idx on public.site_image_swaps (page_path, created_at desc);
alter table public.site_image_swaps enable row level security;
