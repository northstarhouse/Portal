-- Sponsor expiry. A sponsor's year runs from their most recent gift. Entering a gift (any insert/update/delete on "Sponsor In-Kind")
-- sets Sponsors.sponsor_expires_on = latest gift + 1 year and schedules ONE cron job, "sponsor-expiry-<id>", for that day (15:30 UTC).
-- The sponsor-expiry function then moves the sponsor to Past, removes them from the website, emails development@, and removes the job.
-- No daily checking. Applied to the live database as migrations "sponsor_expiry_columns" and "sponsor_expiry_per_sponsor_jobs".
ALTER TABLE "Sponsors" ADD COLUMN IF NOT EXISTS sponsor_expired_on date;        -- the day the job expired them (cleared on renewal)
ALTER TABLE "Sponsors" ADD COLUMN IF NOT EXISTS sponsor_followup_done_on date;  -- set when someone marks "followed up"
ALTER TABLE "Sponsors" ADD COLUMN IF NOT EXISTS sponsor_expires_on date;        -- latest gift + 1 year
-- functions public.refresh_sponsor_expiry(bigint), public.unschedule_sponsor_expiry(bigint) and trigger sponsor_gift_expiry: see the migration in the database.
