-- Women's History Month 2027 partner event form (one form per event). Appears in the Portal's Forms list and is branded by the NSH forms app.
insert into public.nsh_forms (title, description, category, show_responses, fields)
select 'Women''s History Month at North Star House — Partner Event Form',
       'Partner event form · March 2027 · one form per event. Tell us about your event and what you will need, and we will be in touch.',
       'Event', true,
       $f$[
 {"id":"whm_org","type":"short_text","label":"Organization or group","required":true},
 {"id":"whm_contact","type":"short_text","label":"Contact name","required":true},
 {"id":"whm_email","type":"short_text","label":"Email","required":true},
 {"id":"whm_phone","type":"short_text","label":"Phone","required":false},
 {"id":"whm_title","type":"short_text","label":"Event title","required":true},
 {"id":"whm_what","type":"long_text","label":"What is it? A sentence or two: talk, reading, workshop, panel, meeting, dinner","required":true},
 {"id":"whm_who","type":"single_choice","label":"Who can come?","required":true,"options":["Open to the public","Members only"]},
 {"id":"whm_date1","type":"date","label":"First-choice date","required":true},
 {"id":"whm_date2","type":"date","label":"Second choice","required":false},
 {"id":"whm_setup","type":"short_text","label":"Setup starts (time)","required":false},
 {"id":"whm_start","type":"short_text","label":"Event starts (time)","required":true},
 {"id":"whm_out","type":"short_text","label":"Out by (time)","required":false},
 {"id":"whm_attend","type":"short_text","label":"Expected attendance","required":true},
 {"id":"whm_food","type":"single_choice","label":"Food or drink?","required":true,"options":["None","Light refreshments","Meal","Alcohol"]},
 {"id":"whm_clean","type":"single_choice","label":"Cleaning needed afterward?","required":false,"options":["Yes","No","Not sure"]},
 {"id":"whm_needs","type":"long_text","label":"Anything else you'll need? Chairs, tables, a screen, a microphone","required":false},
 {"id":"whm_charge","type":"single_choice","label":"Will you charge for tickets?","required":true,"options":["No, free with a donation at the door","Yes"]},
 {"id":"whm_price","type":"short_text","label":"If yes, ticket price ($)","required":false},
 {"id":"whm_where","type":"short_text","label":"Where will tickets be sold?","required":false}
]$f$::jsonb
where not exists (select 1 from public.nsh_forms where title like 'Women%History Month at North Star House%');
