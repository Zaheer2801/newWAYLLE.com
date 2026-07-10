-- One-time, editable job-search profile per user. Replaces the old
-- per-company "role_keywords" field: discovery now filters every tracked
-- company's postings against this single profile instead of asking the
-- user to redefine what they want each time they add a company.
CREATE TABLE public.job_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  target_roles TEXT[] NOT NULL DEFAULT '{}',
  experience_years INTEGER,
  employment_types TEXT[] NOT NULL DEFAULT '{}',
  work_authorization TEXT NOT NULL DEFAULT 'no_restriction'
    CHECK (work_authorization IN ('us_citizen_gc', 'need_sponsorship', 'visa_no_sponsorship_needed', 'no_restriction')),
  locations TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.job_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own job preferences"
  ON public.job_preferences FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own job preferences"
  ON public.job_preferences FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own job preferences"
  ON public.job_preferences FOR UPDATE
  USING (auth.uid() = user_id);

CREATE TRIGGER update_job_preferences_updated_at
  BEFORE UPDATE ON public.job_preferences
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Superseded by the global job_preferences profile above.
ALTER TABLE public.tracked_companies DROP COLUMN IF EXISTS role_keywords;
