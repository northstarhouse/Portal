-- Venue Rentals > Policies & Resources > Client emails: the list of every email venue clients get, in the order they meet them,
-- with suggested edits (same rules as the Contracts page). Haley, Derek and Jen suggest and thumbs-up; only Haley accepts or declines.
-- This is a reference list: accepting a suggestion changes this list only, never what the system actually sends.
-- Line 0 of a body is the subject line; the lines after it say when it goes out. 'mode' is not editable here.
create table if not exists public.venue_email_guide (
  id uuid primary key default gen_random_uuid(),
  position int not null,
  stage text not null,
  mode text not null check (mode in ('Automatic','By hand','On request','Note')),
  body text not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
create table if not exists public.venue_email_guide_suggestions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.venue_email_guide(id) on delete cascade,
  line_no int not null,
  old_text text not null,
  new_text text not null,
  note text,
  author text not null,
  thumbs text[] not null default '{}',
  status text not null default 'open' check (status in ('open','accepted','declined','withdrawn')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by text
);
create index if not exists venue_email_guide_suggestions_open on public.venue_email_guide_suggestions (entry_id, status);
alter table public.venue_email_guide enable row level security;
alter table public.venue_email_guide_suggestions enable row level security;
revoke all on public.venue_email_guide, public.venue_email_guide_suggestions from anon, authenticated;

create or replace function public.venue_email_guide_load() returns jsonb language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
begin
  if not public.has_valid_app_session() then raise exception 'Please sign in again.'; end if;
  return jsonb_build_object(
    'me', public.app_session_name(),
    'entries', coalesce((select jsonb_agg(to_jsonb(e) order by e.position) from public.venue_email_guide e), '[]'::jsonb),
    'suggestions', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at) from public.venue_email_guide_suggestions s where s.status <> 'withdrawn'), '[]'::jsonb));
end $$;

create or replace function public.venue_email_guide_editor() returns text language plpgsql stable security definer set search_path to 'public','pg_temp' as $$
declare n text := public.app_session_name();
begin
  if n is null or lower(n) not in ('haley wright','derek cheeseman','jen mcguire') then raise exception 'Only Haley, Derek and Jen can suggest edits to this list.'; end if;
  return n;
end $$;

create or replace function public.venue_email_guide_suggest(p_entry uuid, p_line int, p_old text, p_new text, p_note text default null) returns uuid language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare n text := public.venue_email_guide_editor(); b text; v text := btrim(coalesce(p_new,''), E' \n\r\t'); r uuid;
begin
  select body into b from public.venue_email_guide where id = p_entry;
  if b is null or (string_to_array(b, E'\n'))[p_line + 1] is distinct from p_old or btrim(coalesce(p_old,'')) = '' then
    raise exception 'This part of the list changed while you were writing. Reload to see the current wording.'; end if;
  v := replace(v, E'\r', '');
  if v = p_old then raise exception 'Nothing was changed.'; end if;
  if p_line = 0 and v = '' then raise exception 'The subject line cannot be removed.'; end if;
  if length(v) > 4000 then raise exception 'That suggestion is too long.'; end if;
  insert into public.venue_email_guide_suggestions(entry_id, line_no, old_text, new_text, note, author)
  values (p_entry, p_line, p_old, v, nullif(btrim(coalesce(p_note,'')),''), n) returning id into r;
  return r;
end $$;

create or replace function public.venue_email_guide_thumb(p_id uuid) returns void language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare n text := public.venue_email_guide_editor();
begin
  update public.venue_email_guide_suggestions set thumbs = case when n = any(thumbs) then array_remove(thumbs, n) else thumbs || n end where id = p_id and status = 'open';
  if not found then raise exception 'This suggestion is no longer open.'; end if;
end $$;

create or replace function public.venue_email_guide_withdraw(p_id uuid) returns void language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare n text := public.venue_email_guide_editor();
begin
  update public.venue_email_guide_suggestions set status = 'withdrawn', decided_at = now(), decided_by = n where id = p_id and status = 'open' and author = n;
  if not found then raise exception 'Only the person who wrote an open suggestion can take it back.'; end if;
end $$;

