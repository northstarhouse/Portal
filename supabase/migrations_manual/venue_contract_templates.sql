-- Venue Rentals > Policies & Resources > Contracts: the current contract wording, and suggested edits to it.
-- venue_contract_templates holds the live terms ('wedding', and 'event' for every other rental). New agreement drafts read from it.
-- Agreements that already exist keep their own saved text (venue_agreement_versions), so accepting a suggestion never touches them.
-- Haley, Derek and Jen suggest and thumbs-up. Only Haley accepts or declines. Every write goes through the functions below, which
-- take the person from the signed-in Portal session, so a name can never be sent in by the browser.
create table if not exists public.venue_contract_templates (
  key text primary key check (key in ('wedding','event')),
  body text not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
create table if not exists public.venue_contract_suggestions (
  id uuid primary key default gen_random_uuid(),
  template_key text not null references public.venue_contract_templates(key),
  line_no int not null,              -- 0-based line of the template body; kept in step when an accepted edit adds lines above it
  old_text text not null,
  new_text text not null,            -- '' removes the line; line breaks add paragraphs
  note text,
  author text not null,
  thumbs text[] not null default '{}',
  status text not null default 'open' check (status in ('open','accepted','declined','withdrawn')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text
);
create index if not exists venue_contract_suggestions_open on public.venue_contract_suggestions (template_key, status);
alter table public.venue_contract_templates enable row level security;
alter table public.venue_contract_suggestions enable row level security;
revoke all on public.venue_contract_templates, public.venue_contract_suggestions from anon, authenticated;

create or replace function public.venue_contract_load() returns jsonb language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
begin
  if not public.has_valid_app_session() then raise exception 'Please sign in again.'; end if;
  return jsonb_build_object(
    'me', public.app_session_name(),
    'templates', (select jsonb_object_agg(key, jsonb_build_object('body', body, 'updated_at', updated_at, 'updated_by', updated_by)) from public.venue_contract_templates),
    'suggestions', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at) from public.venue_contract_suggestions s where s.status <> 'withdrawn'), '[]'::jsonb));
end $$;

create or replace function public.venue_contract_editor() returns text language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
declare n text := public.app_session_name();
begin
  if n is null or lower(n) not in ('haley wright','derek cheeseman','jen mcguire') then raise exception 'Only Haley, Derek and Jen can suggest contract edits.'; end if;
  return n;
end $$;

create or replace function public.venue_contract_suggest(p_key text, p_line int, p_old text, p_new text, p_note text default null) returns uuid language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare n text := public.venue_contract_editor(); b text; v text := btrim(coalesce(p_new,''), E' \n\r\t'); r uuid;
begin
  select body into b from public.venue_contract_templates where key = p_key;
  if b is null or (string_to_array(b, E'\n'))[p_line + 1] is distinct from p_old or btrim(coalesce(p_old,'')) = '' then
    raise exception 'This part of the contract changed while you were writing. Reload to see the current wording.'; end if;
  v := replace(v, E'\r', '');
  if v = p_old then raise exception 'Nothing was changed.'; end if;
  if length(v) > 8000 then raise exception 'That suggestion is too long.'; end if;
  if substring(p_old from '^\d+\. ') is not null and substring(v from '^\d+\. ') is distinct from substring(p_old from '^\d+\. ') then
    raise exception 'Keep the section number at the start. Clients initial each numbered section.'; end if;
  insert into public.venue_contract_suggestions(template_key, line_no, old_text, new_text, note, author)
  values (p_key, p_line, p_old, v, nullif(btrim(coalesce(p_note,'')),''), n) returning id into r;
  return r;
end $$;

create or replace function public.venue_contract_thumb(p_id uuid) returns void language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare n text := public.venue_contract_editor();
begin
  update public.venue_contract_suggestions set thumbs = case when n = any(thumbs) then array_remove(thumbs, n) else thumbs || n end where id = p_id and status = 'open';
  if not found then raise exception 'This suggestion is no longer open.'; end if;
end $$;

create or replace function public.venue_contract_withdraw(p_id uuid) returns void language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare n text := public.venue_contract_editor();
begin
  update public.venue_contract_suggestions set status = 'withdrawn', decided_at = now(), decided_by = n where id = p_id and status = 'open' and author = n;
  if not found then raise exception 'Only the person who wrote an open suggestion can take it back.'; end if;
