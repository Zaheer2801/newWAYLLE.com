import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronLeft, ChevronRight, Upload, Briefcase, Sparkles, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';

const steps = [
  {
    num: 1,
    title: 'Upload Your Resume',
    desc: 'Drag & drop or click the upload area below to add your existing resume. We support PDF and DOCX formats.',
    icon: Upload,
  },
  {
    num: 2,
    title: 'Add a Job Description',
    desc: 'Click "Optimize for Job" and paste the job URL or description you\'re targeting. Our AI scrapes the details automatically.',
    icon: Briefcase,
  },
  {
    num: 3,
    title: 'Review AI Suggestions',
    desc: 'Our AI will analyze your resume against the job posting and suggest targeted improvements to boost your match score.',
    icon: Sparkles,
  },
  {
    num: 4,
    title: 'Download & Apply',
    desc: 'Accept the suggestions, preview your tailored resume, and export it as PDF or DOCX. You\'re ready to apply!',
    icon: Download,
  },
];

export default function OnboardingGuide() {
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const dismissed = localStorage.getItem('proudcv_onboarding_dismissed');
    if (!dismissed) setVisible(true);
  }, []);

  const dismiss = () => {
    setVisible(false);
    localStorage.setItem('proudcv_onboarding_dismissed', 'true');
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
          className="relative rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-6"
        >
          <button onClick={dismiss} className="absolute top-3 right-3 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>

          {/* Step indicator */}
          <div className="flex items-center gap-1 mb-1">
            <span className="text-xs font-semibold text-emerald-500 uppercase tracking-wider">
              Step {current.num}/{steps.length}
            </span>
          </div>

          {/* Step dots */}
          <div className="flex gap-1.5 mb-4">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i === step ? 'w-6 bg-emerald-500' : i < step ? 'w-3 bg-emerald-500/50' : 'w-3 bg-border'
                }`}
              />
            ))}
          </div>

          {/* Content */}
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
              className="flex items-start gap-4"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20">
                <Icon className="h-6 w-6 text-emerald-500" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-foreground">{current.title}</h3>
                <p className="text-sm text-muted-foreground mt-1 max-w-lg">{current.desc}</p>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Navigation */}
          <div className="flex items-center justify-between mt-5">
            <button onClick={dismiss} className="text-xs text-muted-foreground hover:text-foreground">
              Skip guide
            </button>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setStep((s) => s - 1)}
                disabled={step === 0}
                className="gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Previous
              </Button>
              {step < steps.length - 1 ? (
                <Button
                  size="sm"
                  onClick={() => setStep((s) => s + 1)}
                  className="gap-1 bg-emerald-500 hover:bg-emerald-400"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <Button size="sm" onClick={dismiss} className="gap-1 bg-emerald-500 hover:bg-emerald-400">
                  Get Started!
                </Button>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
