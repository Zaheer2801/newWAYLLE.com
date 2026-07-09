-- Schedules the discover-jobs edge function every 12h. verify_jwt is disabled
-- for that function (see supabase/config.toml), so no auth header is needed here.
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'discover-jobs-every-12h',
  '0 */12 * * *',
  $$
  select net.http_post(
    url := 'https://nlugyrvgrcjrouhsepfe.supabase.co/functions/v1/discover-jobs',
    headers := '{"Content-Type": "application/json"}'::jsonb
  ) as request_id;
  $$
);