end $$;

create or replace function public.venue_contract_decide(p_id uuid, p_accept boolean) returns void language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare n text := public.app_session_name(); s public.venue_contract_suggestions; b text; a text[]; ins text[]; extra int;
begin
  if n is null or lower(n) <> 'haley wright' then raise exception 'Only Haley can accept or decline contract edits.'; end if;
  select * into s from public.venue_contract_suggestions where id = p_id and status = 'open';
  if s.id is null then raise exception 'This suggestion is no longer open.'; end if;
  select body into b from public.venue_contract_templates where key = s.template_key for update;
  select * into s from public.venue_contract_suggestions where id = p_id and status = 'open' for update;
  if s.id is null then raise exception 'This suggestion is no longer open.'; end if;
  if p_accept then
    a := string_to_array(b, E'\n');
    if a[s.line_no + 1] is distinct from s.old_text then
      raise exception 'The contract wording here changed after this was suggested. Decline it and suggest it again on the current wording.'; end if;
    ins := case when s.new_text = '' then array[''] else string_to_array(s.new_text, E'\n') end;
    extra := cardinality(ins) - 1;
    a := a[1:s.line_no] || ins || a[s.line_no + 2:];
    update public.venue_contract_templates set body = array_to_string(a, E'\n'), updated_at = now(), updated_by = n where key = s.template_key;
    if extra > 0 then
      update public.venue_contract_suggestions set line_no = line_no + extra where template_key = s.template_key and status = 'open' and line_no > s.line_no;
    end if;
  end if;
  update public.venue_contract_suggestions set status = case when p_accept then 'accepted' else 'declined' end, decided_at = now(), decided_by = n where id = p_id;
end $$;

revoke all on function public.venue_contract_load(), public.venue_contract_editor(), public.venue_contract_suggest(text,int,text,text,text), public.venue_contract_thumb(uuid), public.venue_contract_withdraw(uuid), public.venue_contract_decide(uuid,boolean) from public, anon, authenticated;
grant execute on function public.venue_contract_load(), public.venue_contract_suggest(text,int,text,text,text), public.venue_contract_thumb(uuid), public.venue_contract_withdraw(uuid), public.venue_contract_decide(uuid,boolean) to anon;

