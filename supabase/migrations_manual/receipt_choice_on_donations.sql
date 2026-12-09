-- How a website donor wants their tax receipt (email or mail) and where it goes, kept on the donation record itself.
-- The website saves receipt_method / mail_line1 / mail_line2 / mail_city / mail_state / mail_zip in ticket_orders.answers.
-- This copies them onto the donation made from that order, and fills the donor's email and mailing address
-- when those are empty. It never overwrites an address or email already on the donor. Safe to re-run.
alter table public.donations add column if not exists receipt_method text;
alter table public.donations add column if not exists receipt_email text;
alter table public.donations add column if not exists receipt_address text;

create or replace function public.apply_receipt_choice() returns trigger
language plpgsql security definer set search_path = public as $$
declare m text; a jsonb; v_email text; v_addr text; l1 text; l2 text; c text; st text; z text; v_donor uuid;
begin
  a := coalesce(new.answers, '{}'::jsonb);
  m := lower(nullif(trim(a->>'receipt_method'), ''));
  if m is null or m not in ('email','mail') then return new; end if;
  v_email := lower(nullif(trim(coalesce(new.buyer_email, new.paypal_payer_email, '')), ''));
  l1 := nullif(trim(a->>'mail_line1'), ''); l2 := nullif(trim(a->>'mail_line2'), '');
  c := nullif(trim(a->>'mail_city'), ''); st := nullif(trim(a->>'mail_state'), ''); z := nullif(trim(a->>'mail_zip'), '');
  v_addr := nullif(concat_ws(', ', concat_ws(', ', l1, l2), concat_ws(', ', c, nullif(concat_ws(' ', st, z), ''))), '');
  update donations set receipt_method = m,
         receipt_email = case when m = 'email' then v_email else receipt_email end,
         receipt_address = case when m = 'mail' then v_addr else receipt_address end
   where source_ticket_order_id = new.id;
  select donor_id into v_donor from donations where source_ticket_order_id = new.id limit 1;
  if v_donor is not null then
    if v_email is not null then
      update donors set email = v_email where id = v_donor and coalesce(trim(email), '') = '';
    end if;
    if l1 is not null then
      update donors set mailing_address_line1 = l1, mailing_address_line2 = l2, mailing_city = c, mailing_state = st, mailing_zip = z
       where id = v_donor and coalesce(trim(mailing_address_line1), '') = '';
    end if;
  end if;
  return new;
exception when others then
  raise warning 'apply_receipt_choice failed for ticket_orders.id=%: %', new.id, sqlerrm;
  return new;
end $$;

-- named to sort after the triggers that create the donation, so the donation exists when this runs
drop trigger if exists trg_zz_apply_receipt_choice on public.ticket_orders;
create trigger trg_zz_apply_receipt_choice after insert or update of answers, status on public.ticket_orders
  for each row execute function public.apply_receipt_choice();
