// Runs strictly on Waylle web app tabs to sync your Candidate Profile directly into extension storage.
(() => {
  const ALLOWED_KEYS = [
    'fullName',
    'firstName',
    'lastName',
    'email',
    'phone',
    'location',
    'linkedin',
    'github',
    'portfolio',
    'yearsOfExperience',
    'sponsorshipRequired',
    'visaStatus',
    'summary',
    'coverLetter',
  ];

  function sanitizeProfile(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    for (const k of ALLOWED_KEYS) {
      if (raw[k] !== undefined) out[k] = raw[k];
    }
    return out;
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || typeof ev.data !== 'object') return;

    if (ev.data.type === 'WAYLLE_PING') {
      window.postMessage({ type: 'WAYLLE_PONG', version: '1.1.0' }, window.location.origin);
      return;
    }

    if (ev.data.type === 'WAYLLE_SYNC_PROFILE') {
      const clean = sanitizeProfile(ev.data.payload);
      if (!clean) return;
      const syncedAt = Date.now();
      chrome.storage.local.set({ proudcvProfile: clean, waylleSyncedAt: syncedAt }, () => {
        window.postMessage(
          { type: 'WAYLLE_SYNC_ACK', syncedAt, version: '1.1.0' },
          window.location.origin
        );
      });
    }
  });

  // Announce presence so open Waylle tabs immediately detect the extension
  window.postMessage({ type: 'WAYLLE_PONG', version: '1.1.0' }, window.location.origin);
})();
