-- QA audit finding S-07 / BUG-09: admin-access did a timing-safe compare
-- of the submitted code, but had no attempt counter or lockout, so the
-- single shared ADMIN_ACCESS_CODE was brute-forceable given enough
-- requests. Fix: a per-IP failed-attempt counter with a lockout window,
-- checked BEFORE comparing the submitted code (so a locked-out caller
-- can't keep probing at all, not even to learn the compare still runs).

CREATE TABLE public.admin_access_attempts (
  identifier TEXT PRIMARY KEY,
  window_start TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  failure_count INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMP WITH TIME ZONE
);

ALTER TABLE public.admin_access_attempts ENABLE ROW LEVEL SECURITY;
-- No client policies: service-role only, so RLS denies all client access.

-- Returns true if the caller is currently locked out.
CREATE OR REPLACE FUNCTION public.is_admin_access_locked(p_identifier TEXT)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT locked_until > now() FROM public.admin_access_attempts WHERE identifier = p_identifier),
    false
  );
$$;

-- Records a failed attempt; locks the identifier out for 15 minutes after
-- the 5th failure within a rolling 15-minute window.
CREATE OR REPLACE FUNCTION public.record_admin_access_failure(p_identifier TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.admin_access_attempts (identifier, window_start, failure_count, locked_until)
  VALUES (p_identifier, now(), 1, NULL)
  ON CONFLICT (identifier) DO UPDATE SET
    window_start = CASE
      WHEN public.admin_access_attempts.window_start < now() - INTERVAL '15 minutes'
      THEN now()
      ELSE public.admin_access_attempts.window_start
    END,
    failure_count = CASE
      WHEN public.admin_access_attempts.window_start < now() - INTERVAL '15 minutes'
      THEN 1
      ELSE public.admin_access_attempts.failure_count + 1
    END,
    locked_until = CASE
      WHEN (CASE
              WHEN public.admin_access_attempts.window_start < now() - INTERVAL '15 minutes'
              THEN 1
              ELSE public.admin_access_attempts.failure_count + 1
            END) >= 5
      THEN now() + INTERVAL '15 minutes'
      ELSE public.admin_access_attempts.locked_until
    END;
END;
$$;

-- Clears the counter on a successful login.
CREATE OR REPLACE FUNCTION public.clear_admin_access_failures(p_identifier TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.admin_access_attempts WHERE identifier = p_identifier;
$$;

REVOKE ALL ON FUNCTION public.is_admin_access_locked(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_admin_access_failure(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.clear_admin_access_failures(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin_access_locked(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_admin_access_failure(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.clear_admin_access_failures(TEXT) TO service_role;
