
-- Restrict promo_codes: only allow lookup by exact code, not browsing all
DROP POLICY IF EXISTS "Authenticated users can read active promo codes" ON public.promo_codes;

-- Users can only look up a specific code (via edge function), not browse all
-- We'll handle promo validation server-side only, no client SELECT needed
-- If needed, create a server-side validation function instead
