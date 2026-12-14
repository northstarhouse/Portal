-- Attachments on each goal in a quarterly review. The files themselves live in Google Drive
-- (folder "Quarterly Report Attachments", uploaded by the upload-quarterly-attachment function);
-- this column keeps the links, keyed by goal: { "goal_1": [{ "name": "...", "url": "..." }], "extra_0": [...] }.
alter table public."Op Quarterly Updates"
  add column if not exists goal_attachments jsonb not null default '{}'::jsonb;
