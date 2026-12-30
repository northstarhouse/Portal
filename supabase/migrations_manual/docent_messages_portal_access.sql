-- Applied (migration docent_messages_portal_access + cron job docent-inbox-autosync).
-- Docent tour requests in the Portal show the email exchange with each requester.
create policy docent_messages_portal_select on public.docent_messages for select to anon, authenticated using (has_valid_app_session());
create policy docent_messages_portal_insert on public.docent_messages for insert to anon, authenticated with check (has_valid_app_session());
-- every 15 minutes: select cron.schedule('docent-inbox-autosync', '*/15 * * * *', ... docent-inbox {"action":"autosync"} ...);
