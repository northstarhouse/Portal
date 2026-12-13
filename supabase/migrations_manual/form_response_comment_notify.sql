-- A new comment or question on a Women's History Month partner request emails the Fundraising (Development) team,
-- except the person who wrote it, through form-submission-notify. Insert only. Safe to re-run.
create or replace function public.trg_form_response_comment_notify() returns trigger language plpgsql security definer set search_path = public, extensions as $$
begin
  perform net.http_post(
    url := 'https://uvzwhhwzelaelfhfkvdb.supabase.co/functions/v1/form-submission-notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do', 'Authorization', 'Bearer sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do'),
    body := jsonb_build_object('comment_id', new.id),
    timeout_milliseconds := 30000
  );
  return null;
exception when others then
  raise warning 'comment notify failed: %', sqlerrm;
  return null;
end;
$$;
drop trigger if exists form_response_comment_notify on public.form_response_comments;
create trigger form_response_comment_notify after insert on public.form_response_comments
  for each row when (new.form_id = '7bad29bb-eb90-495d-b4fd-9ebc0f3f34ff') execute function public.trg_form_response_comment_notify();
