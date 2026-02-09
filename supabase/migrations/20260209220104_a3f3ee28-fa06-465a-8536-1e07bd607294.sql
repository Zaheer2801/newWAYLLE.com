CREATE POLICY "Authenticated users can read active promo codes"
ON public.promo_codes
FOR SELECT
USING (auth.uid() IS NOT NULL AND is_active = true);