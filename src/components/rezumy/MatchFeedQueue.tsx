import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles, MapPin, Building2, CheckCircle2, AlertTriangle, XCircle,
  ThumbsUp, ThumbsDown, Sliders, Bot, ExternalLink, RotateCcw, Loader2, ShieldCheck,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/hooks/use-toast';
import { calculateMatches } from '@/data/mockData';
import { evaluateEligibility } from './JobEligibilityModal';
import { JobDescription } from '@/types/resume';
import { supabase } from '@/integrations/supabase/client';
import { getFunctionErrorMessage } from '@/lib/functionError';
import AssistedApplyModal from './AssistedApplyModal';

export interface FeedReceipt {
  id: string;
  jobTitle: string;
  company: string;
  jobUrl?: string;
  ats: string;
  score: number;
  mode: 'review-diff' | 'cloud-auto-apply';
  status: 'applied' | 'queued';
  appliedAt: string;
}

interface FeedItem {
  id: string;
  source: 'watchlist' | 'starter';
  ats: 'Greenhouse' | 'Lever' | 'Ashby' | 'Workday';
  color: string;
  job: JobDescription;
}

const STARTER_FEED: FeedItem[] = [
  {
    id: 'feed-stripe-1',
    source: 'starter',
    ats: 'Greenhouse',
    color: '#7569DE',
    job: {
      id: 'feed-job-1',
      title: 'Senior Product Manager, Checkout',
      company: 'Stripe',
      location: 'San Francisco, CA • Hybrid',
      requirements: ['4+ years in product management or fintech', 'Strong SQL & A/B testing fluency', 'Cross-functional roadmap execution'],
      responsibilities: ['Own global checkout conversion', 'Partner with engineering and design'],
      skills: ['Product Strategy', 'SQL', 'A/B Testing', 'Roadmapping', 'Agile'],
      rawText: 'Senior Product Manager, Checkout requiring 4+ years experience in product strategy, SQL, A/B testing, and agile roadmapping.',
      url: 'https://stripe.com/jobs',
    },
  },
  {
    id: 'feed-vercel-2',
    source: 'starter',
    ats: 'Ashby',
    color: '#FE6845',
    job: {
      id: 'feed-job-2',
      title: 'Senior Frontend Engineer, DX',
      company: 'Vercel',
      location: 'Remote (US)',
      requirements: ['5+ years building React & TypeScript web apps', 'Deep experience with Next.js and performance tooling', 'Cloud deployment workflows'],
      responsibilities: ['Build fast developer dashboards', 'Collaborate across product and infrastructure'],
      skills: ['React', 'TypeScript', 'Next.js', 'JavaScript', 'AWS'],
      rawText: 'Senior Frontend Engineer requiring 5+ years in React, TypeScript, Next.js, and modern cloud deployment.',
      url: 'https://vercel.com/careers',
    },
  },
  {
    id: 'feed-anthropic-3',
    source: 'starter',
    ats: 'Greenhouse',
    color: '#FFA046',
    job: {
      id: 'feed-job-3',
      title: 'Full-Stack Software Engineer, Applied AI',
      company: 'Anthropic',
      location: 'San Francisco, CA • Hybrid',
      requirements: ['3+ years with Python, TypeScript, and React', 'Experience shipping production APIs and PostgreSQL backends'],
      responsibilities: ['Build human-in-the-loop review tools', 'Scale reliable backend services'],
      skills: ['TypeScript', 'Python', 'React', 'PostgreSQL', 'Node.js'],
      rawText: 'Full-Stack Software Engineer requiring 3+ years experience with Python, TypeScript, React, and PostgreSQL.',
      url: 'https://www.anthropic.com/careers',
    },
  },
  {
    id: 'feed-linear-4',
    source: 'starter',
    ats: 'Lever',
    color: '#9ECB45',
    job: {
      id: 'feed-job-4',
      title: 'Growth Marketing Lead',
      company: 'Linear',
      location: 'Remote',
      requirements: ['3+ years B2B SaaS growth, SEO, and content marketing', 'Hands-on Google Analytics and attribution'],
      responsibilities: ['Drive organic pipeline', 'Partner with product launches'],
      skills: ['SEO', 'Content Marketing', 'Google Analytics', 'SEM', 'HubSpot'],
      rawText: 'Growth Marketing Lead requiring 3+ years in SEO, SEM, content marketing, and Google Analytics.',
      url: 'https://linear.app/careers',
    },
  },
];

import {
  computeApplicationCredits,
  DashboardFeatureToggles,
  DEFAULT_FEATURE_TOGGLES,
} from '@/lib/creditLedger';
import { sendGmailApplication } from '@/lib/gmailDraftService';
import { getStoredGoogleAuth } from '@/lib/googleOAuth';

