-- Women's History Month volunteer sign-up: pick which event(s) and say who you are (and which organization you are connected with).
-- Edit the event list in Forms as events are confirmed.
insert into public.nsh_forms (title, description, category, show_responses, fields)
select 'Women''s History Month 2027 — Volunteer Sign Up',
       'Volunteer to help at a Women''s History Month event at North Star House, March 2027. Choose the event and tell us who you are.',
       'Volunteer', true,
       $f$[
 {"id":"wv_name","type":"short_text","label":"Your name","required":true},
 {"id":"wv_email","type":"short_text","label":"Email","required":true},
 {"id":"wv_phone","type":"short_text","label":"Phone","required":false},
 {"id":"wv_event","type":"single_choice","as_dropdown":true,"label":"Which event do you want to volunteer for?","required":true,"options":["Julia Morgan talk — Karen McNeill, PhD (Sat, Mar 13, 2027)","Molly Fisk reading, Walking Wheel (Thu, Mar 18, 2027)","Any event where help is needed"]},
 {"id":"wv_org","type":"short_text","label":"Who are you? Your organization or connection to this event (for example: NSH volunteer, presenter's group, guest, friend of the speaker)","required":true},
 {"id":"wv_notes","type":"long_text","label":"Anything we should know? Availability, how you'd like to help","required":false}
]$f$::jsonb
where not exists (select 1 from public.nsh_forms where title like 'Women%History Month 2027%Volunteer Sign Up');

-- The partner form no longer asks about cleaning.
update public.nsh_forms
set fields = (select coalesce(jsonb_agg(f), '[]'::jsonb) from jsonb_array_elements(fields) f where f->>'id' <> 'whm_clean')
where title like 'Women%History Month at North Star House%';
update nsh_forms set slug='womens-history-month-volunteer' where title like 'Women%History Month 2027%Volunteer Sign Up' and slug is null;