-- Starting text: the terms new agreements were using when this was built (src/venue-agreement-template.js, Dec 2026).
insert into public.venue_contract_templates(key, body, updated_by) values
('event', $nsh$1. Change in Type, Location and Attendance of Event. The activities and facilities granted to the client, herein Client, as well as Venue Rental fees, are those listed in these Terms and Conditions. If the nature or design of the event changes, such as the number of guests, event layout, time of event, etc., NSHC staff must be notified at least fourteen (14) days in advance. Fees may be increased based on the changes. NSHC has the authority to limit the attendance of an event to the number listed in the contract. If attendance at an event exceeds the approved number, the client may be asked to pay additional fees.

2. Cancellation Policy. Venue Rental fees are due no later than 90 days before the event date. If an event is booked within 90 days of the event date, Venue Rental fees are due in full upon booking.

If an event is canceled by the client within 90 days of the event, all fees paid are non-refundable except for the security deposit which is refundable according to section 6 below.

If an event is canceled by the client more than 90 days prior to the event, all fees paid are non-refundable up to the next payment due date, except for the booking down payment which is non-refundable on the date received, and the security deposit which is refundable according to section 6 in this document.

NSHC retains the right to cancel an event if it believes the event will damage or have a negative impact upon the facility based upon the information, or lack of information, provided by the client. If NSHC cancels an event more than 90 days prior to the event, only the Booking Down Payment will be retained. If the event is canceled by NSHC 90 days or less of the event date, then all of the paid fees will be retained.

3. Payment of Venue Rental Fees, Security Deposit and Other Costs. All events are subject to the payment of Venue Rental fees and a security deposit. All Venue Rental fees are based on the size, duration and date of the event.

Payment of Venue Rental fees are subject to the following schedule:

Timing of Payments for events booked five (5) months or more before event date:
- Booking Down Payment (non-refundable $800.00) Reserves the date. This is subtracted from your Venue Rental Fee total.
- 1st Installment: 50% of the remainder of the Venue Rental fee is due five (5) months prior to the Event.
- 2nd Installment: The Venue Rental fee is due in full three months prior to Event.
- Security Deposit (refundable $800.00) The security deposit is due one month prior to the Event.
Timing of Payments for events booked less than five (5) months before event date:
- Booking Down Payment (non-refundable $800.00) Reserves the date. This is subtracted from your Venue Rental Fee total.
- 1st Installment: 50% of the remainder of the Venue Rental fee is due on booking.
- 2nd Installment: The Venue Rental fee is due in full three months prior to Event.
- Security Deposit (refundable $800.00) The security deposit is due one month prior to the Event.

4. Finalizing the Details of Your Event. Within 30 days of your event, NSHC staff will meet with you to discuss the details of the event, specifically including the following:
- Setup of event and use of NSHC Facilities (including any Venue Rental equipment/supplies/deliveries)
- Outstanding items in contract (payments due, insurance, security deposit, etc.)
- Final Event Information: Vendors, Guest Count, Event Layout, and Timeline
- Event Closing / Cleanup Checklist which outlines Client Responsibilities in ending an event
- Review of these Terms and Conditions
- Other questions and concerns

5. Clean-up and Garbage Removal. For all events, NSHC has arranged, as part of the Venue Rental package, for a service to clean after the event. However, the client is responsible for completing certain tasks to ensure North Star House and grounds are in good order upon departure and ready for the cleaning service directly following the event. It is the Client’s responsibility to communicate these responsibilities to staff, crew, vendors, etc. It is the Client's responsibility to ensure the following tasks are completed:
- Remove all decorations, all Venue Rental equipment, catering equipment, signs and personal items
- Return all furniture and NSHC equipment (chairs, tables, umbrellas, etc.) to original location
- Leave all areas rented for the event in an orderly and neat condition. This includes cleaning up any major spills, removing all food, beverages, or other items from the refrigerators, cleaning up broken glass, piles of trash or litter, and disposing of trash and recycling as instructed
- Remove all trash, recyclables and refuse from all interior and exterior areas utilized, including restrooms. Please empty waste baskets, and trash cans. Recycle only cans and bottles, and put these loose in the Waste Management (WM) recycle bins outside the kitchen. Do not put trash, cardboard, cartons, paper, plastic bags in the WM recycle bins. Put all trash in the trash dumpster located in the parking area adjacent to the upper East lawn. If there is no dumpster, put trash in the WM rolling bins labeled for trash.
At the conclusion of the event, the condition of all areas used by the client will be inspected by NSHC. If it is determined that the cleaning was not done or was inadequate, or if there was damage, NSHC shall assess a charge to the Client’s Security Deposit (per provision of Terms and Conditions). Please communicate this to your vendors, staff, those helping with your event.

6. Security Deposit. For all events, a Security Deposit is required to be paid at least thirty (30) days prior to the event. See section 3 above.

The Security Deposit will be applied to the following:
- Cost of any cleaning, trash sorting, or garbage pick-up done by NSHC, including return of NSHC or outside Venue Rental equipment to its original location.
- Cost for all damages, replacements, re-assembly or removal and storage of client's belongings left at NSHC.
- Hours of additional use by the client beyond the timeline set in the Service Selection. If the client has not vacated the property by the end-time allotted, a $75.00 charge per 30-minute period or fraction thereof will be assessed.
All costs deducted from the Security Deposit will be itemized by NSHC after the closure of the event. If the total deduction exceeds the Security Deposit amount, the client will be billed the additional amount. Please allow 14 days for return of the Security Deposit.

7. Music – Duration, Amplification and Location. NSHC is required to monitor all events to ensure their noise levels do not exceed County Noise Standards. If your event includes music or any amplified sounds, the following provisions apply:
- All amplified music or sound projection must end by 10:00 p.m.
- All amplified music, whether live or DJ, must be located in the House or Courtyard. Speakers in the Courtyard must be inward facing.
- Non-amplified/acoustic/low-level amplified music is acceptable for serving as background or processional for the event.
- NSHC is required to measure and record noise levels which are not to exceed 85 dBA. If found over the limit, Client is required to immediately adjust, lower or cease all amplified sound.
Special Provision for outdoor concerts on West Lawn.
- All amplified music or sound projection must end by 10:00 p.m., no exceptions.
- All amplified music or sound projection must be oriented to the east/northeast.
- All amplified music or sound projection is not to exceed 95 dBA Lmax as measured from the sound booth.
- NSHC is required to measure and record sound level hourly. If found over the limit, Client is required to immediately adjust, lower or cease all amplified sound.

8. Equipment / Furniture Available for Events. NSHC has a number of items included in the Venue Rental fee for your event. The interior has a dining room table that comfortably seats 10 guests. There are also miscellaneous tables and chairs inside the house. The terrace has a few round tables, approximately 25 metal chairs, and a variety of umbrellas and stands available for outside use. Please use indoor furniture inside only, and use outdoor furniture outside only. If furniture or equipment is moved, Client must return it to its original location before vacating the property.

NSHC can provide up to 200 chairs and 25 tables on request. The tables provided are 60” round and accommodate 8-10 chairs. The chairs are white folding chairs. There are also 45 black padded chairs (interior use only) and four 8’ rectangular tables. Client or their staff is responsible for the set-up and break-down of tables and chairs. These chairs and tables are included as a courtesy; Client is not required to use what NSHC offers. If Client wishes to secure their own chairs and/or tables for their event, they may do so at their own expense.

9. Insurance. For the event, NSHC requires Client to have Liability Insurance in the minimum amount of $1,000,000, and requires evidence of this insurance at least 30 days prior to the event. This evidence of coverage shall be in the form of a “Certificate of Insurance” showing limits of insurance, indicating coverage for use of North Star House and/or grounds on date(s) of your event and shall include the “North Star Historic Conservancy” as “Additional Insured.” All clients are responsible for securing their own insurance.

10. Facility Decorations and Set-Up. Client may only set up or decorate indoors or outdoors during the time allotted by the Service Selection. Do not drive on the lawns for any reason. All supplies and decorations must arrive with Client and be removed when Client leaves. Outside Rental drop off and pickup must be coordinated through NSHC. Nothing may be attached to the building inside or outside without approval. No nails, pushpins, staples or other similar objects are allowed. Please communicate with NSHC staff in advance of your event regarding plans for decoration and request a list of approved fasteners for decorations. Please refrain from the use of glitter, confetti, and other types of decorations that create micro-trash. It is Client’s responsibility to remove all decorations from the entire site before the closure of the event. This includes confetti-type materials. NSHC reserves the right to keep all prior NSHC decorations in place.

11. Day-of- Event Coordinator. For weddings, a professional day-of-event Coordinator is required.

12. Caterers and Food Service. For weddings and large events that include food service, Clients are required to have a professional caterer and catering staff for the entire function. This includes the time during set-up, clean-up, and breakdown of the event. NSHC has a catering-kitchen (not a commercial kitchen) which includes a refrigerator, microwave, warming oven, sink and counter surfaces for organizing supplies which may be used by Client for the event. Outdoor cooking units (i.e. BBQ, grilling, pizza ovens) are limited to certain areas and must be approved by NSHC staff.

Food service from food trucks is not allowed as a catering service. Please be advised NSHC does not endorse or promote any particular vendor or caterer, but encourages clients to utilize local businesses and those familiar with the venue.

Please note, there are no cooking facilities in the kitchen. Use of the warming oven and microwave is permitted, however there is no cooking allowed inside.

Food Vendor Permits. For public events that include food vendors and/or food service, permits must be obtained from the Nevada Co. Environmental Health Dept. Tel: (530) 265-1222 or website is: http://www.mynevadacounty.com/nc/cda/eh. Permits must be uploaded to the Client portal seven (7) days prior to the event.

13. Porta-Potties. For any event exceeding 200 people on site in one day, Client must provide, at Client's expense, porta-potties in addition to our outdoor restrooms.

14. Alcohol Restrictions. Alcoholic beverages can be served at events. NSHC does not have a sales permit for alcoholic beverages. A Client selling alcoholic beverages must obtain, at their own expense, the appropriate permits and licenses from the California Department of Alcoholic Beverage Control 2400 Del Paso Road, Suite 155, Sacramento, CA 95834, (916) 419-1319 (http://www.abc.ca.gov/). Licenses and permits must be uploaded in the Client portal seven (7) days prior to the event.

15. Smoking, Open Flames and Candles. North Star House and property is located in a high fire danger area. Smoking is not permissible in the House or on the surrounding grounds, except in the designated smoking area outside of the House where sand buckets are placed. Absolutely no open flames or fire, sparklers, candles, fireworks, or smoke effects are allowed either on the grounds or in the House at any time.

16. Air Quality Index. If the air quality, as categorized on https://www.airnow.gov/aqi/aqi-basics, exceeds the Orange Zone (index 101-150) within three (3) days prior to the event, the client will be allowed to reschedule the event within one year of the date planned.

17. Pets. No pets are allowed in the House or on the grounds, except certified trained service animals. Please advise your guests of the “no pets rule.”

18. Signage. Signs or balloons may be placed at or near the front entrance gate to the property. No signs or banners may cover or obscure the business or address signs. Do not nail or screw anything to trees. Upon the conclusion of the event, Client is responsible for removing all added on-site or off-site signage.

The North Star Historic Conservancy is a 501c3 non-profit organization that exists to restore, maintain and share this special Julia Morgan designed home. Activities at The North Star House and grounds breathe life into this Gold Rush treasure. Thank you so much for joining us.

By signing, you acknowledge that you have read the above Terms and Conditions and agree to abide by them in their entirety.$nsh$, 'Setup'),
('wedding', $nsh$1. Change in Type, Location and Attendance of Event. The activities and facilities granted to the client, herein Client, as well as Venue Rental fees, are those listed in these Terms and Conditions. If the nature or design of the event changes, such as the number of guests, event layout, time of event, etc., NSHC staff must be notified at least fourteen (14) days in advance. Fees may be increased based on the changes. NSHC has the authority to limit the attendance of an event to the number listed in the contract. If attendance at an event exceeds the approved number, the client may be asked to pay additional fees.

2. Cancellation Policy. Venue Rental fees are due no later than 90 days before the event date. If an event is booked within 90 days of the event date, Venue Rental fees are due in full upon booking.

If an event is canceled by the client within 90 days of the event, all fees paid are non-refundable except for the security deposit which is refundable according to section 6 below.

If an event is canceled by the client more than 90 days prior to the event, all fees paid are non-refundable up to the next payment due date, except for the booking down payment which is non-refundable on the date received, and the security deposit which is refundable according to section 6 in this document.

NSHC retains the right to cancel an event if it believes the event will damage or have a negative impact upon the facility based upon the information, or lack of information, provided by the client. If NSHC cancels an event more than 90 days prior to the event, only the Booking Down Payment will be retained. If the event is canceled by NSHC 90 days or less of the event date, then all of the paid fees will be retained.

3. Payment of Venue Rental Fees, Security Deposit and Other Costs. All events are subject to the payment of Venue Rental fees and a security deposit. All Venue Rental fees are based on the size, duration and date of the event.

Payment of Venue Rental fees are subject to the following schedule:

Timing of Payments for events booked five (5) months or more before event date:
- Booking Down Payment (non-refundable $800.00) Reserves the date. This is subtracted from your Venue Rental Fee total.
- 1st Installment: 50% of the remainder of the Venue Rental fee is due five (5) months prior to the Event.
- 2nd Installment: The Venue Rental fee is due in full three months prior to Event.
- Security Deposit (refundable $800.00) The security deposit is due one month prior to the Event.
Timing of Payments for events booked less than five (5) months before event date:
- Booking Down Payment (non-refundable $800.00) Reserves the date. This is subtracted from your Venue Rental Fee total.
- 1st Installment: 50% of the remainder of the Venue Rental fee is due on booking.
- 2nd Installment: The Venue Rental fee is due in full three months prior to Event.
- Security Deposit (refundable $800.00) The security deposit is due one month prior to the Event.

4. Finalizing the Details of Your Event. Within 30 days of your event, NSHC staff will meet with you to discuss the details of the event, specifically including the following:
- Setup of event and use of NSHC Facilities (including any Venue Rental equipment/supplies/deliveries)
- Outstanding items in contract (payments due, insurance, security deposit, etc.)
- Final Event Information: Vendors, Guest Count, Event Layout, and Timeline
- Event Closing / Cleanup Checklist which outlines Client Responsibilities in ending an event
- Review of these Terms and Conditions
- Other questions and concerns

5. Clean-up and Garbage Removal. For all events, NSHC has arranged, as part of the Venue Rental package, for a service to clean after the event. However, the client is responsible for completing certain tasks to ensure North Star House and grounds are in good order upon departure and ready for the cleaning service directly following the event. It is the Client’s responsibility to communicate these responsibilities to staff, crew, vendors, etc. It is the Client's responsibility to ensure the following tasks are completed:
- Remove all decorations, all Venue Rental equipment, catering equipment, signs and personal items
- Return all furniture and NSHC equipment (chairs, tables, umbrellas, etc.) to original location
- Leave all areas rented for the event in an orderly and neat condition. This includes cleaning up any major spills, removing all food, beverages, or other items from the refrigerators, cleaning up broken glass, piles of trash or litter, and disposing of trash and recycling as instructed
- Remove all trash, recyclables and refuse from all interior and exterior areas utilized, including restrooms. Please empty waste baskets, and trash cans. Recycle only cans and bottles, and put these loose in the Waste Management (WM) recycle bins outside the kitchen. Do not put trash, cardboard, cartons, paper, plastic bags in the WM recycle bins. Put all trash in the trash dumpster located in the parking area adjacent to the upper East lawn. If there is no dumpster, put trash in the WM rolling bins labeled for trash.
At the conclusion of the event, the condition of all areas used by the client will be inspected by NSHC. If it is determined that the cleaning was not done or was inadequate, or if there was damage, NSHC shall assess a charge to the Client’s Security Deposit (per provision of Terms and Conditions). Please communicate this to your vendors, staff, those helping with your event.

6. Security Deposit. For all events, a Security Deposit is required to be paid at least thirty (30) days prior to the event. See section 3 above.

The Security Deposit will be applied to the following:
- Cost of any cleaning, trash sorting, or garbage pick-up done by NSHC, including return of NSHC or outside Venue Rental equipment to its original location.
- Cost for all damages, replacements, re-assembly or removal and storage of client's belongings left at NSHC.
- Hours of additional use by the client beyond the timeline set in the Service Selection. If the client has not vacated the property by the end-time allotted, a $75.00 charge per 30-minute period or fraction thereof will be assessed.
All costs deducted from the Security Deposit will be itemized by NSHC after the closure of the event. If the total deduction exceeds the Security Deposit amount, the client will be billed the additional amount. Please allow 14 days for return of the Security Deposit.

7. Music – Duration, Amplification and Location. NSHC is required to monitor all events to ensure their noise levels do not exceed County Noise Standards. If your event includes music or any amplified sounds, the following provisions apply:
- All amplified music or sound projection must end by 10:00 p.m.
- All amplified music, whether live or DJ, must be located in the House or Courtyard. Speakers in the Courtyard must be inward facing.
- Non-amplified/acoustic/low-level amplified music is acceptable for serving as background or processional for the event.
- NSHC is required to measure and record noise levels which are not to exceed 85 dBA. If found over the limit, Client is required to immediately adjust, lower or cease all amplified sound.
Special Provision for outdoor concerts on West Lawn.
- All amplified music or sound projection must end by 10:00 p.m., no exceptions.
- All amplified music or sound projection must be oriented to the east/northeast.
- All amplified music or sound projection is not to exceed 95 dBA Lmax as measured from the sound booth.
- NSHC is required to measure and record sound level hourly. If found over the limit, Client is required to immediately adjust, lower or cease all amplified sound.

8. Equipment / Furniture Available for Events. NSHC has a number of items included in the Venue Rental fee for your event. The interior has a dining room table that comfortably seats 10 guests. There are also miscellaneous tables and chairs inside the house. The terrace has a few round tables, approximately 25 metal chairs, and a variety of umbrellas and stands available for outside use. Please use indoor furniture inside only, and use outdoor furniture outside only. If furniture or equipment is moved, Client must return it to its original location before vacating the property.

NSHC can provide up to 200 chairs and 25 tables on request. The tables provided are 60” round and accommodate 8-10 chairs. The chairs are white folding chairs. There are also 45 black padded chairs (interior use only) and four 8’ rectangular tables. Client or their staff is responsible for the set-up and break-down of tables and chairs. These chairs and tables are included as a courtesy; Client is not required to use what NSHC offers. If Client wishes to secure their own chairs and/or tables for their event, they may do so at their own expense.

9. Insurance. For the event, NSHC requires Client to have Liability Insurance in the minimum amount of $1,000,000, and requires evidence of this insurance at least 30 days prior to the event. This evidence of coverage shall be in the form of a “Certificate of Insurance” showing limits of insurance, indicating coverage for use of North Star House and/or grounds on date(s) of your event and shall include the “North Star Historic Conservancy” as “Additional Insured.” All clients are responsible for securing their own insurance.

10. Facility Decorations and Set-Up. Client may only set up or decorate indoors or outdoors during the time allotted by the Service Selection. Do not drive on the lawns for any reason. All supplies and decorations must arrive with Client and be removed when Client leaves. Outside Rental drop off and pickup must be coordinated through NSHC. Nothing may be attached to the building inside or outside without approval. No nails, pushpins, staples or other similar objects are allowed. Please communicate with NSHC staff in advance of your event regarding plans for decoration and request a list of approved fasteners for decorations. Please refrain from the use of glitter, confetti, and other types of decorations that create micro-trash. It is Client’s responsibility to remove all decorations from the entire site before the closure of the event. This includes confetti-type materials. NSHC reserves the right to keep all prior NSHC decorations in place.

11. Day-of-Event Coordinator. For weddings, the couple must designate a day-of-wedding coordinator. The coordinator may not be a member of the wedding party.

12. Caterers and Food Service. For weddings and large events that include food service, Clients are required to have a professional caterer and catering staff for the entire function. This includes the time during set-up, clean-up, and breakdown of the event. NSHC has a catering-kitchen (not a commercial kitchen) which includes a refrigerator, microwave, warming oven, sink and counter surfaces for organizing supplies which may be used by Client for the event. Outdoor cooking units (i.e. BBQ, grilling, pizza ovens) are limited to certain areas and must be approved by NSHC staff.

Food service from food trucks is not allowed as a catering service. Please be advised NSHC does not endorse or promote any particular vendor or caterer, but encourages clients to utilize local businesses and those familiar with the venue.

Please note, there are no cooking facilities in the kitchen. Use of the warming oven and microwave is permitted, however there is no cooking allowed inside.

Food Vendor Permits. For public events that include food vendors and/or food service, permits must be obtained from the Nevada Co. Environmental Health Dept. Tel: (530) 265-1222 or website is: http://www.mynevadacounty.com/nc/cda/eh. Permits must be uploaded to the Client portal seven (7) days prior to the event.

13. Porta-Potties. For any event exceeding 200 people on site in one day, Client must provide, at Client's expense, porta-potties in addition to our outdoor restrooms.

14. Alcohol Restrictions. Alcoholic beverages can be served at events. NSHC does not have a sales permit for alcoholic beverages. A Client selling alcoholic beverages must obtain, at their own expense, the appropriate permits and licenses from the California Department of Alcoholic Beverage Control 2400 Del Paso Road, Suite 155, Sacramento, CA 95834, (916) 419-1319 (http://www.abc.ca.gov/). Licenses and permits must be uploaded in the Client portal seven (7) days prior to the event.

15. Smoking, Open Flames and Candles. North Star House and property is located in a high fire danger area. Smoking is not permissible in the House or on the surrounding grounds, except in the designated smoking area outside of the House where sand buckets are placed. Absolutely no open flames or fire, sparklers, candles, fireworks, or smoke effects are allowed either on the grounds or in the House at any time.

16. Air Quality Index. If the air quality, as categorized on https://www.airnow.gov/aqi/aqi-basics, exceeds the Orange Zone (index 101-150) within three (3) days prior to the event, the client will be allowed to reschedule the event within one year of the date planned.

17. Pets. Couples are welcome to bring their dogs to their wedding. Dogs are allowed outside only, must be kept on a leash at all times, and are not allowed inside the House. The couple is responsible for cleaning up after their dogs. No other pets are allowed, except certified trained service animals. Please advise your guests of these pet rules.

18. Signage. Signs or balloons may be placed at or near the front entrance gate to the property. No signs or banners may cover or obscure the business or address signs. Do not nail or screw anything to trees. Upon the conclusion of the event, Client is responsible for removing all added on-site or off-site signage.

The North Star Historic Conservancy is a 501c3 non-profit organization that exists to restore, maintain and share this special Julia Morgan designed home. Activities at The North Star House and grounds breathe life into this Gold Rush treasure. Thank you so much for joining us.

By signing, you acknowledge that you have read the above Terms and Conditions and agree to abide by them in their entirety.$nsh$, 'Setup')
on conflict (key) do nothing;
