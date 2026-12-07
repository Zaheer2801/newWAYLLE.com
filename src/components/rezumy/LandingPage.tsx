import { useState } from 'react';
import { motion, AnimatePresence, useScroll, useSpring } from 'framer-motion';
import {
  ArrowRight, Upload, Search, Sparkles, FileCheck, Check, X, Mail,
  Building2, Kanban, FileText, ShieldCheck, Sliders, Puzzle, CheckCircle2, AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import PricingDialog from '@/components/rezumy/PricingDialog';
import ContactSalesDialog from '@/components/rezumy/ContactSalesDialog';

const EASE = [0.22, 1, 0.36, 1] as const;

export default function LandingPage() {
  const { setView, session } = useApp();
  const { toast } = useToast();
  const [signingIn, setSigningIn] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  const handleGetStarted = async () => {
    if (session) {
      setView('dashboard');
      return;
    }
    setSigningIn(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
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

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const steps = [
    { icon: Upload, num: '01', color: '#7569DE', title: 'Upload Resume', desc: 'Drop your existing PDF or DOCX and parse every section cleanly.' },
    { icon: Search, num: '02', color: '#FE6845', title: 'Paste Job Link', desc: 'Paste any job URL or description to pull skills and requirements.' },
    { icon: Sparkles, num: '03', color: '#FFA046', title: 'Tailor With Control', desc: 'Pick Honest, Balanced, or Aggressive mode and audit every line.' },
    { icon: FileCheck, num: '04', color: '#9ECB45', title: 'Export & Apply', desc: 'Download clean PDF/DOCX, autofill ATS forms, and track progress.' },
  ];

  const coreFeatures = [
    {
      badge: 'Resume Studio',
      color: '#7569DE',
      icon: Sliders,
      title: 'Line-by-Line Tailoring',
      desc: 'Compare base resumes against any posting, choose your rewrite intensity, and inspect a strict factual audit before accepting edits.',
      highlights: ['4 modes: Human Surgical, Strict Honest, Balanced, Aggressive', '0-AI Proofreader + Human Voice & AI-Trace Audit', '4 clean templates + PDF/DOCX export'],
    },
    {
      badge: 'Watchlist',
      color: '#FFA046',
      icon: Building2,
      title: 'Curated Company Radar',
      desc: 'Start immediately with curated company packs or upload a CSV/Excel list. Filter openings by role, experience, and work authorization.',
      highlights: ['Starter packs for AI, Fintech & DevTools', 'Track up to 100 company career pages', '1-click tailor from discovered postings'],
    },
    {
      badge: 'Pipeline & Apply',
      color: '#9ECB45',
      icon: Kanban,
      title: 'Assisted Apply & Kanban',
      desc: 'Autofill Greenhouse, Lever, Ashby, and Workday forms via the Waylle Chrome Extension while keeping every application on a board.',
      highlights: ['5-stage Kanban Board & List views', 'Outreach emails, LinkedIn DMs & interview prep', 'Downloadable Chrome Extension (.zip)'],
    },
  ];

  return (
    <div className="relative bg-background studio-guides">
      {/* Top Reading / Scroll Progress Hairline */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-16 left-0 right-0 h-[2.5px] bg-[#7569DE] origin-left z-40 pointer-events-none"
      />

      {/* Hero Section */}
      <section className="relative py-16 sm:py-24 border-b border-border/80">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-12 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: EASE }}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#FE6845]/30 bg-[#FE6845]/10 px-3.5 py-1.5 mb-6">
              <span className="h-2 w-2 rounded-full bg-[#FE6845]" />
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#FE6845]">
                01 · Precision Career Studio
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl md:text-[3.5rem] font-bold tracking-tight text-foreground leading-[1.05]">
              Tailor your resume.{' '}
              <span className="text-[#7569DE]">Own every</span>{' '}
              <span className="text-[#FE6845]">apply.</span>
            </h1>

            <p className="mt-5 max-w-lg text-base sm:text-lg text-muted-foreground leading-relaxed">
              Match your resume to real job descriptions, audit every line so nothing is fabricated, watch target career pages, and autofill ATS forms—without paying for spammy monthly bots.
            </p>

            <div className="mt-7 flex flex-wrap gap-2">
              {[
                { label: 'Honest Mode + Audit', cls: 'bg-[#9ECB45]/20 text-[#486810] dark:text-[#9ECB45] border-[#9ECB45]/40' },
                { label: 'Company Starter Packs', cls: 'bg-[#FFA046]/20 text-[#9c4c06] dark:text-[#FFA046] border-[#FFA046]/40' },
                { label: 'Assisted Apply Extension', cls: 'bg-[#7569DE]/15 text-[#5b4fc7] dark:text-[#a299f0] border-[#7569DE]/35' },
              ].map((pill) => (
                <span
                  key={pill.label}
                  className={`inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold ${pill.cls}`}
                >
                  {pill.label}
                </span>
              ))}
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                <Button
                  size="lg"
                  onClick={handleGetStarted}
                  disabled={signingIn}
                  className="gap-2 px-8 h-12 rounded-full bg-[#7569DE] hover:bg-[#6558d3] text-white font-semibold text-sm sm:text-base shadow-md shadow-[#7569DE]/20"
                >
                  {signingIn ? 'Signing in...' : session ? 'Go to Dashboard' : 'Get Started Free'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </motion.div>
              <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => scrollToSection('how-it-works')}
                  className="h-12 px-6 rounded-full bg-card border-border hover:bg-muted text-foreground font-semibold text-sm sm:text-base"
                >
                  See How It Works
                </Button>
              </motion.div>
            </div>
          </motion.div>

          {/* Interactive Live Workspace Showcase */}
          <HeroInteractivePreview />
        </div>
      </section>

      {/* Core Features Section */}
      <section id="features" className="relative py-20 sm:py-28 scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="text-center max-w-2xl mx-auto mb-14"
          >
            <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7569DE] mb-3">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7569DE]" />
              02 · Core Capabilities
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-foreground">
              Everything you need in one calm studio
            </h2>
            <p className="mt-3 text-sm sm:text-base text-muted-foreground">
              Built for job seekers who care about accuracy, speed, and keeping full control over every application.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {coreFeatures.map((feat, idx) => (
              <motion.div
                key={feat.title}
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, delay: idx * 0.1, ease: EASE }}
                whileHover={{ y: -5 }}
                className="group relative overflow-hidden rounded-3xl border border-border bg-card p-7 flex flex-col justify-between shadow-sm hover:shadow-lg transition-all duration-300"
              >
                <div className="absolute top-0 left-0 right-0 h-1.5" style={{ backgroundColor: feat.color }} />
                <div>
                  <div className="flex items-center justify-between mb-6 pt-1">
                    <div
                      className="flex h-12 w-12 items-center justify-center rounded-tl-2xl rounded-br-2xl rounded-tr-md rounded-bl-md text-white shadow-sm"
                      style={{ backgroundColor: feat.color }}
                    >
                      <feat.icon className="h-5 w-5" />
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground bg-muted px-3 py-1 rounded-full">
                      {feat.badge}
                    </span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-foreground mb-2">{feat.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed mb-6">{feat.desc}</p>
                </div>

                <ul className="space-y-2.5 border-t border-border pt-4">
                  {feat.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2.5 text-xs text-foreground/85">
                      <span
                        className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: feat.color }}
                      >
                        <Check className="h-2.5 w-2.5" />
                      </span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Precision vs Auto-Apply Bots Comparison */}
      <section className="relative py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: EASE }}
            className="rounded-3xl border border-border bg-card p-7 sm:p-10 shadow-sm"
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8 pb-6 border-b border-border">
              <div>
                <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FE6845] mb-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FE6845]" />
                  03 · Why Waylle Wins
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
                  Precision beats blind auto-apply bots
                </h2>
              </div>
              <div className="inline-flex items-center gap-3 rounded-2xl bg-[#9ECB45] text-slate-950 px-5 py-3.5 shrink-0 shadow-sm">
                <div className="text-xs">
                  <p className="font-display font-bold text-sm">One-time packs from $4.99</p>
                  <p className="font-medium opacity-85">vs. $19–$99/mo recurring subscriptions</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Bots column */}
              <div className="rounded-2xl border border-border bg-background p-6 space-y-3.5">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Typical Auto-Apply Bots
                </p>
                {[
                  '$19–$99/month subscription whether you get interviews or not',
                  'Mass-blasts generic or hallucinated bullets without your review',
                  'Requires handing over ATS passwords to third-party servers',
                  'Stops after clicking submit—no interview prep or outreach kit',
                ].map((line) => (
                  <div key={line} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                    <span className="mt-0.5 h-5 w-5 rounded-full bg-[#FE6845]/15 text-[#FE6845] flex items-center justify-center shrink-0">
                      <X className="h-3 w-3" />
                    </span>
                    <span>{line}</span>
                  </div>
                ))}
              </div>

              {/* Waylle column */}
              <div className="rounded-2xl border border-[#7569DE]/35 bg-[#7569DE]/[0.04] p-6 space-y-3.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#7569DE]">
                  Waylle Studio
                </p>
                {[
                  'One-time credit packs starting at $4.99 — credits never expire',
                  'Human Surgical, Honest, Balanced & Aggressive modes + AI-Trace Audit',
                  'Private Chrome Extension autofills forms locally while you stay in control',
                  'Ships with Recruiter Cold Email, LinkedIn DM & 5 Interview Questions',
                ].map((line) => (
                  <div key={line} className="flex items-start gap-2.5 text-sm text-foreground">
                    <span className="mt-0.5 h-5 w-5 rounded-full bg-[#9ECB45]/20 text-[#5d801c] dark:text-[#9ECB45] flex items-center justify-center shrink-0">
                      <Check className="h-3 w-3" />
                    </span>
                    <span>{line}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="relative py-20 sm:py-28 scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="text-center max-w-xl mx-auto mb-14"
          >
            <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7569DE] mb-3">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7569DE]" />
              04 · Workflow
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-foreground">
              Four clean steps from upload to offer
            </h2>
          </motion.div>

          <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {steps.map((step, i) => (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 26 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, delay: i * 0.09, ease: EASE }}
                whileHover={{ y: -5 }}
                className="relative rounded-3xl border border-border bg-card p-6 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <div
                      className="flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-sm"
                      style={{ backgroundColor: step.color }}
                    >
                      <step.icon className="h-5 w-5" />
                    </div>
                    <span className="font-mono text-lg font-bold text-muted-foreground/45">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-foreground mb-2">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
                </div>
                <div className="mt-5 h-1.5 w-12 rounded-full" style={{ backgroundColor: step.color }} />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="relative py-20 sm:py-28 scroll-mt-16 border-t border-border/80">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.5, ease: EASE }}
            className="text-center max-w-xl mx-auto mb-14"
          >
            <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7569DE] mb-3">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7569DE]" />
              05 · Pricing
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-foreground">
              Pay once per credit pack. Keep them forever.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-muted-foreground">
              Start free with 3 tailored resumes, then top up whenever you need more.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5 lg:items-stretch">
            <PricingCard
              delay={0}
              name="Beginner"
              price="$0"
              priceSub="forever"
              accent="#9ECB45"
              features={[
                { text: '3 AI-tailored resumes', included: true },
                { text: 'Up to 5 tracked companies', included: true },
                { text: 'Basic history', included: true },
                { text: 'Excel export', included: false },
                { text: 'Priority support', included: false },
              ]}
              cta="Get Started"
              onCta={handleGetStarted}
              ctaLoading={signingIn}
            />

            <PricingCard
              delay={0.06}
              name="Premium"
              price="$4.99"
              priceSub="25 resumes"
              accent="#FFA046"
              features={[
                { text: '25 AI-tailored resumes', included: true },
                { text: 'Up to 100 tracked companies', included: true },
                { text: 'Full history access', included: true },
                { text: 'Excel export', included: true },
                { text: 'Priority support', included: false },
              ]}
              cta="Buy Premium"
              onCta={async () => {
                if (!session) { await handleGetStarted(); return; }
                setPricingOpen(true);
              }}
              ctaLoading={signingIn}
            />

            <PricingCard
              delay={0.12}
              name="Pro"
              price="$8.99"
              priceSub="50 resumes"
              accent="#3B82F6"
              features={[
                { text: '50 AI-tailored resumes', included: true },
                { text: 'Up to 100 tracked companies', included: true },
                { text: 'Full history access', included: true },
                { text: 'Excel export', included: true },
                { text: 'Priority support', included: true },
              ]}
              cta="Buy Pro"
              onCta={async () => {
                if (!session) { await handleGetStarted(); return; }
                setPricingOpen(true);
              }}
              ctaLoading={signingIn}
            />

            <PricingCard
              delay={0.18}
              name="Elite"
              price="$13.99"
              priceSub="100 resumes"
              accent="#7569DE"
              popular
              features={[
                { text: '100 AI-tailored resumes', included: true },
                { text: 'Up to 100 tracked companies', included: true },
                { text: 'Full history access', included: true },
                { text: 'Excel export', included: true },
                { text: 'Priority support', included: true },
              ]}
              cta="Buy Elite"
              onCta={async () => {
                if (!session) { await handleGetStarted(); return; }
                setPricingOpen(true);
              }}
              ctaLoading={signingIn}
            />

            <PricingCard
              delay={0.24}
              name="Enterprise"
              price="Custom"
              priceSub="contact us"
              accent="#FE6845"
              features={[
                { text: 'Unlimited resumes', included: true },
                { text: 'Dedicated account manager', included: true },
                { text: 'Custom integrations', included: true },
                { text: 'SLA & onboarding', included: true },
              ]}
              cta="Contact Sales"
              onCta={() => setContactOpen(true)}
              isEnterprise
            />
          </div>
        </div>
      </section>

      <PricingDialog open={pricingOpen} onOpenChange={setPricingOpen} onSuccess={() => setPricingOpen(false)} />
      <ContactSalesDialog open={contactOpen} onOpenChange={setContactOpen} />
    </div>
  );
}

