-- Applied: Cash Log money-out entries can carry several receipts (each marked full or partial with the amount it covers) and who purchased.
alter table public."Cash Log"
  add column if not exists receipts jsonb not null default '[]'::jsonb,   -- [{url, kind:'full'|'partial', amount?}]
  add column if not exists purchased_by text;                              -- Haley, Jen or Derek
update public."Cash Log" set receipts = jsonb_build_array(jsonb_build_object('url', receipt_url, 'kind', 'full'))
  where receipt_url is not null and receipts = '[]'::jsonb;
