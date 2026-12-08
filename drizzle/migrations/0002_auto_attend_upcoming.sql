-- Upcoming shows become attended automatically one day after their date, so
-- they count in stats without the user having to mark them by hand. Runs
-- hourly with pg_cron; the date is compared in UTC.
CREATE EXTENSION IF NOT EXISTS pg_cron;

CREATE OR REPLACE FUNCTION public.mark_past_upcoming_attended()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH moved AS (
    UPDATE public.concerts
    SET status = 'attended'
    WHERE status = 'upcoming'
      AND date <= (now() AT TIME ZONE 'utc')::date - 1
    RETURNING 1
  )
  SELECT count(*)::integer FROM moved;
$$;

REVOKE ALL ON FUNCTION public.mark_past_upcoming_attended() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('mark-past-upcoming-attended')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'mark-past-upcoming-attended');

SELECT cron.schedule(
  'mark-past-upcoming-attended',
  '5 * * * *',
  $$SELECT public.mark_past_upcoming_attended();$$
);

-- Catch up on shows that are already past.
SELECT public.mark_past_upcoming_attended();
