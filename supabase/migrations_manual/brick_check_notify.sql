-- A website brick order where the buyer chose "pay by check" emails the Fundraising team (form-submission-notify).
-- Orders that go on to PayPal do not fire it. Adds the brick form to the existing insert trigger; safe to re-run.
drop trigger if exists form_submission_notify on public.nsh_form_responses;
create trigger form_submission_notify after insert on public.nsh_form_responses
  for each row when (
    new.form_id = '7bad29bb-eb90-495d-b4fd-9ebc0f3f34ff'
    or (new.form_id = '4ae24bac-f327-44fe-bb63-0db137df952f' and lower(coalesce(new.answers->>'payment_method', '')) = 'check')
  ) execute function public.trg_form_submission_notify();
