-- Run once: supabase db query --linked -f Claude/north-star-portal/supabase/migrations_manual/gift_inquiry_email_bec.sql
-- Every new gift inquiry (submitted on the website, or entered by hand in Admin > Gift Inquiries) is emailed to Bec Freeman,
-- who leads Interiors and runs gift review. The email carries every answer on the form and a link to the Portal record.
-- Her address is read from the volunteer list (2026 Volunteers) each time. Safe to re-run.
create or replace function public.trg_gift_inquiry_email()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_to text;
  v_link text := 'https://northstarhouse.github.io/Portal/#gift-inquiries';
  v_text text;
  v_html text;
  v_rows text := '';
  v_item record;
  esc text;
begin
  select lower(btrim("Email")) into v_to
    from public."2026 Volunteers"
   where lower(btrim("First Name")) = 'bec' and lower(btrim("Last Name")) = 'freeman'
     and nullif(btrim("Email"), '') is not null
   limit 1;
  if v_to is null then return new; end if;

  v_text := 'A gift has been offered to North Star House.' || E'\n\n'
    || 'Donor: ' || coalesce(new.donor_name, '') || E'\n'
    || 'Contact: ' || coalesce(new.contact_info, '') || E'\n'
    || 'Date of offer: ' || coalesce(new.date_of_offer::text, '') || E'\n\n'
    || 'Item(s) offered: ' || coalesce(new.items_offered, '') || E'\n\n'
    || coalesce('History / provenance: ' || new.provenance || E'\n\n', '')
    || coalesce('Preferred timeline: ' || new.preferred_timeline || E'\n\n', '')
    || coalesce('Special considerations: ' || new.special_considerations || E'\n\n', '')
    || coalesce('Acknowledge publicly: ' || new.public_ack || E'\n', '')
    || coalesce('If unused: ' || new.unused_pref || E'\n', '')
    || coalesce('Notes: ' || new.additional_notes || E'\n', '')
    || coalesce('Signature: ' || new.signature || E'\n', '')
    || E'\nOpen the record in the Portal: ' || v_link;

  for v_item in
    select * from (values
      (1, 'Donor', new.donor_name),
      (2, 'Contact', new.contact_info),
      (3, 'Date of offer', new.date_of_offer::text),
      (4, 'Item(s) offered', new.items_offered),
      (5, 'History / provenance', new.provenance),
      (6, 'Preferred timeline', new.preferred_timeline),
      (7, 'Special considerations', new.special_considerations),
      (8, 'Acknowledge publicly', new.public_ack),
      (9, 'If the item is later unused', new.unused_pref),
      (10, 'Additional notes', new.additional_notes),
      (11, 'Signature', new.signature)
    ) as t(n, k, v) order by n
  loop
    if nullif(btrim(coalesce(v_item.v, '')), '') is not null then
      esc := replace(replace(replace(v_item.v, '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
      v_rows := v_rows || '<tr><td style="padding:7px 12px 7px 0;color:#8a7e6b;vertical-align:top;width:150px">' || v_item.k
        || '</td><td style="padding:7px 0;white-space:pre-wrap">' || esc || '</td></tr>';
    end if;
  end loop;

  v_html := '<div style="font-family:Georgia,serif;background:#f6f1e7;padding:24px">'
    || '<div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e6dfd3;border-top:4px solid #886c44;border-radius:10px;padding:28px">'
    || '<div style="font-size:12px;letter-spacing:.12em;color:#886c44;font-weight:700">NORTH STAR HOUSE</div>'
    || '<h2 style="margin:8px 0 14px;font-size:22px;color:#2c2418">New gift inquiry</h2>'
    || '<p style="font-family:system-ui,sans-serif;color:#3a3226;line-height:1.5;margin:0 0 14px">A gift has been offered to North Star House. Here is what the donor filled in.</p>'
    || '<table style="font-family:system-ui,sans-serif;font-size:14px;color:#3a3226;border-collapse:collapse;width:100%">' || v_rows || '</table>'
    || '<p style="margin:22px 0 0"><a href="' || v_link || '" style="display:inline-block;background:#886c44;color:#fff;text-decoration:none;font-family:system-ui,sans-serif;font-weight:600;padding:11px 22px;border-radius:6px">Open in the Portal</a></p>'
    || '</div></div>';

  perform net.http_post(
    url := 'https://uvzwhhwzelaelfhfkvdb.supabase.co/functions/v1/send-email',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do', 'Authorization', 'Bearer sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do'),
    body := jsonb_build_object('to', jsonb_build_array(v_to), 'subject', 'New gift inquiry: ' || coalesce(new.donor_name, 'a donor') || ' (' || left(coalesce(new.items_offered, ''), 60) || ')', 'body', v_text, 'html', v_html),
    timeout_milliseconds := 20000
  );
  return new;
exception when others then
  return new; -- never block saving the inquiry because of an email problem
end;
$$;

drop trigger if exists gift_inquiry_email on public.gift_inquiries;
create trigger gift_inquiry_email after insert on public.gift_inquiries
  for each row execute function public.trg_gift_inquiry_email();
