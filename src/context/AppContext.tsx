import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import { Resume, ResumeContent, JobDescription, MatchResult, Suggestion, AppView, TailoredResumeRecord, TrackedCompany, DiscoveredJob, Application, ApplicationStatus, JobPreferences, CandidateProfile, TailoringIntensity } from '@/types/resume';
import { mockResumes, calculateMatches } from '@/data/mockData';
import { buildLocalSuggestions } from '@/lib/localTailorFallback';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { clearUserBrowserSession, LOCAL_DEMO_USER_ID, purgeLegacyUnscopedPii, scopedKey } from '@/lib/localPrivacy';
import type { Session } from '@supabase/supabase-js';

const DEFAULT_CANDIDATE_PROFILE: CandidateProfile = {
  full_name: '',
  email: '',
  phone: '',
  avatar_url: '',
  linkedin_url: '',
  github_url: '',
  portfolio_url: '',
  visa_status: 'us_citizen',
  sponsorship_required: false,
  years_of_experience: 3,
  current_location: '',
  target_job_title: '',
  bio: '',
};

const MOCK_LOCAL_SESSION: Session = {
  access_token: 'mock-local-token',
  refresh_token: 'mock-refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: 'local-dev-user-id',
    app_metadata: {},
    user_metadata: { full_name: 'Demo Candidate' },
    aud: 'authenticated',
    created_at: new Date().toISOString(),
    email: 'demo@waylle.com',
  },
};

interface AppContextType {
  session: Session | null;
  sessionLoading: boolean;
  view: AppView;
  setView: (v: AppView) => void;
  enterLocalSession: () => void;
  resumes: Resume[];
  addResume: (r: Resume) => void;
  deleteResume: (id: string) => void;
  renameResume: (id: string, name: string) => void;
  updateResumeContent: (id: string, content: ResumeContent) => void;
  candidateProfile: CandidateProfile;
  updateCandidateProfile: (updater: CandidateProfile | ((prev: CandidateProfile) => CandidateProfile)) => void;
  currentJob: JobDescription | null;
  setCurrentJob: (j: JobDescription | null) => void;
  matchResults: MatchResult[];
  runMatching: (jobOverride?: JobDescription | null) => void;
  selectedResumeId: string | null;
  selectResume: (id: string) => void;
  suggestions: Suggestion[];
  setSuggestions: (s: Suggestion[]) => void;
  tailoringIntensity: TailoringIntensity;
  setTailoringIntensity: (mode: TailoringIntensity) => void;
  generateOptimizations: (resumeIdOverride?: string, intensityOverride?: TailoringIntensity, jobOverride?: JobDescription | null) => Promise<{ ok: boolean; error?: string }>;
  clearCurrentJob: () => void;
  acceptSuggestion: (id: string) => void;
  rejectSuggestion: (id: string) => void;
  editSuggestion: (id: string, newText: string) => void;
  acceptAll: () => void;
  resetSuggestions: () => void;
  getSelectedResume: () => Resume | undefined;
  currentScore: number;
  isAiLoading: boolean;
  setIsAiLoading: (v: boolean) => void;
  pendingResumeData: ResumeContent | null;
  pendingResumeFilename: string;
  setPendingResume: (filename: string, data: ResumeContent) => void;
  confirmResumeUpload: (filename: string, data: ResumeContent, nextView?: AppView) => void;
  historyRecords: TailoredResumeRecord[];
  historyLoading: boolean;
  fetchHistory: () => Promise<void>;
  saveTailoredResume: () => Promise<void>;
  signOut: () => Promise<void>;
  trackedCompanies: TrackedCompany[];
  trackedCompaniesLoading: boolean;
  fetchTrackedCompanies: () => Promise<void>;
  addTrackedCompany: (companyName: string, careerPageUrl: string) => Promise<void>;
  deleteTrackedCompany: (id: string) => Promise<void>;
  jobPreferences: JobPreferences | null;
  jobPreferencesLoading: boolean;
  fetchJobPreferences: () => Promise<void>;
  saveJobPreferences: (prefs: { targetRoles: string[]; experienceYears: number | null; employmentTypes: string[]; workAuthorization: string; locations: string[] }) => Promise<void>;
  discoveredJobs: DiscoveredJob[];
  discoveredJobsLoading: boolean;
  fetchDiscoveredJobs: () => Promise<void>;
  applications: Application[];
  applicationsLoading: boolean;
  fetchApplications: () => Promise<void>;
  addApplication: (app: { discoveredJobId?: string | null; tailoredResumeId?: string | null; companyName: string; jobTitle: string; jobUrl?: string | null; initialStatus?: ApplicationStatus }) => Promise<void>;
  updateApplicationStatus: (id: string, status: ApplicationStatus) => Promise<void>;
}

