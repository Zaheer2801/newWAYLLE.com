-- dodo-webhook previously read resume_limit, added the new plan's amount in
-- application code, then wrote it back as a separate UPDATE. Two purchases
-- processed close together (a realistic scenario for a heavy user topping
-- up repeatedly) could both read the same starting value before either
-- write landed, silently dropping one purchase's credit. This function
-- performs the whole read-modify-write as a single atomic UPSERT, so
-- concurrent calls for the same user are serialized by Postgres's own row
-- lock instead of racing in application code.
CREATE OR REPLACE FUNCTION public.grant_resume_credits(
  p_user_id UUID,
  p_plan TEXT,
  p_increment INTEGER,
  p_amount INTEGER,
  p_payment_id TEXT
) RETURNS TABLE (previous_limit INTEGER, new_limit INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new INTEGER;
BEGIN
  INSERT INTO public.subscriptions (user_id, plan, resume_limit, resumes_used, amount_paid, currency, status, razorpay_payment_id)
  VALUES (p_user_id, p_plan, p_increment, 0, p_amount, 'USD', 'active', p_payment_id)
  ON CONFLICT (user_id) DO UPDATE SET
    plan = p_plan,
    resume_limit = public.subscriptions.resume_limit + p_increment,
    amount_paid = p_amount,
    currency = 'USD',
    status = 'active',
    razorpay_payment_id = p_payment_id
  RETURNING public.subscriptions.resume_limit INTO v_new;

  RETURN QUERY SELECT v_new - p_increment, v_new;
END;
$$;

-- Only the service role (edge functions using SUPABASE_SERVICE_ROLE_KEY)
-- should ever call this directly — never anon/authenticated, since it
-- bypasses RLS and grants real paid credits.
REVOKE ALL ON FUNCTION public.grant_resume_credits(UUID, TEXT, INTEGER, INTEGER, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.grant_resume_credits(UUID, TEXT, INTEGER, INTEGER, TEXT) TO service_role;
