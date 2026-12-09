-- Keeps a sponsor's mailing address and email and their donor record (the one the acknowledgment letters and envelopes use)
-- the same, both ways: edit it on the Sponsors page and the donor updates; edit it on the donor and the Sponsors page updates.
-- The donor is found through the sponsor's gifts (donations.sponsor_id), or by the same business name.
-- Only runs when the address/email is actually added or changed, and never blanks a donor field. Safe to re-run.

-- "180 Litton Drive, Grass Valley, CA 95945", "PO Box 17 Grass Valley, CA 95945", "12461 La Barr Meadows Rd Grass Valley, CA 95949"
create or replace function public.split_us_address(a text, out line1 text, out city text, out st text, out zip text)
language plpgsql immutable as $$
declare t text; m text[]; head text; po text[]; i int;
begin
  t := regexp_replace(trim(coalesce(a, '')), '\s+', ' ', 'g');
  line1 := nullif(t, '');
  if t = '' then return; end if;
  m := regexp_match(t, '^(.*?)[,\s]+([A-Za-z]{2})\.?,?\s+(\d{5})(?:-\d{4})?$');
  if m is null then return; end if;
  st := upper(m[2]); zip := m[3]; head := regexp_replace(m[1], ',\s*$', '');
  if position(',' in head) > 0 then
    i := length(head) - position(',' in reverse(head)) + 1;
    line1 := trim(left(head, i - 1)); city := trim(substr(head, i + 1));
  else
    po := regexp_match(head, '^((?:P\.?\s*O\.?\s*Box)\s*\d+)\s+(.+)$', 'i');
    if po is not null then line1 := po[1]; city := po[2]; else line1 := head; city := null; end if;
  end if;
end $$;

create or replace function public.mirror_sponsor_contact_to_donor() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_addr text; v_mail text; p record;
begin
  if pg_trigger_depth() > 1 then return new; end if; -- the other direction's own update: do not bounce back
  v_addr := nullif(trim(coalesce(new."Mailing Address", '')), '');
  v_mail := lower(nullif(trim(coalesce(new."Email Address", '')), ''));
  if v_addr is null and v_mail is null then return new; end if;
  if tg_op = 'UPDATE' and new."Mailing Address" is not distinct from old."Mailing Address" and new."Email Address" is not distinct from old."Email Address" then return new; end if;
  select * into p from public.split_us_address(v_addr);
  update donors o set
      mailing_address_line1 = case when v_addr is not null then p.line1 else o.mailing_address_line1 end,
      mailing_address_line2 = case when v_addr is not null then null else o.mailing_address_line2 end,
      mailing_city = case when v_addr is not null then p.city else o.mailing_city end,
      mailing_state = case when v_addr is not null then p.st else o.mailing_state end,
      mailing_zip = case when v_addr is not null then p.zip else o.mailing_zip end,
      address = case when v_addr is not null then v_addr else o.address end,
      email = coalesce(v_mail, o.email)
   where o.id in (select donor_id from donations where sponsor_id = new.id)
      or lower(trim(o.formal_name)) = lower(trim(new."Business Name"));
  return new;
exception when others then
  raise warning 'mirror_sponsor_contact_to_donor failed for Sponsors.id=%: %', new.id, sqlerrm;
  return new;
end $$;

drop trigger if exists trg_mirror_sponsor_contact_to_donor on public."Sponsors";
create trigger trg_mirror_sponsor_contact_to_donor after insert or update of "Mailing Address", "Email Address" on public."Sponsors"
  for each row execute function public.mirror_sponsor_contact_to_donor();

-- The other way: the donor's address or email changed, so the sponsor listing follows.
create or replace function public.mirror_donor_contact_to_sponsor() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_addr text; v_mail text;
begin
  if pg_trigger_depth() > 1 then return new; end if;
  if tg_op = 'UPDATE' and new.mailing_address_line1 is not distinct from old.mailing_address_line1 and new.mailing_address_line2 is not distinct from old.mailing_address_line2
     and new.mailing_city is not distinct from old.mailing_city and new.mailing_state is not distinct from old.mailing_state and new.mailing_zip is not distinct from old.mailing_zip
     and new.email is not distinct from old.email then return new; end if;
  v_addr := nullif(concat_ws(', ', nullif(trim(concat_ws(' ', new.mailing_address_line1, new.mailing_address_line2)), ''), nullif(trim(coalesce(new.mailing_city, '')), ''), nullif(trim(concat_ws(' ', new.mailing_state, new.mailing_zip)), '')), '');
  v_mail := nullif(trim(coalesce(new.email, '')), '');
  if v_addr is null and v_mail is null then return new; end if;
  update "Sponsors" s set
      "Mailing Address" = case when v_addr is not null then v_addr else s."Mailing Address" end,
      "Email Address" = case when v_mail is not null and lower(coalesce(s."Email Address", '')) is distinct from lower(v_mail) then v_mail else s."Email Address" end
   where (s.id in (select sponsor_id from donations where donor_id = new.id and sponsor_id is not null) or lower(trim(s."Business Name")) = lower(trim(new.formal_name)))
     and (s."Mailing Address" is distinct from coalesce(v_addr, s."Mailing Address")
          or (v_mail is not null and lower(coalesce(s."Email Address", '')) is distinct from lower(v_mail)));
  return new;
exception when others then
  raise warning 'mirror_donor_contact_to_sponsor failed for donors.id=%: %', new.id, sqlerrm;
  return new;
end $$;

drop trigger if exists trg_mirror_donor_contact_to_sponsor on public.donors;
create trigger trg_mirror_donor_contact_to_sponsor after update of mailing_address_line1, mailing_address_line2, mailing_city, mailing_state, mailing_zip, email on public.donors
  for each row execute function public.mirror_donor_contact_to_sponsor();
