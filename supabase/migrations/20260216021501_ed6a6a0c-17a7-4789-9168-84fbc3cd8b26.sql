
CREATE TABLE IF NOT EXISTS public.service_requests (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID,
  user_email TEXT,
  user_name TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.service_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can create service requests"
ON public.service_requests
FOR INSERT
WITH CHECK (true);

CREATE POLICY "Admins can view all service requests"
ON public.service_requests
FOR SELECT
USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update service requests"
ON public.service_requests
FOR UPDATE
USING (has_role(auth.uid(), 'admin'));

CREATE POLICY "Users can view own service requests"
ON public.service_requests
FOR SELECT
USING (auth.uid() = user_id);
