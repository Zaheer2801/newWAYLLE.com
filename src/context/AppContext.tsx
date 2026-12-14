import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import { Resume, ResumeContent, JobDescription, MatchResult, Suggestion, AppView, TailoredResumeRecord, TrackedCompany, DiscoveredJob, Application, ApplicationStatus, JobPreferences, CandidateProfile, TailoringIntensity } from '@/types/resume';
import { calculateMatches } from '@/data/mockData';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { clearUserBrowserSession, purgeLegacyUnscopedPii } from '@/lib/localPrivacy';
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

interface AppContextType {
  session: Session | null;
  sessionLoading: boolean;
  view: AppView;
  setView: (v: AppView) => void;
  onboardingCompleted: boolean;
  profileLoaded: boolean;
  completeOnboarding: () => Promise<void>;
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
  const [onboardingCompleted, setOnboardingCompleted] = useState(true);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const syncCandidateProfileToDb = useCallback(async (userId: string, prof: CandidateProfile, extra?: Record<string, any>) => {
    if (!userId) return;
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
          ...(extra || {}),
        },
        { onConflict: 'user_id' }
      );
    } catch (err) {
      console.error('Failed to sync candidate profile to Supabase:', err);
    }
  }, []);

  // Load candidateProfile & onboarding status strictly from Supabase Cloud
  const reloadCandidateProfile = useCallback(async () => {
    if (!sessionUserId) {
      setCandidateProfileState(DEFAULT_CANDIDATE_PROFILE);
      setOnboardingCompleted(true);
      setProfileLoaded(false);
      return;
    }
    purgeLegacyUnscopedPii();
    let loaded: CandidateProfile = { ...DEFAULT_CANDIDATE_PROFILE };
    let onboarded = false;

    try {
      const { data: dbProf } = await (supabase as any)
        .from('profiles')
        .select('full_name, email, phone, avatar_url, linkedin_url, github_url, portfolio_url, visa_status, sponsorship_required, years_of_experience, current_location, target_job_title, bio, onboarding_completed')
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
        onboarded = Boolean(dbProf.onboarding_completed);
      }
    } catch {
      // Fallback if DB columns are pending migration
    }

    if (!loaded.email && session?.user?.email) loaded.email = session.user.email;
    if (!loaded.full_name && session?.user?.user_metadata?.full_name) loaded.full_name = session.user.user_metadata.full_name;
    setCandidateProfileState(loaded);
    setOnboardingCompleted(onboarded);
    setProfileLoaded(true);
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
    void reloadCandidateProfile();
  }, [sessionUserId, reloadCandidateProfile]);

  const updateCandidateProfile = useCallback(
    (updater: CandidateProfile | ((prev: CandidateProfile) => CandidateProfile)) => {
      setCandidateProfileState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (sessionUserId) {
          void syncCandidateProfileToDb(sessionUserId, next);
        }
        if (next.avatar_url) {
          window.dispatchEvent(new Event('avatarUpdated'));
        }
        window.dispatchEvent(new Event('candidateProfileUpdated'));
        return next;
      });
    },
    [sessionUserId, syncCandidateProfileToDb]
  );

  const completeOnboarding = useCallback(async () => {
    setOnboardingCompleted(true);
    if (!sessionUserId) return;
    try {
      await (supabase as any)
        .from('profiles')
        .update({ onboarding_completed: true, updated_at: new Date().toISOString() })
        .eq('user_id', sessionUserId);
    } catch (err) {
      console.error('Failed to persist onboarding completion:', err);
    }
  }, [sessionUserId]);

  // Load base resumes from user_resumes and legacy tailored_resumes in Supabase Cloud
  const loadCloudResumes = useCallback(async () => {
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (!currentSession) return;

      const [{ data: baseRows }, { data: historyRows }] = await Promise.all([
        (supabase as any)
          .from('user_resumes')
          .select('id, display_name, file_name, parsed_content, created_at, updated_at')
          .eq('user_id', currentSession.user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('tailored_resumes')
          .select('id, resume_name, resume_content, tailored_date')
          .eq('user_id', currentSession.user.id)
          .order('tailored_date', { ascending: false }),
      ]);

      const merged: Resume[] = [];
      const seenNames = new Set<string>();

      for (const row of baseRows || []) {
        if (!row.parsed_content) continue;
        const name = row.display_name || row.file_name || 'Untitled Resume';
        seenNames.add(name.trim().toLowerCase());
        merged.push({
          id: String(row.id),
          filename: name,
          uploadDate: new Date(row.created_at).toISOString().split('T')[0],
          fileSize: 'Cloud',
          lastModified: new Date(row.updated_at || row.created_at).toISOString().split('T')[0],
          content: row.parsed_content as ResumeContent,
        });
      }

      for (const record of historyRows || []) {
        if (!record.resume_content) continue;
        const name = record.resume_name || 'Untitled Resume';
        const key = name.trim().toLowerCase();
        if (seenNames.has(key)) continue;
        seenNames.add(key);
        merged.push({
          id: `history-${record.id}`,
          filename: name,
          uploadDate: new Date(record.tailored_date).toISOString().split('T')[0],
          fileSize: 'Cloud',
          lastModified: new Date(record.tailored_date).toISOString().split('T')[0],
          content: record.resume_content as unknown as ResumeContent,
        });
      }

      setResumes(merged);
    } catch (err) {
      console.error('Failed to load cloud resumes:', err);
    }
  }, []);

  // Cloud-only Supabase Auth session management (no offline local guest fallback)
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession || null);
      setSessionLoading(false);
      if (currentSession) logActivity('signed_in');
    });

    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession || null);
      setSessionLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!sessionUserId) return;
    void loadCloudResumes();
  }, [sessionUserId, loadCloudResumes]);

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
    setOnboardingCompleted(true);
    setProfileLoaded(false);
    setSession(null);
    setView('home');
  }, [sessionUserId]);

  const persistResumeToCloud = useCallback(async (resume: Resume): Promise<string> => {
    if (!sessionUserId) return resume.id;
    try {
      const { data, error } = await (supabase as any)
        .from('user_resumes')
        .insert({
          user_id: sessionUserId,
          file_name: `${resume.filename}.json`,
          display_name: resume.filename,
          file_path: `${sessionUserId}/${Date.now()}-${resume.filename}.json`,
          parsed_content: resume.content,
        })
        .select('id')
        .single();
      if (!error && data?.id) return String(data.id);
    } catch (err) {
      console.error('Failed to persist resume to Supabase:', err);
    }
    return resume.id;
  }, [sessionUserId]);

  const addResume = useCallback((r: Resume) => {
    setResumes((prev) => [r, ...prev]);
    void persistResumeToCloud(r).then((dbId) => {
      if (dbId !== r.id) {
        setResumes((prev) => prev.map((item) => (item.id === r.id ? { ...item, id: dbId } : item)));
      }
    });
  }, [persistResumeToCloud]);

  const deleteResume = useCallback(
    async (id: string) => {
      let filename: string | undefined;
      setResumes((prev) => {
        const target = prev.find((r) => r.id === id);
        filename = target?.filename;
        return prev.filter((r) => r.id !== id);
      });

      const rawDbId = id.replace(/^history-/, '');
      setHistoryRecords((prev) =>
        prev.filter((h) => {
          const hId = h.id ? String(h.id) : '';
          const hName = (h.resume_name || h.job_title || '').trim().toLowerCase();
          if (hId === id || hId === rawDbId || `history-${hId}` === id) return false;
          if (filename && hName === filename.trim().toLowerCase()) return false;
          return true;
        })
      );

      if (session?.user?.id) {
        try {
          if (!id.startsWith('history-') && !id.startsWith('resume-')) {
            await (supabase as any).from('user_resumes').delete().eq('id', id).eq('user_id', session.user.id);
          }
          if (rawDbId && (id.startsWith('history-') || !id.startsWith('resume-'))) {
            await (supabase as any).from('tailored_resumes').delete().eq('id', rawDbId).eq('user_id', session.user.id);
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
    [session]
  );
  const renameResume = useCallback((id: string, name: string) => {
    setResumes((prev) => prev.map((r) => (r.id === id ? { ...r, filename: name } : r)));
    if (sessionUserId && !id.startsWith('history-') && !id.startsWith('resume-')) {
      void (supabase as any)
        .from('user_resumes')
        .update({ display_name: name, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', sessionUserId);
    }
  }, [sessionUserId]);
  const updateResumeContent = useCallback((id: string, content: ResumeContent) => {
    setResumes((prev) => {
      const next = prev.map((r) => (r.id === id ? { ...r, content } : r));
      if (currentJob) {
        setMatchResults(calculateMatches(next, currentJob));
      }
      return next;
    });
    if (sessionUserId && !id.startsWith('history-') && !id.startsWith('resume-')) {
      void (supabase as any)
        .from('user_resumes')
        .update({ parsed_content: content, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', sessionUserId);
    }
  }, [currentJob, sessionUserId]);

  const setPendingResume = useCallback((filename: string, data: ResumeContent) => {
    setPendingResumeFilename(filename);
    setPendingResumeData(data);
  }, []);

  const confirmResumeUpload = useCallback((filename: string, data: ResumeContent, nextView: AppView = 'dashboard') => {
    const newResume: Resume = {
      id: `resume-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      filename: filename || 'Untitled Resume',
      uploadDate: new Date().toISOString().split('T')[0],
      fileSize: 'Cloud',
      lastModified: new Date().toISOString().split('T')[0],
      content: data,
    };
    addResume(newResume);
    setSelectedResumeId(newResume.id);
    setPendingResumeData(null);
    setPendingResumeFilename('');
    setView(nextView);
    logActivity('resume_uploaded', { filename });
  }, [addResume]);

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
  }, [resumes, selectedResumeId, currentJob, tailoringIntensity]);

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
      if (session) {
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

      // Sort records by tailored_date descending
      allRecords.sort((a, b) => new Date(b.tailored_date || b.created_at || 0).getTime() - new Date(a.tailored_date || a.created_at || 0).getTime());
      setHistoryRecords(allRecords);
    } catch (err) {
      console.error('Failed to fetch history:', err);
    } finally {
      setHistoryLoading(false);
    }
  }, [session]);

  const saveTailoredResume = useCallback(async () => {
    if (!sessionUserId || !session) return;
    const resume = resumes.find((r) => r.id === selectedResumeId);
    if (!resume || !currentJob) return;
    const accepted = suggestions.filter((s) => s.status === 'accepted');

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
  }, [sessionUserId, session, fetchTrackedCompanies]);

  const deleteTrackedCompany = useCallback(async (id: string) => {
    try {
      const { error } = await (supabase as any).from('tracked_companies').delete().eq('id', id);
      if (error) throw error;
      setTrackedCompanies((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      console.error('Failed to delete tracked company:', err);
    }
  }, []);

  // Job preferences (one-time profile that scopes discovery for every tracked company)
  const fetchJobPreferences = useCallback(async () => {
    if (!sessionUserId) return;
    setJobPreferencesLoading(true);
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
  }, []);

  return (
    <AppContext.Provider
      value={{
        session, sessionLoading, view, setView, onboardingCompleted, profileLoaded, completeOnboarding, resumes, addResume, deleteResume, renameResume, updateResumeContent,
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
