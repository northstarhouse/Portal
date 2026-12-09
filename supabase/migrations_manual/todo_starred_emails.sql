-- Starred emails land on the Portal to-do list. Each item remembers which Gmail message it came from (so it is added only
-- once, even after it is ticked off) and a link back to that email. Safe to re-run.
alter table public."Marketing Todo" add column if not exists gmail_id text;
alter table public."Marketing Todo" add column if not exists gmail_link text;
create unique index if not exists marketing_todo_gmail_id_key on public."Marketing Todo" (gmail_id);
