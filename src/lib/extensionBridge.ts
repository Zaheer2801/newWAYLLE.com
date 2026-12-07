import { useCallback, useEffect, useState } from 'react';
import { CandidateProfile, ResumeContent } from '@/types/resume';

export interface AutofillProfilePayload {
  fullName: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  portfolio: string;
  yearsOfExperience: number;
  sponsorshipRequired: boolean;
  visaStatus: string;
  summary: string;
  coverLetter?: string;
}

/**
 * Builds the canonical autofill payload shared by ApplyHubSection, AssistedApplyModal,
 * and the Waylle Chrome extension.
 */
export function buildAutofillPayload(
  profile: CandidateProfile,
  resume?: ResumeContent | null,
  coverLetter?: string | null
): AutofillProfilePayload {
  const fullName = profile.full_name || resume?.name || '';
  const nameParts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    fullName,
    firstName: nameParts[0] || '',
    lastName: nameParts.length > 1 ? nameParts.slice(1).join(' ') : '',
    email: profile.email || resume?.email || '',
    phone: profile.phone || resume?.phone || '',
    location: profile.current_location || resume?.location || '',
    linkedin: profile.linkedin_url || resume?.linkedin || '',
    github: profile.github_url || '',
    portfolio: profile.portfolio_url || '',
    yearsOfExperience: profile.years_of_experience || 0,
    sponsorshipRequired: !!profile.sponsorship_required,
    visaStatus: profile.visa_status,
    summary: profile.bio || resume?.summary || '',
    ...(coverLetter ? { coverLetter } : {}),
  };
}

/**
 * React hook communicating with the Waylle Chrome Extension bridge on same-origin tabs.
 */
export function useWaylleExtensionBridge() {
  const [extensionConnected, setExtensionConnected] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.source !== window || ev.origin !== window.location.origin) return;
      const data = ev.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'WAYLLE_PONG') {
        setExtensionConnected(true);
      } else if (data.type === 'WAYLLE_SYNC_ACK') {
        setExtensionConnected(true);
        if (typeof data.syncedAt === 'number') setLastSyncedAt(data.syncedAt);
      }
    };
    window.addEventListener('message', onMessage);
    window.postMessage({ type: 'WAYLLE_PING' }, window.location.origin);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const syncToExtension = useCallback((payload: AutofillProfilePayload) => {
    window.postMessage({ type: 'WAYLLE_SYNC_PROFILE', payload }, window.location.origin);
  }, []);

  return { extensionConnected, lastSyncedAt, syncToExtension };
}
