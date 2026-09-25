-- QA audit finding S-06 (waylle-chat part) / BUG-08: unlike scrape-job-url
-- and discover-jobs, waylle-chat is intentionally public — it's the support
-- chat widget shown to anonymous visitors on the landing page (see
-- src/pages/Index.tsx, rendered before the auth gate). Requiring a login
-- would break that feature, so the fix here is abuse-rate-limiting instead
-- of an auth wall: cap requests per caller identifier (IP for anonymous
-- visitors, user id when signed in) within a sliding window.

CREATE TABLE public.chat_rate_limits (
  identifier TEXT PRIMARY KEY,
  window_start TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  request_count INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE public.chat_rate_limits ENABLE ROW LEVEL SECURITY;
-- No client policies: service-role only, so RLS denies all client access.

-- Atomic check-and-increment: resets the window if it's expired, otherwise
-- increments and reports whether this request is still within the limit.
-- Single UPSERT under Postgres's row lock avoids a check-then-increment
-- race across concurrent requests from the same caller.
CREATE OR REPLACE FUNCTION public.check_waylle_chat_rate_limit(
  p_identifier TEXT,
  p_max_requests INTEGER DEFAULT 20,
  p_window_seconds INTEGER DEFAULT 60
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  INSERT INTO public.chat_rate_limits (identifier, window_start, request_count)
  VALUES (p_identifier, now(), 1)
  ON CONFLICT (identifier) DO UPDATE SET
    window_start = CASE
      WHEN public.chat_rate_limits.window_start < now() - make_interval(secs => p_window_seconds)
      THEN now()
      ELSE public.chat_rate_limits.window_start
    END,
    request_count = CASE
      WHEN public.chat_rate_limits.window_start < now() - make_interval(secs => p_window_seconds)
      THEN 1
      ELSE public.chat_rate_limits.request_count + 1
    END
  RETURNING request_count INTO v_count;

  RETURN v_count <= p_max_requests;
END;
$$;

REVOKE ALL ON FUNCTION public.check_waylle_chat_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_waylle_chat_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;
