-- Companies a user wants monitored for new postings
CREATE TABLE public.tracked_companies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  career_page_url TEXT NOT NULL,
  last_scraped_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.tracked_companies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own tracked companies"
  ON public.tracked_companies FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own tracked companies"
  ON public.tracked_companies FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own tracked companies"
  ON public.tracked_companies FOR DELETE
  USING (auth.uid() = user_id);

-- Individual postings discovered on a tracked company's career page.
-- No client INSERT/UPDATE policy: only discover-jobs (service role) writes here.
CREATE TABLE public.discovered_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracked_company_id UUID NOT NULL REFERENCES public.tracked_companies(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  raw_text TEXT,
  first_seen_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (tracked_company_id, url)
);

ALTER TABLE public.discovered_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view jobs discovered for their tracked companies"
  ON public.discovered_jobs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tracked_companies tc
      WHERE tc.id = discovered_jobs.tracked_company_id
      AND tc.user_id = auth.uid()
    )
  );

-- Extracted, cached company info (mission/culture/products), keyed by company URL
-- so it's reused across every user tracking the same company, not re-scraped per-user.
-- No client write policy: only extract-company-info / discover-jobs (service role) write here.
CREATE TABLE public.company_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_url TEXT NOT NULL UNIQUE,
  company_name TEXT,
  mission TEXT,
  culture TEXT,
  products TEXT,
  extracted_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.company_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read company profiles"
  ON public.company_profiles FOR SELECT
  USING (auth.role() = 'authenticated');

-- Application pipeline tracker
CREATE TABLE public.applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  discovered_job_id UUID REFERENCES public.discovered_jobs(id) ON DELETE SET NULL,
  tailored_resume_id UUID REFERENCES public.tailored_resumes(id) ON DELETE SET NULL,
  company_name TEXT NOT NULL,
  job_title TEXT NOT NULL,
  job_url TEXT,
  status TEXT NOT NULL DEFAULT 'saved' CHECK (status IN ('saved','applied','interviewing','offer','rejected')),
  applied_at TIMESTAMP WITH TIME ZONE,
  notes TEXT,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own applications"
  ON public.applications FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own applications"
  ON public.applications FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own applications"
  ON public.applications FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own applications"
  ON public.applications FOR DELETE
  USING (auth.uid() = user_id);

CREATE TRIGGER update_applications_updated_at
  BEFORE UPDATE ON public.applications
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Admin read access, consistent with every other table's admin override
CREATE POLICY "Admins can view all tracked companies"
  ON public.tracked_companies FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can view all applications"
  ON public.applications FOR SELECT
  USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX idx_discovered_jobs_tracked_company_id ON public.discovered_jobs(tracked_company_id);
CREATE INDEX idx_applications_user_id ON public.applications(user_id);
