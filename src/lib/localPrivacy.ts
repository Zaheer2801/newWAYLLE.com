/**
 * User-scoped browser storage helpers preventing cross-account PII & OAuth token bleed
 * on shared browsers. Authenticated users never fall back to global/guest keys.
 */

export const LOCAL_DEMO_USER_ID = 'local-dev-user-id';

const LEGACY_UNSCOPED_KEYS = [
  'candidate_profile',
  'candidate_profile_guest',
  'candidate_avatar',
  'candidate_avatar_guest',
  'deleted_resume_ids',
  'local_tailored_resumes',
  'local_tracked_companies',
  'local_discovered_jobs',
  'local_job_preferences',
  'local_applications',
  'google_oauth_token',
  'google_connected_email',
  'waylle_google_oauth_token',
  'waylle_google_connected_email',
  'proudcv_local_guest_session',
];

const USER_SCOPED_PREFIXES = [
  'candidate_profile_',
  'candidate_avatar_',
  'candidate_onboarding_completed_',
  'deleted_resume_ids_',
  'proudcv_resumes_',
  'local_tailored_resumes_',
  'local_tracked_companies_',
  'local_discovered_jobs_',
  'local_job_preferences_',
  'local_applications_',
  'waylle_google_oauth_token_',
  'waylle_google_connected_email_',
  'pipeline_items_',
];

/** Returns a strictly user-scoped localStorage key. */
export function scopedKey(base: string, userId?: string | null): string {
  return `${base}_${userId || LOCAL_DEMO_USER_ID}`;
}

/**
 * Purges legacy unscoped PII keys and, when a userId is supplied, clears that
 * user's browser-stored tokens and cached data upon sign-out or account switch.
 */
export function clearUserBrowserSession(userId?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_UNSCOPED_KEYS) {
      localStorage.removeItem(key);
    }
    if (userId) {
      for (const prefix of USER_SCOPED_PREFIXES) {
        localStorage.removeItem(`${prefix}${userId}`);
      }
    }
    sessionStorage.removeItem('active_job_intake');
  } catch {
    // ignore storage access errors
  }
}

/**
 * Removes legacy unscoped global PII keys once when an authenticated Supabase user runs
 * so stale demo/guest profiles never cross-contaminate a real signed-in customer.
 */
export function purgeLegacyUnscopedPii(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const key of LEGACY_UNSCOPED_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}
