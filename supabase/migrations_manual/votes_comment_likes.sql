-- Applied (migration votes_comment_likes). Thumbs up on comments in Board, Dev and Venue Communication: names of the people who liked a comment.
alter table public."Board-Votes" add column if not exists likes text[] not null default '{}';
alter table public."Dev-Votes" add column if not exists likes text[] not null default '{}';
alter table public."Venue-Votes" add column if not exists likes text[] not null default '{}';
