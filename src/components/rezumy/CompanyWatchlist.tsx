import { useEffect, useRef, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Building2, Plus, Trash2, Briefcase, ExternalLink, Clock, Loader2, Sparkles, Inbox, Settings2, Pencil, Wand2, ListPlus, Check, X as XIcon, UploadCloud, FileSpreadsheet } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApp } from '@/context/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useSubscription } from '@/hooks/useSubscription';
import { JobDescription } from '@/types/resume';
import { mockJobDescription } from '@/data/mockData';
import JobPreferencesDialog from './JobPreferencesDialog';
import PricingDialog from './PricingDialog';
import { getFunctionErrorMessage } from '@/lib/functionError';
import { parseJobLocally } from '@/lib/localParsers';
import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs`;

const WORK_AUTH_LABELS: Record<string, string> = {
  us_citizen_gc: 'US Citizen / GC',
  need_sponsorship: 'Needs sponsorship',
  visa_no_sponsorship_needed: 'On visa, no future sponsorship',
  no_restriction: 'No restriction',
};

const FREE_COMPANY_CAP = 5;
const PREMIUM_COMPANY_CAP = 100;

const STARTER_PACKS: Array<{
  id: string;
  title: string;
  subtitle: string;
  companies: Array<{ name: string; url: string }>;
}> = [
  {
    id: 'ai-labs',
    title: 'AI & Frontier Labs',
    subtitle: 'High-growth AI teams',
    companies: [
      { name: 'Anthropic', url: 'https://www.anthropic.com/careers' },
      { name: 'OpenAI', url: 'https://openai.com/careers' },
      { name: 'Perplexity', url: 'https://www.perplexity.ai/hub/careers' },
      { name: 'Scale AI', url: 'https://scale.com/careers' },
    ],
  },
  {
    id: 'fintech',
    title: 'Fintech & Payments',
    subtitle: 'Modern finance leaders',
    companies: [
      { name: 'Stripe', url: 'https://stripe.com/jobs' },
      { name: 'Plaid', url: 'https://plaid.com/careers' },
      { name: 'Ramp', url: 'https://ramp.com/careers' },
      { name: 'Brex', url: 'https://www.brex.com/careers' },
    ],
  },
  {
    id: 'devtools',
    title: 'Cloud & DevTools',
    subtitle: 'Developer-first platforms',
    companies: [
      { name: 'Vercel', url: 'https://vercel.com/careers' },
      { name: 'Supabase', url: 'https://supabase.com/careers' },
      { name: 'Linear', url: 'https://linear.app/careers' },
      { name: 'Cloudflare', url: 'https://www.cloudflare.com/careers' },
    ],
  },
];

type BulkRowStatus = 'pending' | 'resolving' | 'added' | 'failed';
interface BulkRow { name: string; hintUrl?: string; status: BulkRowStatus; detail?: string; }

function parseBulkLine(line: string): { name: string; hintUrl?: string } {
  const parts = line.split(/,|\t/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    try {
      return { name: parts[0], hintUrl: new URL(parts[1]).toString() };
    } catch {
      // Second part isn't a valid URL — treat the whole line as the name.
    }
  }
  return { name: line.trim() };
}

async function extractSpreadsheetRows(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false });
  return rows
    .map((row, idx) => {
      const cells = row.map((cell) => String(cell ?? '').trim()).filter(Boolean);
      if (idx === 0 && cells[0] && /^(company|name|company name)$/i.test(cells[0])) return null;
      return cells.length > 0 ? cells.slice(0, 2).join(', ') : null;
    })
    .filter((line): line is string => !!line)
    .join('\n');
}

async function extractPdfLines(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const lines: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const byY = new Map<number, string[]>();
    content.items.forEach((item: any) => {
      const y = Math.round(item.transform[5]);
      if (!byY.has(y)) byY.set(y, []);
      byY.get(y)!.push(item.str);
    });
    [...byY.keys()].sort((a, b) => b - a).forEach((y) => {
      const line = byY.get(y)!.join(' ').trim();
      if (line) lines.push(line);
    });
  }
  return lines.join('\n');
}

async function readPlainText(file: File): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(String(e.target?.result || ''));
    reader.onerror = () => resolve('');
    reader.readAsText(file);
  });
}

const MAX_BULK_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

async function parseBulkFile(file: File): Promise<string> {
  if (file.size > MAX_BULK_FILE_SIZE_BYTES) {
    throw new Error('File is too large (max 5MB). Please split it into smaller batches.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase();
  // xlsx (SheetJS) has known prototype-pollution/ReDoS advisories with no
  // upstream fix on the published npm package (GHSA-4r6h-8v6p-xvw6,
  // GHSA-5pgg-2g8v-p4x9). This is the only place in the app that parses
  // (rather than only writes) an xlsx/xls file, and only on user-uploaded
  // content the uploading user chose themselves — the size cap above bounds
  // the ReDoS blast radius. A full migration off xlsx for read paths (e.g.
  // to exceljs) is tracked separately rather than rushed here.
  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return extractSpreadsheetRows(file);
  if (ext === 'docx' || ext === 'doc') {
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    return result.value.split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
  }
  if (ext === 'pdf') return extractPdfLines(file);
  return readPlainText(file);
}

function timeAgo(iso: string | null): string {
  if (!iso) return 'Never scraped';
  const diffMs = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diffMs / 3600000);
  if (hours < 1) return 'Scraped just now';
  if (hours < 24) return `Scraped ${hours}h ago`;
  return `Scraped ${Math.floor(hours / 24)}d ago`;
}

export default function CompanyWatchlist() {
  const {
    trackedCompanies, trackedCompaniesLoading, fetchTrackedCompanies, addTrackedCompany, deleteTrackedCompany,
    discoveredJobs, discoveredJobsLoading, fetchDiscoveredJobs,
    jobPreferences, jobPreferencesLoading, fetchJobPreferences,
    setCurrentJob, runMatching, setView, resumes, addApplication, session,
  } = useApp();
  const { toast } = useToast();
  const { isPremium, refetch: refetchSub } = useSubscription(session?.user?.id);
  const [companyName, setCompanyName] = useState('');
  const [careerUrl, setCareerUrl] = useState('');
  const [adding, setAdding] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [tailoringJobId, setTailoringJobId] = useState<string | null>(null);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [showPricing, setShowPricing] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([]);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkFileParsing, setBulkFileParsing] = useState(false);
  const [bulkDragOver, setBulkDragOver] = useState(false);
  const [addingPackId, setAddingPackId] = useState<string | null>(null);
  const bulkFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchTrackedCompanies();
    fetchDiscoveredJobs();
    fetchJobPreferences();
  }, [fetchTrackedCompanies, fetchDiscoveredJobs, fetchJobPreferences]);

  const hasPreferences = !!jobPreferences && jobPreferences.target_roles.length > 0;
  const companyCap = isPremium ? PREMIUM_COMPANY_CAP : FREE_COMPANY_CAP;
  const atCap = trackedCompanies.length >= companyCap;

  const jobsByCompany = useMemo(() => {
    const map = new Map<string, typeof discoveredJobs>();
    for (const job of discoveredJobs) {
      const list = map.get(job.tracked_company_id) || [];
      list.push(job);
      map.set(job.tracked_company_id, list);
    }
    return map;
  }, [discoveredJobs]);

  const handleAddCompany = async () => {
    if (!companyName.trim() || !careerUrl.trim()) return;
    if (!hasPreferences) {
      setPreferencesOpen(true);
      toast({ title: 'Set your job preferences first', description: 'We need to know what role, experience level, and location you want before we can filter postings.' });
      return;
    }
    if (atCap) {
      setShowPricing(true);
      toast({ title: `You've hit your ${companyCap}-company limit`, description: isPremium ? undefined : 'Upgrade to track more companies.', variant: 'destructive' });
      return;
    }
    let normalizedUrl: string;
    try {
      normalizedUrl = new URL(careerUrl.trim()).toString();
    } catch {
      toast({ title: 'Invalid URL', description: 'Enter a full career page URL, e.g. https://company.com/careers', variant: 'destructive' });
      return;
    }
    setAdding(true);
    try {
      await addTrackedCompany(companyName.trim(), normalizedUrl);
      setCompanyName('');
      setCareerUrl('');
      toast({ title: 'Company added', description: `We'll check ${companyName.trim()} against your job preferences on the next discovery run.` });
    } catch (err: any) {
      toast({ title: 'Failed to add company', description: err.message || 'Try again.', variant: 'destructive' });
    } finally {
      setAdding(false);
    }
  };

  const inferLocalCareerUrl = (name: string) => {
    const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    return slug ? `https://${slug}.com/careers` : '';
  };

  const handleFindCareerPage = async () => {
    if (!companyName.trim()) return;
    setResolving(true);
    try {
      if (session?.user?.id === 'local-dev-user-id') {
        const inferred = inferLocalCareerUrl(companyName.trim());
        setCareerUrl(inferred);
        toast({ title: 'Found it (Demo Mode)', description: inferred });
        return;
      }
      const { data, error, response } = await supabase.functions.invoke('resolve-career-page', { body: { companyName: companyName.trim() } });
      if (error) throw new Error(await getFunctionErrorMessage(error, response));
      if (data?.resolved && data.careerPageUrl) {
        setCareerUrl(data.careerPageUrl);
        toast({ title: 'Found it', description: data.careerPageUrl });
      } else {
        toast({ title: "Couldn't find it automatically", description: data?.reason || 'Enter the career page URL manually.', variant: 'destructive' });
      }
    } catch (err: any) {
      toast({ title: 'Lookup failed', description: err.message || 'Enter the career page URL manually.', variant: 'destructive' });
    } finally {
      setResolving(false);
    }
  };

  const handleBulkFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setBulkFileParsing(true);
    try {
      const parsed = await parseBulkFile(file);
      if (!parsed.trim()) {
        toast({ title: 'No company names found', description: 'Could not read anything usable from this file.', variant: 'destructive' });
        return;
      }
      setBulkText((prev) => (prev.trim() ? `${prev.trim()}\n${parsed}` : parsed));
      toast({ title: 'File parsed', description: 'Review the list below, then click "Resolve & Add All".' });
    } catch (err: any) {
      toast({ title: 'Could not read file', description: err.message || 'Try a different file, or paste the names directly.', variant: 'destructive' });
    } finally {
      setBulkFileParsing(false);
    }
  };

  const handleBulkAdd = async () => {
    const seen = new Map<string, { name: string; hintUrl?: string }>();
    for (const raw of bulkText.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const row = parseBulkLine(line);
      const key = row.name.toLowerCase();
      if (!seen.has(key)) seen.set(key, row);
    }
    const rows = [...seen.values()];
    if (rows.length === 0) return;
    if (!hasPreferences) {
      setBulkOpen(false);
      setPreferencesOpen(true);
      toast({ title: 'Set your job preferences first', description: 'We need this before tracking any companies.' });
      return;
    }
    const availableSlots = companyCap - trackedCompanies.length;
    if (availableSlots <= 0) {
      setShowPricing(true);
      toast({ title: `You've hit your ${companyCap}-company limit`, description: isPremium ? undefined : 'Upgrade to track more companies.', variant: 'destructive' });
      return;
    }
    const toProcess = rows.slice(0, availableSlots);
    setBulkRows(toProcess.map((r) => ({ name: r.name, hintUrl: r.hintUrl, status: 'pending' as BulkRowStatus })));
    setBulkRunning(true);
    for (let i = 0; i < toProcess.length; i++) {
      const row = toProcess[i];
      setBulkRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, status: 'resolving' } : r)));
      try {
        let careerPageUrl = row.hintUrl;
        if (!careerPageUrl) {
          if (session?.user?.id === 'local-dev-user-id') {
            careerPageUrl = inferLocalCareerUrl(row.name);
          } else {
            const { data, error, response } = await supabase.functions.invoke('resolve-career-page', { body: { companyName: row.name } });
            if (error || !data?.resolved || !data.careerPageUrl) {
              const detail = data?.reason || (error ? await getFunctionErrorMessage(error, response) : 'Could not resolve career page');
              setBulkRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, status: 'failed', detail } : r)));
              continue;
            }
            careerPageUrl = data.careerPageUrl;
          }
        }
        await addTrackedCompany(row.name, careerPageUrl);
        setBulkRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, status: 'added', detail: careerPageUrl } : r)));
      } catch (err: any) {
        setBulkRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, status: 'failed', detail: err.message || 'Failed' } : r)));
      }
    }
    setBulkRunning(false);
    if (rows.length > toProcess.length) {
      toast({ title: `Only added ${toProcess.length} of ${rows.length}`, description: `You'd exceed your ${companyCap}-company limit. Remove some or upgrade to add the rest.` });
    }
  };

  const handleAddStarterPack = async (packId: string) => {
    const pack = STARTER_PACKS.find((p) => p.id === packId);
    if (!pack) return;
    if (!hasPreferences) {
      setPreferencesOpen(true);
      toast({ title: 'Set your job preferences first', description: 'We need your target roles before adding starter companies.' });
      return;
    }
    const existingNames = new Set(trackedCompanies.map((c) => c.company_name.toLowerCase()));
    const toAdd = pack.companies.filter((c) => !existingNames.has(c.name.toLowerCase()));
    if (toAdd.length === 0) {
      toast({ title: 'Already tracked', description: `All companies in ${pack.title} are already in your watchlist.` });
      return;
    }
    const available = companyCap - trackedCompanies.length;
    if (available <= 0) {
      setShowPricing(true);
      toast({ title: `You've hit your ${companyCap}-company limit`, variant: 'destructive' });
      return;
    }
    const slice = toAdd.slice(0, available);
    setAddingPackId(packId);
    let addedCount = 0;
    try {
      for (const c of slice) {
        await addTrackedCompany(c.name, c.url);
        addedCount++;
      }
      toast({ title: `Added ${addedCount} companies from ${pack.title}` });
    } catch (err: any) {
      toast({ title: 'Could not add starter pack', description: err?.message || 'Sign in with Google to save tracked companies.', variant: 'destructive' });
    } finally {
      setAddingPackId(null);
    }
  };

  const handleTailorAndApply = async (job: (typeof discoveredJobs)[number], companyName: string) => {
    if (resumes.length === 0) {
      toast({ title: 'No resumes yet', description: 'Upload a resume first from your Resume Library.', variant: 'destructive' });
      return;
    }
    setTailoringJobId(job.id);
    try {
      if (session?.user?.id === 'local-dev-user-id') {
        const localParsed = parseJobLocally(job.raw_text || `${job.title} at ${companyName}\n${job.url}`);
        const parsedJob: JobDescription = {
          ...localParsed,
          title: job.title,
          company: companyName,
          location: localParsed.location,
          url: job.url,
        };
        setCurrentJob(parsedJob);
        runMatching(parsedJob);
        await addApplication({
          discoveredJobId: job.id,
          companyName,
          jobTitle: parsedJob.title,
          jobUrl: job.url,
        });
        setView('matching');
        return;
      }
      const { data, error } = await supabase.functions.invoke('extract-job', { body: { url: job.url } });
      if (error) throw error;
      const parsedJob: JobDescription = {
        id: `job-${Date.now()}`,
        title: data.title || job.title,
        company: data.company || companyName,
        location: data.location || 'Not specified',
        requirements: data.requirements || [],
        responsibilities: data.responsibilities || [],
        skills: data.skills || [],
        rawText: data.rawText || job.url,
        url: job.url,
      };
      setCurrentJob(parsedJob);
      runMatching(parsedJob);
      await addApplication({
        discoveredJobId: job.id,
        companyName,
        jobTitle: parsedJob.title,
        jobUrl: job.url,
      });
      setView('matching');
    } catch (err) {
      console.error('Tailor from discovered job failed, using fallback:', err);
      const localParsed = parseJobLocally(`${job.title} at ${companyName}\n${job.url}`);
      const parsedJob: JobDescription = { ...mockJobDescription, ...localParsed, id: `job-${Date.now()}`, title: job.title, company: companyName, url: job.url };
      setCurrentJob(parsedJob);
      runMatching(parsedJob);
      await addApplication({ discoveredJobId: job.id, companyName, jobTitle: job.title, jobUrl: job.url });
      setView('matching');
    } finally {
      setTailoringJobId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-4 md:p-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Company Watchlist</h1>
        <p className="mt-1 text-muted-foreground">Track companies you care about — we'll scan their career pages and surface new openings here.</p>
      </div>

      {/* Job preferences — set once, applies to every tracked company */}
      <Card className="p-6 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent">
              <Settings2 className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-foreground">Your Job Search Preferences</h3>
              <p className="text-sm text-muted-foreground">Set once — every company below is filtered against this, so you only see roles that fit.</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => setPreferencesOpen(true)} className="gap-1.5 shrink-0">
            <Pencil className="h-3.5 w-3.5" /> {hasPreferences ? 'Edit' : 'Set Up'}
          </Button>
        </div>
        {!jobPreferencesLoading && hasPreferences && jobPreferences && (
          <div className="flex flex-wrap gap-1.5 border-t pt-3">
            {jobPreferences.target_roles.map((r) => <Badge key={r} className="text-xs">{r}</Badge>)}
            {jobPreferences.experience_years != null && <Badge variant="secondary" className="text-xs">{jobPreferences.experience_years} yrs exp</Badge>}
            {jobPreferences.employment_types.map((t) => <Badge key={t} variant="secondary" className="text-xs capitalize">{t}</Badge>)}
            <Badge variant="outline" className="text-xs">{WORK_AUTH_LABELS[jobPreferences.work_authorization]}</Badge>
            {jobPreferences.locations.map((l) => <Badge key={l} variant="outline" className="text-xs">{l}</Badge>)}
          </div>
        )}
        {!jobPreferencesLoading && !hasPreferences && (
          <p className="border-t pt-3 text-sm text-amber-600">Not set up yet — add your preferences before tracking a company.</p>
        )}
      </Card>

      <Card className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-semibold text-foreground">Add a company to watch</h3>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{trackedCompanies.length}/{companyCap} tracked</span>
            <Button variant="ghost" size="sm" onClick={() => setBulkOpen((v) => !v)} className="gap-1.5 text-xs">
              <ListPlus className="h-3.5 w-3.5" /> Bulk add
            </Button>
          </div>
        </div>

        {!bulkOpen ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input placeholder="Company name (e.g. Acme Inc.)" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
              <div className="flex gap-2">
                <Input placeholder="Career page URL (e.g. https://acme.com/careers)" value={careerUrl} onChange={(e) => setCareerUrl(e.target.value)} />
                <Button type="button" variant="outline" onClick={handleFindCareerPage} disabled={!companyName.trim() || resolving} className="gap-1.5 shrink-0" title="Auto-find the career page from the company name">
                  {resolving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />} Find it
                </Button>
              </div>
            </div>
            <Button onClick={handleAddCompany} disabled={!companyName.trim() || !careerUrl.trim() || adding} className="gap-2">
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add Company
            </Button>
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Upload a file or paste one company per line — optionally add a career URL after a comma (e.g. "Acme Inc., https://acme.com/careers") to skip auto-lookup for that one.
            </p>

            <div
              onDragOver={(e) => { e.preventDefault(); setBulkDragOver(true); }}
              onDragLeave={() => setBulkDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setBulkDragOver(false); handleBulkFileUpload(e.dataTransfer.files); }}
              onClick={() => bulkFileRef.current?.click()}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-sm transition-colors ${
                bulkDragOver ? 'border-primary bg-accent' : 'border-border hover:border-primary/50 hover:bg-accent/50'
              } ${bulkFileParsing || bulkRunning ? 'pointer-events-none opacity-60' : ''}`}
            >
              {bulkFileParsing ? (
                <><Loader2 className="h-4 w-4 animate-spin text-primary" /> Reading file...</>
              ) : (
                <><UploadCloud className="h-4 w-4 text-primary" /> Drop a file or click to upload — Excel, CSV, Word, PDF, or .txt</>
              )}
              <input
                ref={bulkFileRef}
                type="file"
                accept=".xlsx,.xls,.csv,.docx,.doc,.pdf,.txt"
                className="hidden"
                onChange={(e) => { handleBulkFileUpload(e.target.files); e.target.value = ''; }}
              />
            </div>

            <Textarea
              placeholder={'Acme Inc.\nExample Corp, https://example.com/careers\nNorthwind Traders'}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              className="min-h-[120px]"
              disabled={bulkRunning}
            />
            <Button onClick={handleBulkAdd} disabled={!bulkText.trim() || bulkRunning} className="gap-2">
              {bulkRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListPlus className="h-4 w-4" />} Resolve & Add All
            </Button>
            {bulkRows.length > 0 && (
              <div className="space-y-1.5 rounded-lg border border-border p-3">
                {bulkRows.map((row, i) => (
                  <div key={i} className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate text-foreground">{row.name}</span>
                    {row.status === 'pending' && <span className="text-xs text-muted-foreground shrink-0">Waiting…</span>}
                    {row.status === 'resolving' && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" />}
                    {row.status === 'added' && <span className="flex items-center gap-1 text-xs text-emerald-600 shrink-0"><Check className="h-3.5 w-3.5" /> Added</span>}
                    {row.status === 'failed' && <span className="flex items-center gap-1 text-xs text-red-600 shrink-0" title={row.detail}><XIcon className="h-3.5 w-3.5" /> Failed</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      <JobPreferencesDialog open={preferencesOpen} onOpenChange={setPreferencesOpen} />
      <PricingDialog open={showPricing} onOpenChange={setShowPricing} onSuccess={refetchSub} />

      {/* Curated Starter Packs (Solves Cold-Start Discovery) */}
      <Card className="p-6 space-y-4 border-border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-foreground flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#7569DE]" /> Curated Company Starter Packs
            </h3>
            <p className="text-xs text-muted-foreground">Jump-start your watchlist in one click with verified career portals.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {STARTER_PACKS.map((pack) => (
            <div key={pack.id} className="rounded-xl border border-border bg-muted/25 p-4 flex flex-col justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-foreground">{pack.title}</p>
                <p className="text-xs text-muted-foreground">{pack.subtitle}</p>
                <div className="mt-2.5 flex flex-wrap gap-1">
                  {pack.companies.map((c) => (
                    <Badge key={c.name} variant="secondary" className="text-[10px]">{c.name}</Badge>
                  ))}
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="w-full h-8 text-xs gap-1.5"
                disabled={addingPackId === pack.id}
                onClick={() => handleAddStarterPack(pack.id)}
              >
                {addingPackId === pack.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Add {pack.companies.length} Companies
              </Button>
            </div>
          ))}
        </div>
      </Card>

      {trackedCompaniesLoading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : trackedCompanies.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-16 text-center">
          <Building2 className="h-12 w-12 text-muted-foreground/40" />
          <h3 className="mt-4 text-lg font-semibold text-foreground">No companies tracked yet</h3>
          <p className="mt-2 max-w-md text-muted-foreground">Add a company above and we'll periodically check their career page for new openings.</p>
        </Card>
      ) : (
        <div className="space-y-4">
          {trackedCompanies.map((company, i) => {
            const jobs = jobsByCompany.get(company.id) || [];
            return (
              <motion.div key={company.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
                <Card className="p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-4 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent">
                        <Building2 className="h-5 w-5 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-foreground truncate">{company.company_name}</h3>
                        <a href={company.career_page_url} target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-primary flex items-center gap-1 truncate">
                          {company.career_page_url} <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" /> {timeAgo(company.last_scraped_at)}
                          {jobs.length > 0 && <Badge variant="secondary" className="text-xs">{jobs.length} match{jobs.length !== 1 ? 'es' : ''}</Badge>}
                        </div>
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => deleteTrackedCompany(company.id)} className="shrink-0 text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  {jobs.length > 0 && (
                    <div className="mt-4 space-y-2 border-t pt-4">
                      {jobs.map((job) => {
                        const isNew = Date.now() - new Date(job.first_seen_at).getTime() < 3 * 24 * 60 * 60 * 1000;
                        return (
                        <div key={job.id} className="flex items-center justify-between gap-3 rounded-lg bg-accent/40 p-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <Briefcase className="h-4 w-4 shrink-0 text-primary" />
                            <span className="truncate text-sm font-medium text-foreground">{job.title}</span>
                            {isNew && <Badge className="shrink-0 bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/15 text-[10px] px-1.5 py-0">New</Badge>}
                          </div>
                          <Button
                            size="sm"
                            className="gap-1 shrink-0"
                            onClick={() => handleTailorAndApply(job, company.company_name)}
                            disabled={tailoringJobId === job.id}
                          >
                            {tailoringJobId === job.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Tailor & Apply
                          </Button>
                        </div>
                        );
                      })}
                    </div>
                  )}

                  {jobs.length === 0 && !discoveredJobsLoading && (
                    <div className="mt-4 flex items-center gap-2 border-t pt-4 text-xs text-muted-foreground">
                      <Inbox className="h-3.5 w-3.5" /> No postings found yet — check back after the next scan.
                    </div>
                  )}
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
