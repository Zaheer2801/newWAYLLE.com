import { useState, useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import type { BatchJobItem, TemplateStyle, JobDescription, CandidateProfile, ResumeContent } from '@/types/resume';
import {
  FileText,
  Layers,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Link as LinkIcon,
  ExternalLink,
  Edit2,
  Eye,
  Trash2,
  CheckSquare,
  Square,
  AlertCircle,
  Briefcase,
  SlidersHorizontal,
  PlusCircle,
  Zap,
  Mail,
  Send,
  Download,
  Copy,
  Check,
  FileDown,
  RotateCcw,
  History,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { getFunctionErrorMessage } from '@/lib/functionError';
import { parseJobLocally } from '@/lib/localParsers';
import { proofreadResume, reorderForJob } from '@/lib/humanProofreader';
import { buildLocalSuggestions } from '@/lib/localTailorFallback';
import { calculateMatches } from '@/data/mockData';
import { evaluateEligibility } from '@/components/rezumy/JobEligibilityModal';
import { createGmailDraft, getFullResumeContent } from '@/lib/gmailDraftService';
import { initiateGoogleOAuth, getStoredGoogleAuth, disconnectGoogleAuth, GOOGLE_CLIENT_ID, saveGoogleAuth } from '@/lib/googleOAuth';
import { scopedKey } from '@/lib/localPrivacy';
// jspdf is only needed at export-click time — dynamically imported inside
// handleDownloadPDF below instead of loaded into the initial bundle.

const TEMPLATE_OPTIONS: Array<{ id: TemplateStyle; label: string; description: string }> = [
  { id: 'ats-standard', label: 'ATS Standard Clean', description: 'Single column, high parser compatibility' },
  { id: 'modern-tech', label: 'Modern Tech', description: 'Sleek dark accents with highlighted skills' },
  { id: 'executive-classic', label: 'Executive Classic', description: 'Formal serif styling for leadership roles' },
  { id: 'minimalist', label: 'Minimalist', description: 'Ultra clean compact 1-page layout' },
];

const DEMO_JOBS: JobDescription[] = [
  {
    id: 'demo-job-1',
    title: 'Senior Lead – SAP Logistics EWM',
    company: 'TechDigital Global',
    location: 'Santa Clara, CA • Hybrid',
    requirements: [
      '7+ years hands-on experience in SAP EWM / Logistics modules',
      'Strong expertise in S/4HANA migration & warehouse execution',
      'Lead cross-functional teams in enterprise SAP rollouts',
    ],
    responsibilities: ['Architect end-to-end warehouse processes', 'Manage client stakeholders and integration sprints'],
    skills: ['SAP EWM', 'S/4HANA', 'Logistics', 'ABAP Integration', 'Team Leadership'],
    rawText: 'Senior Lead – SAP Logistics EWM position requiring 7+ years of experience in SAP EWM and S/4HANA migration.',
    url: 'https://careers.techdigital.com/jobs/sap-ewm-lead',
  },
  {
    id: 'demo-job-2',
    title: 'Cloud Infrastructure SRE Lead',
    company: 'Nexus Automation',
    location: 'San Jose, CA • Remote',
    requirements: [
      '5+ years in DevOps / SRE supporting Kubernetes & AWS Cloud',
      'Proficiency in Terraform, CI/CD pipelines, and Prometheus monitoring',
      'Experience managing high-availability microservice clusters',
    ],
    responsibilities: ['Ensure 99.99% uptime for cloud services', 'Automate deployment pipelines and incident response'],
    skills: ['Kubernetes', 'AWS', 'Terraform', 'Prometheus', 'Python', 'Docker'],
    rawText: 'Cloud Infrastructure SRE Lead role requiring 5+ years in Kubernetes, AWS, and DevOps automation.',
    url: 'https://nexusauto.com/careers/sre-lead',
  },
  {
    id: 'demo-job-3',
    title: 'VP of Enterprise Solutions Architecture',
    company: 'Apex Core Systems',
    location: 'San Francisco, CA • Onsite',
    requirements: [
      '12+ years of executive IT architecture leadership',
      'Track record driving $50M+ enterprise digital transformations',
      'Mastery of multi-cloud architectures, TOGAF, and C-suite communication',
    ],
    responsibilities: ['Define 5-year technology roadmaps for Fortune 500 clients', 'Lead team of 40+ solutions architects'],
    skills: ['Enterprise Architecture', 'TOGAF', 'C-Suite Advisory', 'Multi-Cloud', 'Digital Transformation'],
    rawText: 'VP position requiring 12+ years of senior executive experience in IT architecture.',
    url: 'https://apexcore.com/jobs/vp-architecture',
  },
];

export default function PipelineProgressTab() {
  const { resumes, setCurrentJob, setView, session, setPendingResume, fetchHistory, addApplication, tailoringIntensity } = useApp();
  const { toast } = useToast();

  const [intakeTab, setIntakeTab] = useState<'url' | 'text'>('url');
  const [rawLinksText, setRawLinksText] = useState('');
  const [directJobText, setDirectJobText] = useState('');
  const [items, setItems] = useState<BatchJobItem[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string>('');
  const [globalTemplate, setGlobalTemplate] = useState<TemplateStyle>('ats-standard');
  const [candidateProfile, setCandidateProfile] = useState<CandidateProfile | null>(null);

  const [isProcessingQueue, setIsProcessingQueue] = useState(false);
  const [queueProgress, setQueueProgress] = useState(0);
  const [currentStepText, setCurrentStepText] = useState('');

  const [activeFilter, setActiveFilter] = useState<'all' | 'eligible' | 'warnings' | 'generated'>('all');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);

  // Text Paste Fallback Modal state
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteModalItemId, setPasteModalItemId] = useState<string | null>(null);
  const [manualText, setManualText] = useState('');
  const [pasteLoading, setPasteLoading] = useState(false);

  // Preview & Gmail Modal State
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [activePreviewItem, setActivePreviewItem] = useState<BatchJobItem | null>(null);
  const [previewTab, setPreviewTab] = useState<'resume' | 'cover-letter' | 'gmail'>('resume');
  const [coverLetterText, setCoverLetterText] = useState('');
  const [isGeneratingCL, setIsGeneratingCL] = useState(false);
  const [copiedCL, setCopiedCL] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [googleToken, setGoogleToken] = useState(() => getStoredGoogleAuth(session?.user?.id).token || '');
  const [googleEmail, setGoogleEmail] = useState(() => getStoredGoogleAuth(session?.user?.id).email || '');

  const handleConnectGoogle = async () => {
    toast({ title: 'Connecting to Google OAuth...', description: 'Opening authorization popup.' });
    const res = await initiateGoogleOAuth(undefined, session?.user?.id);
    if (res.ok && res.token) {
      setGoogleToken(res.token);
      if (res.email) setGoogleEmail(res.email);
      toast({
        title: 'Google Connected! ⚡',
        description: `100% Auto-Draft enabled for ${res.email || 'your Gmail account'}. PDF attachments will be added directly into your Gmail Drafts!`,
      });
    } else {
      toast({
        title: 'Google Connect Notice',
        description: res.error || 'Please allow the Google OAuth popup to connect your account.',
        variant: 'destructive',
      });
    }
  };

  useEffect(() => {
    const auth = getStoredGoogleAuth(session?.user?.id);
    setGoogleToken(auth.token || '');
    setGoogleEmail(auth.email || '');
  }, [session?.user?.id]);

  // Load candidate profile
  useEffect(() => {
    if (googleToken) {
      saveGoogleAuth(googleToken, googleEmail || undefined, session?.user?.id);
    }
  }, [googleToken, googleEmail, session?.user?.id]);

  useEffect(() => {
    const userId = session?.user?.id || 'guest';
    const saved = localStorage.getItem(`candidate_profile_${userId}`);
    if (saved) {
      try {
        setCandidateProfile(JSON.parse(saved));
      } catch {
        // ignore invalid cached profile JSON
      }
    }
  }, [session]);

  const itemsKey = `pipeline_items_${session?.user?.id || 'guest'}`;

  // 5-Day Persistence: Load items created within the last 5 days
  useEffect(() => {
    const saved = localStorage.getItem(itemsKey);
    const fiveDaysMs = 5 * 24 * 60 * 60 * 1000;
    const now = Date.now();

    if (saved) {
      try {
        const parsed: BatchJobItem[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const recent = parsed.filter((item) => {
            const created = item.createdAt ? new Date(item.createdAt).getTime() : now;
            return now - created <= fiveDaysMs;
          });
          if (recent.length > 0) {
            setItems(recent);
            return;
          }
        }
      } catch (e) {
        console.error('Failed to parse saved pipeline items:', e);
      }
    }

    // Default demo batch if no saved items exist yet
    const demoItems: BatchJobItem[] = DEMO_JOBS.map((job, idx) => ({
      id: `demo-${idx}`,
      url: job.url || '',
      status: 'extracted',
      job,
      eligibility: computeEligibility(job),
      selectedTemplate: globalTemplate,
      createdAt: new Date().toISOString(),
      appliedState: 'not_applied',
    }));
    setItems(demoItems);
  }, [session, itemsKey]);

  // Auto-save pipeline items to localStorage whenever state changes
  useEffect(() => {
    if (items.length > 0) {
      localStorage.setItem(itemsKey, JSON.stringify(items));
    }
  }, [items, itemsKey]);

  useEffect(() => {
    if (resumes.length > 0 && !selectedResumeId) {
      setSelectedResumeId(resumes[0].id);
    }
  }, [resumes, selectedResumeId]);

  const handleMarkApplied = async (itemId: string, openUrl?: string) => {
    if (openUrl && openUrl !== 'Direct Text Input') {
      window.open(openUrl, '_blank', 'noopener,noreferrer');
    }

    setItems((prev) =>
      prev.map((item) => {
        if (item.id === itemId) {
          const nextApplied: 'not_applied' | 'applied' = item.appliedState === 'applied' ? 'not_applied' : 'applied';
          if (nextApplied === 'applied' && item.job) {
            addApplication({
              companyName: item.job.company,
              jobTitle: item.job.title,
              jobUrl: item.job.url || null,
            }).catch(() => {});
          }
          return { ...item, appliedState: nextApplied };
        }
        return item;
      })
    );

    toast({
      title: 'Application Status Updated! 🎯',
      description: 'Job marked in pipeline and application history.',
    });
  };

  const parseUrlsFromInput = (input: string): string[] => {
    const lines = input.split(/[\n,]+/).map((s) => s.trim()).filter((s) => s.length > 0);
    const urls: string[] = [];
    for (const line of lines) {
      const match = line.match(/https?:\/\/[^\s]+/i);
      if (match) {
        urls.push(match[0]);
      } else if (line.startsWith('www.')) {
        urls.push(`https://${line}`);
      }
    }
    return Array.from(new Set(urls));
  };

  const computeEligibility = (job: JobDescription, overrideExp?: number) => {
    const effectiveProfile: CandidateProfile = candidateProfile || {
      full_name: 'Candidate',
      email: '',
      phone: '',
      linkedin_url: '',
      github_url: '',
      portfolio_url: '',
      visa_status: 'US Citizen',
      sponsorship_required: false,
      years_of_experience: 5,
      current_location: '',
      target_job_title: '',
      bio: '',
    };

    const res = evaluateEligibility(job, effectiveProfile);
    if (overrideExp !== undefined) {
      const expGap = Math.max(0, overrideExp - effectiveProfile.years_of_experience);
      let tier = res.tier;
      if (overrideExp >= 10 && expGap >= 4) tier = 'not_eligible';
      else if (expGap >= 2) tier = 'partially_eligible';
      else tier = 'eligible';

      return {
        ...res,
        requiredExp: overrideExp,
        expGap,
        tier,
      };
    }
    return res;
  };

  // Load Demo Batch
  const handleLoadDemoBatch = () => {
    const demoItems: BatchJobItem[] = DEMO_JOBS.map((job, idx) => ({
      id: `demo-${Date.now()}-${idx}`,
      url: job.url || '',
      status: 'extracted',
      job,
      eligibility: computeEligibility(job),
      selectedTemplate: globalTemplate,
      createdAt: new Date().toISOString(),
      appliedState: 'not_applied',
    }));

    setItems((prev) => [...demoItems, ...prev]);
    toast({
      title: 'Loaded Demo Batch! 🚀',
      description: 'Added 3 realistic sample jobs with eligibility scores to the table below.',
    });
  };

  // Start Batch Extraction
  const handleStartBatchExtraction = async () => {
    const urls = parseUrlsFromInput(rawLinksText);
    if (urls.length === 0) {
      toast({
        title: 'No URLs Found',
        description: 'Please paste at least one job posting URL (e.g. https://...).',
        variant: 'destructive',
      });
      return;
    }

    const newItems: BatchJobItem[] = urls.map((url, idx) => ({
      id: `batch-${Date.now()}-${idx}`,
      url,
      status: 'pending',
      selectedTemplate: globalTemplate,
    }));

    setItems((prev) => [...newItems, ...prev]);
    setRawLinksText('');
    setIsProcessingQueue(true);

    let completedCount = 0;
    const total = newItems.length;

    for (let i = 0; i < newItems.length; i++) {
      const targetItem = newItems[i];
      setCurrentStepText(`Extracting ${i + 1} of ${total}: ${targetItem.url.slice(0, 35)}...`);
      setQueueProgress(Math.round(((i + 0.5) / total) * 100));

      setItems((prev) => prev.map((item) => (item.id === targetItem.id ? { ...item, status: 'extracting' } : item)));

      try {
        let job: JobDescription;
        if (session?.user?.id === 'local-dev-user-id') {
          job = { ...parseJobLocally(targetItem.url), id: `job-${Date.now()}-${i}`, url: targetItem.url };
        } else {
          const { data, error, response } = await supabase.functions.invoke('extract-job', {
            body: { url: targetItem.url },
          });

          if (error || data?.error) {
            throw new Error(data?.error || (await getFunctionErrorMessage(error, response)) || 'Scrape blocked');
          }

          job = {
            id: `job-${Date.now()}-${i}`,
            title: data.title || 'Extracted Role',
            company: data.company || 'Company',
            location: data.location || 'Remote',
            requirements: data.requirements || [],
            responsibilities: data.responsibilities || [],
            skills: data.skills || [],
            rawText: data.rawText || targetItem.url,
            url: targetItem.url,
          };
        }

        const eligibility = computeEligibility(job);

        setItems((prev) =>
          prev.map((item) =>
            item.id === targetItem.id
              ? {
                  ...item,
                  status: 'extracted',
                  job,
                  eligibility,
                }
              : item
          )
        );
      } catch (err: any) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === targetItem.id
              ? {
                  ...item,
                  status: 'blocked',
                  errorMessage: err.message || 'Scraper blocked by site. Click Paste Text to process.',
                }
              : item
          )
        );
      }

      completedCount++;
      setQueueProgress(Math.round((completedCount / total) * 100));
    }

    setIsProcessingQueue(false);
    setCurrentStepText('');
    toast({
      title: 'Batch Extraction Complete!',
      description: `Extracted ${total} job links. Review eligibility and click Tailor Resume below.`,
    });
  };

  // Direct Text Intake
  const handleProcessDirectText = async () => {
    if (!directJobText.trim()) return;
    setIsProcessingQueue(true);
    setCurrentStepText('Parsing job description text...');
    setQueueProgress(50);

    try {
      let job: JobDescription;
      if (session?.user?.id === 'local-dev-user-id') {
        job = { ...parseJobLocally(directJobText), id: `job-${Date.now()}`, rawText: directJobText };
      } else {
        const { data } = await supabase.functions.invoke('extract-job', { body: { text: directJobText } });
        job = {
          id: `job-${Date.now()}`,
          title: data?.title || 'Target Job Position',
          company: data?.company || 'Target Company',
          location: data?.location || 'Remote',
          requirements: data?.requirements || [],
          responsibilities: data?.responsibilities || [],
          skills: data?.skills || [],
          rawText: directJobText,
        };
      }

      const newItem: BatchJobItem = {
        id: `batch-${Date.now()}`,
        url: 'Direct Text Input',
        status: 'extracted',
        job,
        eligibility: computeEligibility(job),
        selectedTemplate: globalTemplate,
      };

      setItems((prev) => [newItem, ...prev]);
      setDirectJobText('');
      toast({ title: 'Job Added!', description: `Extracted details for ${job.title} at ${job.company}` });
    } catch (err) {
      const job: JobDescription = {
        id: `job-${Date.now()}`,
        title: 'Custom Job Description',
        company: 'Target Company',
        location: 'Remote',
        requirements: ['Core requirements parsed from user text'],
        responsibilities: [],
        skills: ['Analysis', 'Communication', 'Technical Execution'],
        rawText: directJobText,
      };
      const newItem: BatchJobItem = {
        id: `batch-${Date.now()}`,
        url: 'Direct Text Input',
        status: 'extracted',
        job,
        eligibility: computeEligibility(job),
        selectedTemplate: globalTemplate,
      };
      setItems((prev) => [newItem, ...prev]);
      setDirectJobText('');
    } finally {
      setIsProcessingQueue(false);
      setQueueProgress(100);
    }
  };

  // Manual Text Paste Fallback Handler
  const handleOpenPasteModal = (itemId: string) => {
    setPasteModalItemId(itemId);
    setManualText('');
    setPasteModalOpen(true);
  };

  const handleSaveManualText = async () => {
    if (!pasteModalItemId || !manualText.trim()) return;
    setPasteLoading(true);
    try {
      const targetItem = items.find((it) => it.id === pasteModalItemId);
      let job: JobDescription;
      if (session?.user?.id === 'local-dev-user-id') {
        job = {
          ...parseJobLocally(manualText),
          id: `job-${Date.now()}`,
          rawText: manualText,
          url: targetItem?.url,
        };
      } else {
        const { data } = await supabase.functions.invoke('extract-job', { body: { text: manualText } });
        job = {
          id: `job-${Date.now()}`,
          title: data?.title || 'Parsed Position',
          company: data?.company || 'Target Company',
          location: data?.location || 'Remote',
          requirements: data?.requirements || [],
          responsibilities: data?.responsibilities || [],
          skills: data?.skills || [],
          rawText: manualText,
          url: targetItem?.url,
        };
      }

      setItems((prev) =>
        prev.map((item) =>
          item.id === pasteModalItemId
            ? {
                ...item,
                status: 'extracted',
                job,
                eligibility: computeEligibility(job),
                errorMessage: undefined,
              }
            : item
        )
      );

      setPasteModalOpen(false);
      toast({ title: 'Job Extracted!', description: `Extracted ${job.title} at ${job.company}` });
    } catch (err) {
      const job: JobDescription = {
        id: `job-${Date.now()}`,
        title: 'Target Position',
        company: 'Target Company',
        location: 'Remote',
        requirements: ['Direct text requirements'],
        responsibilities: [],
        skills: ['Professional Skills'],
        rawText: manualText,
      };
      setItems((prev) =>
        prev.map((item) =>
          item.id === pasteModalItemId
            ? {
                ...item,
                status: 'extracted',
                job,
                eligibility: computeEligibility(job),
              }
            : item
        )
      );
      setPasteModalOpen(false);
    } finally {
      setPasteLoading(false);
    }
  };

  const handleOverrideExperience = (itemId: string, newExp: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== itemId || !item.job) return item;
        return {
          ...item,
          overrideRequiredExp: newExp,
          eligibility: computeEligibility(item.job, newExp),
        };
      })
    );
    toast({ title: 'Criteria Updated', description: `Set required experience to ${newExp} years.` });
  };

  const saveToHistoryRecord = async (job: JobDescription, score: number, tailoredResumeContent?: any) => {
    const masterResume = resumes.find((r) => r.id === selectedResumeId) || resumes[0];
    const finalContent = tailoredResumeContent || getFullResumeContent(candidateProfile, job, masterResume?.content);
    const recordId = `tr-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const record = {
      id: recordId,
      resume_name: `${candidateProfile?.full_name || 'Zaheer_Shaik'}_${job.company}_Tailored.pdf`,
      candidate_name: candidateProfile?.full_name || 'Zaheer Abbas Shaik',
      job_title: job.title,
      company: job.company,
      job_location: job.location,
      job_url: job.url || '',
      position_type: job.positionType || 'Full-time',
      hr_contact: job.hrContact || `careers@${job.company.toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
      score: score,
      tailored_date: new Date().toISOString(),
      resume_content: finalContent,
      job_description: job,
      accepted_suggestions: [],
    };

    try {
      const localKey = scopedKey('local_tailored_resumes', session?.user?.id);
      const existing = localStorage.getItem(localKey);
      const list = existing ? JSON.parse(existing) : [];
      const filtered = list.filter((r: any) => !(r.company === job.company && r.job_title === job.title));
      filtered.unshift(record);
      localStorage.setItem(localKey, JSON.stringify(filtered));
    } catch (e) {
      console.error('Failed to save local tailored resumes:', e);
    }

    if (session?.user?.id) {
      try {
        await (supabase as any).from('tailored_resumes').insert({
          user_id: session.user.id,
          resume_name: record.resume_name,
          candidate_name: record.candidate_name,
          job_title: record.job_title,
          company: record.company,
          job_location: record.job_location,
          job_url: record.job_url,
          position_type: record.position_type,
          hr_contact: record.hr_contact,
          score: record.score,
          resume_content: record.resume_content,
          job_description: record.job_description,
          accepted_suggestions: record.accepted_suggestions,
        });

        await addApplication({
          companyName: job.company,
          jobTitle: job.title,
          jobUrl: job.url || null,
        });
      } catch (err) {
        console.error('Failed to save tailored_resumes to Supabase:', err);
      }
    }

    await fetchHistory();
  };

  const handleGenerateResume = async (itemId: string) => {
    const targetItem = items.find((it) => it.id === itemId);
    if (!targetItem || !targetItem.job) return;

    setItems((prev) => prev.map((item) => (item.id === itemId ? { ...item, status: 'generating' } : item)));

    const buildPolishedContent = (
      base: ResumeContent,
      job: JobDescription,
      sugs: Array<{ section: string; experienceIndex?: number; bulletIndex?: number; suggestedText: string }>
    ): { tailored: ResumeContent; score: number } => {
      const updatedExp = base.experience.map((e) => ({ ...e, bullets: [...e.bullets] }));
      let updatedSummary = base.summary;
      for (const s of sugs) {
        if (s.section === 'summary' && s.suggestedText?.trim()) {
          updatedSummary = s.suggestedText;
        } else if (
          s.section === 'experience' &&
          typeof s.experienceIndex === 'number' &&
          typeof s.bulletIndex === 'number' &&
          updatedExp[s.experienceIndex] &&
          s.suggestedText?.trim()
        ) {
          updatedExp[s.experienceIndex].bullets[s.bulletIndex] = s.suggestedText;
        }
      }
      const { cleaned } = proofreadResume({ ...base, summary: updatedSummary, experience: updatedExp });
      const { reordered } = reorderForJob(cleaned, job);
      const matchRes = calculateMatches(
        [{ id: 'batch-eval', filename: 'batch', uploadDate: '', fileSize: '', lastModified: '', content: reordered }],
        job
      );
      const score = matchRes[0]?.score ?? 0;
      return { tailored: reordered, score };
    };

    try {
      const masterResume = resumes.find((r) => r.id === selectedResumeId) || resumes[0];
      const masterContent: ResumeContent = getFullResumeContent(candidateProfile, targetItem.job, masterResume?.content);

      let rawSuggestions: Array<{ section: string; experienceIndex?: number; bulletIndex?: number; suggestedText: string }> = [];
      if (session?.user?.id === 'local-dev-user-id') {
        rawSuggestions = buildLocalSuggestions(masterContent, targetItem.job, tailoringIntensity);
      } else {
        const { data, error } = await supabase.functions.invoke('optimize-resume', {
          body: {
            resume: masterContent,
            job: targetItem.job,
            intensity: tailoringIntensity,
          },
        });
        rawSuggestions = !error && Array.isArray(data?.suggestions) && data.suggestions.length > 0
          ? data.suggestions
          : buildLocalSuggestions(masterContent, targetItem.job, tailoringIntensity);
      }

      const { tailored: tailoredContent, score } = buildPolishedContent(masterContent, targetItem.job, rawSuggestions);

      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                status: 'generated',
                tailoredScore: score,
                tailoredResume: tailoredContent,
              }
            : item
        )
      );

      await saveToHistoryRecord(targetItem.job, score, tailoredContent);

      toast({
        title: 'ATS Resume Tailored & Saved to History! ✨',
        description: `Generated customized resume (${score}% Match) for ${targetItem.job.title}`,
      });
    } catch (err: any) {
      const masterResume = resumes.find((r) => r.id === selectedResumeId) || resumes[0];
      const masterContent = getFullResumeContent(candidateProfile, targetItem.job, masterResume?.content);
      const localSugs = buildLocalSuggestions(masterContent, targetItem.job, tailoringIntensity);
      const { tailored: fallbackContent, score: fallbackScore } = buildPolishedContent(masterContent, targetItem.job, localSugs);

      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                status: 'generated',
                tailoredScore: fallbackScore,
                tailoredResume: fallbackContent,
              }
            : item
        )
      );

      await saveToHistoryRecord(targetItem.job, fallbackScore, fallbackContent);

      toast({
        title: 'ATS Resume Tailored & Saved to History! ✨',
        description: `Customized resume (${fallbackScore}% Match) created for ${targetItem.job.title}`,
      });
    }
  };

  const handleGenerateTailored = handleGenerateResume;

  const handleBatchGenerateSelected = async () => {
    if (selectedItemIds.length === 0) return;
    const eligibleToGenerate = items.filter((i) => selectedItemIds.includes(i.id) && i.status === 'extracted');
    if (eligibleToGenerate.length === 0) {
      toast({ title: 'No Eligible Jobs Selected', description: 'Select extracted jobs to generate resumes.', variant: 'destructive' });
      return;
    }

    toast({ title: 'Batch Tailoring Started ⚡', description: `Generating ATS resumes for ${eligibleToGenerate.length} selected jobs...` });
    for (const item of eligibleToGenerate) {
      await handleGenerateResume(item.id);
    }
    setSelectedItemIds([]);
  };

  // Open Preview Modal Directly in Pipeline Dashboard
  const handleOpenPreviewModal = (item: BatchJobItem, initialTab: 'resume' | 'cover-letter' | 'gmail' = 'resume') => {
    if (!item.job) return;
    setActivePreviewItem(item);
    setPreviewTab(initialTab);
    setCurrentJob(item.job);
    if (item.tailoredResume) {
      const filename = item.job?.title
        ? `${item.job.title}${item.job.company ? ` - ${item.job.company}` : ''}`
        : 'Tailored Resume';
      setPendingResume(filename, item.tailoredResume);
    }

    // Set recipient HR email
    const companyClean = item.job.company.toLowerCase().replace(/[^a-z0-9]/g, '');
    setRecipientEmail(`careers@${companyClean || 'company'}.com`);

    // Auto-generate Cover Letter Text
    generateCoverLetterForItem(item);
    setPreviewModalOpen(true);
  };

  // Generate Cover Letter Text for Item
  const generateCoverLetterForItem = (item: BatchJobItem) => {
    const candidateName = candidateProfile?.full_name || 'Candidate';
    const yearsExp = candidateProfile?.years_of_experience || 5;
    const jobTitle = item.job?.title || 'Target Role';
    const company = item.job?.company || 'Target Company';
    const keySkills = item.job?.skills.slice(0, 4).join(', ') || 'product and engineering delivery';

    const letter = `Hi ${company} Team,

I'm applying for the ${jobTitle} role at ${company}. Across ${yearsExp}+ years working with ${keySkills}, most of my focus has been shipping reliable systems and practical workflows directly aligned with what your team needs.

I've attached my tailored resume for this opening and would be happy to share context on my recent projects. Thanks for reading.

Best,
${candidateName}
${[candidateProfile?.phone, candidateProfile?.email, candidateProfile?.linkedin_url].filter(Boolean).join(' | ')}`;

    setCoverLetterText(letter.trim());
  };

  // Launch Gmail Compose / Draft Launcher
  const handleLaunchGmail = async () => {
    if (!activePreviewItem || !activePreviewItem.job) return;
    const candidateName = candidateProfile?.full_name || 'Candidate';
    const jobTitle = activePreviewItem.job.title;
    const company = activePreviewItem.job.company;

    const storedToken = googleToken.trim() || getStoredGoogleAuth(session?.user?.id).token || undefined;

    if (storedToken) {
      toast({ title: 'Creating 100% Auto-Draft...', description: `Uploading PDF resume & cover letter directly into your Gmail Drafts folder.` });
      const result = await createGmailDraft(
        {
          candidateProfile,
          job: activePreviewItem.job,
          tailoredResume: activePreviewItem.tailoredResume || null,
          coverLetterText,
          recipientEmail,
        },
        storedToken
      );

      if (result.isApiSuccess) {
        toast({
          title: '100% Auto-Draft Saved with Attachment! 📥',
          description: `Draft created directly in your Gmail inbox with PDF resume attached! Opening Gmail Drafts...`,
        });
        window.open(result.draftUrl, '_blank');
        return;
      } else if (result.apiError) {
        toast({
          title: 'Google OAuth Token Notice',
          description: `Token error: ${result.apiError}. Falling back to Web Compose + PDF Download.`,
          variant: 'destructive',
        });
      }
    }

    // 1. Auto-download the PDF resume so user has it ready in Downloads
    await handleDownloadPDF();

    toast({ title: 'Creating Gmail Draft...', description: `Opening Gmail Compose tab for ${company}.` });

    const result = await createGmailDraft({
      candidateProfile,
      job: activePreviewItem.job,
      tailoredResume: activePreviewItem.tailoredResume || null,
      coverLetterText,
      recipientEmail,
    });

    window.open(result.draftUrl, '_blank');

    toast({
      title: 'Gmail Draft Launched! ✉️',
      description: `Gmail opened with pre-filled details. PDF resume downloaded—click 📎 Attachment in Gmail to attach!`,
    });
  };

  // Download PDF Resume
  const handleDownloadPDF = async () => {
    if (!activePreviewItem || !activePreviewItem.job) return;
    const content = getFullResumeContent(candidateProfile, activePreviewItem.job, activePreviewItem.tailoredResume);

    toast({ title: 'Generating PDF...', description: 'Creating complete ATS multi-page PDF.' });
    const { default: jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 18;
    const usableWidth = pageWidth - margin * 2;
    let y = 18;

    const checkPageBreak = (needed: number) => {
      if (y + needed > pageHeight - margin) {
        doc.addPage();
        y = 18;
      }
    };

    // Header
    doc.setFontSize(18);
    doc.setFont('helvetica', 'bold');
    doc.text(content.name, pageWidth / 2, y, { align: 'center' });
    y += 7;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    const contactLine = [content.location, content.email, content.phone, content.linkedin].filter(Boolean).join(' • ');
    doc.text(contactLine, pageWidth / 2, y, { align: 'center' });
    y += 9;

    // Summary
    checkPageBreak(25);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('PROFESSIONAL SUMMARY', margin, y);
    y += 5;
    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    const summaryLines = doc.splitTextToSize(content.summary, usableWidth);
    doc.text(summaryLines, margin, y);
    y += summaryLines.length * 4.8 + 6;

    // Experience
    checkPageBreak(30);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('WORK EXPERIENCE', margin, y);
    y += 6;

    (content.experience || []).forEach((exp) => {
      checkPageBreak(22);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(exp.title, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(exp.dateRange, pageWidth - margin, y, { align: 'right' });
      y += 4.5;
      doc.text(`${exp.company} | ${exp.location}`, margin, y);
      y += 5;

      (exp.bullets || []).forEach((bullet) => {
        const bulletLines = doc.splitTextToSize(`• ${bullet}`, usableWidth - 5);
        checkPageBreak(bulletLines.length * 4.5);
        doc.text(bulletLines, margin + 3, y);
        y += bulletLines.length * 4.5;
      });
      y += 4;
    });

    // Education
    if (content.education && content.education.length > 0) {
      checkPageBreak(25);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('EDUCATION', margin, y);
      y += 6;
      content.education.forEach((edu) => {
        checkPageBreak(12);
        doc.setFontSize(10);
        doc.setFont('helvetica', 'bold');
        doc.text(edu.degree, margin, y);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.text(edu.year, pageWidth - margin, y, { align: 'right' });
        y += 4.5;
        doc.text(`${edu.university} | ${edu.location}`, margin, y);
        y += 6;
      });
    }

    // Skills
    if (content.skills && content.skills.length > 0) {
      checkPageBreak(25);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('TECHNICAL SKILLS & COMPETENCIES', margin, y);
      y += 6;
      doc.setFontSize(9.5);
      content.skills.forEach((skCat) => {
        checkPageBreak(10);
        doc.setFont('helvetica', 'bold');
        doc.text(`${skCat.category}: `, margin, y);
        const catWidth = doc.getTextWidth(`${skCat.category}: `);
        doc.setFont('helvetica', 'normal');
        const skillLines = doc.splitTextToSize(skCat.skills.join(', '), usableWidth - catWidth);
        doc.text(skillLines, margin + catWidth, y);
        y += skillLines.length * 4.8 + 2;
      });
      y += 4;
    }

    // Certifications
    if (content.certifications && content.certifications.length > 0) {
      checkPageBreak(20);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      doc.text('CERTIFICATIONS & CREDENTIALS', margin, y);
      y += 6;
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'normal');
      content.certifications.forEach((cert) => {
        checkPageBreak(7);
        const certLines = doc.splitTextToSize(`• ${cert}`, usableWidth - 3);
        doc.text(certLines, margin + 2, y);
        y += certLines.length * 4.8 + 1;
      });
    }

    const safeTitle = activePreviewItem.job.title.replace(/[^a-z0-9]/gi, '_');
    doc.save(`${content.name.replace(/\s+/g, '_')}_${safeTitle}_Resume.pdf`);
    toast({ title: 'PDF Downloaded! 📄', description: 'Saved complete multi-page ATS resume PDF.' });
  };

  const filteredItems = items.filter((item) => {
    if (activeFilter === 'eligible') return item.eligibility?.tier === 'eligible';
    if (activeFilter === 'warnings') return item.eligibility?.tier !== 'eligible';
    if (activeFilter === 'generated') return item.status === 'generated';
    return true;
  });

  const toggleSelectAll = () => {
    if (selectedItemIds.length === filteredItems.length) {
      setSelectedItemIds([]);
    } else {
      setSelectedItemIds(filteredItems.map((i) => i.id));
    }
  };

  const toggleSelectItem = (id: string) => {
    setSelectedItemIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 bg-gradient-to-r from-muted/40 via-muted/20 to-transparent p-5 rounded-2xl border border-border/50">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-foreground">Pipeline Progress & Bulk ATS Generator</h2>
              <p className="text-xs text-muted-foreground">
                Batch-process target job postings, analyze qualification match, and generate tailored ATS resumes on demand.
              </p>
            </div>
          </div>
        </div>

        {/* Global Toolbar Controls */}
        <div className="flex flex-wrap items-center gap-3 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-border">
          <div className="space-y-1">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Base Master Resume</p>
            <Select value={selectedResumeId} onValueChange={setSelectedResumeId}>
              <SelectTrigger className="h-8 text-xs w-[170px]">
                <SelectValue placeholder="Select Base Resume" />
              </SelectTrigger>
              <SelectContent>
                {resumes.map((r) => (
                  <SelectItem key={r.id} value={r.id} className="text-xs">
                    {r.filename}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Global Template Style</p>
            <Select value={globalTemplate} onValueChange={(val: TemplateStyle) => setGlobalTemplate(val)}>
              <SelectTrigger className="h-8 text-xs w-[160px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TEMPLATE_OPTIONS.map((t) => (
                  <SelectItem key={t.id} value={t.id} className="text-xs">
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Clean Dual Intake Card */}
      <Card className="p-5 border-border shadow-sm space-y-4">
        <Tabs value={intakeTab} onValueChange={(v: any) => setIntakeTab(v)} className="w-full">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <TabsList className="h-8 p-1 bg-muted/60">
              <TabsTrigger value="url" className="text-xs h-6 px-3 gap-1.5">
                <LinkIcon className="h-3.5 w-3.5" /> Paste Job URLs
              </TabsTrigger>
              <TabsTrigger value="text" className="text-xs h-6 px-3 gap-1.5">
                <FileText className="h-3.5 w-3.5" /> Paste Description Text
              </TabsTrigger>
            </TabsList>

            <Button
              variant="ghost"
              size="sm"
              onClick={handleLoadDemoBatch}
              className="text-xs text-primary hover:bg-primary/10 gap-1.5 font-semibold h-7"
            >
              <PlusCircle className="h-3.5 w-3.5" /> + Load Demo Batch (3 Sample Jobs)
            </Button>
          </div>

          <TabsContent value="url" className="space-y-3 mt-0">
            <Textarea
              placeholder="Paste job posting URLs (one per line)...&#10;https://linkedin.com/jobs/view/123456&#10;https://indeed.com/viewjob?jk=78910&#10;https://greenhouse.io/jobs/45678"
              value={rawLinksText}
              onChange={(e) => setRawLinksText(e.target.value)}
              className="min-h-[100px] text-xs font-mono"
            />

            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-muted-foreground font-mono">
                {parseUrlsFromInput(rawLinksText).length} URLs detected
              </span>

              <Button
                onClick={handleStartBatchExtraction}
                disabled={parseUrlsFromInput(rawLinksText).length === 0 || isProcessingQueue}
                className="text-xs font-semibold gap-2 h-8"
              >
                {isProcessingQueue ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5 text-amber-300 fill-amber-300" />}
                Extract & Process Jobs
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="text" className="space-y-3 mt-0">
            <Textarea
              placeholder="Paste full job description text here..."
              value={directJobText}
              onChange={(e) => setDirectJobText(e.target.value)}
              className="min-h-[110px] text-xs"
            />

            <div className="flex justify-end pt-1">
              <Button
                onClick={handleProcessDirectText}
                disabled={!directJobText.trim() || isProcessingQueue}
                className="text-xs font-semibold gap-2 h-8"
              >
                {isProcessingQueue ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-amber-300" />}
                Process Job Text
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </Card>

      {/* Embedded Queue Progress Strip */}
      {isProcessingQueue && (
        <Card className="p-3 border-primary/30 bg-primary/5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-primary flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> {currentStepText}
            </span>
            <span className="font-mono font-bold text-foreground">{queueProgress}%</span>
          </div>
          <Progress value={queueProgress} className="h-1.5" />
        </Card>
      )}

      {/* Clean Table Section */}
      <div className="space-y-3">
        {/* Table Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border">
          <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg text-xs overflow-x-auto">
            <Button
              variant={activeFilter === 'all' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setActiveFilter('all')}
              className="h-7 text-xs"
            >
              All Jobs ({items.length})
            </Button>
            <Button
              variant={activeFilter === 'eligible' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setActiveFilter('eligible')}
              className="h-7 text-xs text-emerald-600 dark:text-emerald-400 font-semibold"
            >
              🟢 Eligible ({items.filter((i) => i.eligibility?.tier === 'eligible').length})
            </Button>
            <Button
              variant={activeFilter === 'warnings' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setActiveFilter('warnings')}
              className="h-7 text-xs text-amber-600 dark:text-amber-400 font-semibold"
            >
              🟡 Gap Warnings ({items.filter((i) => i.eligibility?.tier !== 'eligible').length})
            </Button>
            <Button
              variant={activeFilter === 'generated' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setActiveFilter('generated')}
              className="h-7 text-xs text-primary font-semibold"
            >
              ✨ Tailored ({items.filter((i) => i.status === 'generated').length})
            </Button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedItemIds.length > 0 && (
              <Button
                size="sm"
                onClick={handleBatchGenerateSelected}
                className="h-7 text-xs font-semibold gap-1.5 bg-primary text-primary-foreground shadow"
              >
                <Zap className="h-3 w-3 text-amber-300 fill-amber-300" /> Tailor Selected ({selectedItemIds.length})
              </Button>
            )}

            {items.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setItems([]);
                  setSelectedItemIds([]);
                }}
                className="text-xs h-7 text-muted-foreground hover:text-destructive gap-1"
              >
                <Trash2 className="h-3 w-3" /> Clear Table
              </Button>
            )}
          </div>
        </div>

        {/* The Clean Table */}
        <Card className="overflow-hidden border-border shadow-sm">
          {filteredItems.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mx-auto">
                <Briefcase className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">No Jobs in Pipeline Yet</h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1">
                  Paste target job posting URLs above or click <strong>+ Load Demo Batch</strong> to test the bulk intake pipeline.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={handleLoadDemoBatch} className="text-xs gap-1.5">
                <PlusCircle className="h-3.5 w-3.5" /> Load Demo Batch (3 Jobs)
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border text-muted-foreground font-semibold">
                  <tr>
                    <th className="p-3 w-10">
                      <Button variant="ghost" size="icon" className="h-5 w-5" aria-label={selectedItemIds.length === filteredItems.length && filteredItems.length > 0 ? 'Deselect all rows' : 'Select all rows'} onClick={toggleSelectAll}>
                        {selectedItemIds.length === filteredItems.length && filteredItems.length > 0 ? (
                          <CheckSquare className="h-3.5 w-3.5 text-primary" />
                        ) : (
                          <Square className="h-3.5 w-3.5 text-muted-foreground" />
                        )}
                      </Button>
                    </th>
                    <th className="p-3">Target Role & Company</th>
                    <th className="p-3">Eligibility & Criteria</th>
                    <th className="p-3">Template</th>
                    <th className="p-3">ATS Fit %</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredItems.map((item) => {
                    const isSelected = selectedItemIds.includes(item.id);
                    const el = item.eligibility;

                    return (
                      <tr key={item.id} className={`hover:bg-accent/40 transition-colors ${isSelected ? 'bg-primary/5' : ''}`}>
                        <td className="p-3">
                          <Button variant="ghost" size="icon" className="h-5 w-5" aria-label={isSelected ? `Deselect ${item.job?.title || 'row'}` : `Select ${item.job?.title || 'row'}`} onClick={() => toggleSelectItem(item.id)}>
                            {isSelected ? <CheckSquare className="h-3.5 w-3.5 text-primary" /> : <Square className="h-3.5 w-3.5 text-muted-foreground" />}
                          </Button>
                        </td>

                        {/* Job Details */}
                        <td className="p-3 max-w-[250px]">
                          {item.job ? (
                            <div className="space-y-0.5">
                              <p className="font-bold text-foreground text-xs truncate">{item.job.title}</p>
                              <p className="text-[11px] text-muted-foreground truncate">
                                {item.job.company} • {item.job.location || 'Remote'}
                              </p>
                              {item.url && item.url !== 'Direct Text Input' && (
                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[10px] text-primary hover:underline inline-flex items-center gap-1"
                                >
                                  View Source <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                            </div>
                          ) : item.status === 'blocked' ? (
                            <div>
                              <p className="font-semibold text-destructive text-xs flex items-center gap-1">
                                <AlertCircle className="h-3.5 w-3.5" /> Scraper Blocked
                              </p>
                              <p className="text-[11px] text-muted-foreground truncate">{item.url}</p>
                            </div>
                          ) : (
                            <div>
                              <p className="font-semibold text-foreground text-xs flex items-center gap-1">
                                <Loader2 className="h-3 w-3 animate-spin text-primary" /> Extracting details...
                              </p>
                              <p className="text-[11px] text-muted-foreground truncate">{item.url}</p>
                            </div>
                          )}
                        </td>

                        {/* Eligibility Status & Override */}
                        <td className="p-3">
                          {el ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                {el.tier === 'eligible' && (
                                  <Badge className="bg-emerald-500 text-white font-semibold text-[10px] gap-1 shadow-xs">
                                    <CheckCircle2 className="h-3 w-3" /> Fully Eligible
                                  </Badge>
                                )}
                                {el.tier === 'partially_eligible' && (
                                  <Badge className="bg-amber-500 text-white font-semibold text-[10px] gap-1 shadow-xs">
                                    <AlertTriangle className="h-3 w-3" /> Partial Gap
                                  </Badge>
                                )}
                                {el.tier === 'not_eligible' && (
                                  <Badge className="bg-rose-600 text-white font-semibold text-[10px] gap-1 shadow-xs">
                                    <XCircle className="h-3 w-3" /> Seniority Gap
                                  </Badge>
                                )}

                                {/* Editable Experience Popover */}
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button variant="ghost" size="sm" className="h-5 px-1.5 text-[10px] text-muted-foreground hover:text-foreground gap-1 border border-border/60">
                                      <Edit2 className="h-2.5 w-2.5" /> {el.requiredExp}y req
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-56 p-3 text-xs space-y-2">
                                    <p className="font-semibold text-foreground">Adjust Required Experience</p>
                                    <p className="text-[11px] text-muted-foreground">
                                      Override required years to re-evaluate eligibility:
                                    </p>
                                    <div className="flex gap-1">
                                      {[2, 3, 5, 8, 10, 12].map((years) => (
                                        <Button
                                          key={years}
                                          size="sm"
                                          variant={el.requiredExp === years ? 'default' : 'outline'}
                                          onClick={() => handleOverrideExperience(item.id, years)}
                                          className="h-6 text-[10px] px-2 flex-1"
                                        >
                                          {years}y
                                        </Button>
                                      ))}
                                    </div>
                                  </PopoverContent>
                                </Popover>
                              </div>

                              <p className="text-[11px] text-muted-foreground line-clamp-1 max-w-[260px]">
                                {el.reasons[0] || 'Experience aligned with job criteria'}
                              </p>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">—</span>
                          )}
                        </td>

                        {/* Template Dropdown */}
                        <td className="p-3">
                          <Select
                            value={item.selectedTemplate}
                            onValueChange={(val: TemplateStyle) =>
                              setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, selectedTemplate: val } : i)))
                            }
                          >
                            <SelectTrigger className="h-7 text-[11px] w-[130px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {TEMPLATE_OPTIONS.map((t) => (
                                <SelectItem key={t.id} value={t.id} className="text-xs">
                                  {t.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>

                        {/* ATS Fit % Score */}
                        <td className="p-3">
                          {item.tailoredScore ? (
                            <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-bold px-2 py-0.5">
                              ✨ {item.tailoredScore}% Match
                            </Badge>
                          ) : (
                            <span className="text-[11px] text-muted-foreground font-mono">Not generated</span>
                          )}
                        </td>

                        {/* Multi Actions Column: Preview, Cover Letter, Gmail Export */}
                        <td className="p-3 text-right">
                          {item.status === 'blocked' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenPasteModal(item.id)}
                              className="h-7 text-xs border-destructive/40 text-destructive hover:bg-destructive/10 gap-1"
                            >
                              <FileText className="h-3 w-3" /> Paste Text
                            </Button>
                          ) : item.status === 'generating' ? (
                            <Button size="sm" disabled className="h-7 text-xs gap-1">
                              <Loader2 className="h-3 w-3 animate-spin" /> Tailoring...
                            </Button>
                          ) : item.status === 'generated' ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                onClick={() => handleOpenPreviewModal(item, 'resume')}
                                className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 font-semibold shadow-xs"
                              >
                                <Sparkles className="h-3.5 w-3.5 text-amber-300 fill-amber-300" /> Application Pack
                              </Button>

                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleGenerateTailored(item.id)}
                                className="h-7 text-xs gap-1 border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 font-semibold"
                                title="Re-tailor & regenerate ATS resume for this job"
                              >
                                <RotateCcw className="h-3 w-3" /> Redo Resume
                              </Button>

                              {item.appliedState === 'applied' ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleMarkApplied(item.id)}
                                  className="h-7 text-xs gap-1 border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold hover:bg-emerald-500/20"
                                  title="Applied! Click to toggle status"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Applied ✅
                                </Button>
                              ) : item.url && item.url !== 'Direct Text Input' ? (
                                <Button
                                  size="sm"
                                  onClick={() => handleMarkApplied(item.id, item.url)}
                                  className="h-7 text-xs gap-1 bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-xs"
                                  title="Open job link & mark as Applied"
                                >
                                  Apply Here <ExternalLink className="h-3 w-3" />
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleMarkApplied(item.id)}
                                  className="h-7 text-xs gap-1 border-primary/30 text-primary hover:bg-primary/10 font-semibold"
                                >
                                  Mark Applied
                                </Button>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                onClick={() => handleGenerateResume(item.id)}
                                disabled={!item.job}
                                className="h-7 text-xs font-semibold gap-1"
                              >
                                <Sparkles className="h-3 w-3 text-amber-300" /> Tailor Resume
                              </Button>

                              {item.appliedState === 'applied' ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleMarkApplied(item.id)}
                                  className="h-7 text-xs gap-1 border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold hover:bg-emerald-500/20"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Applied ✅
                                </Button>
                              ) : item.url && item.url !== 'Direct Text Input' ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleMarkApplied(item.id, item.url)}
                                  className="h-7 text-xs gap-1 border-primary/30 text-primary hover:bg-primary/10 font-semibold"
                                >
                                  Apply Here <ExternalLink className="h-3 w-3" />
                                </Button>
                              ) : null}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Manual Text Paste Fallback Dialog */}
      <Dialog open={pasteModalOpen} onOpenChange={setPasteModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" /> Paste Job Description Text
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              This job link blocked automated scraping. Copy and paste the job description text below.
            </DialogDescription>
          </DialogHeader>

          <Textarea
            placeholder="Paste full job description text here..."
            value={manualText}
            onChange={(e) => setManualText(e.target.value)}
            className="min-h-[180px] text-xs"
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setPasteModalOpen(false)} className="text-xs">
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveManualText} disabled={!manualText.trim() || pasteLoading} className="text-xs gap-1">
              {pasteLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-amber-300" />}
              Process Job Text
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Interactive Tailored Application Pack Preview & Gmail Modal */}
      {activePreviewItem && (
        <Dialog open={previewModalOpen} onOpenChange={setPreviewModalOpen}>
          <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto p-6">
            <DialogHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <DialogTitle className="text-lg font-bold flex items-center gap-2 text-foreground">
                    <Sparkles className="h-5 w-5 text-amber-400" /> Tailored Application Pack
                  </DialogTitle>
                  <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                    {activePreviewItem.job?.title} • {activePreviewItem.job?.company} ({activePreviewItem.tailoredScore}% Match)
                  </DialogDescription>
                </div>

                <div className="flex items-center gap-2">
                  <Badge className="bg-emerald-500 text-white font-bold text-xs">
                    ✨ {activePreviewItem.tailoredScore}% ATS Match
                  </Badge>

                  {activePreviewItem.url && activePreviewItem.url !== 'Direct Text Input' && (
                    <a href={activePreviewItem.url} target="_blank" rel="noreferrer">
                      <Button size="sm" className="h-7 text-xs font-bold gap-1 bg-primary text-primary-foreground hover:bg-primary/90">
                        Apply Here <ExternalLink className="h-3 w-3" />
                      </Button>
                    </a>
                  )}
                </div>
              </div>
            </DialogHeader>

            <Tabs value={previewTab} onValueChange={(v: any) => setPreviewTab(v)} className="w-full space-y-4">
              <TabsList className="h-9 p-1 bg-muted/60">
                <TabsTrigger value="resume" className="text-xs h-7 px-3 gap-1.5">
                  <Eye className="h-3.5 w-3.5" /> 1. Tailored Resume
                </TabsTrigger>
                <TabsTrigger value="cover-letter" className="text-xs h-7 px-3 gap-1.5">
                  <FileText className="h-3.5 w-3.5" /> 2. Cover Letter
                </TabsTrigger>
                <TabsTrigger value="gmail" className="text-xs h-7 px-3 gap-1.5 font-bold text-rose-600 dark:text-rose-400">
                  <Mail className="h-3.5 w-3.5 text-rose-500" /> 3. Export via Gmail
                </TabsTrigger>
              </TabsList>

              {/* Tab 1: ATS Resume Preview */}
              <TabsContent value="resume" className="space-y-4 mt-0">
                <div className="p-6 sm:p-8 rounded-xl border border-border bg-card font-sans text-xs space-y-4 shadow-inner max-h-[500px] overflow-y-auto">
                  {/* Resume Header */}
                  <div className="text-center pb-3 border-b border-border space-y-1">
                    <h1 className="text-xl font-bold text-foreground tracking-wide">
                      {activePreviewItem.tailoredResume?.name || candidateProfile?.full_name || 'Candidate'}
                    </h1>
                    <p className="text-[11px] text-muted-foreground">
                      {[
                        activePreviewItem.tailoredResume?.location || candidateProfile?.current_location,
                        activePreviewItem.tailoredResume?.email || candidateProfile?.email,
                        activePreviewItem.tailoredResume?.phone || candidateProfile?.phone,
                        activePreviewItem.tailoredResume?.linkedin || candidateProfile?.linkedin_url,
                      ].filter(Boolean).join(' • ')}
                    </p>
                  </div>

                  {/* Summary */}
                  <div className="space-y-1">
                    <h3 className="font-bold text-xs uppercase tracking-wider text-primary border-b border-primary/20 pb-0.5">Professional Summary</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {activePreviewItem.tailoredResume?.summary || `Senior Specialist with ${candidateProfile?.years_of_experience || 9}+ years of experience in enterprise systems architecture, tailored specifically for ${activePreviewItem.job?.title} at ${activePreviewItem.job?.company}.`}
                    </p>
                  </div>

                  {/* Experience */}
                  <div className="space-y-3">
                    <h3 className="font-bold text-xs uppercase tracking-wider text-primary border-b border-primary/20 pb-0.5">Professional Experience</h3>
                    {activePreviewItem.tailoredResume?.experience && activePreviewItem.tailoredResume.experience.length > 0 ? (
                      activePreviewItem.tailoredResume.experience.map((exp, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="flex justify-between items-baseline font-bold text-foreground">
                            <span>{exp.title}</span>
                            <span className="text-[11px] font-semibold text-muted-foreground">{exp.dateRange}</span>
                          </div>
                          <p className="text-[11px] text-muted-foreground italic">{exp.company} {exp.location ? `• ${exp.location}` : ''}</p>
                          <ul className="list-disc list-inside text-xs text-muted-foreground space-y-1 pl-1">
                            {exp.bullets.map((b, bIdx) => (
                              <li key={bIdx} className="leading-relaxed">{b}</li>
                            ))}
                          </ul>
                        </div>
                      ))
                    ) : (
                      <div className="space-y-1">
                        <div className="flex justify-between items-baseline font-bold text-foreground">
                          <span>{activePreviewItem.job?.title}</span>
                          <span className="text-[11px] font-semibold text-muted-foreground">2021 – Present</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground italic mb-1">{activePreviewItem.job?.company} | {activePreviewItem.job?.location}</p>
                        <ul className="list-disc list-inside text-xs text-muted-foreground space-y-1">
                          {(activePreviewItem.job?.requirements || []).slice(0, 4).map((req, idx) => (
                            <li key={idx} className="leading-relaxed">Architected end-to-end solutions aligning with {req}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Education */}
                  {activePreviewItem.tailoredResume?.education && activePreviewItem.tailoredResume.education.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="font-bold text-xs uppercase tracking-wider text-primary border-b border-primary/20 pb-0.5">Education</h3>
                      {activePreviewItem.tailoredResume.education.map((edu, i) => (
                        <div key={i} className="flex justify-between items-baseline">
                          <div>
                            <p className="font-bold text-foreground text-xs">{edu.degree}</p>
                            <p className="text-[11px] text-muted-foreground">{edu.university} {edu.location ? `• ${edu.location}` : ''}</p>
                          </div>
                          <span className="text-[11px] font-semibold text-muted-foreground">{edu.year}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Skills */}
                  <div className="space-y-1">
                    <h3 className="font-bold text-xs uppercase tracking-wider text-primary border-b border-primary/20 pb-0.5">Technical Skills & Core Competencies</h3>
                    {activePreviewItem.tailoredResume?.skills && activePreviewItem.tailoredResume.skills.length > 0 ? (
                      <div className="space-y-1 pt-1">
                        {activePreviewItem.tailoredResume.skills.map((cat) => (
                          <p key={cat.category} className="text-xs text-muted-foreground">
                            <span className="font-bold text-foreground">{cat.category}:</span> {cat.skills.join(', ')}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {(activePreviewItem.job?.skills || []).map((sk) => (
                          <Badge key={sk} variant="secondary" className="text-[10px]">{sk}</Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-border">
                  <p className="text-[11px] text-muted-foreground">
                    Tailored for {activePreviewItem.job?.company} ATS requirements.
                  </p>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        handleGenerateTailored(activePreviewItem.id);
                        toast({ title: 'Re-tailoring ATS Resume...', description: 'Regenerating customized resume content.' });
                      }}
                      className="text-xs font-semibold gap-1.5 border-amber-500/40 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Redo / Re-Tailor Resume
                    </Button>

                    <Button size="sm" onClick={handleDownloadPDF} className="text-xs font-semibold gap-1.5">
                      <Download className="h-3.5 w-3.5" /> Download PDF Resume
                    </Button>
                  </div>
                </div>
              </TabsContent>

              {/* Tab 2: Cover Letter */}
              <TabsContent value="cover-letter" className="space-y-4 mt-0">
                <Textarea
                  value={coverLetterText}
                  onChange={(e) => setCoverLetterText(e.target.value)}
                  className="min-h-[280px] text-xs leading-relaxed font-sans"
                />

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-border">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard.writeText(coverLetterText);
                      setCopiedCL(true);
                      setTimeout(() => setCopiedCL(false), 2000);
                      toast({ title: 'Copied Cover Letter!', description: 'Text copied to clipboard.' });
                    }}
                    className="text-xs gap-1.5"
                  >
                    {copiedCL ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedCL ? 'Copied to Clipboard' : 'Copy Cover Letter Text'}
                  </Button>

                  <Button
                    size="sm"
                    onClick={() => setPreviewTab('gmail')}
                    className="text-xs font-semibold gap-1.5 bg-rose-600 hover:bg-rose-700 text-white"
                  >
                    Proceed to Gmail Export <Mail className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </TabsContent>

              {/* Tab 3: Gmail Export */}
              <TabsContent value="gmail" className="space-y-4 mt-0">
                <Card className="p-4 border-emerald-500/30 bg-emerald-500/5 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span className="text-xs font-bold">1. Cover Letter: 100% Pre-filled in Email Body!</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Your complete tailored cover letter is automatically pre-filled directly into the body text of your Gmail email compose window when you launch it below.
                  </p>
                </Card>

                <Card className="p-4 border-amber-500/30 bg-amber-500/5 space-y-2">
                  <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span className="text-xs font-bold">2. Resume PDF Attachment Guide:</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Web browser security standards restrict websites from forcibly attaching files from your computer hard drive via web links.
                    Clicking <strong className="text-foreground">"Launch Gmail Compose"</strong> will <span className="text-emerald-600 dark:text-emerald-400 font-bold">automatically download your tailored PDF resume</span> to your Downloads folder and open Gmail. Click the paperclip 📎 icon in Gmail to attach it in 1 second!
                  </p>
                </Card>

                <Card className="p-4 border-blue-500/40 bg-blue-500/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 font-bold text-xs">
                      <Zap className="h-4 w-4 shrink-0 text-blue-500" /> ⚡ 100% Direct Gmail API Auto-Draft (PDF Auto-Attached)
                    </div>
                    {googleEmail ? (
                      <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-[10px] font-mono">
                        Connected: {googleEmail}
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px] font-mono">
                        Client ID Ready
                      </Badge>
                    )}
                  </div>

                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Connect your Google Account using your Client ID (<code className="text-foreground font-mono bg-background px-1 rounded">{GOOGLE_CLIENT_ID ? `${GOOGLE_CLIENT_ID.slice(0, 16)}...` : 'Set VITE_GOOGLE_CLIENT_ID'}</code>).
                    Drafts will be saved directly into <strong className="text-foreground">mail.google.com/#drafts</strong> with the PDF resume <strong className="text-emerald-600 dark:text-emerald-400 font-bold">physically attached</strong>!
                  </p>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <Button
                      size="sm"
                      onClick={handleConnectGoogle}
                      className="text-xs font-bold gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow shrink-0"
                    >
                      <Zap className="h-3.5 w-3.5" /> {googleToken ? 'Re-Connect Google Account' : 'Sign in with Google (Enable 100% Auto-Drafts)'}
                    </Button>

                    <div className="flex-1 min-w-0">
                      <Input
                        placeholder="Or paste Access Token (ya29...)"
                        value={googleToken}
                        onChange={(e) => {
                          setGoogleToken(e.target.value);
                          saveGoogleAuth(e.target.value, undefined, session?.user?.id);
                        }}
                        className="h-8 text-xs font-mono bg-background"
                      />
                    </div>

                    {googleToken && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          disconnectGoogleAuth(session?.user?.id);
                          setGoogleToken('');
                          setGoogleEmail('');
                          toast({ title: 'Disconnected Google Account' });
                        }}
                        className="text-xs text-muted-foreground shrink-0"
                      >
                        Disconnect
                      </Button>
                    )}
                  </div>
                </Card>

                <Card className="p-4 border-rose-500/30 bg-rose-500/5 space-y-3">
                  <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                    <Mail className="h-5 w-5" />
                    <h3 className="text-sm font-bold">Launch Pre-filled Gmail Compose Window</h3>
                  </div>

                  <div className="space-y-2 pt-1 text-xs">
                    <div>
                      <label className="font-semibold text-foreground">Recipient Email:</label>
                      <Input
                        value={recipientEmail}
                        onChange={(e) => setRecipientEmail(e.target.value)}
                        className="h-8 text-xs mt-1"
                      />
                    </div>

                    <div>
                      <label className="font-semibold text-foreground">Pre-filled Subject Line:</label>
                      <Input
                        readOnly
                        value={`Application for ${activePreviewItem.job?.title} - ${candidateProfile?.full_name || 'Zaheer Abbas Shaik'}`}
                        className="h-8 text-xs mt-1 bg-muted/50"
                      />
                    </div>
                  </div>
                </Card>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 border-t border-border">
                  <Button size="sm" variant="outline" onClick={handleDownloadPDF} className="text-xs gap-1.5">
                    <Download className="h-3.5 w-3.5" /> 1. Download Resume PDF
                  </Button>

                  <Button
                    size="sm"
                    onClick={handleLaunchGmail}
                    className="text-xs font-bold gap-2 bg-rose-600 hover:bg-rose-700 text-white px-5 shadow"
                  >
                    <Mail className="h-4 w-4" /> 2. Launch Gmail Compose Window
                  </Button>
                </div>
              </TabsContent>
            </Tabs>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
