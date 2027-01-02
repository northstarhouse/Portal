-- 48-hour inquiry follow-up: every website inquiry (wedding, event, memorial, nonprofit) sets its own one-time timer (pg_cron job
-- "inqfu-<response id>") for 48 hours after it arrives, instead of the function checking four times a day. The timer calls
-- send-inquiry-followups for just that inquiry (the function re-checks: handled, already emailed, tour booked/requested, already a client).
-- If the send fails it tries again 1 hour and then 5 hours later; once the email is sent (or the inquiry is handled/gone) the timer removes itself.
-- Applied as migration inquiry_followup_timers. The old 4-a-day job "send-inquiry-followups" was removed.
create or replace function public.run_inquiry_followup(p_id uuid, p_attempt int) returns void
language plpgsql security definer set search_path to 'public', 'extensions', 'pg_temp' as $$
declare nm text := 'inqfu-' || p_id::text; done boolean; nxt timestamp;
begin
  select exists (select 1 from public.inquiry_followups where response_id = p_id)
      or not exists (select 1 from public.nsh_form_responses where id = p_id)
      or exists (select 1 from public.nsh_form_responses where id = p_id and (status = 'handled' or archived_at is not null))
    into done;
  if done then
    perform cron.unschedule(nm) where exists (select 1 from cron.job where jobname = nm);
    return;
  end if;
  perform net.http_post(
    url := 'https://uvzwhhwzelaelfhfkvdb.supabase.co/functions/v1/send-inquiry-followups',
    headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', 'sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do', 'Authorization', 'Bearer sb_publishable_EbFMfEbyEp3gASl-GZm3tQ_LnPEe5do'),
    body := jsonb_build_object('ids', jsonb_build_array(p_id::text)),
    timeout_milliseconds := 30000);
  if p_attempt >= 3 then
    perform cron.unschedule(nm) where exists (select 1 from cron.job where jobname = nm);
    return;
  end if;
  nxt := (now() + case p_attempt when 1 then interval '1 hour' else interval '5 hours' end) at time zone 'UTC';
  perform cron.schedule(nm, format('%s %s %s %s *', extract(minute from nxt)::int, extract(hour from nxt)::int, extract(day from nxt)::int, extract(month from nxt)::int),
    format('select public.run_inquiry_followup(%L, %s)', p_id, p_attempt + 1));
end $$;

create or replace function public.set_inquiry_followup_timer(p_id uuid, p_when timestamptz) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare nm text := 'inqfu-' || p_id::text; u timestamp := p_when at time zone 'UTC';
begin
  perform cron.schedule(nm, format('%s %s %s %s *', extract(minute from u)::int, extract(hour from u)::int, extract(day from u)::int, extract(month from u)::int),
    format('select public.run_inquiry_followup(%L, 1)', p_id));
end $$;

create or replace function public.trg_inquiry_followup_timer() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  -- Only brand-new inquiries (an import or backfill of old rows does not start timers).
  if NEW.created_at > now() - interval '1 hour' then
    perform public.set_inquiry_followup_timer(NEW.id, NEW.created_at + interval '48 hours');
  end if;
  return NEW;
end $$;

drop trigger if exists inquiry_followup_timer on public.nsh_form_responses;
create trigger inquiry_followup_timer after insert on public.nsh_form_responses
  for each row when (NEW.form_id in (
    '1eea2137-f94d-414b-a977-4ed622214580', 'a87b86b0-94cd-4d28-b57e-00b79b5f1fee', '5b886667-5230-4866-9874-7bc0dcdb3320',
    'cd8f1e9f-06c5-4369-8b66-3498aff31465', '952bc156-e89d-4790-814d-d2c2e9738a8b', 'e8cc69a1-1693-4fb4-8518-b8bb486dd055'))
  execute function public.trg_inquiry_followup_timer();

revoke all on function public.run_inquiry_followup(uuid, int) from public, anon, authenticated;
revoke all on function public.set_inquiry_followup_timer(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.trg_inquiry_followup_timer() from public, anon, authenticated;
