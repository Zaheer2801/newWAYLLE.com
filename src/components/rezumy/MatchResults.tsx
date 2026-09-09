import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Trophy, ChevronRight, CheckCircle, XCircle, Loader2, ShieldCheck, AlertTriangle, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/hooks/use-toast';
import JobEligibilityModal, { evaluateEligibility } from './JobEligibilityModal';
import { CandidateProfile } from '@/types/resume';

export default function MatchResults() {
  const { resumes, matchResults, selectedResumeId, selectResume, generateOptimizations, setView, currentJob, session } = useApp();
  const { toast } = useToast();
  const [eligibilityModalOpen, setEligibilityModalOpen] = useState(false);
  const [candidateProfile, setCandidateProfile] = useState<CandidateProfile | null>(null);

  useEffect(() => {
    const userId = session?.user?.id || 'guest';
    const saved = localStorage.getItem(`candidate_profile_${userId}`);
    if (saved) {
      try {
        setCandidateProfile(JSON.parse(saved));
      } catch (e) {}
    }
  }, [session]);

  const eligibility = evaluateEligibility(currentJob, candidateProfile);

  const handleOptimize = async (id: string) => {
    selectResume(id);
    setView('editor');
    const result = await generateOptimizations(id);
    if (!result.ok) {
      toast({
        title: 'Could not generate suggestions',
        description: result.error || 'The AI service had trouble with this request. Try again.',
        variant: 'destructive',
      });
      setView('matching');
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Resume Match Results</h2>
        <p className="text-muted-foreground">Your resumes ranked by compatibility with the job description.</p>
      </div>

      {/* Candidate Eligibility Status Banner */}
      {currentJob && (
        <Card className={`p-4 border-2 transition-all ${
          eligibility.tier === 'eligible'
            ? 'border-emerald-500/30 bg-emerald-500/5'
            : eligibility.tier === 'partially_eligible'
            ? 'border-amber-500/30 bg-amber-500/5'
            : 'border-destructive/30 bg-destructive/5'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              {eligibility.tier === 'eligible' && <ShieldCheck className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />}
              {eligibility.tier === 'partially_eligible' && <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />}
              {eligibility.tier === 'not_eligible' && <XCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />}

              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-foreground">Candidate Eligibility Check:</span>
                  {eligibility.tier === 'eligible' && <Badge className="bg-emerald-500 text-white text-[10px]">🟢 Fully Eligible</Badge>}
                  {eligibility.tier === 'partially_eligible' && <Badge className="bg-amber-500 text-white text-[10px]">🟡 Partially Eligible</Badge>}
                  {eligibility.tier === 'not_eligible' && <Badge variant="destructive" className="text-[10px]">🔴 Not Eligible</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">
                  {eligibility.reasons[0]}
                </p>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setEligibilityModalOpen(true)}
              className="text-xs gap-1.5 shrink-0 self-start sm:self-auto border-border"
            >
              <Info className="h-3.5 w-3.5" /> Review Gap Analysis
            </Button>
          </div>
        </Card>
      )}

      <div className="space-y-4">
        {matchResults.map((match, index) => {
          const resume = resumes.find((r) => r.id === match.resumeId);
          if (!resume) return null;
          const isBest = index === 0;

          return (
            <motion.div key={match.resumeId} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: index * 0.1 }}>
              <Card className={`relative overflow-hidden p-5 transition-shadow hover:shadow-lg ${isBest ? 'ring-2 ring-primary' : ''}`}>
                {isBest && (
                  <div className="absolute right-4 top-4 flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
                    <Trophy className="h-3 w-3" /> Best Match
                  </div>
                )}
                <div className="flex items-start gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-accent">
                    <span className="text-xl font-bold text-primary">{match.score}%</span>
                  </div>
                  <div className="flex-1 space-y-3">
                    <div>
                      <h3 className="font-semibold text-foreground">{resume.content.name}</h3>
                      <p className="text-sm text-muted-foreground">{resume.filename}</p>
                    </div>
                    <Progress value={match.score} className="h-2" />
                    <div className="flex flex-wrap gap-3 text-xs">
                      <span className="flex items-center gap-1 text-muted-foreground">Skills: {match.skillsMatch}%</span>
                      <span className="flex items-center gap-1 text-muted-foreground">Experience: {match.experienceMatch}%</span>
                      <span className="flex items-center gap-1 text-muted-foreground">Keywords: {match.keywordDensity}%</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {match.matchedSkills.slice(0, 6).map((s) => (
                        <Badge key={s} variant="secondary" className="gap-1 text-xs">
                          <CheckCircle className="h-3 w-3 text-success" /> {s}
                        </Badge>
                      ))}
                      {match.missingSkills.slice(0, 3).map((s) => (
                        <Badge key={s} variant="outline" className="gap-1 text-xs text-muted-foreground">
                          <XCircle className="h-3 w-3 text-destructive" /> {s}
                        </Badge>
                      ))}
                    </div>
                    <Button onClick={() => handleOptimize(match.resumeId)} className="gap-2">
                      Select & Optimize <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <JobEligibilityModal
        open={eligibilityModalOpen}
        onOpenChange={setEligibilityModalOpen}
        job={currentJob}
        candidateProfile={candidateProfile}
        onProceed={() => setEligibilityModalOpen(false)}
        onReviewProfile={() => {
          setEligibilityModalOpen(false);
          setView('candidate-profile');
        }}
      />
    </div>
  );
}
