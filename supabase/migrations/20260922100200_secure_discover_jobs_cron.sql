-- QA audit finding S-06 / BUG-08: discover-jobs had verify_jwt=false (so
-- pg_cron can call it with no user session) but performed NO check at all
-- on the caller — meaning anyone on the internet could POST to its public
-- URL and trigger a full watchlist scrape, burning paid Firecrawl/Gemini
-- quota on demand, unbounded by the intended 12h cadence.
--
-- Fix: a shared secret, generated once and stored in both Supabase Vault
-- (read here, by the cron job) and the discover-jobs function's own
-- CRON_SECRET env var (compared against the incoming x-cron-secret header
-- in supabase/functions/discover-jobs/index.ts). Only someone who can set
-- Edge Function secrets on this project can make the two match.
--
-- MANUAL STEP REQUIRED before/after applying this migration — this
-- generates the secret value but cannot set it on the Edge Function for
-- you (no Supabase CLI/dashboard access from this environment):
--   1. Note the secret this migration generates (or generate your own
--      random 32+ char value and adjust the vault.create_secret call below
--      before running it).
--   2. Set the SAME value as the discover-jobs function's CRON_SECRET
--      secret: `supabase secrets set CRON_SECRET=<value> --project-ref nlugyrvgrcjrouhsepfe`
--      or via Project Settings > Edge Functions > discover-jobs > Secrets
--      in the Supabase dashboard.

select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'discover_jobs_cron_secret',
  'Shared secret so only the pg_cron schedule (not arbitrary internet callers) can trigger discover-jobs. Must match the CRON_SECRET Edge Function secret.'
);

select cron.unschedule('discover-jobs-every-12h');

select cron.schedule(
  'discover-jobs-every-12h',
  '0 */12 * * *',
  $$
  select net.http_post(
    url := 'https://nlugyrvgrcjrouhsepfe.supabase.co/functions/v1/discover-jobs',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'discover_jobs_cron_secret')
    )
  ) as request_id;
  $$
);
