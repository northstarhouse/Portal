-- Journal: each scheduled post sets its own one-time timer (pg_cron job "publish-post-<id>") when it is saved, and the timer removes
-- itself once the post is live. No recurring check. Applied as migration schedule_site_posts.
create or replace function public.run_scheduled_post(p_id uuid) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare done boolean := false; still boolean;
begin
  update public.site_posts
     set status = 'published', published_at = coalesce(scheduled_for, now()), scheduled_for = null
   where id = p_id and status = 'scheduled' and scheduled_for is not null and scheduled_for <= now();
  done := found;
  select exists(select 1 from public.site_posts where id = p_id and status = 'scheduled') into still;
  -- Finished (published now, or the post was changed/deleted): remove the timer. Not due yet (cron has no year): keep it for next time.
  if done or not still then
    perform cron.unschedule('publish-post-' || p_id::text) where exists (select 1 from cron.job where jobname = 'publish-post-' || p_id::text);
  end if;
end $$;

create or replace function public.schedule_site_post(p_id uuid, p_when timestamptz) returns void
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare nm text := 'publish-post-' || p_id::text; u timestamp;
begin
  perform cron.unschedule(nm) where exists (select 1 from cron.job where jobname = nm);
  if p_when is null or p_when <= now() then return; end if;
  u := p_when at time zone 'UTC';
  perform cron.schedule(nm,
    format('%s %s %s %s *', extract(minute from u)::int, extract(hour from u)::int, extract(day from u)::int, extract(month from u)::int),
    format('select public.run_scheduled_post(%L)', p_id));
end $$;

revoke all on function public.run_scheduled_post(uuid) from public, anon, authenticated;
revoke all on function public.schedule_site_post(uuid, timestamptz) from public, anon, authenticated;
