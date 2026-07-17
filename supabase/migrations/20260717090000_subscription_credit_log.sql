-- Audit trail for every change to a user's resume_limit, so a billing
-- discrepancy (like a repeat purchase not crediting correctly) can be
-- diagnosed from history instead of reverse-engineered from scratch.
CREATE TABLE public.subscription_credit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('dodo_webhook', 'promo_code', 'admin_manual')),
  event_id TEXT,
  plan_id TEXT,
  previous_limit INTEGER NOT NULL,
  new_limit INTEGER NOT NULL,
  amount_paid INTEGER,
  note TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.subscription_credit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own credit log"
  ON public.subscription_credit_log FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all credit logs"
  ON public.subscription_credit_log FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX idx_subscription_credit_log_user_id ON public.subscription_credit_log(user_id);
