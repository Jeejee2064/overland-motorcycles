-- Post-rental thank-you email (sent the day after end_date by
-- app/api/cron/followup-emails/route.js). Run once in the Supabase SQL editor.
alter table public.bookings
  add column if not exists followup_sent_at timestamptz;
