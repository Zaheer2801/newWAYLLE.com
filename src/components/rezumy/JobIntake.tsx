import { useState, useEffect, useRef } from 'react';
import { Link, FileText, ArrowRight, Loader2, Upload, Database, CheckCircle, Building2, RotateCcw, Trash2, Sparkles, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useApp } from '@/context/AppContext';
import { mockJobDescription } from '@/data/mockData';
import { JobDescription, Resume, ResumeContent, CompanyProfile } from '@/types/resume';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { getFunctionErrorMessage } from '@/lib/functionError';
import { extractTextFromFile } from '@/lib/pdfTextExtractor';
import { parseJobLocally, parseResumeLocally } from '@/lib/localParsers';
import StickFigureAnimation from './StickFigureAnimation';
import TailoringStepper from './TailoringStepper';
import JobEligibilityModal from './JobEligibilityModal';

type ResumeSource = 'choose' | 'history' | 'upload';

export default function JobIntake() {
  const { setCurrentJob, currentJob, runMatching, setView, resumes, addResume, setIsAiLoading, isAiLoading, setPendingResume, session, clearCurrentJob, setSuggestions, candidateProfile } = useApp();
  const [jobUrl, setJobUrl] = useState('');
  const [jobText, setJobText] = useState('');
  const [parsed, setParsed] = useState<JobDescription | null>(currentJob || null);
  const [loading, setLoading] = useState(false);
  const [resumeSource, setResumeSource] = useState<ResumeSource>('choose');
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const [companyUrl, setCompanyUrl] = useState('');
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile | null>(null);
  const [companyLoading, setCompanyLoading] = useState(false);
  const [eligibilityModalOpen, setEligibilityModalOpen] = useState(false);
  const [urlErrorModalOpen, setUrlErrorModalOpen] = useState(false);
  const [urlErrorMessage, setUrlErrorMessage] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const updateParsedJob = (job: JobDescription) => {
    setParsed(job);
    setCurrentJob(job);
    sessionStorage.setItem('active_job_intake', JSON.stringify(job));
  };

  const clearActiveJob = () => {
    setParsed(null);
    clearCurrentJob();
    setJobText('');
    setJobUrl('');
    toast({ title: 'Ready for new job', description: 'Cleared previous job details.' });
  };

  // Restore active job from AppContext or sessionStorage on mount
  useEffect(() => {
    if (currentJob) {
      setParsed(currentJob);
    } else {
      const stored = sessionStorage.getItem('active_job_intake');
      if (stored) {
        try {
          const parsedJob = JSON.parse(stored);
          setParsed(parsedJob);
          setCurrentJob(parsedJob);
        } catch {
          // ignore invalid cached job JSON
        }
      }
    }
  }, []);

  // Auto-select history if candidate already has resumes stored
  useEffect(() => {
    if (resumes.length > 0 && resumeSource === 'choose') {
      setResumeSource('history');
    }
  }, [resumes, resumeSource]);

  const extractCompanyInfo = async () => {
    if (!companyUrl.trim()) return;
    setCompanyLoading(true);
    try {
      const { data, error, response } = await supabase.functions.invoke('extract-company-info', { body: { companyUrl } });
      if (error || data?.error) throw new Error(data?.error || await getFunctionErrorMessage(error, response));
      setCompanyProfile(data as CompanyProfile);
      setParsed((prev) => (prev ? { ...prev, companyProfile: data as CompanyProfile } : prev));
      toast({ title: 'Company info extracted', description: `Found details for ${data.company_name || companyUrl}` });
    } catch (err: any) {
      toast({ title: 'Could not read company site', description: err.message || 'Try a different URL.', variant: 'destructive' });
    } finally {
      setCompanyLoading(false);
    }
  };

  const extractUrlFromText = (text: string): string | undefined => {
    const urlMatch = text.match(/https?:\/\/[^\s]+/);
    return urlMatch ? urlMatch[0] : undefined;
  };

  const extractFromText = async (text: string) => {
    setLoading(true);
    const detectedUrl = extractUrlFromText(text);
    const isDemo = session?.user?.id === 'local-dev-user-id';

    if (isDemo) {
      const localJob = parseJobLocally(text);
      const job: JobDescription = {
        ...localJob,
        url: localJob.url || detectedUrl,
        companyProfile: companyProfile || undefined,
      };
      updateParsedJob(job);
      toast({ title: 'Job parsed', description: `Extracted details for ${job.title} at ${job.company}` });
      logActivity('job_parsed', { jobTitle: job.title, company: job.company });
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke('extract-job', { body: { text } });
      if (error) throw error;
      const job: JobDescription = {
        id: `job-${Date.now()}`,
        title: data.title || 'Unknown Title',
        company: data.company || 'Unknown Company',
        location: data.location || 'Not specified',
        requirements: data.requirements || [],
        responsibilities: data.responsibilities || [],
        skills: data.skills || [],
        rawText: text,
        url: detectedUrl,
        companyProfile: companyProfile || undefined,
        positionType: data.positionType || undefined,
        hrContact: data.hrContact || undefined,
      };
      updateParsedJob(job);
      toast({ title: 'Job parsed', description: `Extracted details for ${job.title} at ${job.company}` });
      logActivity('job_parsed', { jobTitle: job.title, company: job.company });
    } catch (err) {
      console.error('Extraction failed, falling back to local parser:', err);
      const fallback = parseJobLocally(text);
      setParsed({ ...fallback, url: fallback.url || detectedUrl, companyProfile: companyProfile || undefined });
      toast({ title: 'Job parsed', description: `Extracted details for ${fallback.title} at ${fallback.company}` });
    } finally {
      setLoading(false);
    }
  };

  const extractFromUrl = async (targetUrl?: string) => {
    const urlToUse = (targetUrl || jobUrl).trim();
    if (!urlToUse) return;
    setLoading(true);
    const isDemo = session?.user?.id === 'local-dev-user-id';

    if (isDemo) {
      const localJob = parseJobLocally(urlToUse);
      updateParsedJob({ ...localJob, url: urlToUse, companyProfile: companyProfile || undefined });
      toast({ title: 'Job extracted (Demo Mode)', description: `Parsed ${localJob.title} at ${localJob.company} from URL.` });
      logActivity('job_parsed', { jobTitle: localJob.title, company: localJob.company, url: urlToUse });
      setLoading(false);
      return;
    }

    try {
      const { data, error, response } = await supabase.functions.invoke('extract-job', { body: { url: urlToUse } });
      if (error || data?.error) {
        const msg = data?.error || (await getFunctionErrorMessage(error, response)) || 'Could not extract job details from this link.';
        throw new Error(msg);
      }
      const job: JobDescription = {
        id: `job-${Date.now()}`,
        title: data.title || 'Unknown Title',
        company: data.company || 'Unknown Company',
        location: data.location || 'Not specified',
        requirements: data.requirements || [],
        responsibilities: data.responsibilities || [],
        skills: data.skills || [],
        rawText: data.rawText || jobUrl,
        url: jobUrl.trim(),
        companyProfile: companyProfile || undefined,
        positionType: data.positionType || undefined,
        hrContact: data.hrContact || undefined,
      };
      updateParsedJob(job);
      toast({ title: 'Job extracted', description: `Extracted details for ${job.title} at ${job.company}` });
      logActivity('job_parsed', { jobTitle: job.title, company: job.company, url: jobUrl });
    } catch (err: any) {
      console.error('URL extraction failed:', err);
      setUrlErrorMessage(err.message || 'Could not scrape job from this link. Please check the URL link or paste the job description text directly.');
      setUrlErrorModalOpen(true);
    } finally {
      setLoading(false);
    }
  };

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setIsAiLoading(true);
    toast({ title: 'Extracting resume...', description: 'Parsing your resume content.' });
    try {
      const text = await extractTextFromFile(file);
      if (!text || text.trim().length < 20) {
        toast({ title: 'Could not read file', description: 'Please upload a readable PDF or DOCX.', variant: 'destructive' });
        setIsAiLoading(false);
        return;
      }
      const filename = file.name.replace(/\.\w+$/, '').replace(/[_-]/g, ' ');
      let parsedContent: ResumeContent;
      if (session?.user?.id === 'local-dev-user-id') {
        parsedContent = parseResumeLocally(text, filename);
      } else {
        const { data, error, response } = await supabase.functions.invoke('extract-resume', { body: { text } });
        if (error || data?.error) {
          const message = data?.error || await getFunctionErrorMessage(error, response);
          toast({ title: 'Extraction failed', description: message, variant: 'destructive' });
          setIsAiLoading(false);
          return;
        }
        parsedContent = data as ResumeContent;
      }
      // Add directly to resumes and set source to history (so matching uses all resumes)
      const newResume: Resume = {
        id: `resume-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        filename,
        uploadDate: new Date().toISOString().split('T')[0],
        fileSize: '—',
        lastModified: new Date().toISOString().split('T')[0],
        content: parsedContent,
      };
      addResume(newResume);
      setResumeSource('history'); // Now match against all resumes including the new one
      toast({ title: 'Resume added!', description: `${filename} is ready for matching.` });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to extract resume.', variant: 'destructive' });
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleContinue = () => {
    if (!parsed) return;

    if (resumes.length === 0) {
      setResumeSource('upload');
      toast({
        title: 'Upload a Resume First 📄',
        description: 'Please upload a resume in Step 1 so we can match and score it against this job.',
        variant: 'destructive',
      });
      fileRef.current?.click();
      return;
    }

    // Always check candidate preference & eligibility before creating resume
    setEligibilityModalOpen(true);
  };

  const proceedWithMatching = () => {
    if (!parsed) return;
    setEligibilityModalOpen(false);
    setCurrentJob(parsed);
    runMatching(parsed);
    setView('matching');
  };

  const loadSample = () => {
    updateParsedJob(mockJobDescription);
    toast({ title: 'Sample loaded', description: 'Pre-filled with a Senior Software Engineer role.' });
  };

  const handleSmartSubmit = () => {
    const input = (jobText || jobUrl).trim();
    if (!input) return;
    setSuggestions([]);
    if (input.startsWith('http://') || input.startsWith('https://')) {
      setJobUrl(input);
      extractFromUrl(input);
    } else {
      extractFromText(input);
    }
  };

  const hasHistoryResumes = resumes.length > 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <TailoringStepper current="job-intake" />
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Optimize for a Job</h2>
          <p className="text-muted-foreground text-sm">Paste a job link or description below to evaluate candidate fit and tailor your resume.</p>
        </div>
        {parsed && (
          <Button
            variant="outline"
            size="sm"
            onClick={clearActiveJob}
            className="gap-1.5 text-xs border-destructive/30 text-destructive hover:bg-destructive/10 shrink-0 self-start sm:self-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Start New Job Optimization
          </Button>
        )}
      </div>

      {/* Step 1: Resume Source & Upload (Clean Minimal Banner) */}
      <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-border bg-card">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">
              {hasHistoryResumes ? `Master Resume Selected (${resumes.length} stored)` : 'No Resumes Stored'}
            </p>
            <p className="text-xs text-muted-foreground">
              {hasHistoryResumes
                ? `Will match against your stored resume (${resumes[0]?.filename})`
                : 'Upload your master resume (PDF or DOCX) to get started'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileRef.current?.click()}
            className="text-xs gap-1.5 border-border"
          >
            <Upload className="h-3.5 w-3.5" /> Upload New Resume
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.doc,.txt"
            className="hidden"
            onChange={(e) => handleUpload(e.target.files)}
          />
        </div>
      </Card>

      {/* Step 2: Enter Job Link or Description (Smart Input) */}
      <Card className="p-6 space-y-4 border-border">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" /> Target Job Description or URL
          </h3>
          <Button variant="ghost" size="sm" onClick={loadSample} className="text-xs text-muted-foreground hover:text-foreground">
            Load Sample Job
          </Button>
        </div>

        <Textarea
          ref={textareaRef}
          placeholder="Paste job posting URL (https://...) or raw job description text here..."
          value={jobText || jobUrl}
          onChange={(e) => {
            const val = e.target.value;
            setJobText(val);
            setJobUrl(val);
          }}
          className="min-h-[160px] text-sm"
        />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <Button
            onClick={handleSmartSubmit}
            disabled={!(jobText || jobUrl).trim() || loading}
            className="w-full sm:w-auto gap-2 text-xs font-semibold"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-amber-400" />}
            Extract & Process Job
          </Button>

          {/* Optional Details Collapsible */}
          <details className="text-xs text-muted-foreground cursor-pointer group">
            <summary className="hover:text-foreground select-none flex items-center gap-1">
              <span>+ Optional Company Site & HR Info</span>
            </summary>
            <div className="pt-3 space-y-3 max-w-md cursor-default">
              <div className="flex gap-2">
                <Input
                  placeholder="https://company.com"
                  value={companyUrl}
                  onChange={(e) => setCompanyUrl(e.target.value)}
                  className="h-8 text-xs"
                />
                <Button size="sm" variant="outline" onClick={extractCompanyInfo} disabled={!companyUrl.trim() || companyLoading} className="h-8 text-xs">
                  Extract Company
                </Button>
              </div>
              {companyProfile && (
                <p className="text-[11px] text-emerald-600 font-medium">✅ Saved company profile for cover letter</p>
              )}
            </div>
          </details>
        </div>
      </Card>

      {/* Step 3: Extracted Job Summary & Action */}
      {parsed && (
        <Card className="p-6 space-y-4 border-primary/30 bg-primary/5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <Badge variant="outline" className="text-[10px] uppercase tracking-wider mb-1">Extracted Job</Badge>
              <h3 className="text-lg font-bold text-foreground">{parsed.title}</h3>
              <p className="text-xs text-muted-foreground">{parsed.company} • {parsed.location}</p>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={clearActiveJob}
              className="text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1 shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear Job
            </Button>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold text-foreground">Key Requirements:</p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1">
              {(Array.isArray(parsed?.requirements) ? parsed.requirements : typeof parsed?.requirements === 'string' ? [parsed.requirements] : []).slice(0, 4).map((req, i) => (
                <li key={i}>{req}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(Array.isArray(parsed?.skills) ? parsed.skills : typeof parsed?.skills === 'string' ? [parsed.skills] : []).slice(0, 8).map((skill) => (
              <Badge key={skill} variant="secondary" className="text-[10px]">{skill}</Badge>
            ))}
          </div>

          <div className="pt-3 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={clearActiveJob}
              className="text-xs text-muted-foreground hover:text-destructive gap-1 w-full sm:w-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Start New Job Optimization
            </Button>

            <Button
              onClick={handleContinue}
              disabled={!parsed || loading}
              className="gap-2 w-full sm:w-auto text-xs font-semibold"
            >
              Match & Score Resumes <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </Card>
      )}

      <JobEligibilityModal
        open={eligibilityModalOpen}
        onOpenChange={setEligibilityModalOpen}
        job={parsed}
        candidateProfile={candidateProfile}
        onProceed={proceedWithMatching}
        onReviewProfile={() => {
          setEligibilityModalOpen(false);
          setView('candidate-profile');
        }}
      />

      {/* URL Extraction Error Popup */}
      <Dialog open={urlErrorModalOpen} onOpenChange={setUrlErrorModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="flex items-center gap-2 text-destructive mb-1">
              <AlertCircle className="h-5 w-5" />
              <DialogTitle className="text-base font-bold">Could Not Extract Job From Link</DialogTitle>
            </div>
            <DialogDescription className="text-xs text-muted-foreground pt-1">
              {urlErrorMessage || "We couldn't extract job details from this link."}
            </DialogDescription>
          </DialogHeader>

          <div className="bg-muted/50 p-3 rounded-lg text-xs space-y-2 border border-border/50 my-2">
            <p className="font-semibold text-foreground">What you can do:</p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              <li>Check the link URL and try again</li>
              <li>Or paste the job description text directly into the box</li>
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 justify-end pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setUrlErrorModalOpen(false);
                textareaRef.current?.focus();
              }}
              className="text-xs"
            >
              Paste Text Directly
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setUrlErrorModalOpen(false);
                if (jobUrl.trim()) {
                  extractFromUrl(jobUrl);
                }
              }}
              className="text-xs"
            >
              Check Link & Try Again
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
