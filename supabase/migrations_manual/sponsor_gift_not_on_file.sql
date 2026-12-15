-- A sponsor's gift is a gift (a "Sponsor In-Kind" contribution row), not text on the sponsor's file.
-- Before this, a donation marked Sponsorship wrote the amount and date onto the sponsor's file ("Donation", "Fair Market Value",
-- "Date Recieved") and added no gift row, so a sponsor who came in through a donation showed $0 and no gift in the Portal.
-- Now: the sponsor is created (or matched) with contact details only, and the donation is added to that sponsor as a gift row,
-- linked to the donation (donations.sponsor_inkind_id) so Finance still counts the money once. Changing the donation's amount
-- changes the linked gift. An identical gift row already on the sponsor (same day and amount, not linked to a donation) is
-- linked instead of adding a second one. Safe to re-run.
create or replace function public.sync_sponsorship_donation() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_email text; v_biz text; v_contact text; v_sid bigint; v_norm text;
        v_ik bigint; v_cash boolean; v_val numeric; v_desc text;
begin
  if new.type is distinct from 'Sponsorship' then return new; end if;
  select formal_name, lower(nullif(btrim(email), '')) into v_name, v_email from donors where id = new.donor_id;
  if v_name is null then return new; end if;
  if position('/' in v_name) > 0 then v_contact := btrim(split_part(v_name, '/', 1)); v_biz := btrim(substr(v_name, position('/' in v_name) + 1));
  else v_contact := ''; v_biz := btrim(v_name); end if;
  v_norm := regexp_replace(lower(v_biz), '[^a-z0-9]', '', 'g');
  v_sid := new.sponsor_id;
  if v_sid is null or not exists (select 1 from "Sponsors" where id = v_sid) then
    v_sid := null;
    select id into v_sid from "Sponsors" where regexp_replace(lower("Business Name"), '[^a-z0-9]', '', 'g') = v_norm order by id limit 1;
    if v_sid is null and v_email is not null then select id into v_sid from "Sponsors" where lower(btrim("Email Address")) = v_email order by id limit 1; end if;
  end if;
  if v_sid is null then
    -- a new sponsor starts with contact details only; the gift goes in as a gift row below
    insert into "Sponsors" ("Business Name", "Main Contact", "Area Supported", "Email Address", "Acknowledged", sponsor_status)
    values (v_biz, v_contact, 'General', coalesce(v_email, ''), false, 'current') returning id into v_sid;
  else
    update "Sponsors" set sponsor_status = 'current' where id = v_sid;
  end if;
  if new.sponsor_id is distinct from v_sid or new.acknowledgment_type is null then update donations set sponsor_id = v_sid, acknowledgment_type = coalesce(acknowledgment_type, 'Sponsorship') where id = new.id; end if;

  -- the gift
  v_cash := coalesce(new.amount, 0) > 0;
  v_val := case when v_cash then new.amount else new.in_kind_value end;
  if new.sponsor_inkind_id is not null then
    if tg_op = 'UPDATE' and v_val is not null and new.amount is distinct from old.amount then
      update "Sponsor In-Kind" set value = v_val where id = new.sponsor_inkind_id;
    end if;
  elsif coalesce(v_val, 0) > 0 then
    select ik.id into v_ik from "Sponsor In-Kind" ik
      where ik.sponsor_id = v_sid and ik.date = new.date and ik.value = v_val
        and not exists (select 1 from donations d2 where d2.sponsor_inkind_id = ik.id)
      order by ik.id limit 1;
    if v_ik is null then
      v_desc := coalesce(nullif(btrim(case when v_cash then new.donation_notes else new.in_kind_description end), ''), case when v_cash then 'Sponsorship' else 'In-kind sponsorship' end);
      insert into "Sponsor In-Kind" (sponsor_id, description, date, value, contribution_type)
      values (v_sid, v_desc, new.date, v_val, case when v_cash then 'Monetary Value' else 'In-Kind (Work)' end) returning id into v_ik;
    end if;
    update donations set sponsor_inkind_id = v_ik where id = new.id;
  end if;
  return new;
exception when others then
  raise warning 'sync_sponsorship_donation failed for donations.id=%: %', new.id, sqlerrm;
  return new;
end $$;

-- ==== backfill ====
-- Sponsorship donations that have a sponsor but no gift row yet get one now, and the amount and date the old sync wrote onto
-- the sponsor's file for that same donation are cleared (only when they match that donation exactly).
do $$
declare d record; v_ik bigint; v_cash boolean; v_val numeric; v_amt text; v_date text;
begin
  for d in
    select * from donations
    where type = 'Sponsorship' and sponsor_id is not null and sponsor_inkind_id is null
      and (coalesce(amount, 0) > 0 or coalesce(in_kind_value, 0) > 0)
    order by date, id
  loop
    v_cash := coalesce(d.amount, 0) > 0;
    v_val := case when v_cash then d.amount else d.in_kind_value end;
    select ik.id into v_ik from "Sponsor In-Kind" ik
      where ik.sponsor_id = d.sponsor_id and ik.date = d.date and ik.value = v_val
        and not exists (select 1 from donations d2 where d2.sponsor_inkind_id = ik.id)
      order by ik.id limit 1;
    if v_ik is null then
      insert into "Sponsor In-Kind" (sponsor_id, description, date, value, contribution_type)
      values (d.sponsor_id,
              coalesce(nullif(btrim(case when v_cash then d.donation_notes else d.in_kind_description end), ''), case when v_cash then 'Sponsorship' else 'In-kind sponsorship' end),
              d.date, v_val, case when v_cash then 'Monetary Value' else 'In-Kind (Work)' end) returning id into v_ik;
    end if;
    update donations set sponsor_inkind_id = v_ik where id = d.id;
    v_amt := '$' || regexp_replace(d.amount::text, '\.00$', '');
    v_date := to_char(d.date, 'FMMM/FMDD/YYYY');
    update "Sponsors" set "Donation" = '', "Fair Market Value" = '', "Date Recieved" = ''
      where id = d.sponsor_id and btrim(coalesce("Donation", '')) = v_amt and btrim(coalesce("Fair Market Value", '')) = v_amt and btrim(coalesce("Date Recieved", '')) = v_date;
  end loop;
end $$;
