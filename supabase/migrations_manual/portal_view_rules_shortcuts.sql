-- Personalized homepage shortcuts: the Portal pages chosen for each person (Admin > Personalized Views). Shown on their
-- Overview page as "{Name}'s Shortcuts", in the order chosen. Safe to re-run.
alter table public.portal_view_rules add column if not exists shortcuts text[] not null default '{}';
