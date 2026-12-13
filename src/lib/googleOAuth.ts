/**
 * Google OAuth 2.0 Integration Helper
 */
import { scopedKey } from './localPrivacy';

// This app uses the OAuth 2.0 Implicit Flow (response_type=token) below,
// which never requires a client secret. Do not add one here — a secret
// bundled into frontend code ships to every visitor's browser.
export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ');

export interface GoogleAuthStatus {
  isConnected: boolean;
  token: string | null;
  email: string | null;
}

export function getStoredGoogleAuth(userId?: string | null): GoogleAuthStatus {
  const token = localStorage.getItem(scopedKey('waylle_google_oauth_token', userId));
  const email = localStorage.getItem(scopedKey('waylle_google_connected_email', userId));
  return {
    isConnected: !!token,
    token: token || null,
    email: email || null,
  };
}

export function saveGoogleAuth(token: string, email?: string, userId?: string | null) {
  localStorage.setItem(scopedKey('waylle_google_oauth_token', userId), token);
  if (email) {
    localStorage.setItem(scopedKey('waylle_google_connected_email', userId), email);
  }
}

export function disconnectGoogleAuth(userId?: string | null) {
  localStorage.removeItem(scopedKey('waylle_google_oauth_token', userId));
  localStorage.removeItem(scopedKey('waylle_google_connected_email', userId));
  localStorage.removeItem('google_oauth_token');
  localStorage.removeItem('google_connected_email');
}

/**
 * Initiates Google OAuth 2.0 Implicit Flow popup/redirect
 */
export function initiateGoogleOAuth(
  customRedirectUri?: string,
  userId?: string | null
): Promise<{ ok: boolean; token?: string; email?: string; error?: string }> {
  return new Promise((resolve) => {
    if (!GOOGLE_CLIENT_ID) {
      resolve({ ok: false, error: 'Set VITE_GOOGLE_CLIENT_ID in .env to enable Google OAuth popup.' });
      return;
    }
    // Ensure redirectUri matches Google Cloud Console exact string (e.g. http://localhost:8080 or http://localhost:8080/)
    const redirectUri = customRedirectUri || (window.location.origin.endsWith('/') ? window.location.origin.slice(0, -1) : window.location.origin);
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(GOOGLE_CLIENT_ID)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=token` +
      `&scope=${encodeURIComponent(GMAIL_SCOPES)}` +
      `&prompt=consent` +
      `&include_granted_scopes=true`;

    const width = 500;
    const height = 650;
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;

    const popup = window.open(
      authUrl,
      'GoogleOAuthPopup',
      `width=${width},height=${height},top=${top},left=${left},scrollbars=yes`
    );

    if (!popup) {
      window.location.href = authUrl;
      return;
    }

    const timer = setInterval(async () => {
      try {
        if (popup.closed) {
          clearInterval(timer);
          const currentStatus = getStoredGoogleAuth(userId);
          if (currentStatus.isConnected) {
            resolve({ ok: true, token: currentStatus.token!, email: currentStatus.email || undefined });
          } else {
            resolve({ ok: false, error: 'Authorization window was closed.' });
          }
          return;
        }

        const popupUrl = popup.location.href;
        if (popupUrl && popupUrl.startsWith(redirectUri)) {
          clearInterval(timer);
          popup.close();

          const hash = popup.location.hash || popupUrl.substring(popupUrl.indexOf('#'));
          const params = new URLSearchParams(hash.replace(/^#/, ''));
          const accessToken = params.get('access_token');

          if (accessToken) {
            let userEmail = '';
            try {
              const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
                headers: { Authorization: `Bearer ${accessToken}` },
              });
              if (res.ok) {
                const info = await res.json();
                userEmail = info.email || '';
              }
            } catch (e) {
              console.warn('Failed to fetch user email info:', e);
            }

            saveGoogleAuth(accessToken, userEmail, userId);
            resolve({ ok: true, token: accessToken, email: userEmail });
          } else {
            resolve({ ok: false, error: 'No access token returned from Google.' });
          }
        }
      } catch (e) {
        // Cross-origin access during popup navigation is normal
      }
    }, 500);
  });
}

/**
 * Handles incoming OAuth redirect hash if page is reloaded with access_token
 */
export function handleOAuthRedirectHash(userId?: string | null): boolean {
  const hash = window.location.hash;
  // Strictly check that this is a Gmail OAuth token and NOT a Supabase Auth session
  if (hash && hash.includes('access_token=') && hash.includes('gmail')) {
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const accessToken = params.get('access_token');
    if (accessToken) {
      saveGoogleAuth(accessToken, undefined, userId);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      return true;
    }
  }
  return false;
}
