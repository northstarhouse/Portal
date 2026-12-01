-- Volunteer Intake Form, second pass: explains what the form is for, gold section headings with more room, and the waiver as
-- four numbered agreements (each its own tick box) instead of one long checkbox list. Safe to re-run.
update public.nsh_forms set
  description = 'Thank you for your generosity and willingness to volunteer at North Star Historic Conservancy! This is the second form you fill out as a new volunteer. It gives us the fuller picture of you that we keep on file: your contact details, an emergency contact, and any medical information that would help us look after you while you volunteer. Medical information is optional but recommended.',
  fields = $f$[
  {"id":"vi_name","type":"short_text","label":"Full Name","required":true,"section":"Personal Information","sectionStyle":"gold"},
  {"id":"vi_phone","type":"short_text","label":"Phone Number","required":true,"section":"Personal Information"},
  {"id":"vi_email","type":"short_text","label":"Email","required":true,"section":"Personal Information"},
  {"id":"vi_address","type":"short_text","label":"Address","required":true,"section":"Personal Information"},
  {"id":"vi_dob","type":"date","label":"Date of Birth","required":true,"section":"Personal Information"},
  {"id":"vi_ec_name","type":"short_text","label":"Primary Contact Name","required":true,"section":"Emergency Contact Information","sectionStyle":"gold"},
  {"id":"vi_ec_rel","type":"short_text","label":"Relationship","required":true,"section":"Emergency Contact Information"},
  {"id":"vi_ec_phone","type":"short_text","label":"Phone Number","required":true,"section":"Emergency Contact Information"},
  {"id":"vi_med","type":"long_text","label":"Do you have any medical conditions we should be aware of? (e.g., asthma, diabetes, epilepsy)","required":false,"section":"Medical Information (Optional but Recommended)","sectionStyle":"gold"},
  {"id":"vi_allergy","type":"long_text","label":"Are you allergic to any medications or substances?","required":false,"section":"Medical Information (Optional but Recommended)"},
  {"id":"vi_access","type":"long_text","label":"Do you require any special accommodations?","required":false,"section":"Medical Information (Optional but Recommended)"},
  {"id":"vi_agree1","type":"checkboxes","label":"1. Waiver and Release of Liability","required":true,"section":"Waiver, Medical Authorization and Photo Release","sectionStyle":"gold","sectionText":"Some volunteer activities may involve physical tasks, the use of tools or equipment, and outdoor conditions. Please read each of the four statements below and tick the box to agree.","noNote":true,"options":["I have read and agree"],"text":"I acknowledge that I am voluntarily participating in these activities and accept responsibility for any risks, injuries, or damages that may arise. I understand that North Star Historic Conservancy, its directors, employees, and affiliates cannot be held liable for any accidents, injuries, illnesses, losses, or damages that may occur while volunteering. I release and discharge North Star Historic Conservancy from any and all claims, liabilities, or demands related to my volunteer work."},
  {"id":"vi_agree2","type":"checkboxes","label":"2. Medical Treatment Authorization","required":true,"section":"Waiver, Medical Authorization and Photo Release","noNote":true,"options":["I have read and agree"],"text":"In the unlikely event of an emergency, I authorize North Star Historic Conservancy representatives to provide or seek necessary medical care on my behalf if I am unable to do so myself. I understand that I am responsible for any associated medical costs."},
  {"id":"vi_agree3","type":"checkboxes","label":"3. Photo and Media Release","required":true,"section":"Waiver, Medical Authorization and Photo Release","noNote":true,"options":["I have read and agree"],"text":"I grant North Star Historic Conservancy permission to use photos or videos that include my image for promotional, educational, and historical documentation purposes."},
  {"id":"vi_agree4","type":"checkboxes","label":"4. Acknowledgment and Signature","required":true,"section":"Waiver, Medical Authorization and Photo Release","noNote":true,"options":["I have read and agree"],"text":"I have read and understand this waiver and release of liability and agree to its terms. I sign this document willingly and acknowledge its legal significance."},
  {"id":"vi_sign","type":"short_text","label":"Signature (type your full name)","required":true,"section":"Waiver, Medical Authorization and Photo Release"},
  {"id":"vi_sign_date","type":"date","label":"Date","required":true,"section":"Waiver, Medical Authorization and Photo Release"},
  {"id":"vi_print_name","type":"short_text","label":"Printed Name","required":true,"section":"Waiver, Medical Authorization and Photo Release"}
]$f$::jsonb
where lower(slug) = 'volunteer-intake'
  and not exists (select 1 from public.nsh_form_responses r where r.form_id = public.nsh_forms.id);
