import { motion } from 'framer-motion';
import { ArrowRight, Upload, Search, Sparkles, FileCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';
import { lovable } from '@/integrations/lovable/index';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';
import proudcvLogo from '@/assets/proudcv-logo.png';
import SplashCursor from '@/components/reactbits/SplashCursor';
import RotatingText from '@/components/reactbits/RotatingText';
import CardSwap, { Card } from '@/components/reactbits/CardSwap';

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

        <div className="relative z-10 mx-auto max-w-4xl px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.img
              src={proudcvLogo}
              alt="ProudCV"
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.6 }}
              className="mx-auto mb-10 h-20 w-20 rounded-2xl"
            />

            <h1 className="text-5xl font-extrabold tracking-tight sm:text-6xl md:text-7xl flex items-center justify-center gap-2 flex-wrap">
              <span className="text-white">Proud</span>
              <RotatingText
                texts={['CV', 'Resume', 'Career', 'Future']}
                mainClassName="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent overflow-hidden py-1"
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

      {/* How It Works Section with CardSwap */}
      <section className="relative py-24 bg-[hsl(220,25%,6%)]">
        <div className="mx-auto max-w-6xl px-6">
          <motion.h2
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center text-3xl font-bold text-white sm:text-4xl mb-4"
          >
            How It Works
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-center text-white/40 mb-16 max-w-md mx-auto"
          >
            Four simple steps to land your dream job
          </motion.p>

          <div className="flex flex-col lg:flex-row items-center gap-16">
            {/* Steps grid */}
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-6">
              {steps.map((step, i) => (
                <motion.div
                  key={step.title}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: i * 0.1 }}
                  className="rounded-xl border border-white/10 bg-white/5 backdrop-blur-sm p-6 hover:border-emerald-500/30 transition-colors"
                >
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg bg-emerald-500/10">
                    <step.icon className="h-6 w-6 text-emerald-400" />
                  </div>
                  <h3 className="text-lg font-semibold text-white mb-2">{step.title}</h3>
                  <p className="text-sm text-white/50">{step.desc}</p>
                </motion.div>
              ))}
            </div>

            {/* CardSwap */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="flex-1 flex items-center justify-center min-h-[400px]"
            >
              <CardSwap
                width={280}
                height={360}
                cardDistance={40}
                verticalDistance={50}
                delay={4000}
                pauseOnHover
                easing="elastic"
              >
                <Card className="flex flex-col items-center justify-center p-8 text-center">
                  <Upload className="h-10 w-10 text-emerald-400 mb-4" />
                  <h4 className="text-white font-semibold text-lg mb-2">Upload</h4>
                  <p className="text-white/50 text-sm">Drop your resume file</p>
                </Card>
                <Card className="flex flex-col items-center justify-center p-8 text-center">
                  <Search className="h-10 w-10 text-teal-400 mb-4" />
                  <h4 className="text-white font-semibold text-lg mb-2">Match</h4>
                  <p className="text-white/50 text-sm">Paste the job description</p>
                </Card>
                <Card className="flex flex-col items-center justify-center p-8 text-center">
                  <Sparkles className="h-10 w-10 text-cyan-400 mb-4" />
                  <h4 className="text-white font-semibold text-lg mb-2">Optimize</h4>
                  <p className="text-white/50 text-sm">AI tailors your resume</p>
                </Card>
                <Card className="flex flex-col items-center justify-center p-8 text-center">
                  <FileCheck className="h-10 w-10 text-emerald-300 mb-4" />
                  <h4 className="text-white font-semibold text-lg mb-2">Apply</h4>
                  <p className="text-white/50 text-sm">Download & submit</p>
                </Card>
              </CardSwap>
            </motion.div>
          </div>
        </div>
      </section>
    </div>
  );
}
