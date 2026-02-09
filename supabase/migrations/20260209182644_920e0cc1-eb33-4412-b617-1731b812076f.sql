
-- Table to store tailored resume history
CREATE TABLE public.tailored_resumes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  resume_name TEXT NOT NULL,
  candidate_name TEXT,
  job_title TEXT NOT NULL,
  company TEXT NOT NULL,
  job_location TEXT,
  score INTEGER DEFAULT 0,
  resume_content JSONB,
  job_description JSONB,
  accepted_suggestions JSONB,
  tailored_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.tailored_resumes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own tailored resumes"
ON public.tailored_resumes FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own tailored resumes"
ON public.tailored_resumes FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own tailored resumes"
ON public.tailored_resumes FOR DELETE
TO authenticated
USING (auth.uid() = user_id);
