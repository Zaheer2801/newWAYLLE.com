import { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Building2, Plus, Trash2, Briefcase, ExternalLink, Clock, Loader2, Sparkles, Inbox, Settings2, Pencil } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApp } from '@/context/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { JobDescription } from '@/types/resume';
import { mockJobDescription } from '@/data/mockData';
import JobPreferencesDialog from './JobPreferencesDialog';

const WORK_AUTH_LABELS: Record<string, string> = {
  us_citizen_gc: 'US Citizen / GC',
  need_sponsorship: 'Needs sponsorship',
  visa_no_sponsorship_needed: 'On visa, no future sponsorship',
  no_restriction: 'No restriction',
};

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
    setCurrentJob, runMatching, setView, resumes, addApplication,
  } = useApp();
  const { toast } = useToast();
  const [companyName, setCompanyName] = useState('');
  const [careerUrl, setCareerUrl] = useState('');
  const [adding, setAdding] = useState(false);
  const [tailoringJobId, setTailoringJobId] = useState<string | null>(null);
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  useEffect(() => {
    fetchTrackedCompanies();
    fetchDiscoveredJobs();
    fetchJobPreferences();
  }, [fetchTrackedCompanies, fetchDiscoveredJobs, fetchJobPreferences]);

  const hasPreferences = !!jobPreferences && jobPreferences.target_roles.length > 0;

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

  const handleTailorAndApply = async (job: (typeof discoveredJobs)[number], companyName: string) => {
    if (resumes.length === 0) {
      toast({ title: 'No resumes yet', description: 'Upload a resume first from your Resume Library.', variant: 'destructive' });
      return;
    }
    setTailoringJobId(job.id);
    try {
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
      const parsedJob: JobDescription = { ...mockJobDescription, id: `job-${Date.now()}`, title: job.title, company: companyName, url: job.url };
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
        <h3 className="text-lg font-semibold text-foreground">Add a company to watch</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input placeholder="Company name (e.g. Acme Inc.)" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
          <Input placeholder="Career page URL (e.g. https://acme.com/careers)" value={careerUrl} onChange={(e) => setCareerUrl(e.target.value)} />
        </div>
        <Button onClick={handleAddCompany} disabled={!companyName.trim() || !careerUrl.trim() || adding} className="gap-2">
          {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add Company
        </Button>
      </Card>

      <JobPreferencesDialog open={preferencesOpen} onOpenChange={setPreferencesOpen} />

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
                      {jobs.map((job) => (
                        <div key={job.id} className="flex items-center justify-between gap-3 rounded-lg bg-accent/40 p-3">
                          <div className="flex items-center gap-2 min-w-0">
                            <Briefcase className="h-4 w-4 shrink-0 text-primary" />
                            <span className="truncate text-sm font-medium text-foreground">{job.title}</span>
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
                      ))}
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
