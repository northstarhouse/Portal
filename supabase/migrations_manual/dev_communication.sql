-- Dev Communication: a copy of Board Communication & Voting for the dev team (volunteers tagged Fundraising).
create table if not exists "Dev Voting Items" (
  "topicId" text, title text, description text, "dueDate" text, closed text, "submittedBy" text, "totalMembers" text,
  "fileUrl" text, "fileName" text, "overallConsensus" text, stipulations text, "nextSteps" text,
  row_id bigint generated always as identity primary key,
  attachment_url text, status text default 'Open', due_date date, meeting_date date, submitted_by text,
  allow_notes_vote boolean not null default false, item_type text, requested_by text, response_timing text,
  decision text, decision_detail text, created_at timestamptz default now()
);
create table if not exists "Dev-Votes" (
  "topicId" text, voter text, choice text, note text, "timestamp" timestamptz default now(),
  id bigint generated always as identity primary key, changed_in_meeting boolean default false, reply_to bigint
);
do $$ declare t text; begin
  foreach t in array array['Dev Voting Items','Dev-Votes'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy token_can_read on %I for select to anon, authenticated using (has_valid_app_session())', t);
    execute format('create policy token_can_insert on %I for insert to anon, authenticated with check (has_valid_app_session())', t);
    execute format('create policy token_can_update on %I for update to anon, authenticated using (has_valid_app_session()) with check (has_valid_app_session())', t);
    execute format('create policy token_can_delete on %I for delete to anon, authenticated using (has_valid_app_session())', t);
    execute format('grant select, insert, update, delete on %I to anon, authenticated', t);
  end loop;
end $$;
