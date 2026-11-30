-- Staff can read which inquiries got the 48-hour follow-up email (for the steps boxes on the Inquiries page). Safe to re-run.
alter table public.inquiry_followups enable row level security;
drop policy if exists "staff read followups" on public.inquiry_followups;
create policy "staff read followups" on public.inquiry_followups for select to anon, authenticated using (public.has_valid_app_session());
grant select on public.inquiry_followups to anon, authenticated;
