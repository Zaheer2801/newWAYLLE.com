-- Privacy & data-isolation upgrade for Waylle customer signups:
-- 1. Persist full CandidateProfile + modular feature toggles in public.profiles
-- 2. Add server-authoritative user_wallets (45 starter credits) + credit_ledger_entries with atomic spend RPC
-- 3. Tighten service_requests anonymous INSERT & remove broad authenticated SELECT on promo_codes
-- 4. Add ON DELETE CASCADE foreign keys so deleting auth.users erases customer PII completely

-- 1) Extend public.profiles with candidate & wallet preference columns
ALTER TABLE public.profiles
  ALTER COLUMN display_id SET DEFAULT ('WYL-' || UPPER(SUBSTR(gen_random_uuid()::text, 1, 8))),
  ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS linkedin_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS github_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS portfolio_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS visa_status TEXT DEFAULT 'us_citizen',
  ADD COLUMN IF NOT EXISTS sponsorship_required BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS years_of_experience INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS current_location TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS target_job_title TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS feature_toggles JSONB;

-- 2) Server-authoritative credit wallet & immutable ledger per user
CREATE TABLE IF NOT EXISTS public.user_wallets (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 45 CHECK (balance >= 0),
  total_spent INTEGER NOT NULL DEFAULT 0 CHECK (total_spent >= 0),
  applications_run INTEGER NOT NULL DEFAULT 0 CHECK (applications_run >= 0),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.user_wallets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own wallet" ON public.user_wallets;
CREATE POLICY "Users can view their own wallet"
  ON public.user_wallets FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can view all wallets" ON public.user_wallets;
CREATE POLICY "Admins can view all wallets"
  ON public.user_wallets FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.credit_ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('starter', 'topup', 'apply', 'gmail_send', 'eod_csv', 'refund')),
  delta INTEGER NOT NULL,
  balance_after INTEGER NOT NULL CHECK (balance_after >= 0),
  label TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.credit_ledger_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own ledger entries" ON public.credit_ledger_entries;
CREATE POLICY "Users can view their own ledger entries"
  ON public.credit_ledger_entries FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can view all ledger entries" ON public.credit_ledger_entries;
CREATE POLICY "Admins can view all ledger entries"
  ON public.credit_ledger_entries FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS idx_credit_ledger_entries_user_created
  ON public.credit_ledger_entries(user_id, created_at DESC);

-- Auto-create 45-credit starter wallet on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user_wallet()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_wallets (user_id, balance, total_spent, applications_run)
  VALUES (NEW.id, 45, 0, 0)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.credit_ledger_entries (user_id, action, delta, balance_after, label)
  VALUES (NEW.id, 'starter', 45, 45, 'Welcome starter credits (~3 full applications)');

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created_wallet') THEN
    CREATE TRIGGER on_auth_user_created_wallet
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_user_wallet();
  END IF;
END $$;

-- Backfill starter wallet for existing auth.users missing one
INSERT INTO public.user_wallets (user_id, balance, total_spent, applications_run)
SELECT id, 45, 0, 0
FROM auth.users
WHERE id NOT IN (SELECT user_id FROM public.user_wallets)
ON CONFLICT (user_id) DO NOTHING;

