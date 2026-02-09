
-- Admin-only access to promo_codes
CREATE POLICY "Admins can manage promo codes"
ON public.promo_codes FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));
