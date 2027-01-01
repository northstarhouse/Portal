-- Journal: scheduled posts go live on their own. Every 5 minutes any "scheduled" post whose time has come becomes "published"
-- (the website only shows published posts). Applied as migration publish_due_site_posts.
create or replace function public.publish_due_site_posts() returns integer
language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare n integer;
begin
  update public.site_posts
     set status = 'published', published_at = coalesce(scheduled_for, now()), scheduled_for = null
   where status = 'scheduled' and scheduled_for is not null and scheduled_for <= now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.publish_due_site_posts() from public, anon, authenticated;
select cron.schedule('publish-due-site-posts', '*/5 * * * *', $cron$select public.publish_due_site_posts();$cron$);
