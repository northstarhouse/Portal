-- Sponsor expiry: a sponsor's year runs from their most recent gift. The daily sponsor-expiry job marks them Past,
-- removes them from the website Sponsors page, and emails development@. All their info is kept for renewal.
ALTER TABLE "Sponsors" ADD COLUMN IF NOT EXISTS sponsor_expired_on date;        -- the day the job expired them (cleared on renewal)
ALTER TABLE "Sponsors" ADD COLUMN IF NOT EXISTS sponsor_followup_done_on date;  -- set when someone marks "followed up"
-- Daily at 15:30 UTC (7:30 am Pacific): select cron.schedule('sponsor-expiry-daily', '30 15 * * *', $$ select net.http_post(url := 'https://uvzwhhwzelaelfhfkvdb.supabase.co/functions/v1/sponsor-expiry', headers := jsonb_build_object('Content-Type','application/json','apikey','<publishable key>'), body := '{}'::jsonb) $$);
