-- Lets a user scope discovery to the role they actually want, instead of
-- every posting on a company's career page (e.g. Google has hundreds).
ALTER TABLE public.tracked_companies ADD COLUMN role_keywords TEXT;