-- Atomic server-side spend RPC bound strictly to auth.uid()
CREATE OR REPLACE FUNCTION public.spend_waylle_credits(
  p_amount INTEGER,
  p_action TEXT,
  p_label TEXT,
  p_increment_app BOOLEAN DEFAULT true
) RETURNS TABLE (ok BOOLEAN, balance INTEGER, total_spent INTEGER, applications_run INTEGER, error_message TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_wallet public.user_wallets%ROWTYPE;
  v_next INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RETURN QUERY SELECT false, 0, 0, 0, 'Authentication required';
    RETURN;
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN QUERY SELECT false, 0, 0, 0, 'Invalid credit amount';
    RETURN;
  END IF;

  INSERT INTO public.user_wallets (user_id, balance)
  VALUES (v_uid, 45)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO v_wallet
  FROM public.user_wallets
  WHERE user_id = v_uid
  FOR UPDATE;

  IF v_wallet.balance < p_amount THEN
    RETURN QUERY SELECT false, v_wallet.balance, v_wallet.total_spent, v_wallet.applications_run,
      format('Need %s credits, %s remaining. Top up $5 for 1,000 credits.', p_amount, v_wallet.balance);
    RETURN;
  END IF;

  v_next := v_wallet.balance - p_amount;

  UPDATE public.user_wallets
  SET
    balance = v_next,
    total_spent = v_wallet.total_spent + p_amount,
    applications_run = v_wallet.applications_run + CASE WHEN p_increment_app THEN 1 ELSE 0 END,
    updated_at = now()
  WHERE user_id = v_uid;

  INSERT INTO public.credit_ledger_entries (user_id, action, delta, balance_after, label)
  VALUES (v_uid, p_action, -p_amount, v_next, COALESCE(NULLIF(trim(p_label), ''), 'Waylle workflow usage'));

  RETURN QUERY SELECT true, v_next, v_wallet.total_spent + p_amount,
    v_wallet.applications_run + CASE WHEN p_increment_app THEN 1 ELSE 0 END, NULL::TEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.spend_waylle_credits(INTEGER, TEXT, TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.spend_waylle_credits(INTEGER, TEXT, TEXT, BOOLEAN) TO authenticated;

-- Service-role-only credit top-up / grant RPC (for payment webhooks & promo redemptions)
CREATE OR REPLACE FUNCTION public.grant_waylle_credits(
  p_user_id UUID,
  p_credits INTEGER,
  p_label TEXT,
  p_action TEXT DEFAULT 'topup'
) RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next INTEGER;
BEGIN
  IF p_credits IS NULL OR p_credits <= 0 THEN
    RAISE EXCEPTION 'p_credits must be positive';
  END IF;

  INSERT INTO public.user_wallets (user_id, balance)
  VALUES (p_user_id, 45 + p_credits)
  ON CONFLICT (user_id) DO UPDATE SET
    balance = public.user_wallets.balance + p_credits,
    updated_at = now()
  RETURNING balance INTO v_next;

  INSERT INTO public.credit_ledger_entries (user_id, action, delta, balance_after, label)
  VALUES (p_user_id, p_action, p_credits, v_next, COALESCE(NULLIF(trim(p_label), ''), 'Credits added'));

  RETURN v_next;
END;
$$;

REVOKE ALL ON FUNCTION public.grant_waylle_credits(UUID, INTEGER, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.grant_waylle_credits(UUID, INTEGER, TEXT, TEXT) TO service_role;

-- 3) Tighten RLS: service_requests anti-spoofing + drop client promo_codes enumeration
DROP POLICY IF EXISTS "Anyone can create service requests" ON public.service_requests;

CREATE POLICY "Authenticated users can submit own service requests"
  ON public.service_requests FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND char_length(message) <= 2000);

CREATE POLICY "Visitors can submit anonymous service requests"
  ON public.service_requests FOR INSERT
  TO anon
  WITH CHECK (user_id IS NULL AND char_length(message) <= 2000);

DROP POLICY IF EXISTS "Authenticated users can read active promo codes" ON public.promo_codes;

-- 4) Ensure ON DELETE CASCADE foreign keys exist for complete user data erasure
DO $$
BEGIN
  DELETE FROM public.profiles WHERE user_id NOT IN (SELECT id FROM auth.users);
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profiles_user_id_fkey') THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;

  DELETE FROM public.tailored_resumes WHERE user_id NOT IN (SELECT id FROM auth.users);
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tailored_resumes_user_id_fkey') THEN
    ALTER TABLE public.tailored_resumes
      ADD CONSTRAINT tailored_resumes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;

  DELETE FROM public.user_resumes WHERE user_id NOT IN (SELECT id FROM auth.users);
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_resumes_user_id_fkey') THEN
    ALTER TABLE public.user_resumes
      ADD CONSTRAINT user_resumes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
  END IF;
END $$;
