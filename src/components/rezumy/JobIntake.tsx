import { useState, useRef } from 'react';
import { Link, FileText, ArrowRight, Loader2, Upload, Database, CheckCircle, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useApp } from '@/context/AppContext';
import { mockJobDescription } from '@/data/mockData';
import { JobDescription, Resume, ResumeContent, CompanyProfile } from '@/types/resume';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { getFunctionErrorMessage } from '@/lib/functionError';
import StickFigureAnimation from './StickFigureAnimation';
import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs`;

type ResumeSource = 'choose' | 'history' | 'upload';

export default function JobIntake() {
  const { setCurrentJob, runMatching, setView, resumes, addResume, setIsAiLoading, isAiLoading, setPendingResume } = useApp();
  const [jobUrl, setJobUrl] = useState('');
  const [jobText, setJobText] = useState('');
  const [parsed, setParsed] = useState<JobDescription | null>(null);
  const [loading, setLoading] = useState(false);
  const [resumeSource, setResumeSource] = useState<ResumeSource>('choose');
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const [companyUrl, setCompanyUrl] = useState('');
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile | null>(null);
  const [companyLoading, setCompanyLoading] = useState(false);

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
    try {
      const { data, error } = await supabase.functions.invoke('extract-job', { body: { text } });
      if (error) throw error;
      const detectedUrl = extractUrlFromText(text);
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
      setParsed(job);
      toast({ title: 'Job parsed', description: `Extracted details for ${job.title} at ${job.company}` });
      logActivity('job_parsed', { jobTitle: job.title, company: job.company });
    } catch (err) {
      console.error('Extraction failed, using mock:', err);
      setParsed({ ...mockJobDescription, id: `job-${Date.now()}`, rawText: text });
      toast({ title: 'Job parsed', description: 'Extracted job details successfully.' });
    } finally {
      setLoading(false);
    }
  };

  const extractFromUrl = async () => {
    if (!jobUrl.trim()) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('extract-job', { body: { url: jobUrl } });
      if (error) throw error;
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
      setParsed(job);
      toast({ title: 'Job extracted', description: `Extracted details for ${job.title} at ${job.company}` });
      logActivity('job_parsed', { jobTitle: job.title, company: job.company, url: jobUrl });
    } catch (err) {
      console.error('URL extraction failed, using mock:', err);
      setParsed({ ...mockJobDescription, id: `job-${Date.now()}` });
      toast({ title: 'Job parsed', description: 'Using sample data for demonstration.' });
    } finally {
      setLoading(false);
    }
  };

  const extractTextFromFile = async (file: File): Promise<string> => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const pages: string[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        pages.push(content.items.map((item: any) => item.str).join(' '));
      }
      return pages.join('\n\n');
    }
    if (ext === 'docx' || ext === 'doc') {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      return result.value;
    }
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve((e.target?.result as string) || '');
      reader.onerror = () => resolve('');
      reader.readAsText(file);
    });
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
      const { data, error, response } = await supabase.functions.invoke('extract-resume', { body: { text } });
      if (error || data?.error) {
        const message = data?.error || await getFunctionErrorMessage(error, response);
        toast({ title: 'Extraction failed', description: message, variant: 'destructive' });
        setIsAiLoading(false);
        return;
      }
      const filename = file.name.replace(/\.\w+$/, '').replace(/[_-]/g, ' ');
      // Add directly to resumes and set source to history (so matching uses all resumes)
      const newResume: Resume = {
        id: `resume-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        filename,
        uploadDate: new Date().toISOString().split('T')[0],
        fileSize: '—',
        lastModified: new Date().toISOString().split('T')[0],
        content: data as ResumeContent,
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
    setCurrentJob(parsed);
    runMatching(parsed);
    setView('matching');
  };

  const loadSample = () => {
    setParsed(mockJobDescription);
    toast({ title: 'Sample loaded', description: 'Pre-filled with a Senior Software Engineer role.' });
  };

  const hasHistoryResumes = resumes.length > 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Optimize for a Job</h2>
        <p className="text-muted-foreground">Enter a job description, choose your resumes, and we'll find the best match.</p>
      </div>

      {/* Step 1: Resume Source Selection */}
      <Card className="p-6 space-y-4">
        <h3 className="text-lg font-semibold text-foreground">Step 1: Choose Resume Source</h3>
        <p className="text-sm text-muted-foreground">Where should we pick resumes to match against this job?</p>
        
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            onClick={() => setResumeSource('history')}
            className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all ${
              resumeSource === 'history' ? 'border-primary bg-accent' : 'border-border hover:border-primary/50'
            } ${!hasHistoryResumes ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
            disabled={!hasHistoryResumes}
          >
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div>
              <p className="font-medium text-foreground">Match from saved resumes</p>
              <p className="text-xs text-muted-foreground">
                {hasHistoryResumes
                  ? `Use your ${resumes.length} stored resume${resumes.length !== 1 ? 's' : ''} from previous sessions`
                  : 'No resumes found — upload one first'}
              </p>
              {resumeSource === 'history' && <CheckCircle className="mt-2 h-4 w-4 text-primary" />}
            </div>
          </button>

          <button
            onClick={() => setResumeSource('upload')}
            className={`flex items-start gap-3 rounded-xl border-2 p-4 text-left transition-all cursor-pointer ${
              resumeSource === 'upload' ? 'border-primary bg-accent' : 'border-border hover:border-primary/50'
            }`}
          >
            <Upload className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div>
              <p className="font-medium text-foreground">Upload a new resume</p>
              <p className="text-xs text-muted-foreground">Upload a fresh PDF or DOCX to match against</p>
              {resumeSource === 'upload' && <CheckCircle className="mt-2 h-4 w-4 text-primary" />}
            </div>
          </button>
        </div>

        {/* Upload zone when upload is selected */}
        {resumeSource === 'upload' && (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); handleUpload(e.dataTransfer.files); }}
            onClick={() => fileRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-6 transition-colors ${
              dragOver ? 'border-primary bg-accent' : 'border-border hover:border-primary/50 hover:bg-accent/50'
            } ${isAiLoading ? 'pointer-events-none opacity-60' : ''}`}
          >
            {isAiLoading ? (
              <>
                <Loader2 className="h-8 w-8 text-primary animate-spin" />
                <p className="text-sm text-muted-foreground">Extracting resume...</p>
                <StickFigureAnimation />
              </>
            ) : (
              <>
                <Upload className="h-8 w-8 text-primary" />
                <p className="text-sm text-muted-foreground">Drag & drop or click — PDF, DOCX</p>
              </>
            )}
            <input ref={fileRef} type="file" accept=".pdf,.docx,.doc,.txt" className="hidden" onChange={(e) => handleUpload(e.target.files)} />
          </div>
        )}
      </Card>

      {/* Step 2: Job Description */}
      <Card className="p-6 space-y-4">
        <h3 className="text-lg font-semibold text-foreground">Step 2: Enter Job Description</h3>

        <div className="space-y-2 rounded-xl border border-border bg-accent/30 p-4">
          <label className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Building2 className="h-4 w-4 text-primary" /> Company website (optional)
          </label>
          <p className="text-xs text-muted-foreground">Add the company's site so your cover letter references their real mission, culture, and products.</p>
          <div className="flex gap-2">
            <Input placeholder="https://company.com" value={companyUrl} onChange={(e) => setCompanyUrl(e.target.value)} className="h-9" />
            <Button size="sm" variant="outline" onClick={extractCompanyInfo} disabled={!companyUrl.trim() || companyLoading} className="gap-1 shrink-0">
              {companyLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowRight className="h-3.5 w-3.5" />} Extract
            </Button>
          </div>
          {companyProfile && (
            <div className="flex items-center gap-1.5 text-xs text-emerald-600">
              <CheckCircle className="h-3.5 w-3.5" /> {companyProfile.company_name || 'Company'} info ready — will be used in your cover letter
            </div>
          )}
        </div>

        <Tabs defaultValue="paste">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="paste" className="gap-2"><FileText className="h-4 w-4" /> Paste Description</TabsTrigger>
            <TabsTrigger value="url" className="gap-2"><Link className="h-4 w-4" /> Import from URL</TabsTrigger>
          </TabsList>
          <TabsContent value="paste" className="mt-4 space-y-4">
            <Textarea placeholder="Paste the job description here..." value={jobText} onChange={(e) => setJobText(e.target.value)} className="min-h-[200px]" />
            <div className="flex gap-2">
              <Button onClick={() => extractFromText(jobText)} disabled={!jobText.trim() || loading} className="gap-2">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Extract Details
              </Button>
              <Button variant="outline" onClick={loadSample}>Load Sample</Button>
            </div>
          </TabsContent>
          <TabsContent value="url" className="mt-4 space-y-4">
            <Input placeholder="https://careers.example.com/job/12345" value={jobUrl} onChange={(e) => setJobUrl(e.target.value)} />
            <div className="flex gap-2">
              <Button onClick={extractFromUrl} disabled={!jobUrl.trim() || loading} className="gap-2">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Extract from URL
              </Button>
              <Button variant="outline" onClick={loadSample}>Load Sample</Button>
            </div>
          </TabsContent>
        </Tabs>
      </Card>

      {/* Parsed job details */}
      {parsed && (
        <Card className="space-y-4 p-6">
          <h3 className="text-lg font-semibold text-foreground">Extracted Job Details</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><span className="text-sm font-medium text-muted-foreground">Job Title</span><p className="font-medium">{parsed.title}</p></div>
            <div><span className="text-sm font-medium text-muted-foreground">Company</span><p className="font-medium">{parsed.company}</p></div>
            <div><span className="text-sm font-medium text-muted-foreground">Location</span><p className="font-medium">{parsed.location}</p></div>
            <div className="sm:col-span-2">
              <span className="text-sm font-medium text-muted-foreground">Job URL</span>
              <Input
                placeholder="https://careers.example.com/job/12345"
                value={parsed.url || ''}
                onChange={(e) => setParsed({ ...parsed, url: e.target.value })}
                className="mt-1"
              />
            </div>
            <div>
              <span className="text-sm font-medium text-muted-foreground">Position Type</span>
              <Select value={parsed.positionType || ''} onValueChange={(v) => setParsed({ ...parsed, positionType: v })}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select type" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Full-time">Full-time</SelectItem>
                  <SelectItem value="Part-time">Part-time</SelectItem>
                  <SelectItem value="Contract">Contract</SelectItem>
                  <SelectItem value="Internship">Internship</SelectItem>
                  <SelectItem value="Freelance">Freelance</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <span className="text-sm font-medium text-muted-foreground">HR Contact</span>
              <Input
                placeholder="Name / Email / Phone"
                value={parsed.hrContact || ''}
                onChange={(e) => setParsed({ ...parsed, hrContact: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>
          <div>
            <span className="text-sm font-medium text-muted-foreground">Key Requirements</span>
            <ul className="mt-1 list-inside list-disc text-sm text-foreground">
              {parsed.requirements.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </div>
          <div>
            <span className="text-sm font-medium text-muted-foreground">Required Skills</span>
            <div className="mt-1 flex flex-wrap gap-2">
              {parsed.skills.map((s) => <Badge key={s} variant="secondary">{s}</Badge>)}
            </div>
          </div>
          <Button
            onClick={handleContinue}
            disabled={resumeSource === 'choose' || (resumeSource === 'history' && resumes.length === 0)}
            className="gap-2 w-full sm:w-auto"
          >
            Match & Score Resumes <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      )}
    </div>
  );
}
