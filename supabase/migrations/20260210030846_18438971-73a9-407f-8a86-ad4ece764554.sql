-- Allow authenticated users to increment times_used on promo codes
CREATE POLICY "Authenticated users can increment promo code usage"
ON public.promo_codes
FOR UPDATE
USING (auth.uid() IS NOT NULL AND is_active = true)
WITH CHECK (auth.uid() IS NOT NULL AND is_active = true);