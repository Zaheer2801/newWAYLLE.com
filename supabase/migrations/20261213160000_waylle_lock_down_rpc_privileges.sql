-- Lock down SECURITY DEFINER RPC execute privileges and drop stale trigger helper
DROP FUNCTION IF EXISTS public.set_updated_at();

REVOKE ALL ON FUNCTION public.check_waylle_chat_rate_limit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_waylle_chat_rate_limit(TEXT, INTEGER, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.clear_admin_access_failures(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clear_admin_access_failures(TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.is_admin_access_locked(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_access_locked(TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.record_admin_access_failure(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_admin_access_failure(TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.grant_resume_credits(UUID, TEXT, INTEGER, INTEGER, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_resume_credits(UUID, TEXT, INTEGER, INTEGER, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.grant_waylle_credits(UUID, INTEGER, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_waylle_credits(UUID, INTEGER, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.enforce_resume_credit_limit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user_subscription() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user_wallet() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.spend_waylle_credits(INTEGER, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spend_waylle_credits(INTEGER, TEXT, TEXT, BOOLEAN) TO authenticated;
REVOKE ALL ON FUNCTION public.has_role(UUID, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated, service_role;
