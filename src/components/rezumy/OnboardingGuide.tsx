import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Upload, Sliders, Sparkles, Receipt, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface GuideStepAction {
  label: string;
  target: 'library' | 'configure' | 'feed' | 'receipts';
}

const GUIDE_STORAGE_KEY = 'waylle_onboarding_dismissed';

const steps: Array<{
  num: number;
  title: string;
  desc: string;
  icon: typeof Upload;
  action: GuideStepAction;
}> = [
  {
    num: 1,
    title: 'Upload Your Base Resume',
    desc: 'Add your PDF or DOCX in Resume Library once. Waylle parses your skills and keeps your real experience intact.',
    icon: Upload,
    action: { label: 'Open Resume Library', target: 'library' },
  },
  {
    num: 2,
    title: 'Pick Mode & Credits (45 Free to Start)',
    desc: 'Start with 45 free credits (~3 full apps), then $5 = 1,000 credits. Turn on only what you want: Surgical (2 cr), AI Tailor (+6), Cover Letter (+4), Gmail Direct Send (+4).',
    icon: Sliders,
    action: { label: 'Open Mode & Credits', target: 'configure' },
  },
  {
    num: 3,
    title: 'Approve Matches & Autofill in 1 Click',
    desc: 'Review your live Match Feed or paste any job URL, audit human voice cleanliness, and autofill ATS forms or send via Gmail (no drafts).',
    icon: Sparkles,
    action: { label: 'View Match Feed', target: 'feed' },
  },
  {
    num: 4,
    title: 'Track Pipeline & Daily CSV Reports',
    desc: 'Every application logs automatically to Receipts & Pipeline. Download or email your End-of-Day .csv report to Gmail anytime.',
    icon: Receipt,
    action: { label: 'Open Receipts & CSV', target: 'receipts' },
  },
];

interface OnboardingGuideProps {
  forceOpen?: boolean;
  onClose?: () => void;
  onNavigate?: (target: GuideStepAction['target']) => void;
}

export default function OnboardingGuide({ forceOpen, onClose, onNavigate }: OnboardingGuideProps) {
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (forceOpen) {
      setVisible(true);
      setStep(0);
      return;
    }
    const dismissed = localStorage.getItem(GUIDE_STORAGE_KEY);
    if (!dismissed) setVisible(true);
  }, [forceOpen]);

  const dismiss = () => {
    setVisible(false);
    localStorage.setItem(GUIDE_STORAGE_KEY, 'true');
    onClose?.();
  };

  if (!visible) return null;

  const current = steps[step];
  const Icon = current.icon;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="relative rounded-2xl border border-[#7569DE]/30 bg-card p-5 shadow-sm"
        >
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close walkthrough"
            className="absolute top-3.5 right-3.5 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pr-6 mb-3">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#7569DE] uppercase tracking-wider">
                <HelpCircle className="h-3.5 w-3.5" /> Quick Start · Step {current.num}/{steps.length}
              </span>
              <div className="flex gap-1.5 ml-2">
                {steps.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Jump to step ${i + 1}`}
                    onClick={() => setStep(i)}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      i === step ? 'w-6 bg-[#7569DE]' : i < step ? 'w-3 bg-[#9ECB45]' : 'w-3 bg-border'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.18 }}
              className="flex flex-col sm:flex-row sm:items-center gap-4"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7569DE] text-white">
                <Icon className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 className="font-display text-base font-bold text-foreground">{current.title}</h3>
                <p className="text-xs sm:text-sm text-muted-foreground mt-0.5 max-w-2xl">{current.desc}</p>
              </div>
              {onNavigate && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onNavigate(current.action.target)}
                  className="shrink-0 text-xs border-[#7569DE]/40 text-[#7569DE] hover:bg-[#7569DE]/10"
                >
                  {current.action.label}
                </Button>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="flex items-center justify-between mt-4 pt-3 border-t border-border/60">
            <button type="button" onClick={dismiss} className="text-xs text-muted-foreground hover:text-foreground">
              Hide guide
            </button>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStep((s) => s - 1)}
                disabled={step === 0}
                className="h-8 gap-1 text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Back
              </Button>
              {step < steps.length - 1 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setStep((s) => s + 1)}
                  className="h-8 gap-1 text-xs bg-[#7569DE] hover:bg-[#6558d3] text-white"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={dismiss}
                  className="h-8 gap-1 text-xs bg-[#9ECB45] hover:bg-[#8dbb38] text-slate-950 font-semibold"
                >
                  Got It!
                </Button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
