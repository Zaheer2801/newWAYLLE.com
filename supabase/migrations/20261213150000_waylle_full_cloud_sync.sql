-- Full Cloud Migration for Waylle:
-- 1. Track onboarding completion per user in public.profiles
-- 2. Store structured base resume JSON in public.user_resumes alongside Storage files
-- 3. Add encrypted server-side Gmail OAuth refresh token table (service-role only access)

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.user_resumes
  ADD COLUMN IF NOT EXISTS parsed_content JSONB,
  ALTER COLUMN file_path SET DEFAULT '';

CREATE TABLE IF NOT EXISTS public.gmail_connections (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  gmail_email TEXT,
  refresh_token_encrypted TEXT NOT NULL,
  scopes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Strict privacy lock: zero client SELECT/INSERT/UPDATE/DELETE policies so tokens
-- never leave Edge Functions; users read status & send mail via gmail-cloud-sync.
ALTER TABLE public.gmail_connections ENABLE ROW LEVEL SECURITY;
