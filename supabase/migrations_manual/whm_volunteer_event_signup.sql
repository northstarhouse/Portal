-- Women's History Month volunteer sign-up as an Event sign-up (Forms > Event sign-ups; also shows in the Volunteer Hub's sign-up list).
-- Volunteers pick an event, give their name, and say who they are (member, or sponsor with their organization).
insert into public.vol_events (title, event_type, slug, date, time, description, options, ask_affiliation)
select 'Women''s History Month 2027 — Volunteers', 'rsvp', 'womens-history-month-volunteers-2027', '2027-03-13', null,
       E'Volunteer to help at a Women''s History Month event at North Star House in March 2027. Choose the event you want to help with, and tell us who you are.',
       '["Julia Morgan talk — Karen McNeill, PhD (Sat, Mar 13)","Molly Fisk reading, Walking Wheel (Thu, Mar 18)","Any event where help is needed"]'::jsonb,
       true
where not exists (select 1 from public.vol_events where slug = 'womens-history-month-volunteers-2027');
