-- Run once: supabase db query --linked -f Claude/north-star-portal/supabase/migrations_manual/gift_inquiries.sql
-- Gift inquiries (offers of furnishings, art or collected pieces): one record per offer, so there is a record of every gift.
-- Entered by hand in Admin > Gift Inquiries, or filled in automatically whenever someone submits the website's
-- "Gift Acceptance Form" (nsh_form_responses, form 6acc198e-...). Safe to re-run.
create table if not exists gift_inquiries (
  id                   uuid default gen_random_uuid() primary key,
  form_response_id     uuid unique,
  source               text not null default 'manual',      -- 'online' (website form) or 'manual'
  donor_name           text,
  contact_info         text,
  date_of_offer        date,
  items_offered        text,
  provenance           text,
  preferred_timeline   text,
  special_considerations text,
  public_ack           text,
  unused_pref          text,
  additional_notes     text,
  status               text not null default 'New',          -- New, Acknowledged, Under review, Accepted, Declined, Received
  decision_date        date,
  decision_notes       text,
  entered_by           text,
  created_at           timestamptz default now()
);

-- The paper form also carries a signature, and a photo or scan of the signed page can be attached.
alter table gift_inquiries add column if not exists signature text;
alter table gift_inquiries add column if not exists form_image_url text;

alter table gift_inquiries enable row level security;
drop policy if exists "public read" on gift_inquiries;
drop policy if exists "public insert" on gift_inquiries;
drop policy if exists "public update" on gift_inquiries;
drop policy if exists "public delete" on gift_inquiries;
create policy "public read"   on gift_inquiries for select using (true);
create policy "public insert" on gift_inquiries for insert with check (true);
create policy "public update" on gift_inquiries for update using (true);
create policy "public delete" on gift_inquiries for delete using (true);

-- Copies one website submission into gift_inquiries.
create or replace function public.copy_gift_response(r public.nsh_form_responses)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a jsonb := coalesce(r.answers, '{}'::jsonb);
  d date;
begin
  begin d := nullif(btrim(a ->> 'date_of_offer'), '')::date; exception when others then d := null; end;
  insert into public.gift_inquiries (form_response_id, source, donor_name, contact_info, date_of_offer, items_offered, provenance,
      preferred_timeline, special_considerations, public_ack, unused_pref, additional_notes, created_at)
  values (r.id, 'online', nullif(btrim(a ->> 'donor_name'), ''), nullif(btrim(a ->> 'contact_info'), ''), coalesce(d, (r.created_at at time zone 'America/Los_Angeles')::date),
      nullif(btrim(a ->> 'items_offered'), ''), nullif(btrim(a ->> 'provenance'), ''), nullif(btrim(a ->> 'preferred_timeline'), ''),
      nullif(btrim(a ->> 'special_considerations'), ''), nullif(btrim(a ->> 'public_ack'), ''), nullif(btrim(a ->> 'unused_pref'), ''),
      nullif(btrim(a ->> 'additional_notes'), ''), r.created_at)
  on conflict (form_response_id) do nothing;
end;
$$;

create or replace function public.trg_gift_response()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.form_id = '6acc198e-1070-48d3-91b4-7f80295304c8' then
    perform public.copy_gift_response(new);
  end if;
  return new;
end;
$$;

drop trigger if exists gift_response_copy on public.nsh_form_responses;
create trigger gift_response_copy after insert on public.nsh_form_responses
  for each row execute function public.trg_gift_response();

-- Anything already submitted through the form.
do $$
declare r public.nsh_form_responses;
begin
  for r in select * from public.nsh_form_responses where form_id = '6acc198e-1070-48d3-91b4-7f80295304c8' loop
    perform public.copy_gift_response(r);
  end loop;
end $$;

notify pgrst, 'reload schema';
