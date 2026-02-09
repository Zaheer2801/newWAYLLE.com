
-- Allow users to update their own tailored resumes
CREATE POLICY "Users can update their own tailored resumes"
ON public.tailored_resumes
FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);
