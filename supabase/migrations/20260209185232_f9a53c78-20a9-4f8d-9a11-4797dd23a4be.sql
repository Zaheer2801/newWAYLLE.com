
-- Add new tracking columns to tailored_resumes
ALTER TABLE public.tailored_resumes
ADD COLUMN job_url text DEFAULT '',
ADD COLUMN position_type text DEFAULT '',
ADD COLUMN hr_contact text DEFAULT '';
