
-- Drop the overly permissive INSERT policy on contact_requests
DROP POLICY IF EXISTS "Anyone can insert contact requests" ON public.contact_requests;

-- Replace with authenticated-only INSERT (or allow anon but validate fields)
CREATE POLICY "Authenticated users can submit contact requests"
ON public.contact_requests FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

-- Allow admins to view all contact requests
CREATE POLICY "Admins can view all contact requests"
ON public.contact_requests FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Prevent INSERT/UPDATE/DELETE on user_roles (admin only via service role)
CREATE POLICY "No one can insert roles via client"
ON public.user_roles FOR INSERT TO authenticated
WITH CHECK (false);

CREATE POLICY "No one can update roles via client"
ON public.user_roles FOR UPDATE TO authenticated
USING (false);

CREATE POLICY "No one can delete roles via client"
ON public.user_roles FOR DELETE TO authenticated
USING (false);