create or replace function public.venue_email_guide_decide(p_id uuid, p_accept boolean) returns void language plpgsql security definer set search_path to 'public','pg_temp' as $$
declare n text := public.app_session_name(); s public.venue_email_guide_suggestions; b text; a text[]; ins text[]; extra int;
begin
  if n is null or lower(n) <> 'haley wright' then raise exception 'Only Haley can accept or decline edits to this list.'; end if;
  select * into s from public.venue_email_guide_suggestions where id = p_id and status = 'open';
  if s.id is null then raise exception 'This suggestion is no longer open.'; end if;
  select body into b from public.venue_email_guide where id = s.entry_id for update;
  select * into s from public.venue_email_guide_suggestions where id = p_id and status = 'open' for update;
  if s.id is null then raise exception 'This suggestion is no longer open.'; end if;
  if p_accept then
    a := string_to_array(b, E'\n');
    if a[s.line_no + 1] is distinct from s.old_text then
      raise exception 'The wording here changed after this was suggested. Decline it and suggest it again on the current wording.'; end if;
    ins := case when s.new_text = '' then array[''] else string_to_array(s.new_text, E'\n') end;
    extra := cardinality(ins) - 1;
    a := a[1:s.line_no] || ins || a[s.line_no + 2:];
    update public.venue_email_guide set body = array_to_string(a, E'\n'), updated_at = now(), updated_by = n where id = s.entry_id;
    if extra > 0 then
      update public.venue_email_guide_suggestions set line_no = line_no + extra where entry_id = s.entry_id and status = 'open' and line_no > s.line_no;
    end if;
  end if;
  update public.venue_email_guide_suggestions set status = case when p_accept then 'accepted' else 'declined' end, decided_at = now(), decided_by = n where id = p_id;
end $$;

revoke all on function public.venue_email_guide_load(), public.venue_email_guide_editor(), public.venue_email_guide_suggest(uuid,int,text,text,text), public.venue_email_guide_thumb(uuid), public.venue_email_guide_withdraw(uuid), public.venue_email_guide_decide(uuid,boolean) from public, anon, authenticated;
grant execute on function public.venue_email_guide_load(), public.venue_email_guide_suggest(uuid,int,text,text,text), public.venue_email_guide_thumb(uuid), public.venue_email_guide_withdraw(uuid), public.venue_email_guide_decide(uuid,boolean) to anon;