interface MatchFeedQueueProps {
  applyMode: 'review-diff' | 'cloud-auto-apply';
  dismissedIds: string[];
  appliedIds: string[];
  onDismiss: (id: string) => void;
  onRestoreDismissed: () => void;
  onLogReceipt: (receipt: FeedReceipt, itemId: string) => void;
  featureToggles?: DashboardFeatureToggles;
  onChargeCredits?: (amount: number, label: string) => Promise<boolean> | boolean;
}

export default function MatchFeedQueue({
  applyMode,
  dismissedIds,
  appliedIds,
  onDismiss,
  onRestoreDismissed,
  onLogReceipt,
  featureToggles = DEFAULT_FEATURE_TOGGLES,
  onChargeCredits,
}: MatchFeedQueueProps) {
  const {
    session, discoveredJobs, trackedCompanies, resumes, candidateProfile,
    tailoringIntensity, setCurrentJob, runMatching, selectResume, generateOptimizations, setView, addApplication,
  } = useApp();
  const { toast } = useToast();

  const [autoRunning, setAutoRunning] = useState(false);
  const [assistedItem, setAssistedItem] = useState<{ item: FeedItem; score: number } | null>(null);

  const feedItems = useMemo<FeedItem[]>(() => {
    const companyMap = new Map(trackedCompanies.map((c) => [c.id, c.company_name]));
    const palette = ['#7569DE', '#FE6845', '#FFA046', '#9ECB45'];
    const liveItems: FeedItem[] = discoveredJobs.map((dj, idx) => ({
      id: dj.id,
      source: 'watchlist',
      ats: dj.url.includes('greenhouse') ? 'Greenhouse' : dj.url.includes('lever') ? 'Lever' : dj.url.includes('ashby') ? 'Ashby' : 'Workday',
      color: palette[idx % palette.length],
      job: {
        id: dj.id,
        title: dj.title,
        company: companyMap.get(dj.tracked_company_id) || 'Watched Company',
        location: 'From Watchlist',
        requirements: [],
        responsibilities: [],
        skills: [],
        rawText: dj.raw_text || dj.title,
        url: dj.url,
      },
    }));
    const combined = [...liveItems, ...STARTER_FEED];
    return combined.filter((item) => !dismissedIds.includes(item.id) && !appliedIds.includes(item.id));
  }, [discoveredJobs, trackedCompanies, dismissedIds, appliedIds]);

  const currentItem = feedItems[0] || null;

  const evaluated = useMemo(() => {
    if (!currentItem) return null;
    const baseResume = resumes[0];
    const match = baseResume ? calculateMatches([baseResume], currentItem.job)[0] : null;
    const baseScore = match?.score ?? 78;
    const modeBoost = tailoringIntensity === 'honest' ? 6 : tailoringIntensity === 'balanced' ? 11 : 16;
    const projectedScore = Math.min(98, baseScore + modeBoost);
    const eligibility = evaluateEligibility(currentItem.job, candidateProfile);
    const matchedSkills = match?.matchedSkills?.length ? match.matchedSkills : currentItem.job.skills.slice(0, 3);
    const missingSkills = match?.missingSkills || [];
    return { baseResume, baseScore, projectedScore, eligibility, matchedSkills, missingSkills };
  }, [currentItem, resumes, candidateProfile, tailoringIntensity]);

  const handleSkip = () => {
    if (!currentItem) return;
    onDismiss(currentItem.id);
    toast({ title: 'Skipped role', description: `Moved past ${currentItem.job.title} at ${currentItem.job.company}.` });
  };

  const handleOpenFullTailor = async () => {
    if (!currentItem) return;
    setCurrentJob(currentItem.job);
    runMatching(currentItem.job);
    if (resumes.length === 0) {
      setView('job-intake');
      return;
    }
    const bestId = evaluated?.baseResume?.id || resumes[0].id;
    selectResume(bestId);
    setView('editor');
    await generateOptimizations(bestId, undefined, currentItem.job);
  };

  const activeCost = computeApplicationCredits(featureToggles);

  const finalizeReceipt = async (item: FeedItem, score: number) => {
    if (onChargeCredits) {
      const charged = await onChargeCredits(
        activeCost.total,
        `${item.job.company} — ${item.job.title} (${featureToggles.gmailAutoSend ? 'Direct Gmail + ' : ''}${activeCost.total} cr)`
      );
      if (!charged) return;
    }

    if (featureToggles.gmailAutoSend) {
      const googleAuth = getStoredGoogleAuth(session?.user?.id);
      if (googleAuth.token || session?.user?.id) {
        const res = await sendGmailApplication(
          {
            candidateProfile,
            job: item.job,
            tailoredResume: resumes[0]?.content || null,
            coverLetterText: '',
          },
          googleAuth.token || undefined
        );
        if (res.ok) {
          toast({
            title: 'Sent Directly via Gmail (No Drafts)!',
            description: `Emailed PDF resume & cover letter for ${item.job.title} at ${item.job.company}.`,
          });
        }
      }
    }

    onLogReceipt(
      {
        id: `rcpt-${Date.now()}`,
        jobTitle: item.job.title,
        company: item.job.company,
        jobUrl: item.job.url,
        ats: item.ats,
        score,
        mode: applyMode,
        status: 'applied',
        appliedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
      item.id
    );
    try {
      await addApplication({
        discoveredJobId: item.source === 'watchlist' ? item.id : null,
        companyName: item.job.company,
        jobTitle: item.job.title,
        jobUrl: item.job.url || null,
        initialStatus: 'applied',
      });
    } catch {
      // Fallback if remote insert fails
    }
  };

  const handleApproveAndApply = async () => {
    if (!currentItem || !evaluated) return;

    if (applyMode === 'review-diff') {
      setAssistedItem({ item: currentItem, score: evaluated.projectedScore });
      return;
    }

    // Cloud Auto-Apply mode via existing browser-agent Edge Function
    setAutoRunning(true);
    try {
      const candidateName = candidateProfile.full_name || evaluated.baseResume?.content.name || 'Candidate';
      const candidateEmail = candidateProfile.email || evaluated.baseResume?.content.email || '';
      const taskPrompt = `Open ${currentItem.job.url || currentItem.job.company} and prepare the application fields for "${currentItem.job.title}" as ${candidateName} (${candidateEmail}). Stop before final legal confirmation if a CAPTCHA or login wall appears.`;
      const { data, error, response } = await supabase.functions.invoke('browser-agent', {
        body: { task: taskPrompt, startUrl: currentItem.job.url },
      });

      if (error || data?.error) {
        const msg = data?.error || await getFunctionErrorMessage(error, response);
        toast({
          title: 'Cloud Agent unavailable — switching to Assisted Apply',
          description: `${msg} Use Assisted Apply to finish in 1 click.`,
        });
        setAssistedItem({ item: currentItem, score: evaluated.projectedScore });
        return;
      }

      await finalizeReceipt(currentItem, evaluated.projectedScore);
      toast({
        title: 'Cloud Agent completed!',
        description: data?.result ? String(data.result).slice(0, 140) : `Logged receipt for ${currentItem.job.company}.`,
      });
    } catch {
      toast({
        title: 'Cloud Agent unavailable locally',
        description: 'Opening Assisted Apply Kit so you can autofill & submit in 1 click.',
      });
      setAssistedItem({ item: currentItem, score: evaluated.projectedScore });
    } finally {
      setAutoRunning(false);
    }
  };

  const diffSampleText = useMemo(() => {
    if (!currentItem) return '';
    const skills = currentItem.job.skills.slice(0, 3).join(', ') || 'core requirements';
    if (tailoringIntensity === 'honest') {
      return `Refined summary to surface verified experience in ${skills} matching ${currentItem.job.company}'s ${currentItem.job.title} role (0 fabricated metrics).`;
    }
    if (tailoringIntensity === 'balanced') {
      return `Aligned experience bullets with ${currentItem.job.company}'s key priorities (${skills}) while preserving verified roles and dates.`;
    }
    return `Maximized ATS keyword density for ${skills} across summary and top bullets—verify any added impact metrics before submitting.`;
  }, [currentItem, tailoringIntensity]);

  if (!currentItem || !evaluated) {
    return (
      <Card className="p-10 text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-[#9ECB45]/20 text-[#5d801c] dark:text-[#9ECB45] flex items-center justify-center">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <div>
          <h3 className="font-display text-xl font-bold text-foreground">You reviewed every match in your queue!</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Add more companies in Watchlist or reset skipped cards to review again.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" size="sm" onClick={onRestoreDismissed} className="gap-1.5">
            <RotateCcw className="h-3.5 w-3.5" /> Restore Skipped ({dismissedIds.length})
          </Button>
          <Button size="sm" onClick={() => setView('watchlist')}>Open Company Watchlist</Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: currentItem.color }} />
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {feedItems.length} Role{feedItems.length !== 1 ? 's' : ''} in Quick-Approve Queue
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {currentItem.source === 'starter' && (
            <Badge variant="secondary" className="text-[10px]">Starter Feed Match</Badge>
          )}
          {dismissedIds.length > 0 && (
            <button type="button" onClick={onRestoreDismissed} className="hover:text-foreground underline">
              Restore {dismissedIds.length} skipped
            </button>
          )}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={currentItem.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.22 }}
        >
          <Card className="relative overflow-hidden p-6 space-y-5 shadow-sm">
            <div className="absolute top-0 left-0 right-0 h-1.5" style={{ backgroundColor: currentItem.color }} />

            {/* Top Row: Company + Role + Match Score */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className="h-12 w-12 rounded-2xl text-white font-display font-bold text-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: currentItem.color }}
                >
                  {currentItem.job.company.slice(0, 1)}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-xl font-bold text-foreground truncate">{currentItem.job.title}</h3>
                    <Badge variant="outline" className="text-[10px] font-mono">{currentItem.ats}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground mt-1">
                    <span className="flex items-center gap-1 font-medium text-foreground/80">
                      <Building2 className="h-3.5 w-3.5" /> {currentItem.job.company}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {currentItem.job.location}
                    </span>
                    {currentItem.job.url && (
                      <a href={currentItem.job.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-[#7569DE]">
                        <ExternalLink className="h-3 w-3" /> Posting
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
                <div className="rounded-2xl border border-[#9ECB45]/40 bg-[#9ECB45]/15 px-4 py-2 text-center">
                  <p className="font-mono text-2xl font-bold text-foreground leading-none">{evaluated.projectedScore}%</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mt-1">Tailored Fit</p>
                </div>
              </div>
            </div>

            {/* Eligibility + Skills */}
            <div className="flex flex-wrap items-center gap-2">
              {evaluated.eligibility.tier === 'eligible' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#9ECB45]/20 px-3 py-1 text-xs font-semibold text-[#486810] dark:text-[#9ECB45]">
                  <ShieldCheck className="h-3.5 w-3.5" /> Eligible ({evaluated.eligibility.candidateExp}y exp)
                </span>
              ) : evaluated.eligibility.tier === 'partially_eligible' ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFA046]/20 px-3 py-1 text-xs font-semibold text-[#9c4c06] dark:text-[#FFA046]">
                  <AlertTriangle className="h-3.5 w-3.5" /> Partial Fit ({evaluated.eligibility.reasons[0]})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FE6845]/15 px-3 py-1 text-xs font-semibold text-[#FE6845]">
                  <XCircle className="h-3.5 w-3.5" /> Experience Gap
                </span>
              )}

              {evaluated.matchedSkills.slice(0, 4).map((skill) => (
                <Badge key={skill} variant="secondary" className="text-[11px]">{skill}</Badge>
              ))}
              {evaluated.missingSkills.slice(0, 2).map((skill) => (
                <Badge key={skill} variant="outline" className="text-[11px] border-[#FE6845]/40 text-[#FE6845]">Gap: {skill}</Badge>
              ))}
            </div>

            {/* Tailored Diff Preview */}
            <div className="rounded-2xl border border-border bg-muted/35 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#7569DE] flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" /> Tailored Diff Preview ({tailoringIntensity} mode)
                </span>
                <span className="text-[11px] font-mono text-muted-foreground">
                  Base: {evaluated.baseResume?.filename || 'Profile Summary'}
                </span>
              </div>
              <p className="text-sm text-foreground/90 leading-relaxed">{diffSampleText}</p>
            </div>

            {/* Action Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-border">
              <Button variant="outline" onClick={handleSkip} className="gap-1.5 text-muted-foreground hover:text-[#FE6845] hover:border-[#FE6845]/50">
                <ThumbsDown className="h-4 w-4" /> Skip Role
              </Button>

              <div className="flex flex-col sm:flex-row gap-2">
                <Button variant="outline" onClick={handleOpenFullTailor} className="gap-1.5">
                  <Sliders className="h-4 w-4" /> Full Resume Editor
                </Button>
                <Button
                  onClick={handleApproveAndApply}
                  disabled={autoRunning}
                  className="gap-2 bg-[#7569DE] hover:bg-[#6558d3] text-white font-semibold"
                >
                  {autoRunning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : applyMode === 'cloud-auto-apply' ? (
                    <Bot className="h-4 w-4" />
                  ) : (
                    <ThumbsUp className="h-4 w-4" />
                  )}
                  {autoRunning
                    ? 'Running Cloud Agent...'
                    : applyMode === 'cloud-auto-apply'
                    ? `Auto-Apply (${activeCost.total} cr)`
                    : featureToggles.gmailAutoSend
                    ? `Approve & Direct Gmail Send (${activeCost.total} cr)`
                    : `Approve & Assisted Apply (${activeCost.total} cr)`}
                </Button>
              </div>
            </div>
          </Card>
        </motion.div>
      </AnimatePresence>

      <AssistedApplyModal
        open={!!assistedItem}
        onOpenChange={(open) => { if (!open) setAssistedItem(null); }}
        profile={candidateProfile}
        resume={resumes[0]?.content || null}
        job={assistedItem?.item.job}
        onMarkApplied={assistedItem ? async () => {
          await finalizeReceipt(assistedItem.item, assistedItem.score);
          setAssistedItem(null);
          toast({ title: 'Application receipt logged!' });
        } : undefined}
      />
    </div>
  );
}
