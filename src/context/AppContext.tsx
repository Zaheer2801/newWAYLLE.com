import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { Resume, ResumeContent, JobDescription, MatchResult, Suggestion, AppView } from '@/types/resume';
import { mockResumes, calculateMatches } from '@/data/mockData';
import { supabase } from '@/integrations/supabase/client';

interface AppContextType {
  view: AppView;
  setView: (v: AppView) => void;
  resumes: Resume[];
  addResume: (r: Resume) => void;
  deleteResume: (id: string) => void;
  renameResume: (id: string, name: string) => void;
  currentJob: JobDescription | null;
  setCurrentJob: (j: JobDescription | null) => void;
  matchResults: MatchResult[];
  runMatching: (jobOverride?: JobDescription | null) => void;
  selectedResumeId: string | null;
  selectResume: (id: string) => void;
  suggestions: Suggestion[];
  setSuggestions: (s: Suggestion[]) => void;
  generateOptimizations: () => Promise<void>;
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
  confirmResumeUpload: (filename: string, data: ResumeContent) => void;
}

// Use globalThis to keep the same context reference across HMR updates
const APP_CONTEXT_KEY = '__REZUMY_APP_CONTEXT__' as const;
if (!(globalThis as any)[APP_CONTEXT_KEY]) {
  (globalThis as any)[APP_CONTEXT_KEY] = createContext<AppContextType | null>(null);
}
const AppContext = (globalThis as any)[APP_CONTEXT_KEY] as React.Context<AppContextType | null>;

export function AppProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<AppView>('dashboard');
  const [resumes, setResumes] = useState<Resume[]>(mockResumes);
  const [currentJob, setCurrentJob] = useState<JobDescription | null>(null);
  const [matchResults, setMatchResults] = useState<MatchResult[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [pendingResumeData, setPendingResumeData] = useState<ResumeContent | null>(null);
  const [pendingResumeFilename, setPendingResumeFilename] = useState('');

  const addResume = useCallback((r: Resume) => setResumes((prev) => [...prev, r]), []);
  const deleteResume = useCallback((id: string) => setResumes((prev) => prev.filter((r) => r.id !== id)), []);
  const renameResume = useCallback((id: string, name: string) => {
    setResumes((prev) => prev.map((r) => (r.id === id ? { ...r, filename: name } : r)));
  }, []);

  const setPendingResume = useCallback((filename: string, data: ResumeContent) => {
    setPendingResumeFilename(filename);
    setPendingResumeData(data);
  }, []);

  const confirmResumeUpload = useCallback((filename: string, data: ResumeContent) => {
    const newResume: Resume = {
      id: `resume-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      filename: filename || 'Untitled Resume',
      uploadDate: new Date().toISOString().split('T')[0],
      fileSize: '—',
      lastModified: new Date().toISOString().split('T')[0],
      content: data,
    };
    setResumes((prev) => [...prev, newResume]);
    setPendingResumeData(null);
    setPendingResumeFilename('');
    setView('dashboard');
  }, []);

  const runMatching = useCallback((jobOverride?: JobDescription | null) => {
    const job = jobOverride ?? currentJob;
    if (!job) return;
    const results = calculateMatches(resumes, job);
    setMatchResults(results);
    if (results.length > 0) setSelectedResumeId(results[0].resumeId);
  }, [resumes, currentJob]);

  const selectResume = useCallback((id: string) => setSelectedResumeId(id), []);

  const generateOptimizations = useCallback(async () => {
    const resume = resumes.find((r) => r.id === selectedResumeId);
    if (!resume || !currentJob) return;
    setIsAiLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('optimize-resume', {
        body: { resume: resume.content, job: currentJob },
      });
      if (error || data?.error) {
        console.error('Optimize error:', data?.error || error);
        setSuggestions([]);
        return;
      }
      setSuggestions(data.suggestions || []);
    } catch (err) {
      console.error('Optimize failed:', err);
      setSuggestions([]);
    } finally {
      setIsAiLoading(false);
    }
  }, [resumes, selectedResumeId, currentJob]);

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

  return (
    <AppContext.Provider
      value={{
        view, setView, resumes, addResume, deleteResume, renameResume,
        currentJob, setCurrentJob, matchResults, runMatching,
        selectedResumeId, selectResume, suggestions, setSuggestions,
        generateOptimizations, acceptSuggestion, rejectSuggestion, editSuggestion,
        acceptAll, resetSuggestions, getSelectedResume, currentScore,
        isAiLoading, setIsAiLoading,
        pendingResumeData, pendingResumeFilename, setPendingResume, confirmResumeUpload,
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
