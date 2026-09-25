-- QA audit finding S-03 / BUG-06: redeem-promo-code only checked/incremented
-- a global promo_codes.times_used counter against max_uses — there was no
-- record of which users had already redeemed a given code, so the same
-- authenticated user could call the function repeatedly with a valid code
-- to keep accumulating resume credits (unbounded if max_uses = 0).
--
-- Fix: a per-(user, promo code) ledger with a primary key on the pair. The
-- edge function now inserts here before granting credits; a unique-
-- violation means this user already redeemed this code, so it rejects.
-- Service-role only — no client policies, so RLS denies all client access.

CREATE TABLE public.promo_code_redemptions (
  user_id UUID NOT NULL,
  promo_code_id UUID NOT NULL REFERENCES public.promo_codes(id),
  redeemed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, promo_code_id)
);

ALTER TABLE public.promo_code_redemptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own promo redemptions"
ON public.promo_code_redemptions FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all promo redemptions"
ON public.promo_code_redemptions FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
