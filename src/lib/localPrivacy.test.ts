import { beforeEach, describe, expect, it } from 'vitest';
import { clearUserBrowserSession, purgeLegacyUnscopedPii, scopedKey } from './localPrivacy';
import { disconnectGoogleAuth, getStoredGoogleAuth, saveGoogleAuth } from './googleOAuth';

describe('localPrivacy & scoped user isolation', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('isolates Google OAuth tokens per signed-in userId without leaking across accounts', () => {
    saveGoogleAuth('tok-user-a', 'alice@example.com', 'user-a');
    saveGoogleAuth('tok-user-b', 'bob@example.com', 'user-b');

    expect(getStoredGoogleAuth('user-a')).toEqual({
      isConnected: true,
      token: 'tok-user-a',
      email: 'alice@example.com',
    });
    expect(getStoredGoogleAuth('user-b')).toEqual({
      isConnected: true,
      token: 'tok-user-b',
      email: 'bob@example.com',
    });

    disconnectGoogleAuth('user-a');
    expect(getStoredGoogleAuth('user-a').isConnected).toBe(false);
    expect(getStoredGoogleAuth('user-b').token).toBe('tok-user-b');
  });

  it('wipes user-A caches and legacy unscoped keys on sign-out without touching user-B', () => {
    localStorage.setItem('candidate_profile', '{"full_name":"Old Leak"}');
    localStorage.setItem('local_tailored_resumes', '[{"company":"Leaky"}]');
    localStorage.setItem(scopedKey('local_applications', 'user-a'), '[{"id":"a1"}]');
    localStorage.setItem('candidate_profile_user-a', '{"full_name":"Alice"}');
    localStorage.setItem('candidate_profile_user-b', '{"full_name":"Bob"}');
    saveGoogleAuth('tok-a', 'a@test.com', 'user-a');
    saveGoogleAuth('tok-b', 'b@test.com', 'user-b');

    clearUserBrowserSession('user-a');

    expect(localStorage.getItem('candidate_profile')).toBeNull();
    expect(localStorage.getItem('local_tailored_resumes')).toBeNull();
    expect(localStorage.getItem(scopedKey('local_applications', 'user-a'))).toBeNull();
    expect(localStorage.getItem('candidate_profile_user-a')).toBeNull();
    expect(getStoredGoogleAuth('user-a').token).toBeNull();

    expect(localStorage.getItem('candidate_profile_user-b')).toBe('{"full_name":"Bob"}');
    expect(getStoredGoogleAuth('user-b').token).toBe('tok-b');
  });

  it('purges legacy unscoped PII keys cleanly on real auth login', () => {
    localStorage.setItem('candidate_profile_guest', '{"full_name":"Demo"}');
    localStorage.setItem('google_oauth_token', 'ya29.legacy');

    purgeLegacyUnscopedPii();

    expect(localStorage.getItem('candidate_profile_guest')).toBeNull();
    expect(localStorage.getItem('google_oauth_token')).toBeNull();
  });
});
