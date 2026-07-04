-- Close a privilege-escalation hole: a signed-in user could previously
-- INSERT/UPDATE their own subscriptions row or UPDATE any promo_codes row
-- directly from the browser (Supabase client + anon key), setting their own
-- resume_limit/plan/status or a promo code's discount with no payment and
-- no server-side validation.
--
-- All subscription/promo mutations now happen server-side only, via:
--   - the existing signup trigger (handle_new_user_subscription)
--   - the redeem-promo-code edge function (service role)
--   - the dodo-webhook edge function (service role)
--   - the admin panel (already covered by separate admin-only policies)

DROP POLICY IF EXISTS "Users can update their own subscription" ON public.subscriptions;
DROP POLICY IF EXISTS "Users can insert their own subscription" ON public.subscriptions;
DROP POLICY IF EXISTS "Authenticated users can increment promo code usage" ON public.promo_codes;

-- A user should only ever have one subscription row. Enforce it so a stray
-- insert can't create a second row (which would also break the `.single()`
-- lookups the client relies on). Skipped if duplicates already exist so this
-- migration can't fail on deploy; check for dupes with:
--   SELECT user_id, count(*) FROM public.subscriptions GROUP BY user_id HAVING count(*) > 1;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.subscriptions GROUP BY user_id HAVING COUNT(*) > 1
  ) THEN
    ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_user_id_key UNIQUE (user_id);
  END IF;
END $$;

-- Idempotency ledger for payment webhooks: each provider event id is recorded
-- once, so a retried delivery can't grant credits twice. Service-role only —
-- no client policies, so RLS denies all client access by default.
CREATE TABLE public.processed_webhook_events (
  event_id TEXT PRIMARY KEY,
  processed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.processed_webhook_events ENABLE ROW LEVEL SECURITY;
