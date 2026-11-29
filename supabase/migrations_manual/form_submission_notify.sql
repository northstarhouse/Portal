-- Every time the Women's History Month partner form is submitted, the form-submission-notify function emails a branded copy to the
-- Fundraising team. Fires once per new submission (insert only), never on edits.
create or replace function public.trg_form_submission_notify() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://uvzwhhwzelaelfhfkvdb.supabase.co/functions/v1/form-submission-notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do', 'Authorization', 'Bearer sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do'),
    body := jsonb_build_object('response_id', new.id),
    timeout_milliseconds := 30000
  );
  return null;
exception when others then
  raise warning 'form submission notify failed: %', sqlerrm;
  return null;
end;
$$;
drop trigger if exists form_submission_notify on public.nsh_form_responses;
create trigger form_submission_notify after insert on public.nsh_form_responses
  for each row when (new.form_id = '7bad29bb-eb90-495d-b4fd-9ebc0f3f34ff') execute function public.trg_form_submission_notify();
