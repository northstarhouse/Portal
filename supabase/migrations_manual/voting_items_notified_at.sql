-- Applied (migration voting_items_notified_at). Board, Dev and Venue Communication: Send Notification lists every open thread
-- that has not been announced yet; this remembers when each one was sent.
alter table public."Board Voting Items" add column if not exists notified_at timestamptz;
alter table public."Dev Voting Items" add column if not exists notified_at timestamptz;
alter table public."Venue Voting Items" add column if not exists notified_at timestamptz;
