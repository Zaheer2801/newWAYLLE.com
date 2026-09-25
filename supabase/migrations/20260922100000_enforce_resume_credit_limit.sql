-- QA audit finding S-02 / BUG-05: the "N resumes per plan" paywall was only
-- enforced by the client UI (src/hooks/useSubscription.ts computing
-- `remaining`/`canCreateResume`). The actual INSERT into tailored_resumes
-- (the row that counts as "one resume used") happens client-side via the
-- Supabase SDK, and its RLS policy only checked `auth.uid() = user_id` —
-- ownership, not quota. Any authenticated user could insert past their
-- limit directly (with or without ever calling optimize-resume).
--
-- Fix: a BEFORE INSERT trigger on tailored_resumes is the one place that
-- covers every insert path (optimize-resume-driven or a raw client insert),
-- so it's the correct enforcement point rather than patching each caller.
-- A user with no subscriptions row (shouldn't normally happen — see
-- handle_new_user_subscription) is treated as having 0 credits: fail closed.

CREATE OR REPLACE FUNCTION public.enforce_resume_credit_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit INTEGER;
  v_used INTEGER;
BEGIN
  SELECT resume_limit INTO v_limit
  FROM public.subscriptions
  WHERE user_id = NEW.user_id;

  IF v_limit IS NULL THEN
    RAISE EXCEPTION 'No active subscription found for this account.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT count(*) INTO v_used
  FROM public.tailored_resumes
  WHERE user_id = NEW.user_id;

  IF v_used >= v_limit THEN
    RAISE EXCEPTION 'Resume credit limit reached (% of % used). Upgrade your plan or redeem a promo code for more credits.', v_used, v_limit
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_resume_credit_limit_trigger ON public.tailored_resumes;
CREATE TRIGGER enforce_resume_credit_limit_trigger
BEFORE INSERT ON public.tailored_resumes
FOR EACH ROW
EXECUTE FUNCTION public.enforce_resume_credit_limit();