/* ─── Interactive Hero Workspace Preview (60-30-10 Restraint + Live Motion) ─── */
function HeroInteractivePreview() {
  const [activeTab, setActiveTab] = useState<'tailor' | 'watchlist' | 'pipeline'>('tailor');
  const [honestMode, setHonestMode] = useState<'honest' | 'aggressive'>('honest');

  const score = honestMode === 'honest' ? 92 : 97;
  const r = 36;
  const circumference = 2 * Math.PI * r;
  const filled = (score / 100) * circumference;

  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, delay: 0.12, ease: EASE }}
      className="relative mx-auto w-full max-w-lg"
    >
      <div className="rounded-3xl border border-border bg-card shadow-lg overflow-hidden">
        {/* Window Top Bar + Interactive Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-border bg-muted/40">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#FE6845]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#FFA046]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#9ECB45]" />
          </div>

          <div className="flex items-center gap-1 rounded-full bg-background border border-border p-1">
            {([
              { id: 'tailor', label: 'Tailor & Audit', color: '#7569DE' },
              { id: 'watchlist', label: 'Watchlist', color: '#FFA046' },
              { id: 'pipeline', label: 'Pipeline', color: '#9ECB45' },
            ] as const).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                    active ? (tab.id === 'tailor' ? 'text-white' : 'text-slate-950') : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="heroPreviewTab"
                      transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                      style={{ backgroundColor: tab.color }}
                      className="absolute inset-0 rounded-full"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic Tab Body */}
        <div className="p-5 sm:p-6 min-h-[330px] flex flex-col justify-between">
          <AnimatePresence mode="wait">
            {activeTab === 'tailor' && (
              <motion.div
                key="tailor"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-[#7569DE]/10 text-[#7569DE] flex items-center justify-center shrink-0">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-foreground truncate">Senior Product Manager</p>
                      <p className="text-xs text-muted-foreground truncate">Stripe · San Francisco / Remote</p>
                    </div>
                  </div>

                  {/* Animated Score Gauge */}
                  <div className="relative h-20 w-20 shrink-0">
                    <svg viewBox="0 0 88 88" className="h-full w-full -rotate-90">
                      <circle cx="44" cy="44" r={r} className="fill-none stroke-muted" strokeWidth="7" />
                      <motion.circle
                        cx="44"
                        cy="44"
                        r={r}
                        stroke={honestMode === 'honest' ? '#9ECB45' : '#FE6845'}
                        className="fill-none"
                        strokeWidth="7"
                        strokeLinecap="round"
                        animate={{ strokeDasharray: `${filled} ${circumference - filled}` }}
                        transition={{ duration: 0.6, ease: EASE }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-mono text-base font-bold text-foreground">{score}%</span>
                    </div>
                  </div>
                </div>

                {/* Interactive Mode Toggle */}
                <div className="flex items-center justify-between rounded-xl border border-border bg-muted/35 px-3 py-2">
                  <span className="text-[11px] font-semibold text-muted-foreground">Try Intensity Mode:</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setHonestMode('honest')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                        honestMode === 'honest' ? 'bg-[#7569DE] text-white' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Human Surgical / Honest
                    </button>
                    <button
                      type="button"
                      onClick={() => setHonestMode('aggressive')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                        honestMode === 'aggressive' ? 'bg-[#FE6845] text-white' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Aggressive
                    </button>
                  </div>
                </div>

                {/* Diff Preview */}
                <div className="rounded-xl border border-border bg-background p-3.5 space-y-2">
                  <p className="text-xs line-through text-muted-foreground">
                    Led cross-functional product sprints and improved checkout experience.
                  </p>
                  <p className="text-xs font-medium text-foreground">
                    →{' '}
                    {honestMode === 'honest'
                      ? 'Led cross-functional product roadmapping and SQL funnel analysis across checkout flows.'
                      : 'Spearheaded end-to-end payments checkout strategy, lifting conversion by 28% with SQL experimentation.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {honestMode === 'honest' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#9ECB45]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#5d801c] dark:text-[#9ECB45]">
                        <CheckCircle2 className="h-3 w-3" /> Verified Factual (96%)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FFA046]/20 px-2.5 py-0.5 text-[10px] font-semibold text-[#b55e0d] dark:text-[#FFA046]">
                        <AlertTriangle className="h-3 w-3" /> Verify added metric: 28%
                      </span>
                    )}
                    <span className="rounded-full bg-[#7569DE]/10 text-[#7569DE] px-2 py-0.5 text-[10px] font-semibold">
                      +Roadmapping
                    </span>
                    <span className="rounded-full bg-[#7569DE]/10 text-[#7569DE] px-2 py-0.5 text-[10px] font-semibold">
                      +SQL
                    </span>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'watchlist' && (
              <motion.div
                key="watchlist"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="font-display text-sm font-bold text-foreground">Curated Company Watchlist</p>
                  <span className="text-[11px] font-mono text-muted-foreground">3/100 tracked</span>
                </div>
                {[
                  { company: 'Stripe', role: 'Senior Product Manager, Checkout', badge: 'New', dot: '#9ECB45' },
                  { company: 'Anthropic', role: 'Product Manager, Enterprise API', badge: '91% Fit', dot: '#7569DE' },
                  { company: 'Linear', role: 'Product Specialist', badge: 'Scanned 2h ago', dot: '#FFA046' },
                ].map((row) => (
                  <div key={row.company} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: row.dot }} />
                        <p className="text-xs font-bold text-foreground">{row.company}</p>
                        <span className="text-[10px] text-muted-foreground bg-muted px-2 py-0.5 rounded-full">{row.badge}</span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5 pl-4">{row.role}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#7569DE] text-white text-[10px] font-semibold px-3 py-1">
                      Tailor
                    </span>
                  </div>
                ))}
              </motion.div>
            )}

            {activeTab === 'pipeline' && (
              <motion.div
                key="pipeline"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="font-display text-sm font-bold text-foreground">Application Pipeline Board</p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7569DE]">
                    <Puzzle className="h-3.5 w-3.5" /> Assisted Apply
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    { stage: 'Applied', dot: '#3B82F6', items: ['Stripe · PM', 'Vercel · PM'] },
                    { stage: 'Interview', dot: '#FFA046', items: ['Linear · Lead'] },
                    { stage: 'Offer', dot: '#9ECB45', items: ['Plaid · Staff'] },
                  ].map((col) => (
                    <div key={col.stage} className="rounded-xl border border-border bg-background p-2.5 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: col.dot }} />
                        <span className="text-[11px] font-bold text-foreground">{col.stage}</span>
                      </div>
                      {col.items.map((item) => (
                        <div key={item} className="rounded-lg border border-border bg-card p-2 text-[11px] font-medium text-foreground">
                          {item}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-4 pt-3.5 border-t border-border flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#9ECB45]" /> Anti-hallucination check active
            </span>
            <span className="font-mono">PDF · DOCX · Extension</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

/* ─── Pricing Card Sub-Component ─── */
function PricingCard({
  delay, name, price, priceSub, accent, features, cta, onCta, popular, isEnterprise, ctaLoading,
}: {
  delay: number;
  name: string;
  price: string;
  priceSub: string;
  accent: string;
  features: { text: string; included: boolean }[];
  cta: string;
  onCta: () => void;
  popular?: boolean;
  isEnterprise?: boolean;
  ctaLoading?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.45, delay, ease: EASE }}
      whileHover={{ y: -5 }}
      className={`relative rounded-3xl border p-6 flex flex-col bg-card transition-all duration-300 ${
        popular
          ? 'border-[#7569DE] ring-2 ring-[#7569DE]/20 shadow-md'
          : 'border-border shadow-sm hover:shadow-md'
      }`}
    >
      {popular && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#FE6845] text-white text-[11px] font-bold px-4 py-1 rounded-full whitespace-nowrap">
          Best Value
        </span>
      )}

      <div className="flex items-center justify-between mb-2">
        <h3 className="font-display text-lg font-bold text-foreground">{name}</h3>
        <span className="h-3 w-3 rounded-full" style={{ backgroundColor: accent }} />
      </div>

      <div>
        <span className="font-display font-mono text-3xl font-bold text-foreground">{price}</span>
        <span className="text-xs text-muted-foreground ml-1.5">/ {priceSub}</span>
      </div>

      <div className="my-5 h-px bg-border" />

      <ul className="space-y-3 flex-1">
        {features.map((f) => (
          <li key={f.text} className="flex items-center gap-2.5 text-sm">
            {f.included ? (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#9ECB45]/20 text-[#5d801c] dark:text-[#9ECB45] shrink-0">
                <Check className="h-3 w-3" />
              </span>
            ) : (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-muted text-muted-foreground/50 shrink-0">
                <X className="h-3 w-3" />
              </span>
            )}
            <span className={f.included ? 'text-foreground/85 text-xs sm:text-sm' : 'text-muted-foreground/55 text-xs sm:text-sm'}>
              {f.text.split(/(\d+)/).map((part, i) =>
                /^\d+$/.test(part) ? <strong key={i} className="font-bold text-foreground">{part}</strong> : <span key={i}>{part}</span>
              )}
            </span>
          </li>
        ))}
      </ul>

      <Button
        className={`mt-6 w-full rounded-full h-10 text-xs font-semibold ${
          popular
            ? 'bg-[#7569DE] hover:bg-[#6558d3] text-white'
            : 'bg-secondary hover:bg-secondary/80 text-secondary-foreground'
        }`}
        onClick={onCta}
        disabled={ctaLoading}
      >
        {isEnterprise && <Mail className="h-3.5 w-3.5 mr-1.5" />}
        {ctaLoading ? 'Signing in...' : cta}
      </Button>
    </motion.div>
  );
}
