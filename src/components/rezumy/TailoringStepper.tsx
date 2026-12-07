import { Check, Briefcase, Target, Sliders, FileCheck } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { AppView } from '@/types/resume';
import { cn } from '@/lib/utils';

type TailoringStepId = 'job-intake' | 'matching' | 'editor' | 'preview';

const STEPS: Array<{ id: TailoringStepId; label: string; icon: typeof Briefcase }> = [
  { id: 'job-intake', label: 'Job Details', icon: Briefcase },
  { id: 'matching', label: 'Match Score', icon: Target },
  { id: 'editor', label: 'Edit & Tailor', icon: Sliders },
  { id: 'preview', label: 'Preview & Export', icon: FileCheck },
];

export default function TailoringStepper({ current }: { current: TailoringStepId }) {
  const { setView, currentJob, matchResults, selectedResumeId } = useApp();
  const currentIdx = STEPS.findIndex((s) => s.id === current);

  const canJumpTo = (stepId: TailoringStepId, idx: number): boolean => {
    if (idx <= currentIdx) return true;
    if (stepId === 'matching') return !!currentJob && matchResults.length > 0;
    if (stepId === 'editor' || stepId === 'preview') return !!selectedResumeId;
    return false;
  };

  return (
    <nav aria-label="Resume tailoring progress" className="mb-6">
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isCurrent = idx === currentIdx;
          const isDone = idx < currentIdx;
          const clickable = canJumpTo(step.id, idx) && !isCurrent;

          return (
            <li key={step.id}>
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && setView(step.id as AppView)}
                className={cn(
                  'w-full flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all',
                  isCurrent
                    ? 'border-[#7569DE] bg-[#7569DE]/10 text-foreground shadow-sm'
                    : isDone
                    ? 'border-border bg-card hover:border-[#9ECB45] text-foreground cursor-pointer'
                    : clickable
                    ? 'border-border bg-card hover:border-[#7569DE]/50 text-muted-foreground cursor-pointer'
                    : 'border-border/60 bg-muted/40 text-muted-foreground/60 cursor-default'
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold',
                    isCurrent
                      ? 'bg-[#7569DE] text-white'
                      : isDone
                      ? 'bg-[#9ECB45] text-slate-950'
                      : 'bg-muted text-muted-foreground'
                  )}
                >
                  {isDone ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Step {idx + 1}</p>
                  <p className="text-xs font-semibold truncate">{step.label}</p>
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
