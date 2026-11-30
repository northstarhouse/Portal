-- Volunteer Intake Form: the online version of the paper form (personal info, emergency contact, medical, waiver).
-- Send it with the short link https://northstarhouse.github.io/NSH-forms/?e=volunteer-intake ; "Print blank form" in the Portal
-- prints the paper layout. Safe to re-run (only creates it when the slug is free).
insert into public.nsh_forms (title, description, slug, fields)
select 'Volunteer Intake Form',
       'Thank you for your generosity and willingness to volunteer at North Star Historic Conservancy! Please fill in your details below. Medical information is optional but recommended.',
       'volunteer-intake',
       $f$[
  {"id":"vi_name","type":"short_text","label":"Full Name","required":true,"section":"Personal Information"},
  {"id":"vi_phone","type":"short_text","label":"Phone Number","required":true,"section":"Personal Information"},
  {"id":"vi_email","type":"short_text","label":"Email","required":true,"section":"Personal Information"},
  {"id":"vi_address","type":"short_text","label":"Address","required":true,"section":"Personal Information"},
  {"id":"vi_dob","type":"date","label":"Date of Birth","required":true,"section":"Personal Information"},
  {"id":"vi_ec_name","type":"short_text","label":"Primary Contact Name","required":true,"section":"Emergency Contact Information"},
  {"id":"vi_ec_rel","type":"short_text","label":"Relationship","required":true,"section":"Emergency Contact Information"},
  {"id":"vi_ec_phone","type":"short_text","label":"Phone Number","required":true,"section":"Emergency Contact Information"},
  {"id":"vi_med","type":"long_text","label":"Do you have any medical conditions we should be aware of? (e.g., asthma, diabetes, epilepsy)","required":false,"section":"Medical Information (Optional but Recommended)"},
  {"id":"vi_allergy","type":"long_text","label":"Are you allergic to any medications or substances?","required":false,"section":"Medical Information (Optional but Recommended)"},
  {"id":"vi_access","type":"long_text","label":"Do you require any special accommodations?","required":false,"section":"Medical Information (Optional but Recommended)"},
  {"id":"vi_agree","type":"checkboxes","label":"Please check each box to confirm you have read and agree. Some volunteer activities may involve physical tasks, the use of tools or equipment, and outdoor conditions.","required":true,"section":"Waiver, Medical Authorization and Photo Release","options":[
    "Waiver and Release of Liability: I acknowledge that I am voluntarily participating in these activities and accept responsibility for any risks, injuries, or damages that may arise. I understand that North Star Historic Conservancy, its directors, employees, and affiliates cannot be held liable for any accidents, injuries, illnesses, losses, or damages that may occur while volunteering. I release and discharge North Star Historic Conservancy from any and all claims, liabilities, or demands related to my volunteer work.",
    "Medical Treatment Authorization: In the unlikely event of an emergency, I authorize North Star Historic Conservancy representatives to provide or seek necessary medical care on my behalf if I am unable to do so myself. I understand that I am responsible for any associated medical costs.",
    "Photo and Media Release: I grant North Star Historic Conservancy permission to use photos or videos that include my image for promotional, educational, and historical documentation purposes.",
    "Acknowledgment: I have read and understand this waiver and release of liability and agree to its terms. I sign this document willingly and acknowledge its legal significance."]},
  {"id":"vi_sign","type":"short_text","label":"Signature (type your full name)","required":true,"section":"Waiver, Medical Authorization and Photo Release"},
  {"id":"vi_sign_date","type":"date","label":"Date","required":true,"section":"Waiver, Medical Authorization and Photo Release"},
  {"id":"vi_print_name","type":"short_text","label":"Printed Name","required":true,"section":"Waiver, Medical Authorization and Photo Release"}
]$f$::jsonb
where not exists (select 1 from public.nsh_forms where lower(slug) = 'volunteer-intake');
