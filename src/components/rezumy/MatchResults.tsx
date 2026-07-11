import { motion } from 'framer-motion';
import { Trophy, ChevronRight, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/hooks/use-toast';

export default function MatchResults() {
  const { resumes, matchResults, selectedResumeId, selectResume, generateOptimizations, setView, isAiLoading } = useApp();
  const { toast } = useToast();

  const handleOptimize = async (id: string) => {
    selectResume(id);
    setView('editor');
    // Small delay to ensure selectedResumeId is set
    setTimeout(async () => {
      const result = await generateOptimizations();
      if (!result.ok) {
        toast({
          title: 'Could not generate suggestions',
          description: result.error || 'The AI service had trouble with this request. Try again.',
          variant: 'destructive',
        });
        setView('matching');
      }
    }, 50);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Resume Match Results</h2>
        <p className="text-muted-foreground">Your resumes ranked by compatibility with the job description.</p>
      </div>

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
    </div>
  );
}
