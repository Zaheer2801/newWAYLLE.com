// supabase-js's FunctionsHttpError.message is always the hardcoded string
// "Edge Function returned a non-2xx status code" — the actual reason our
// edge functions send back (e.g. "Rate limited", "Failed to parse resume")
// lives unread in the raw Response body. This reads it so toasts (and any
// future debugging) show the real cause instead of that generic message.
export async function getFunctionErrorMessage(
  error: unknown,
  response?: Response | null,
  fallback = 'Something went wrong. Please try again.'
): Promise<string> {
  if (response) {
    try {
      const body = await response.clone().json();
      if (body?.error) return String(body.error);
    } catch {
      // Body wasn't JSON, or already consumed — fall through to error.message.
    }
  }
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    if (message && message !== 'Edge Function returned a non-2xx status code') return String(message);
  }
  return fallback;
}
