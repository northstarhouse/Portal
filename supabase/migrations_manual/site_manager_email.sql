-- A site manager can be emailed (for example when a client adds extra rental hours). Filled from their volunteer record when exactly one
-- volunteer has that first name; anyone without a match is left blank and the venue team is told to let them know by hand.
alter table public.venue_site_managers add column if not exists email text;
update public.venue_site_managers m set email = v."Email"
from (
  select lower(trim("First Name")) as fn, min("Email") as "Email", count(*) as n
  from public."2026 Volunteers" where coalesce("Email", '') <> '' group by 1
) v
where m.email is null and v.fn = lower(m.name) and v.n = 1;