const APP_CONTEXT_KEY = '__PROUDCV_APP_CONTEXT__' as const;
if (!(globalThis as any)[APP_CONTEXT_KEY]) {
  (globalThis as any)[APP_CONTEXT_KEY] = createContext<AppContextType | null>(null);
}
const AppContext = (globalThis as any)[APP_CONTEXT_KEY] as React.Context<AppContextType | null>;

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<Session | null>(null);

  const setSession = useCallback((newSession: Session | null) => {
    setSessionState((prev) => {
      if (!prev && !newSession) return null;
      if (prev && newSession && prev.access_token === newSession.access_token && prev.user?.id === newSession.user?.id) {
        return prev; // Retain existing session reference to prevent re-renders
      }
      return newSession;
    });
  }, []);

  const [sessionLoading, setSessionLoading] = useState(true);
  const [view, setView] = useState<AppView>('home');
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [candidateProfile, setCandidateProfileState] = useState<CandidateProfile>(DEFAULT_CANDIDATE_PROFILE);
  const [currentJob, setCurrentJob] = useState<JobDescription | null>(null);
  const [matchResults, setMatchResults] = useState<MatchResult[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [tailoringIntensity, setTailoringIntensity] = useState<TailoringIntensity>('balanced');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [pendingResumeData, setPendingResumeData] = useState<ResumeContent | null>(null);
  const [pendingResumeFilename, setPendingResumeFilename] = useState('');
  const [historyRecords, setHistoryRecords] = useState<TailoredResumeRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [trackedCompanies, setTrackedCompanies] = useState<TrackedCompany[]>([]);
  const [trackedCompaniesLoading, setTrackedCompaniesLoading] = useState(false);
  const [jobPreferences, setJobPreferences] = useState<JobPreferences | null>(null);
  const [jobPreferencesLoading, setJobPreferencesLoading] = useState(false);
  const [discoveredJobs, setDiscoveredJobs] = useState<DiscoveredJob[]>([]);
  const [discoveredJobsLoading, setDiscoveredJobsLoading] = useState(false);
  const [applications, setApplications] = useState<Application[]>([]);
  const [applicationsLoading, setApplicationsLoading] = useState(false);

  const sessionUserId = session?.user?.id;
  const prevUserIdRef = React.useRef<string | undefined>(undefined);

  const syncCandidateProfileToDb = useCallback(async (userId: string, prof: CandidateProfile) => {
    if (!userId || userId === LOCAL_DEMO_USER_ID) return;
    try {
      await (supabase as any).from('profiles').upsert(
        {
          user_id: userId,
          full_name: prof.full_name || '',
          email: prof.email || '',
          phone: prof.phone || '',
          avatar_url: prof.avatar_url || '',
          linkedin_url: prof.linkedin_url || '',
          github_url: prof.github_url || '',
          portfolio_url: prof.portfolio_url || '',
          visa_status: prof.visa_status || 'us_citizen',
          sponsorship_required: !!prof.sponsorship_required,
          years_of_experience: Number(prof.years_of_experience) || 0,
          current_location: prof.current_location || '',
          target_job_title: prof.target_job_title || '',
          bio: prof.bio || '',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    } catch (err) {
      console.error('Failed to sync candidate profile to Supabase:', err);
    }
  }, []);

  const enterLocalSession = useCallback(() => {
    localStorage.setItem('proudcv_local_guest_session', 'true');
    setSession(MOCK_LOCAL_SESSION);
    setView('dashboard');
  }, []);

  // Load candidateProfile strictly scoped to the active user (plus DB profile when authenticated)
  const reloadCandidateProfile = useCallback(async () => {
    if (!sessionUserId) {
      setCandidateProfileState(DEFAULT_CANDIDATE_PROFILE);
      return;
    }
    const isDemo = sessionUserId === LOCAL_DEMO_USER_ID;
    if (!isDemo) purgeLegacyUnscopedPii();

    const savedLocal = localStorage.getItem(`candidate_profile_${sessionUserId}`);
    const savedAvatar = localStorage.getItem(`candidate_avatar_${sessionUserId}`);

    let loaded: CandidateProfile = { ...DEFAULT_CANDIDATE_PROFILE };
    if (savedLocal) {
      try {
        loaded = { ...loaded, ...JSON.parse(savedLocal) };
      } catch {
        // ignore invalid cached profile JSON
      }
    }
    if (savedAvatar) loaded.avatar_url = savedAvatar;

    if (!isDemo) {
      try {
        const { data: dbProf } = await (supabase as any)
          .from('profiles')
          .select('full_name, email, phone, avatar_url, linkedin_url, github_url, portfolio_url, visa_status, sponsorship_required, years_of_experience, current_location, target_job_title, bio')
          .eq('user_id', sessionUserId)
          .maybeSingle();
        if (dbProf) {
          loaded = {
            ...loaded,
            full_name: dbProf.full_name || loaded.full_name,
            email: dbProf.email || loaded.email,
            phone: dbProf.phone ?? loaded.phone,
            avatar_url: dbProf.avatar_url || loaded.avatar_url,
            linkedin_url: dbProf.linkedin_url ?? loaded.linkedin_url,
            github_url: dbProf.github_url ?? loaded.github_url,
            portfolio_url: dbProf.portfolio_url ?? loaded.portfolio_url,
            visa_status: dbProf.visa_status || loaded.visa_status,
            sponsorship_required: typeof dbProf.sponsorship_required === 'boolean' ? dbProf.sponsorship_required : loaded.sponsorship_required,
            years_of_experience: typeof dbProf.years_of_experience === 'number' ? dbProf.years_of_experience : loaded.years_of_experience,
            current_location: dbProf.current_location ?? loaded.current_location,
            target_job_title: dbProf.target_job_title ?? loaded.target_job_title,
            bio: dbProf.bio ?? loaded.bio,
          };
          localStorage.setItem(`candidate_profile_${sessionUserId}`, JSON.stringify(loaded));
        }
      } catch {
        // Fallback smoothly if schema columns aren't migrated yet
      }
    }

    if (!loaded.email && session?.user?.email) loaded.email = session.user.email;
    if (!loaded.full_name && session?.user?.user_metadata?.full_name) loaded.full_name = session.user.user_metadata.full_name;
    setCandidateProfileState(loaded);
  }, [sessionUserId, session?.user?.email, session?.user?.user_metadata?.full_name]);

  useEffect(() => {
    if (prevUserIdRef.current && prevUserIdRef.current !== sessionUserId) {
      setResumes([]);
      setHistoryRecords([]);
      setTrackedCompanies([]);
      setDiscoveredJobs([]);
      setApplications([]);
      setJobPreferences(null);
      setCandidateProfileState(DEFAULT_CANDIDATE_PROFILE);
    }
    prevUserIdRef.current = sessionUserId;
    reloadCandidateProfile();
  }, [sessionUserId, reloadCandidateProfile]);

  const updateCandidateProfile = useCallback(
    (updater: CandidateProfile | ((prev: CandidateProfile) => CandidateProfile)) => {
      setCandidateProfileState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        const userId = sessionUserId || LOCAL_DEMO_USER_ID;

        localStorage.setItem(`candidate_profile_${userId}`, JSON.stringify(next));
        if (next.avatar_url) {
          localStorage.setItem(`candidate_avatar_${userId}`, next.avatar_url);
          window.dispatchEvent(new Event('avatarUpdated'));
        }
        if (userId !== LOCAL_DEMO_USER_ID) {
          void syncCandidateProfileToDb(userId, next);
        }

        window.dispatchEvent(new Event('candidateProfileUpdated'));
        return next;
      });
    },
    [sessionUserId, syncCandidateProfileToDb]
  );

  // Helper for tracking deleted resume IDs & names scoped per user
  const getDeletedResumeIds = useCallback((): Set<string> => {
    const userId = sessionUserId || LOCAL_DEMO_USER_ID;
    const stored = localStorage.getItem(`deleted_resume_ids_${userId}`);
    if (!stored) return new Set();
    try {
      const arr = JSON.parse(stored);
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }, [sessionUserId]);

  const markResumeDeletedLocally = useCallback(
    (id: string, filename?: string) => {
      const userId = sessionUserId || LOCAL_DEMO_USER_ID;
      const set = getDeletedResumeIds();
      set.add(id);
      if (filename) set.add(filename.trim().toLowerCase());

      const arr = Array.from(set);
      localStorage.setItem(`deleted_resume_ids_${userId}`, JSON.stringify(arr));
    },
    [sessionUserId, getDeletedResumeIds]
  );

  // Load resumes from tailored_resumes history
  const loadResumesFromHistory = useCallback(async () => {
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!currentSession) return;

      const deletedIds = getDeletedResumeIds();

      const { data, error } = await supabase.from('tailored_resumes')
        .select('id, resume_name, candidate_name, resume_content, tailored_date')
        .eq('user_id', currentSession.user.id)
        .order('tailored_date', { ascending: false });
      if (error || !data) {
        console.error('Failed to load resumes from history:', error);
        return;
      }

      // Deduplicate by resume_name & filter out deleted resumes
      const seen = new Set<string>();
      const uniqueResumes: Resume[] = [];
      for (const record of data) {
        if (!record.resume_content) continue;
        const key = (record.resume_name || '').trim().toLowerCase();
        const recordId = `history-${record.id}`;

        if (deletedIds.has(recordId) || deletedIds.has(record.id) || deletedIds.has(key)) {
          continue; // Skip permanently deleted resumes
        }

        if (seen.has(key)) continue;
        seen.add(key);
        uniqueResumes.push({
          id: recordId,
          filename: record.resume_name || 'Untitled Resume',
          uploadDate: new Date(record.tailored_date).toISOString().split('T')[0],
          fileSize: '—',
          lastModified: new Date(record.tailored_date).toISOString().split('T')[0],
          content: record.resume_content as unknown as ResumeContent,
        });
      }

      setResumes((prev) => {
        const validPrev = prev.filter(r => !deletedIds.has(r.id) && !deletedIds.has(r.filename.trim().toLowerCase()));
        const existingIds = new Set(validPrev.map((r) => r.id));
        const newOnes = uniqueResumes.filter((r) => !existingIds.has(r.id));
        return [...validPrev, ...newOnes];
      });
    } catch (err) {
      console.error('Failed to load resumes from history:', err);
    }
  }, [getDeletedResumeIds]);

  // Session management
  useEffect(() => {
    const isLocalGuest = localStorage.getItem('proudcv_local_guest_session') === 'true';
    const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (currentSession) {
        setSession(currentSession);
        setSessionLoading(false);
        logActivity('signed_in');
      } else if (isLocalGuest || isLocalhost) {
        setSession(MOCK_LOCAL_SESSION);
        setSessionLoading(false);
      } else {
        setSession(null);
        setSessionLoading(false);
      }
    });

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      if (currentSession) {
        setSession(currentSession);
      } else if (isLocalGuest || isLocalhost) {
        localStorage.setItem('proudcv_local_guest_session', 'true');
        setSession(MOCK_LOCAL_SESSION);
      } else {
        setSession(null);
      }
      setSessionLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!sessionUserId) return;
    const isDemo = sessionUserId === 'local-dev-user-id';
    const storageKey = `proudcv_resumes_${sessionUserId}`;
    const savedRaw = localStorage.getItem(storageKey);
    const deletedIds = getDeletedResumeIds();

    if (savedRaw) {
      try {
        const parsed = JSON.parse(savedRaw);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (r: Resume) => !deletedIds.has(r.id) && !deletedIds.has((r.filename || '').trim().toLowerCase())
          );
          setResumes(valid);
        }
      } catch {
        // ignore invalid local cache
      }
    } else if (isDemo) {
      const starter = mockResumes.slice(0, 2).filter(
        (r) => !deletedIds.has(r.id) && !deletedIds.has(r.filename.trim().toLowerCase())
      );
      if (starter.length > 0) {
        setResumes(starter);
      }
    }

    if (!isDemo) {
      loadResumesFromHistory();
    }
  }, [sessionUserId, loadResumesFromHistory, getDeletedResumeIds]);

  useEffect(() => {
    if (!sessionUserId) return;
    try {
      localStorage.setItem(`proudcv_resumes_${sessionUserId}`, JSON.stringify(resumes));
    } catch {
      // ignore storage quota errors
    }
  }, [resumes, sessionUserId]);

  const signOut = useCallback(async () => {
    const uid = sessionUserId;
    await logActivity('signed_out');
    await supabase.auth.signOut();
    clearUserBrowserSession(uid);
    setResumes([]);
    setHistoryRecords([]);
    setTrackedCompanies([]);
    setDiscoveredJobs([]);
    setApplications([]);
    setJobPreferences(null);
    setCandidateProfileState(DEFAULT_CANDIDATE_PROFILE);
    setSession(null);
    setView('home');
  }, [sessionUserId]);

  const addResume = useCallback((r: Resume) => setResumes((prev) => [...prev, r]), []);
  
  const deleteResume = useCallback(
    async (id: string) => {
      let filename: string | undefined;

      // 1. Remove from React resumes state
      setResumes((prev) => {
        const target = prev.find((r) => r.id === id);
        filename = target?.filename;
        return prev.filter((r) => r.id !== id);
      });

      const rawDbId = id.replace(/^history-/, '');

      // 2. Remove from React historyRecords state
      setHistoryRecords((prev) =>
        prev.filter((h) => {
          const hId = h.id ? String(h.id) : '';
          const hName = (h.resume_name || h.job_title || '').trim().toLowerCase();
          if (hId === id || hId === rawDbId || `history-${hId}` === id) return false;
          if (filename && hName === filename.trim().toLowerCase()) return false;
          return true;
        })
      );

      // 3. Mark deleted in localStorage tracking set
      markResumeDeletedLocally(id, filename);

      // 4. Clean up user-scoped local tailored resumes
      const localKey = scopedKey('local_tailored_resumes', sessionUserId);
      const rawLocal = localStorage.getItem(localKey);
      if (rawLocal) {
        try {
          const parsed = JSON.parse(rawLocal);
          if (Array.isArray(parsed)) {
            const filtered = parsed.filter((item: any) => {
              const itemKey = item.id ? String(item.id) : `${item.company}_${item.job_title}`;
              const itemName = (item.resume_name || item.job_title || '').trim().toLowerCase();
              if (itemKey === id || itemKey === rawDbId || `history-${itemKey}` === id) return false;
              if (filename && itemName === filename.trim().toLowerCase()) return false;
              return true;
            });
            localStorage.setItem(localKey, JSON.stringify(filtered));
          }
        } catch (e) {
          console.error(e);
        }
      }

      // 5. Delete from Supabase table if session exists
      if (session?.user?.id) {
        try {
          if (rawDbId) {
            await (supabase as any).from('tailored_resumes').delete().eq('id', rawDbId);
          }
          if (filename) {
            await (supabase as any)
              .from('tailored_resumes')
              .delete()
              .eq('user_id', session.user.id)
              .eq('resume_name', filename);
          }
        } catch (err) {
          console.error('Failed to delete resume from Supabase:', err);
        }
      }

      logActivity('resume_deleted', { resumeId: id, filename });
    },
    [session, markResumeDeletedLocally]
  );
  const renameResume = useCallback((id: string, name: string) => {
    setResumes((prev) => prev.map((r) => (r.id === id ? { ...r, filename: name } : r)));
  }, []);
  const updateResumeContent = useCallback((id: string, content: ResumeContent) => {
    setResumes((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, content } : r));
      if (currentJob) {
        setMatchResults(calculateMatches(next, currentJob));
      }
      return next;
    });
  }, [currentJob]);

  const setPendingResume = useCallback((filename: string, data: ResumeContent) => {
    setPendingResumeFilename(filename);
    setPendingResumeData(data);
  }, []);

  const confirmResumeUpload = useCallback((filename: string, data: ResumeContent, nextView: AppView = 'dashboard') => {
    const newResume: Resume = {
      id: `resume-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      filename: filename || 'Untitled Resume',
      uploadDate: new Date().toISOString().split('T')[0],
      fileSize: '—',
      lastModified: new Date().toISOString().split('T')[0],
      content: data,
    };
    setResumes((prev) => [...prev, newResume]);
    setSelectedResumeId(newResume.id);
    setPendingResumeData(null);
    setPendingResumeFilename('');
    setView(nextView);
    logActivity('resume_uploaded', { filename });
  }, []);

  const runMatching = useCallback((jobOverride?: JobDescription | null) => {
    const job = jobOverride ?? currentJob;
    if (!job) return;
    const results = calculateMatches(resumes, job);
    setMatchResults(results);
    if (results.length > 0) setSelectedResumeId(results[0].resumeId);
    logActivity('matching_run', { jobTitle: job.title, company: job.company });
  }, [resumes, currentJob]);

  const selectResume = useCallback((id: string) => setSelectedResumeId(id), []);

  const clearCurrentJob = useCallback(() => {
    setCurrentJob(null);
    setSuggestions([]);
    setMatchResults([]);
    sessionStorage.removeItem('active_job_intake');
  }, []);

  const generateOptimizations = useCallback(async (resumeIdOverride?: string, intensityOverride?: TailoringIntensity, jobOverride?: JobDescription | null): Promise<{ ok: boolean; error?: string }> => {
    const targetResumeId = resumeIdOverride || selectedResumeId;
    const mode = intensityOverride || tailoringIntensity;
    const targetJob = jobOverride ?? currentJob;
    const resume = resumes.find((r) => r.id === targetResumeId);
    if (!resume || !targetJob) return { ok: false, error: 'No resume or job selected.' };

    if (sessionUserId === 'local-dev-user-id') {
      const localSugs = buildLocalSuggestions(resume.content, targetJob, mode);
      setSuggestions(localSugs);
      logActivity('optimization_run', { resumeId: targetResumeId, jobTitle: targetJob.title, intensity: mode, local: true });
      return { ok: true };
    }

    setIsAiLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('optimize-resume', {
        body: { resume: resume.content, job: targetJob, intensity: mode },
      });
      if (error || data?.error) {
        console.error('Optimize error:', data?.error || error);
        setSuggestions([]);
        return { ok: false, error: data?.error || error?.message || 'Failed to generate suggestions.' };
      }
      setSuggestions(data.suggestions || []);
      logActivity('optimization_run', { resumeId: targetResumeId, jobTitle: targetJob.title, intensity: mode });
      return { ok: true };
    } catch (err: any) {
      console.error('Optimize failed:', err);
      setSuggestions([]);
      return { ok: false, error: err?.message || 'Failed to generate suggestions.' };
    } finally {
      setIsAiLoading(false);
    }
  }, [resumes, selectedResumeId, currentJob, tailoringIntensity, sessionUserId]);

  const acceptSuggestion = useCallback((id: string) => {
    setSuggestions((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'accepted' as const } : s)));
  }, []);

  const rejectSuggestion = useCallback((id: string) => {
    setSuggestions((prev) => prev.map((s) => (s.id === id ? { ...s, status: 'rejected' as const } : s)));
  }, []);

  const editSuggestion = useCallback((id: string, newText: string) => {
    setSuggestions((prev) => prev.map((s) => (s.id === id ? { ...s, suggestedText: newText, status: 'accepted' as const } : s)));
  }, []);

  const acceptAll = useCallback(() => {
    setSuggestions((prev) => prev.map((s) => ({ ...s, status: 'accepted' as const })));
  }, []);

  const resetSuggestions = useCallback(() => {
    setSuggestions((prev) => prev.map((s) => ({ ...s, status: 'pending' as const })));
  }, []);

  const getSelectedResume = useCallback(() => resumes.find((r) => r.id === selectedResumeId), [resumes, selectedResumeId]);

  const currentScore = (() => {
    const match = matchResults.find((m) => m.resumeId === selectedResumeId);
    if (!match) return 0;
    const base = match.score;
    const accepted = suggestions.filter((s) => s.status === 'accepted').length;
    const total = suggestions.length;
    if (total === 0) return base;
    const boost = Math.round((accepted / total) * (100 - base));
    return Math.min(100, base + boost);
  })();

  // History
  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      let allRecords: any[] = [];
      if (session && sessionUserId !== 'local-dev-user-id') {
        let page = 0;
        const pageSize = 1000;
        let hasMore = true;

        while (hasMore) {
          const { data, error } = await (supabase as any)
            .from('tailored_resumes')
            .select('*')
            .order('tailored_date', { ascending: false })
            .range(page * pageSize, (page + 1) * pageSize - 1);

          if (error || !data || data.length === 0) {
            hasMore = false;
          } else {
            allRecords = [...allRecords, ...data];
            if (data.length < pageSize) {
              hasMore = false;
            } else {
              page++;
            }
          }
        }
      }

      // Filter out deleted resumes from Supabase history
      const deletedIds = getDeletedResumeIds();
      allRecords = allRecords.filter((rec: any) => {
        const recKey = rec.id ? String(rec.id) : `${rec.company}_${rec.job_title}`;
        const recName = (rec.resume_name || rec.job_title || '').trim().toLowerCase();
        return !deletedIds.has(recKey) && !deletedIds.has(`history-${recKey}`) && !deletedIds.has(recName);
      });

      // Merge local tailored resumes ONLY for local demo sessions (never across real customer logins)
      if (sessionUserId === LOCAL_DEMO_USER_ID) {
        const local = localStorage.getItem(scopedKey('local_tailored_resumes', sessionUserId));
        if (local) {
          try {
            const parsed = JSON.parse(local);
            if (Array.isArray(parsed)) {
              const existingIds = new Set(allRecords.map((r) => r.id || `${r.company}_${r.job_title}`));
              parsed.forEach((rec: any) => {
                const recKey = rec.id ? String(rec.id) : `${rec.company}_${rec.job_title}`;
                const recName = (rec.resume_name || rec.job_title || '').trim().toLowerCase();

                if (deletedIds.has(recKey) || deletedIds.has(`history-${recKey}`) || deletedIds.has(recName)) {
                  return;
                }

                if (!existingIds.has(recKey)) {
                  allRecords.push(rec);
                }
              });
            }
          } catch (e) {
            console.error('Failed to parse local tailored resumes:', e);
          }
        }
      }

      // Sort records by tailored_date descending
      allRecords.sort((a, b) => new Date(b.tailored_date || b.created_at || 0).getTime() - new Date(a.tailored_date || a.created_at || 0).getTime());
      setHistoryRecords(allRecords);
    } catch (err) {
      console.error('Failed to fetch history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, [sessionUserId, getDeletedResumeIds]);

  const saveTailoredResume = useCallback(async () => {
    if (!sessionUserId || !session) return;
    const resume = resumes.find((r) => r.id === selectedResumeId);
    if (!resume || !currentJob) return;
    const accepted = suggestions.filter((s) => s.status === 'accepted');

    if (sessionUserId === 'local-dev-user-id') {
      const nowIso = new Date().toISOString();
      const localRecord: TailoredResumeRecord = {
        id: `local-tailored-${Date.now()}`,
        resume_name: resume.filename,
        candidate_name: resume.content.name || null,
        job_title: currentJob.title,
        company: currentJob.company,
        job_location: currentJob.location || null,
        score: currentScore,
        resume_content: resume.content,
        job_description: currentJob,
        accepted_suggestions: accepted,
        tailored_date: nowIso,
        created_at: nowIso,
      };
      try {
        const localKey = scopedKey('local_tailored_resumes', sessionUserId);
        const existingRaw = localStorage.getItem(localKey);
        const existing = existingRaw ? JSON.parse(existingRaw) : [];
        const updated = Array.isArray(existing) ? [localRecord, ...existing] : [localRecord];
        localStorage.setItem(localKey, JSON.stringify(updated));
        setHistoryRecords((prev) => [localRecord, ...prev]);
      } catch (err) {
        console.error('Failed to save tailored resume locally:', err);
      }
      return;
    }

    try {
      await (supabase as any).from('tailored_resumes').insert({
        user_id: session.user.id,
        resume_name: resume.filename,
        candidate_name: resume.content.name,
        job_title: currentJob.title,
        company: currentJob.company,
        job_location: currentJob.location,
        job_url: currentJob.url || '',
        position_type: currentJob.positionType || '',
        hr_contact: currentJob.hrContact || '',
        score: currentScore,
        resume_content: resume.content,
        job_description: currentJob,
        accepted_suggestions: accepted,
      });
    } catch (err) {
      console.error('Failed to save tailored resume:', err);
    }
  }, [sessionUserId, session, resumes, selectedResumeId, currentJob, suggestions, currentScore]);

  // Company watchlist
  const fetchTrackedCompanies = useCallback(async () => {
    if (!sessionUserId) return;
    setTrackedCompaniesLoading(true);
    if (sessionUserId === 'local-dev-user-id') {
      try {
        const raw = localStorage.getItem(scopedKey('local_tracked_companies', sessionUserId));
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setTrackedCompanies(parsed);
      } catch {
        setTrackedCompanies([]);
      } finally {
        setTrackedCompaniesLoading(false);
      }
      return;
    }
    try {
      const { data, error } = await (supabase as any).from('tracked_companies')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) setTrackedCompanies(data);
    } catch (err) {
      console.error('Failed to fetch tracked companies:', err);
    } finally {
      setTrackedCompaniesLoading(false);
    }
  }, [sessionUserId]);

  const addTrackedCompany = useCallback(async (companyName: string, careerPageUrl: string) => {
    if (!sessionUserId || !session) return;
    if (sessionUserId === 'local-dev-user-id') {
      const nowIso = new Date().toISOString();
      const companyId = `local-comp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const localCompany: TrackedCompany = {
        id: companyId,
        user_id: sessionUserId,
        company_name: companyName,
        career_page_url: careerPageUrl,
        last_scraped_at: nowIso,
        created_at: nowIso,
      };
      setTrackedCompanies((prev) => {
        const next = [localCompany, ...prev];
        localStorage.setItem(scopedKey('local_tracked_companies', sessionUserId), JSON.stringify(next));
        return next;
      });
      // Seed a matching role preview locally so Watchlist & Match Feed connect seamlessly
      const rolePrefix = jobPreferences?.target_roles?.[0] || 'Senior Software Engineer';
      const localJob: DiscoveredJob = {
        id: `local-job-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        tracked_company_id: companyId,
        title: `${rolePrefix} — ${companyName}`,
        url: careerPageUrl,
        content_hash: companyId,
        raw_text: `${rolePrefix} opening at ${companyName}.`,
        first_seen_at: nowIso,
      };
      setDiscoveredJobs((prev) => {
        const next = [localJob, ...prev];
        localStorage.setItem(scopedKey('local_discovered_jobs', sessionUserId), JSON.stringify(next));
        return next;
      });
      return;
    }
    try {
      const { error } = await (supabase as any).from('tracked_companies').insert({
        user_id: session.user.id,
        company_name: companyName,
        career_page_url: careerPageUrl,
      });
      if (error) throw error;
      await fetchTrackedCompanies();
      logActivity('company_tracked', { companyName });
    } catch (err) {
      console.error('Failed to add tracked company:', err);
      throw err;
    }
  }, [sessionUserId, session, fetchTrackedCompanies, jobPreferences?.target_roles]);

  const deleteTrackedCompany = useCallback(async (id: string) => {
    if (sessionUserId === 'local-dev-user-id') {
      setTrackedCompanies((prev) => {
        const next = prev.filter((c) => c.id !== id);
        localStorage.setItem(scopedKey('local_tracked_companies', sessionUserId), JSON.stringify(next));
        return next;
      });
      setDiscoveredJobs((prev) => {
        const next = prev.filter((j) => j.tracked_company_id !== id);
        localStorage.setItem(scopedKey('local_discovered_jobs', sessionUserId), JSON.stringify(next));
        return next;
      });
      return;
    }
    try {
      const { error } = await (supabase as any).from('tracked_companies').delete().eq('id', id);
      if (error) throw error;
      setTrackedCompanies((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      console.error('Failed to delete tracked company:', err);
    }
  }, [sessionUserId]);

  // Job preferences (one-time profile that scopes discovery for every tracked company)
  const fetchJobPreferences = useCallback(async () => {
    if (!sessionUserId) return;
    setJobPreferencesLoading(true);
    if (sessionUserId === 'local-dev-user-id') {
      try {
        const raw = localStorage.getItem(scopedKey('local_job_preferences', sessionUserId));
        setJobPreferences(raw ? JSON.parse(raw) : null);
      } catch {
        setJobPreferences(null);
      } finally {
        setJobPreferencesLoading(false);
      }
      return;
    }
    try {
      const { data, error } = await (supabase as any).from('job_preferences')
        .select('*')
        .maybeSingle();
      if (!error) setJobPreferences(data || null);
    } catch (err) {
      console.error('Failed to fetch job preferences:', err);
    } finally {
      setJobPreferencesLoading(false);
    }
  }, [sessionUserId]);

  const saveJobPreferences = useCallback(async (prefs: { targetRoles: string[]; experienceYears: number | null; employmentTypes: string[]; workAuthorization: string; locations: string[] }) => {
    if (!sessionUserId || !session) return;
    if (sessionUserId === 'local-dev-user-id') {
      const nowIso = new Date().toISOString();
      const localPrefs: JobPreferences = {
        id: 'local-prefs',
        user_id: sessionUserId,
        target_roles: prefs.targetRoles,
        experience_years: prefs.experienceYears,
        employment_types: prefs.employmentTypes as any,
        work_authorization: prefs.workAuthorization as any,
        locations: prefs.locations,
        updated_at: nowIso,
        created_at: nowIso,
      };
      localStorage.setItem(scopedKey('local_job_preferences', sessionUserId), JSON.stringify(localPrefs));
      setJobPreferences(localPrefs);
      return;
    }
    try {
      const { error } = await (supabase as any).from('job_preferences').upsert({
        user_id: session.user.id,
        target_roles: prefs.targetRoles,
        experience_years: prefs.experienceYears,
        employment_types: prefs.employmentTypes,
        work_authorization: prefs.workAuthorization,
        locations: prefs.locations,
      }, { onConflict: 'user_id' });
      if (error) throw error;
      await fetchJobPreferences();
      logActivity('job_preferences_saved');
    } catch (err) {
      console.error('Failed to save job preferences:', err);
      throw err;
    }
  }, [sessionUserId, session, fetchJobPreferences]);

  // Discovered jobs (RLS scopes rows to the current user's tracked companies)
  const fetchDiscoveredJobs = useCallback(async () => {
    if (!sessionUserId) return;
    setDiscoveredJobsLoading(true);
    if (sessionUserId === 'local-dev-user-id') {
      try {
        const raw = localStorage.getItem(scopedKey('local_discovered_jobs', sessionUserId));
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) setDiscoveredJobs(parsed);
      } catch {
        setDiscoveredJobs([]);
      } finally {
        setDiscoveredJobsLoading(false);
      }
      return;
    }
    try {
      const { data, error } = await (supabase as any).from('discovered_jobs')
        .select('*')
        .order('first_seen_at', { ascending: false });
      if (!error && data) setDiscoveredJobs(data);
    } catch (err) {
      console.error('Failed to fetch discovered jobs:', err);
    } finally {
      setDiscoveredJobsLoading(false);
    }
  }, [sessionUserId]);

  // Application pipeline
  const fetchApplications = useCallback(async () => {
    if (!sessionUserId) return;
    setApplicationsLoading(true);
    if (sessionUserId === 'local-dev-user-id') {
      try {
        const raw = localStorage.getItem(scopedKey('local_applications', sessionUserId));
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          const seen = new Set<string>();
          const deduped = parsed.filter((item: Application) => {
            const key = `${(item.company_name || '').trim().toLowerCase()}::${(item.job_title || '').trim().toLowerCase()}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
          setApplications(deduped);
        }
      } catch {
        setApplications([]);
      } finally {
        setApplicationsLoading(false);
      }
      return;
    }
    try {
      const { data, error } = await (supabase as any).from('applications')
        .select('*')
        .order('updated_at', { ascending: false });
      if (!error && data) setApplications(data);
    } catch (err) {
      console.error('Failed to fetch applications:', err);
    } finally {
      setApplicationsLoading(false);
    }
  }, [sessionUserId]);

  const addApplication = useCallback(async (app: { discoveredJobId?: string | null; tailoredResumeId?: string | null; companyName: string; jobTitle: string; jobUrl?: string | null; initialStatus?: ApplicationStatus }) => {
    if (!sessionUserId || !session) return;
    const statusToUse: ApplicationStatus = app.initialStatus || 'saved';
    if (sessionUserId === 'local-dev-user-id') {
      const nowIso = new Date().toISOString();
      const targetKey = `${app.companyName.trim().toLowerCase()}::${app.jobTitle.trim().toLowerCase()}`;
      setApplications((prev) => {
        const existingIdx = prev.findIndex(
          (item) => `${item.company_name.trim().toLowerCase()}::${item.job_title.trim().toLowerCase()}` === targetKey
        );
        let next: Application[];
        if (existingIdx >= 0) {
          const existing = prev[existingIdx];
          const nextStatus: ApplicationStatus =
            statusToUse === 'applied' || existing.status === 'saved' ? statusToUse : existing.status;
          const updated: Application = {
            ...existing,
            discovered_job_id: app.discoveredJobId ?? existing.discovered_job_id,
            tailored_resume_id: app.tailoredResumeId ?? existing.tailored_resume_id,
            job_url: app.jobUrl ?? existing.job_url,
            status: nextStatus,
            applied_at: nextStatus === 'applied' ? existing.applied_at || nowIso : existing.applied_at,
            updated_at: nowIso,
          };
          next = [updated, ...prev.filter((_, i) => i !== existingIdx)];
        } else {
          const localApp: Application = {
            id: `local-app-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            user_id: sessionUserId,
            discovered_job_id: app.discoveredJobId ?? null,
            tailored_resume_id: app.tailoredResumeId ?? null,
            company_name: app.companyName,
            job_title: app.jobTitle,
            job_url: app.jobUrl ?? null,
            status: statusToUse,
            applied_at: statusToUse === 'applied' ? nowIso : null,
            notes: null,
            updated_at: nowIso,
            created_at: nowIso,
          };
          next = [localApp, ...prev];
        }
        localStorage.setItem(scopedKey('local_applications', sessionUserId), JSON.stringify(next));
        return next;
      });
      return;
    }
    try {
      const { error } = await (supabase as any).from('applications').insert({
        user_id: session.user.id,
        discovered_job_id: app.discoveredJobId ?? null,
        tailored_resume_id: app.tailoredResumeId ?? null,
        company_name: app.companyName,
        job_title: app.jobTitle,
        job_url: app.jobUrl ?? null,
        status: statusToUse,
        applied_at: statusToUse === 'applied' ? new Date().toISOString() : null,
      });
      if (error) throw error;
      await fetchApplications();
      logActivity('application_saved', { companyName: app.companyName, jobTitle: app.jobTitle });
    } catch (err) {
      console.error('Failed to add application:', err);
      throw err;
    }
  }, [sessionUserId, session, fetchApplications]);

  const updateApplicationStatus = useCallback(async (id: string, status: ApplicationStatus) => {
    if (sessionUserId === 'local-dev-user-id') {
      const nowIso = new Date().toISOString();
      setApplications((prev) => {
        const next = prev.map((a) =>
          a.id === id
            ? { ...a, status, applied_at: status === 'applied' ? nowIso : a.applied_at, updated_at: nowIso }
            : a
        );
        localStorage.setItem(scopedKey('local_applications', sessionUserId), JSON.stringify(next));
        return next;
      });
      return;
    }
    try {
      const { error } = await (supabase as any).from('applications')
        .update({ status, applied_at: status === 'applied' ? new Date().toISOString() : undefined })
        .eq('id', id);
      if (error) throw error;
      setApplications((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
      logActivity('application_status_updated', { applicationId: id, status });
    } catch (err) {
      console.error('Failed to update application status:', err);
    }
  }, [sessionUserId]);

  return (
    <AppContext.Provider
      value={{
        session, sessionLoading, view, setView, enterLocalSession, resumes, addResume, deleteResume, renameResume, updateResumeContent,
        candidateProfile, updateCandidateProfile,
        currentJob, setCurrentJob, clearCurrentJob, matchResults, runMatching,
        selectedResumeId, selectResume, suggestions, setSuggestions,
        tailoringIntensity, setTailoringIntensity,
        generateOptimizations, acceptSuggestion, rejectSuggestion, editSuggestion,
        acceptAll, resetSuggestions, getSelectedResume, currentScore,
        isAiLoading, setIsAiLoading,
        pendingResumeData, pendingResumeFilename, setPendingResume, confirmResumeUpload,
        historyRecords, historyLoading, fetchHistory, saveTailoredResume, signOut,
        trackedCompanies, trackedCompaniesLoading, fetchTrackedCompanies, addTrackedCompany, deleteTrackedCompany,
        jobPreferences, jobPreferencesLoading, fetchJobPreferences, saveJobPreferences,
        discoveredJobs, discoveredJobsLoading, fetchDiscoveredJobs,
        applications, applicationsLoading, fetchApplications, addApplication, updateApplicationStatus,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
