import { motion } from 'framer-motion';
import { Upload, Sparkles, FileText, Download, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';
import { lovable } from '@/integrations/lovable/index';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';

const steps = [
  {
    icon: Upload,
    num: '01',
    title: 'Upload Your Resume',
    description: 'Drop your PDF or DOCX. AI extracts and structures every detail automatically.',
  },
  {
    icon: FileText,
    num: '02',
    title: 'Add the Job Description',
    description: 'Paste the posting or URL. We parse requirements, skills, and responsibilities.',
  },
  {
    icon: Sparkles,
    num: '03',
    title: 'AI Optimization',
    description: 'Get line-by-line suggestions tailored to the role. Accept, reject, or edit each one.',
  },
  {
    icon: Download,
    num: '04',
    title: 'Download & Apply',
    description: 'Export your polished resume and custom cover letter as PDF or DOCX.',
  },
];

const features = [
  'AI resume scoring',
  'Line-by-line suggestions',
  'Cover letter generation',
  'PDF & DOCX export',
  'Keyword matching',
  'Application history',
];

export default function LandingPage() {
  const { setView, session } = useApp();
  const { toast } = useToast();
  const [signingIn, setSigningIn] = useState(false);

  const handleGetStarted = async () => {
    if (session) {
      setView('dashboard');
      return;
    }
    setSigningIn(true);
    try {
      const { error } = await lovable.auth.signInWithOAuth('google', {
        redirect_uri: window.location.origin,
      });
      if (error) {
        toast({ title: 'Sign in failed', description: error.message, variant: 'destructive' });
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Sign in failed', variant: 'destructive' });
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="overflow-hidden">
      {/* Dark Hero Section */}
      <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden bg-[hsl(220,25%,6%)]">
        {/* Animated gradient orbs */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="landing-orb landing-orb-1" />
          <div className="landing-orb landing-orb-2" />
          <div className="landing-orb landing-orb-3" />
          <div className="landing-orb landing-orb-4" />
        </div>

        {/* Grid overlay */}
        <div className="absolute inset-0 opacity-[0.03]" style={{
          backgroundImage: 'linear-gradient(hsl(0 0% 100%) 1px, transparent 1px), linear-gradient(90deg, hsl(0 0% 100%) 1px, transparent 1px)',
          backgroundSize: '60px 60px',
        }} />

        <div className="relative z-10 mx-auto max-w-5xl px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.6 }}
              className="mx-auto mb-8 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/5 backdrop-blur-sm"
            >
              <FileText className="h-8 w-8 text-emerald-400" />
            </motion.div>

            <h1 className="text-5xl font-extrabold tracking-tight text-white sm:text-6xl md:text-7xl lg:text-8xl">
              <span className="block">Tailor your resume</span>
              <span className="block mt-2 bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">
                for every job
              </span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.8 }}
              className="mx-auto mt-8 max-w-2xl text-lg text-white/60 md:text-xl leading-relaxed"
            >
              AI-powered resume optimization that analyzes job descriptions and transforms your CV with targeted suggestions — in minutes, not hours.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7, duration: 0.6 }}
              className="mt-12 flex flex-col items-center gap-4 sm:flex-row sm:justify-center"
            >
              <Button
                size="lg"
                onClick={handleGetStarted}
                disabled={signingIn}
                className="gap-2 px-10 text-base bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white border-0 shadow-xl shadow-emerald-500/20 h-14 rounded-xl"
              >
                {signingIn ? 'Signing in...' : session ? 'Go to Dashboard' : 'Get Started — Free'}
                <ArrowRight className="h-5 w-5" />
              </Button>
              <Button
                size="lg"
                variant="ghost"
                onClick={() => document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' })}
                className="px-8 text-base text-white/60 hover:text-white hover:bg-white/5 h-14 rounded-xl"
              >
                How It Works
              </Button>
            </motion.div>

            {/* Feature pills */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1, duration: 0.8 }}
              className="mt-16 flex flex-wrap items-center justify-center gap-3"
            >
              {features.map((feature, i) => (
                <motion.span
                  key={feature}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 1 + i * 0.08, duration: 0.4 }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/70 backdrop-blur-sm"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  {feature}
                </motion.span>
              ))}
            </motion.div>
          </motion.div>
        </div>

        {/* Bottom fade */}
        <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-background to-transparent" />
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-6 py-24 md:py-32">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center"
        >
          <p className="text-sm font-semibold uppercase tracking-widest text-primary">How It Works</p>
          <h2 className="mt-3 text-3xl font-bold text-foreground sm:text-4xl md:text-5xl">Four simple steps</h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground text-lg">
            No guesswork, no generic templates. Just a resume that fits.
          </p>
        </motion.div>

        <div className="mt-20 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => (
            <motion.div
              key={step.title}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.12, duration: 0.6 }}
              className="group relative"
            >
              <div className="relative rounded-2xl border bg-card p-8 transition-all hover:shadow-xl hover:shadow-primary/5 hover:-translate-y-1">
                <span className="text-5xl font-black text-primary/10 absolute top-4 right-4">{step.num}</span>
                <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-xl bg-accent transition-colors group-hover:bg-primary/10">
                  <step.icon className="h-7 w-7 text-primary" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">{step.title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="border-t">
        <div className="mx-auto max-w-3xl px-6 py-24 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-3xl font-bold text-foreground md:text-4xl">Ready to stand out?</h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Upload your resume and let AI do the heavy lifting.
            </p>
            <Button
              size="lg"
              onClick={handleGetStarted}
              disabled={signingIn}
              className="mt-10 gap-2 px-10 text-base shadow-lg shadow-primary/20 h-14 rounded-xl"
            >
              {session ? 'Go to Dashboard' : 'Start Now — Free'}
              <ArrowRight className="h-5 w-5" />
            </Button>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