-- Starting list, in the order a client meets each email (checked against the code and scheduled jobs, Dec 31 2026).
-- Replace the first-draft Client emails list with the corrected full wording (27 entries, in the order a client meets them).
-- Safe to re-run only while nobody has suggested edits (it clears the list, and suggestions with it).
delete from public.venue_email_guide;
insert into public.venue_email_guide(position, stage, mode, body, updated_by)
select v.position, v.stage, v.mode, v.body, 'seed' from (values
  (1, 'Inquiry', 'Automatic', $nsh$Thank you for your North Star House inquiry (Wedding inquiry: the date they entered is open)
When: Two days after someone fills in a website inquiry form (wedding, private event, public event, memorial or non-profit). Checked every 6 hours. Only sent if they have not booked or asked for a tour, are not already a client, and have not been emailed before. Each person is emailed once.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Thank you for your North Star House inquiry

Hi [First name],

Thanks for considering North Star House for your wedding! [Date], is currently available. Below you'll find pricing, what's included in the rental, and a link to book a tour if you'd like to come explore the estate with us.

[Card] YOUR DATE|[Date]|&#10003; Currently Available|ok

The wedding rental is $5,000 and gives you exclusive use of the estate for 10 hours. If you decide North Star House is the right fit, reserving your date is as simple as signing the venue agreement and paying an $800 retainer that goes toward the rental fee.

Tables and chairs are included, and the courtyard and East Lawn are already strung with lights. You can host cocktails in the courtyard and dinner on the lawn, or use the spaces in whatever way feels right for your day.

You're welcome to bring your own vendors, whether you already have a favorite caterer in mind or are still figuring out what you'd like. We're happy to share recommendations if you'd like a few ideas.

We'd love to show you around and hear what you're envisioning!

[Button: Book a Tour]

Questions? Just reply to this email. We're happy to help.

North Star House$nsh$),
  (2, 'Inquiry', 'Automatic', $nsh$Thank you for your North Star House inquiry (Wedding inquiry: the date they entered may already be reserved)
When: Two days after someone fills in a website inquiry form (wedding, private event, public event, memorial or non-profit). Checked every 6 hours. Only sent if they have not booked or asked for a tour, are not already a client, and have not been emailed before. Each person is emailed once.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Thank you for your North Star House inquiry

Hi [First name],

Thanks for considering North Star House for your wedding! [Date] may already be reserved, but we’d love to help you find a date that works. Below you'll find pricing, what's included in the rental, and a link to book a tour if you'd like to come explore the estate with us.

[Card] YOUR DATE|[Date]|May already be reserved|held

The wedding rental is $5,000 and gives you exclusive use of the estate for 10 hours. If you decide North Star House is the right fit, reserving your date is as simple as signing the venue agreement and paying an $800 retainer that goes toward the rental fee.

Tables and chairs are included, and the courtyard and East Lawn are already strung with lights. You can host cocktails in the courtyard and dinner on the lawn, or use the spaces in whatever way feels right for your day.

You're welcome to bring your own vendors, whether you already have a favorite caterer in mind or are still figuring out what you'd like. We're happy to share recommendations if you'd like a few ideas.

We'd love to show you around and hear what you're envisioning!

[Button: Book a Tour]

Questions? Just reply to this email. We're happy to help.

North Star House$nsh$),
  (3, 'Inquiry', 'Automatic', $nsh$Thank you for your North Star House inquiry (Private or public event inquiry)
When: Two days after someone fills in a website inquiry form (wedding, private event, public event, memorial or non-profit). Checked every 6 hours. Only sent if they have not booked or asked for a tour, are not already a client, and have not been emailed before. Each person is emailed once.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Thank you for your North Star House inquiry

Hi [First name],

Thank you for your interest in hosting an event at North Star House.

We'd love for you to see the house and grounds in person, so you can picture your gathering here and we can talk through what you have in mind. One rental gives you exclusive use of the house and grounds for your day.

[Button: Book a Tour]

WHAT YOU CAN HOST HERE
- Holiday Parties: Celebrate the season somewhere with a little more character. From intimate company dinners to larger community gatherings, North Star House offers a warm, distinctive setting year-round.
- Corporate Events: Step outside the conference room. North Star House offers a refreshing setting for company retreats, team gatherings, networking events, presentations, and client celebrations.
- Private Dinners: Host an unforgettable dinner surrounded by historic architecture, gardens, and the character of a century-old estate. Ideal for birthdays, anniversaries, rehearsal dinners, and intimate celebrations.
- Showers & Celebrations: Baby showers, bridal showers, engagement parties, birthdays, and milestone moments all feel a little more special here. Choose from indoor and outdoor spaces to create a gathering that feels entirely your own.
- Something Else in Mind?: Family reunions, workshops, retreats, or a gathering that doesn't fit neatly into a category. Tell us what you're imagining, and we'll help you find the right space and plan at North Star House.

PRIVATE EVENT PRICING
- Saturday: $1,200
- Sunday: $1,000
- Weekdays: $800
Each rental is 6 hours on site, between 10 AM and 10 PM. Extra hours are $150 each. Private event dates can be booked up to 8 months in advance.
Rates for other kinds of events depend on size and type. We're happy to go over them with you on your tour or by reply.

EVERY EVENT PRESERVES THE HOUSE
Revenue from weddings, private gatherings, programs, and community events supports the ongoing preservation, restoration, and care of the property. When you host something here, you are helping protect a piece of local history.

[Button: Learn About Events]

Questions? Just reply to this email. We're happy to help.

North Star House$nsh$),
  (4, 'Inquiry', 'Automatic', $nsh$Thank you for your North Star House inquiry (Memorial inquiry)
When: Two days after someone fills in a website inquiry form (wedding, private event, public event, memorial or non-profit). Checked every 6 hours. Only sent if they have not booked or asked for a tour, are not already a client, and have not been emailed before. Each person is emailed once.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Thank you for your North Star House inquiry

Hi [First name],

Thank you for contacting us about a memorial or celebration of life at North Star House.

With the historic Julia Morgan-designed house, Heritage Garden, courtyard, and surrounding grounds, families have the flexibility to create a gathering that feels personal. Whether that means sharing a meal, displaying photographs, gathering in the garden, playing meaningful music, or simply spending time together, the estate offers room to make the day your own.

[Button: Book a Tour]

A SPECIAL MEMORIAL RATE FOR OUR COMMUNITY
We believe families should have access to a beautiful, welcoming place to gather without the cost of a traditional private event rental. To help, we offer a special memorial rental option for dates within the upcoming three months. This rolling booking window lets us open dates that remain available on our event calendar at a lower rate.
- Friday: $400
- Saturday: $800
- Sunday: $600
Each rental is 4 hours, and memorial dates are booked up to 3 months in advance.

[Button: About Memorials]

Questions? Just reply to this email. We're happy to help.

North Star House$nsh$),
  (5, 'Inquiry', 'Automatic', $nsh$Thank you for your North Star House inquiry (Non-profit inquiry)
When: Two days after someone fills in a website inquiry form (wedding, private event, public event, memorial or non-profit). Checked every 6 hours. Only sent if they have not booked or asked for a tour, are not already a client, and have not been emailed before. Each person is emailed once.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Thank you for your North Star House inquiry

Hi [First name],

Thank you for your interest in hosting your organization's event at North Star House.

North Star House is operated by the North Star Historic Conservancy, a 501(c)(3) nonprofit, and we love supporting other nonprofits with an accessible, low-cost place to gather. Nonprofit organizations can rent the historic house, courtyard, gardens, and grounds at a reduced rate for private and public events.

[Button: Book a Tour]

NONPROFIT PRICING (Saturday and Sunday)
- Large Private Event: $800 (up to 200 guests, 4 hours. Each extra hour $150.)
- Small Private Event: $600 (up to 50 guests, 4 hours. Each extra hour $150.)
- Public Event: $2,000 (permit capacity, 6 hours. Each extra hour $300.)
To keep pricing low and manage availability fairly across the estate's full calendar, nonprofit bookings open on a 6-month advance window.

[Button: Nonprofit Rentals]

Questions? Just reply to this email. We're happy to help.

North Star House$nsh$),
  (6, 'Tours', 'Automatic', $nsh$Your tour is confirmed
When: Right away.
From: Estate Tours - North Star House <venue@northstarhouse.org> (staff are copied on every one)
---
Subject: Your North Star House tour is confirmed - [date and time]

[Headline: Your Tour is Confirmed]

Hi [First name], your estate tour of North Star House is confirmed:

Tour Date & Time: [date and time]
Your tour guide: [guide name]
Address: 12075 Auburn Rd. Grass Valley, CA 95949

When you arrive, please enter through the main gate on Auburn Road and disregard any event parking signs. You're welcome to park directly in front of the house for your tour.

Apple Maps users: Make sure your directions are taking you to Auburn Road, not Allison Ranch Road - that route is incorrect and won't lead to the proper entrance. We have been working with Maps to correct this.

Enter through the courtyard to arrive at the front door of the estate - your coordinator will meet you in this general area.

A reminder email will be sent to you 24 hours before the tour, and another 1-hour courtesy email the day of.

See you then!
North Star House

[Footer links: Website, Reschedule, Directions]$nsh$),
  (7, 'Tours', 'Automatic', $nsh$Your tour has been rescheduled
When: Right away, when staff move a booked tour to a new date or time.
From: Estate Tours - North Star House <venue@northstarhouse.org> (staff are copied on every one)
---
Subject: Your North Star House tour has been rescheduled - [new date and time]

[Headline: Your Tour Has Been Rescheduled]

Hi [First name], your estate tour of North Star House has been rescheduled.

New Tour Date & Time: [new date and time]
(Previously [old date and time])
Your tour guide: [guide name]
Address: 12075 Auburn Rd. Grass Valley, CA 95949

When you arrive, please enter through the main gate on Auburn Road and disregard any event parking signs. You're welcome to park directly in front of the house for your tour.

Apple Maps users: Make sure your directions are taking you to Auburn Road, not Allison Ranch Road - that route is incorrect and won't lead to the proper entrance. We have been working with Maps to correct this.

Enter through the courtyard to arrive at the front door of the estate - your coordinator will meet you in this general area.

A reminder email will be sent to you 24 hours before the tour, and another 1-hour courtesy email the day of.

North Star House$nsh$),
  (8, 'Tours', 'Automatic', $nsh$Your tour has been cancelled
When: Right away, when the visitor asks to cancel and the team marks the tour as cancelled in the Portal. Staff can choose not to send the email.
From: Estate Tours - North Star House <venue@northstarhouse.org> (staff are copied on every one)
---
Subject: Your North Star House tour on [date and time] has been cancelled

Hi [First name], as you requested, your estate tour of North Star House scheduled for [date and time] has been cancelled.

Whenever you'd like to visit, you can pick a new time below, or just reply to this email and we'll find a time together.

[Button: pick a new time]

North Star House$nsh$),
  (9, 'Tours', 'Automatic', $nsh$Tour reminder: 24 hours before
When: 24 hours before the tour starts.
From: Estate Tours - North Star House <venue@northstarhouse.org> (staff are copied on every one)
---
Subject: Reminder: your North Star House tour is tomorrow - [date and time]

[Headline: Your Tour is Tomorrow]

Hi [First name], just a reminder - your estate tour is tomorrow:

Tour Date & Time: [date and time]
Your tour guide: [guide name]
Please text this number if you have any trouble finding the house or are running late: [guide phone number]
Address: 12075 Auburn Rd. Grass Valley, CA 95949

[Button: Confirm My Tour]

When you arrive, please enter through the main gate on Auburn Road and disregard any event parking signs. You're welcome to park directly in front of the house for your tour.

Apple Maps users: Make sure your directions are taking you to Auburn Road, not Allison Ranch Road - that route is incorrect and won't lead to the proper entrance. We have been working with Maps to correct this.

Enter through the courtyard to arrive at the front door of the estate - your coordinator will meet you in this general area.

See you then!
North Star House$nsh$),
  (10, 'Tours', 'Automatic', $nsh$Tour reminder: 1 hour before
When: About 1 hour before the tour starts.
From: Estate Tours - North Star House <venue@northstarhouse.org> (staff are copied on every one)
---
Subject: Your North Star House tour is in about an hour

[Headline: See You Soon!]

Hi [First name], your estate tour is coming up shortly:

Tour Date & Time: [date and time]
Your tour guide: [guide name]
Please text this number if you have any trouble finding the house or are running late: [guide phone number]
Address: 12075 Auburn Rd. Grass Valley, CA 95949

When you arrive, please enter through the main gate on Auburn Road and disregard any event parking signs. You're welcome to park directly in front of the house for your tour.

Apple Maps users: Make sure your directions are taking you to Auburn Road, not Allison Ranch Road - that route is incorrect and won't lead to the proper entrance. We have been working with Maps to correct this.

Enter through the courtyard to arrive at the front door of the estate - your coordinator will meet you in this general area.

See you soon!
North Star House$nsh$),
  (11, 'Tours', 'Automatic', $nsh$Thank you for touring
When: About 1 hour after the tour starts. Has the Pre-Booking Form button. Weddings also get the Client Guidebook link and a View Guidebook button. It can also be sent again by hand.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Thank you for touring North Star House!

Hi [First name],

Thank you for taking the time to tour North Star House! We hope you enjoyed exploring the estate and can envision it as the perfect setting for your upcoming wedding.

[Weddings only: Here is our Client Guidebook, which your Venue Coordinator reviewed with you: [guidebook link]]

If you'd like to move forward with booking, please complete our pre-booking form: [pre-booking link]

If you have any questions or need further details, please don't hesitate to reach out to your venue coordinator or respond to this email. We're here to support you every step of the way in bringing your vision to life.

Additionally, here is the link to view our booking availability: [availability calendar link]
(Note: If you have requested a date to be put on hold with a venue coordinator, your date may appear unavailable.)

The North Star House Venue Team
www.NorthStarHouse.org$nsh$),
  (12, 'Tours', 'By hand', $nsh$Pre-booking form
When: When staff press Send Pre-Booking Form on an inquiry. Sending it a second time asks for confirmation first. The middle section changes with the type of event.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Your North Star House pre-booking form

Hi [First name],

Thank you for your interest in North Star House. When you're ready to reserve your date, the next step is our short pre-booking form. It tells us about you and your event so we can prepare your agreement: [form link]

[Details for the event type - weddings get this:]
PRICING
$5,000, one price. A non-refundable $800 retainer reserves your date and counts toward the total, and an $800 refundable security deposit is due one month before your wedding.
Pricing & details: [website]/weddings

COMMON QUESTIONS
- How do I reserve my date? Sign the venue agreement and pay the $800 retainer, which counts toward your total.
- Is the security deposit refundable? Yes. It is returned after your event if there is no damage and policies are followed.
- Are tables and chairs included? Yes. We provide 25 round 60" tables, 200 white folding chairs, three 8-foot and two 6-foot rectangular tables, plus patio tables, chairs and umbrellas. Use any or all of them, or bring in additional rentals.
- How much time do we get? A 10-hour rental period, starting when we open the indoor venue for you. You choose the start time, with an 11 PM latest end. Extra hours are $150 each.
- Can we bring our own caterer? Yes, any professional caterer. We will walk them through our facilities, and we have a list of recommended vendors if you would like ideas.
- What is the lighting like? The estate is already lit with string lights in the courtyard and over the East Lawn, twinkle pillar lights and trim lighting on the House.
- Do you help with planning? Yes. We offer up to two onsite planning meetings to go over your details, and we send a planning questionnaire about 60 days out so everything is ready for your Site Manager.
- Do we need insurance? Yes, a $1 million liability policy naming North Star Historic Conservancy as additionally insured.
Full Q&A: [website]/weddings#faq

[Other event types get their own pricing in that spot: private events (Saturday $1,200, Sunday $1,000, weekdays $800, 6 hours, extra hours $150), memorials (Friday $400, Saturday $800, Sunday $600, 4 hours) or non-profits ($800 large, $600 small, $2,000 public).]

You can also see our booking availability here: [availability link]
(Note: if you have asked a venue coordinator to put a date on hold, that date may appear unavailable.)

If you have any questions, just reply to this email. We're here to support you every step of the way.

The North Star House Venue Team
www.NorthStarHouse.org$nsh$),
  (13, 'Booking and agreement', 'By hand', $nsh$Rental agreement ready to sign
When: When staff send the agreement from the Portal, after the pre-booking form comes back. Staff can change the subject and wording for any send. A signing button and link are always added.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Your North Star House rental agreement is ready to sign

Hello [names],

Thank you for sending in your pre-booking form.

The next step is your rental agreement, and it is ready for you to review and sign.

Your venue code is [venue code]. Open your event page and enter it. Your agreement opens first: you will read and initial each numbered term, confirm with a code we email you, and sign. Please sign by [signing deadline]. Your date is on a soft hold until then. If the agreement is not signed by that date, the hold is released and the date becomes available to others.

[Button: open the event page]$nsh$),
  (14, 'Booking and agreement', 'Automatic', $nsh$Your agreement copy
When: Right after each person signs. Each signer gets their own.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: [Agreement title] - your agreement copy

[Headline: Your Signed Agreement]

Hello [Name],

Your North Star House agreement and signature record are available on your event page.

Your venue code: [venue code]
Enter your venue code (your wedding date, like DEC-28-2026) to review and download your copy.

[Button: Open My Event Page]

North Star House$nsh$),
  (15, 'Booking and agreement', 'Automatic', $nsh$Countersignature requested (goes to the venue, not the client)
When: When all the clients have signed. Goes to the venue countersigner only.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: [Agreement title] - countersignature requested

[Headline: Countersignature Requested]

Hello [Name],

The clients have signed version [number] of the rental agreement. Please countersign. You will receive a verification code at this email address when you are ready to sign.

[Button: Countersign Agreement]

North Star House$nsh$),
  (16, 'Booking and agreement', 'Automatic', $nsh$Fully signed / officially booked (First payment already in)
When: When the venue countersigns. Which version they get depends on whether the first payment is already in. Never sent twice for the same agreement.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: You are officially booked at North Star House!

Hello [names],

Congratulations, you are officially booked! Your rental agreement now has every signature it needs, and your date at North Star House is reserved for you. We could not be happier to welcome you.

Tip: bookmark your client portal page so it is always one click away. Your venue code is all you need to get back in.

Your client portal: [link]

Here is everything you can do there:
- Review and download your signed agreement and signature record whenever you need them.
- Upload your certificate of insurance.
- Fill out your Wedding Day (or Event Day) Questionnaire with your timeline, tables and chairs, vendors and day-of contacts.$nsh$),
  (17, 'Booking and agreement', 'Automatic', $nsh$Fully signed / officially booked (First payment not in yet)
When: When the venue countersigns. Which version they get depends on whether the first payment is already in. Never sent twice for the same agreement.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Your agreement is fully signed! One step left to book your date

Hello [names],

We are so excited that you have chosen North Star House for your special day! Your rental agreement now has every signature it needs, and we could not be happier to welcome you.

There is just one step left to officially book your date: your first payment of [amount]. You can make it any time on your client portal. Open it and enter your venue code: [venue code]. As soon as your payment comes in, your date is officially booked.

Tip: bookmark your client portal page so it is always one click away. Your venue code is all you need to get back in.

Your client portal: [link]

Here is everything you can do there:
- Make your payments securely online, and see your full payment schedule.
- Review and download your signed agreement and signature record whenever you need them.
- Upload your certificate of insurance.
- Fill out your Wedding Day (or Event Day) Questionnaire with your timeline, tables and chairs, vendors and day-of contacts.$nsh$),
  (18, 'Booking and agreement', 'Automatic', $nsh$Reminder: please sign your agreement
When: Two days before the signing deadline, once per booking. If the deadline passes with nothing signed or paid, no email goes out and the date hold is released.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Reminder: please sign your agreement by [deadline]

Hi [Name],

A quick reminder: your North Star House rental agreement is still waiting for your signature. Your date is on a soft hold until [deadline]. If the agreement is not signed by then, the hold is released and the date becomes available to others.

To sign, open your event page and enter your venue code ([venue code]):
[event page link]

You will receive a verification code at this email address when you are ready to sign.

If you have any questions or need more time, just reply to this email and we will help.

North Star House$nsh$),
  (19, 'Booking and agreement', 'Automatic', $nsh$Your date is secured (one signature still missing)
When: Instead of the reminder above, when a payment is already in but a signature is still missing.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Your date is secured

Hi [Name],

Your wedding date at North Star House is confirmed, and your deposit has been received. Thank you!

We're just waiting on one more signature to complete your contract. When you have a moment, you can sign here (your venue code is [venue code]):
[event page link]

Warmly,
North Star House$nsh$),
  (20, 'Payments', 'By hand', $nsh$Payment reminder
When: When staff press the reminder button on a late payment. The Portal keeps a record and shows when the last reminder went out. There are no automatic payment-due or late-payment emails, and no "payment received" email (PayPal sends its own receipt).
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Payment reminder from North Star House

[Headline: Payment reminder]

Hi [First name],

A quick reminder that your North Star House payment of [amount] was due on [due date]. When you have a moment, please use the link below to make your payment.

Pay your invoice on your client portal: [link]
Your venue code: [venue code]

If you have any questions or need help accessing your invoice, just reply to this email and we'll be happy to help.

Thanks,
The North Star House Venue Team$nsh$),
  (21, 'Before the event', 'Automatic', $nsh$Rehearsal offer
When: Three months before a confirmed wedding, if the day before is free and a rehearsal price is set. One offer per wedding. If the day is not free, it is never offered later.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Your Wedding Rehearsal at North Star House

[Headline: Your Wedding Rehearsal at North Star House]

Hi [First names]!

Your wedding at North Star House is getting closer, and we wanted to let you know that the day before your wedding, [date], is currently available for a rehearsal!

If you'd like a little extra time at the venue to walk through your ceremony, setup tables & chairs the day before your wedding, or host a rehearsal dinner, you can add this in your client portal.

[Card2] Rehearsal Details|Date: [date]|Rental duration: [duration]|Price: [price]

Interested? Simply log in to your client portal and select Add Rehearsal to My Wedding to request the additional rental.

[Button: Go to My Client Portal]

The North Star House Team$nsh$),
  (22, 'Before the event', 'Automatic', $nsh$Your wedding rehearsal is added
When: Right away, when the couple adds a rehearsal from their client portal.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Your Wedding Rehearsal Is Added

[Headline: Your Rehearsal Is Added]

Hi [First names]!

Your rehearsal at North Star House is confirmed for [date, duration and price].

It has been added to your wedding invoice as its own payment. You can see your updated balance and payment schedule in your client portal.

[Button: View Your Client Portal]$nsh$),
  (23, 'Before the event', 'Automatic', $nsh$Extra hours added
When: Right away, when the couple adds extra hours to their rental day from the client portal. The assigned site manager and the venue team get their own notice.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Extra Hours Added to Your Rental Day

[Headline: Extra Hours Added]

Hi [First names]!

We've added [number] extra hour(s) to your rental day on [event date]. Your expected time on site is now [time on site].

[Amount] has been added to your invoice as its own payment. You'll see the updated balance on your client portal.

[Button: View Your Client Portal]$nsh$),
  (24, 'Before the event', 'Automatic', $nsh$Sixty days before: questionnaire, insurance and brick
When: 60 days before the event date. Weddings only. Sent when the booking is confirmed (booked, or booking with a fully signed agreement).
From: The Venue Team <venue@northstarhouse.org>
---
Subject: A few things before your big day, [First name]!

Hi [First name],

Your wedding date is coming up! To help us prepare, please visit your event page and enter your venue code: [venue code] (that's your wedding date).

On your event page you can:
1. Fill out our Wedding Day Questionnaire
2. Upload your $1M liability insurance certificate
3. Choose the wording for your wedding brick (3 lines, up to 20 characters each)

Your event page: [event page link]

Thank you!
The North Star House Venue Team$nsh$),
  (25, 'Before the event', 'Automatic', $nsh$Thirty days before: reminder
When: 30 days before the event, only if the questionnaire is still not in and the 60-day email went out at least 7 days ago.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: Reminder: your wedding details are due, [First name]

Hi [First name],

Your wedding is now about 30 days away, and we haven't received your Wedding Day Questionnaire yet. Please visit your event page and enter your venue code: [venue code] (that's your wedding date).

On your event page you can:
1. Fill out our Wedding Day Questionnaire
2. Upload your $1M liability insurance certificate (due one month before your wedding)
3. Choose the wording for your wedding brick (3 lines, up to 20 characters each)

Your event page: [event page link]

If you've already finished everything, thank you, and please disregard this note.

The North Star House Venue Team$nsh$),
  (26, 'After the event', 'Automatic', $nsh$How was your wedding day?
When: Seven days after the wedding is marked Completed (the day after the event date).
From: The Venue Team <venue@northstarhouse.org>
---
Subject: How Was Your Wedding Day?

Hi [First name],

Thank you for choosing North Star House for your wedding! It was a joy to be a small part of such a meaningful day, and we hope you're enjoying this first chapter of married life together.

When you've had a little time to settle in, we'd love to hear how everything felt from your perspective. What did you love? Was there anything we could have made easier? Your honest feedback means a lot to our team and helps us care for the couples who celebrate here after you.

Tell Us About Your Day: [feedback link]

Wishing you both so much happiness,
The North Star House Team$nsh$),
  (27, 'After the event', 'Automatic', $nsh$How was your event?
When: The same timing, for other events that have an event type. Memorials and records with no event type do not get it. If there is no reply after 30 days the record is archived, with no email.
From: The Venue Team <venue@northstarhouse.org>
---
Subject: How Was Your Event at North Star House?

Hi [First name],

Thank you for celebrating with us! Every rental at North Star House goes toward the ongoing restoration and preservation of this historic estate, and we are so grateful you chose to hold your event here.

We'd love to hear how it went. What worked well? Was there anything we could have made easier? Your honest feedback means a lot to our team and helps us care for the groups who gather here after you.

Tell Us About Your Event: [feedback link]

With gratitude,
The North Star House Team$nsh$)
) as v(position, stage, mode, body);
