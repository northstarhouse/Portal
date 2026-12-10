-- Run once: supabase db query --linked -f Claude/north-star-portal/supabase/migrations_manual/reimbursement_form_drive.sql
-- Whenever a reimbursement is added (from the Portal or the Volunteer Hub), or its receipts / details change, ask the
-- reimbursement-form function to (re)build the filled-in "North Star House Reimbursement Form" in Google Drive with the
-- receipts copied beside it. Never blocks saving. Safe to re-run.
create or replace function public.trg_reimbursement_form_drive()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if coalesce(new.needs_reimbursement, false) then
    perform net.http_post(
      url := 'https://uvzwhhwzelaelfhfkvdb.supabase.co/functions/v1/reimbursement-form',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do', 'Authorization', 'Bearer sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do'),
      body := jsonb_build_object('id', new.id),
      timeout_milliseconds := 55000
    );
  end if;
  return new;
exception when others then
  return new;
end;
$$;

drop trigger if exists reimbursement_form_drive_ins on public."Op Budget";
create trigger reimbursement_form_drive_ins
  after insert on public."Op Budget"
  for each row execute function public.trg_reimbursement_form_drive();

drop trigger if exists reimbursement_form_drive_upd on public."Op Budget";
create trigger reimbursement_form_drive_upd
  after update of receipt_url, amount, description, area, event_name, purchased_by, volunteer_name, date, notes, needs_reimbursement on public."Op Budget"
  for each row
  when (new.needs_reimbursement is true)
  execute function public.trg_reimbursement_form_drive();
