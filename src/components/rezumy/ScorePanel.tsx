import { motion } from 'framer-motion';
import { CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useApp } from '@/context/AppContext';

function ScoreGauge({ score }: { score: number }) {
  const r = 70;
  const circumference = 2 * Math.PI * r;
  const filled = (score / 100) * circumference;
  const color = score >= 75 ? 'hsl(var(--success))' : score >= 50 ? 'hsl(var(--warning))' : 'hsl(var(--destructive))';

  return (
    <div className="relative mx-auto h-48 w-48">
      <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
        <circle cx="80" cy="80" r={r} className="score-gauge-track" strokeWidth="10" />
        <motion.circle
          cx="80" cy="80" r={r}
          className="score-gauge-fill"
          strokeWidth="10"
          stroke={color}
          initial={{ strokeDasharray: `0 ${circumference}` }}
          animate={{ strokeDasharray: `${filled} ${circumference - filled}` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.span
          key={score}
          initial={{ scale: 1.1, opacity: 0.5 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-4xl font-bold text-foreground"
        >
          {score}%
        </motion.span>
        <span className="text-sm text-muted-foreground">Match Score</span>
      </div>
    </div>
  );
}

function AtsIndicator({ label, status }: { label: string; status: 'pass' | 'warn' | 'fail' }) {
  const Icon = status === 'pass' ? CheckCircle : status === 'warn' ? AlertCircle : XCircle;
  const color = status === 'pass' ? 'text-success' : status === 'warn' ? 'text-warning' : 'text-destructive';
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <Icon className={`h-4 w-4 ${color}`} />
    </div>
  );
}

export default function ScorePanel() {
  const { currentScore, matchResults, selectedResumeId, currentJob, suggestions } = useApp();
  const match = matchResults.find((m) => m.resumeId === selectedResumeId);
  const accepted = suggestions.filter((s) => s.status === 'accepted').length;
  const total = suggestions.length;

  return (
    <div className="space-y-6 rounded-xl border bg-card p-6">
      <ScoreGauge score={currentScore} />

      {match && (
        <div className="space-y-3">
          <h4 className="font-semibold text-foreground">Score Breakdown</h4>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Skills Match</span><span className="font-medium">{match.skillsMatch}%</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Experience</span><span className="font-medium">{match.experienceMatch}%</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Keywords</span><span className="font-medium">{match.keywordDensity}%</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Optimizations</span><span className="font-medium">{accepted}/{total} applied</span></div>
          </div>
        </div>
      )}

      {match && (
        <div className="space-y-2">
          <h4 className="font-semibold text-foreground">Matched Skills</h4>
          <div className="flex flex-wrap gap-1.5">
            {match.matchedSkills.map((s) => (
              <Badge key={s} className="bg-success/10 text-success text-xs">{s}</Badge>
            ))}
          </div>
          {match.missingSkills.length > 0 && (
            <>
              <h4 className="mt-2 font-semibold text-foreground">Missing Skills</h4>
              <div className="flex flex-wrap gap-1.5">
                {match.missingSkills.map((s) => (
                  <Badge key={s} variant="outline" className="text-destructive text-xs">{s}</Badge>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="space-y-2">
        <h4 className="font-semibold text-foreground">ATS Readiness</h4>
        <AtsIndicator label="Format Compliance" status="pass" />
        <AtsIndicator label="Keyword Density" status={currentScore >= 60 ? 'pass' : 'warn'} />
        <AtsIndicator label="Section Headers" status="pass" />
        <AtsIndicator label="Resume Length" status={accepted > total / 2 ? 'pass' : 'warn'} />
      </div>
    </div>
  );
}
