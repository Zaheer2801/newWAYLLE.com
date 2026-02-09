import { motion } from 'framer-motion';
import { ArrowRight, Upload, Search, Sparkles, FileCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';
import { lovable } from '@/integrations/lovable/index';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';
import SplashCursor from '@/components/reactbits/SplashCursor';
import RotatingText from '@/components/reactbits/RotatingText';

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

  const steps = [
    { icon: Upload, title: 'Upload Resume', desc: 'Drop your existing resume and we parse it instantly.' },
    { icon: Search, title: 'Paste Job Link', desc: 'Paste the job URL or description you want to target.' },
    { icon: Sparkles, title: 'AI Optimization', desc: 'Our AI tailors your resume to match the job perfectly.' },
    { icon: FileCheck, title: 'Download & Apply', desc: 'Export your optimized resume and apply with confidence.' },
  ];

  return (
    <div className="overflow-hidden">
      <SplashCursor />

      {/* Hero Section */}
      <section className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[hsl(220,25%,6%)]">
        <div className="absolute inset-0 overflow-hidden">
          <div className="landing-orb landing-orb-1" />
          <div className="landing-orb landing-orb-2" />
          <div className="landing-orb landing-orb-3" />
          <div className="landing-orb landing-orb-4" />
        </div>

        <div className="absolute inset-0 opacity-[0.03]" style={{
          backgroundImage: 'linear-gradient(hsl(0 0% 100%) 1px, transparent 1px), linear-gradient(90deg, hsl(0 0% 100%) 1px, transparent 1px)',
          backgroundSize: '60px 60px',
        }} />

        <div className="relative z-10 mx-auto max-w-4xl px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          >
            <h1 className="text-5xl font-extrabold tracking-tight sm:text-6xl md:text-7xl flex items-center justify-center gap-2 flex-wrap">
              <span className="text-white">Proud</span>
              <RotatingText
                texts={['CV', 'Resume', 'Career', 'Future']}
                mainClassName="px-2 py-1 bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent"
                staggerFrom="last"
                staggerDuration={0.025}
                rotationInterval={2500}
                transition={{ type: 'spring', damping: 30, stiffness: 200 }}
              />
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.8 }}
              className="mx-auto mt-6 max-w-lg text-lg text-white/50 leading-relaxed"
            >
              AI-powered resume tailoring for every job application.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7, duration: 0.6 }}
              className="mt-12"
            >
              <Button
                size="lg"
                onClick={handleGetStarted}
                disabled={signingIn}
                className="gap-2 px-12 text-base bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white border-0 shadow-xl shadow-emerald-500/20 h-14 rounded-xl"
              >
                {signingIn ? 'Signing in...' : session ? 'Go to Dashboard' : 'Get Started'}
                <ArrowRight className="h-5 w-5" />
              </Button>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* How It Works — Staircase Steps */}
      <section className="relative py-24 bg-[hsl(220,25%,6%)]">
        <div className="mx-auto max-w-3xl px-6">
          <motion.h2
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center text-3xl font-bold text-white sm:text-4xl mb-16"
          >
            How It Works
          </motion.h2>

          <div className="relative">
            {/* Vertical line */}
            <div className="absolute left-6 top-0 bottom-0 w-px bg-gradient-to-b from-emerald-500/60 via-teal-400/40 to-transparent" />

            <div className="space-y-12">
              {steps.map((step, i) => (
                <motion.div
                  key={step.title}
                  initial={{ opacity: 0, x: -30 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: i * 0.15 }}
                  className="relative flex items-start gap-6"
                  style={{ paddingLeft: `${i * 24}px` }}
                >
                  {/* Step number circle */}
                  <div className="relative z-10 flex-shrink-0 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 font-bold text-lg">
                    {i + 1}
                  </div>

                  {/* Content */}
                  <div className="pt-1">
                    <div className="flex items-center gap-3 mb-1">
                      <step.icon className="h-5 w-5 text-emerald-400" />
                      <h3 className="text-lg font-semibold text-white">{step.title}</h3>
                    </div>
                    <p className="text-sm text-white/50">{step.desc}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}