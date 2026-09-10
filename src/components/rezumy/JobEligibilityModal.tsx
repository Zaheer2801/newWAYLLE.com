import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { CheckCircle2, AlertTriangle, XCircle, ArrowRight, UserCheck, ShieldAlert, Sparkles, Briefcase, FileText } from 'lucide-react';
import { JobDescription, CandidateProfile } from '@/types/resume';

interface JobEligibilityModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: JobDescription | null;
  candidateProfile: CandidateProfile | null;
  onProceed: () => void;
  onReviewProfile: () => void;
}

export type EligibilityTier = 'eligible' | 'partially_eligible' | 'not_eligible';

export interface EligibilityResult {
  tier: EligibilityTier;
  candidateExp: number;
  requiredExp: number;
  expGap: number;
  sponsorshipMismatch: boolean;
  reasons: string[];
}

export function evaluateEligibility(
  job: JobDescription | null,
  profile: CandidateProfile | null
): EligibilityResult {
  const candidateExp = profile?.years_of_experience ?? 5;

  // Extract required years from job text / requirements
  let requiredExp = 3;
  if (job) {
    const rawStr = typeof job?.rawText === 'string' ? job.rawText : '';
    const reqStr = Array.isArray(job?.requirements)
      ? job.requirements.join(' ')
      : typeof job?.requirements === 'string'
      ? job.requirements
      : '';
    const combinedText = (rawStr + ' ' + reqStr).toLowerCase();
    
    // Check for explicit 10+, 7+, 5+ years patterns
    const match = combinedText.match(/(\d+)\s*\+?\s*(?:-\s*\d+)?\s*(?:years|yrs|year)\s*(?:of)?\s*(?:experience|exp)?/i);
    if (match && match[1]) {
      requiredExp = parseInt(match[1], 10);
    } else {
      const minMatch = combinedText.match(/(?:minimum|min|at least)\s*(?:of)?\s*(\d+)\s*(?:years|yrs|year)/i);
      if (minMatch && minMatch[1]) {
        requiredExp = parseInt(minMatch[1], 10);
      }
    }
  }

  const expGap = requiredExp - candidateExp;
  const reasons: string[] = [];

  // Check sponsorship mismatch
  let sponsorshipMismatch = false;
  if (job && profile?.sponsorship_required) {
    const textLower = (typeof job.rawText === 'string' ? job.rawText : '').toLowerCase();
    if (
      textLower.includes('no sponsorship') ||
      textLower.includes('us citizen only') ||
      textLower.includes('u.s. citizen only') ||
      textLower.includes('without sponsorship') ||
      textLower.includes('must be a us citizen')
    ) {
      sponsorshipMismatch = true;
      reasons.push('Job requires US Citizenship / No visa sponsorship available.');
    }
  }

  // Tier logic
  let tier: EligibilityTier = 'eligible';

  if (requiredExp >= 10 && expGap >= 4) {
    tier = 'not_eligible';
    reasons.unshift(`Job requires ${requiredExp}+ years of senior experience, but your profile lists ${candidateExp} years (${expGap}-year gap).`);
  } else if (expGap >= 2) {
    tier = 'partially_eligible';
    reasons.unshift(`Job requires ${requiredExp}+ years of experience, but your profile lists ${candidateExp} years (${expGap}-year gap).`);
  } else if (sponsorshipMismatch) {
    tier = 'partially_eligible';
  } else {
    reasons.push(`Your ${candidateExp} years of experience matches the required ${requiredExp}+ years for this role.`);
  }

  return {
    tier,
    candidateExp,
    requiredExp,
    expGap: Math.max(0, expGap),
    sponsorshipMismatch,
    reasons,
  };
}

export default function JobEligibilityModal({
  open,
  onOpenChange,
  job,
  candidateProfile,
  onProceed,
  onReviewProfile,
}: JobEligibilityModalProps) {
  const result = evaluateEligibility(job, candidateProfile);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-6">
        <DialogHeader className="pb-2">
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-foreground">
              <UserCheck className="h-5 w-5 text-primary" />
              Candidate Eligibility & Preference Check
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Evaluating candidate preferences and experience against job requirements before tailoring your resume.
          </DialogDescription>
        </DialogHeader>

        {/* Job summary header */}
        {job && (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-accent/40 border border-border">
            <Briefcase className="h-5 w-5 text-primary shrink-0" />
            <div className="overflow-hidden">
              <p className="text-sm font-semibold text-foreground truncate">{job.title}</p>
              <p className="text-xs text-muted-foreground">{job.company} • {job.location || 'Remote'}</p>
            </div>
          </div>
        )}

        {/* Main Status Badge & Box */}
        <div className="space-y-4 pt-1">
          {result.tier === 'eligible' && (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3">
              <CheckCircle2 className="h-6 w-6 text-emerald-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge className="bg-emerald-500 text-white font-semibold">🟢 Fully Eligible</Badge>
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Great Match!</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Your profile experience ({result.candidateExp} yrs) matches or exceeds the job's requirement ({result.requiredExp}+ yrs).
                </p>
              </div>
            </div>
          )}

          {result.tier === 'partially_eligible' && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge className="bg-amber-500 text-white font-semibold">🟡 Partially Eligible</Badge>
                  <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">Moderate Gap</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Job asks for <strong>{result.requiredExp}+ years</strong> of experience, but candidate profile lists <strong>{result.candidateExp} years</strong>. You can still tailor your resume to emphasize relevant projects.
                </p>
              </div>
            </div>
          )}

          {result.tier === 'not_eligible' && (
            <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/30 flex items-start gap-3">
              <XCircle className="h-6 w-6 text-destructive shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge variant="destructive" className="font-semibold">🔴 Not Eligible</Badge>
                  <span className="text-xs font-semibold text-destructive">Seniority Gap Warning</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  This role requires <strong>{result.requiredExp}+ years</strong> of executive experience, while candidate profile has <strong>{result.candidateExp} years</strong> ({result.expGap}-year difference).
                </p>
              </div>
            </div>
          )}

          {/* Breakdown Cards */}
          <Card className="p-4 space-y-3 bg-card border-border">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Preference Analysis</h4>
            
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-accent/30 border border-border">
                <p className="text-muted-foreground font-medium">Candidate Experience</p>
                <p className="text-sm font-bold text-foreground">{result.candidateExp} Years</p>
              </div>

              <div className="p-2.5 rounded-lg bg-accent/30 border border-border">
                <p className="text-muted-foreground font-medium">Job Requirement</p>
                <p className="text-sm font-bold text-foreground">{result.requiredExp}+ Years</p>
              </div>
            </div>

            {/* Explanatory bullet points */}
            <div className="space-y-1.5 pt-1">
              {result.reasons.map((reason, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs text-foreground">
                  <span className="text-primary mt-0.5">•</span>
                  <span>{reason}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-border mt-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onReviewProfile}
            className="w-full sm:w-auto text-xs gap-1.5"
          >
            Review Profile Preferences
          </Button>

          <Button
            onClick={onProceed}
            size="sm"
            className="w-full sm:w-auto text-xs gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Proceed & Tailor Resume <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
