-- General donations get their own plain thank-you letter (no "Designated to support" line).
-- Run AFTER uploading general.docx to the "acknowledgment-templates" Storage bucket
-- (or upload it from the admin Acknowledgment Templates page and skip the path update).
update acknowledgment_templates
   set template_name = 'General Donation Thank You Letter Template',
       letter_storage_path = 'general.docx'
 where acknowledgment_type = 'General Donation';
