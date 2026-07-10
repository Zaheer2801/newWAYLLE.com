import { motion } from 'framer-motion';
import { ArrowRight, Upload, Search, Sparkles, FileCheck, Check, X, Crown, Mail, Building2, Kanban, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';
import SplashCursor from '@/components/reactbits/SplashCursor';
import RotatingText from '@/components/reactbits/RotatingText';
import PricingDialog from '@/components/rezumy/PricingDialog';
import ContactSalesDialog from '@/components/rezumy/ContactSalesDialog';


export default function LandingPage() {
  const { setView, session } = useApp();
  const { toast } = useToast();
  const [signingIn, setSigningIn] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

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

  const steps = [
    { icon: Upload, title: 'Upload Resume', desc: 'Drop your existing resume and we parse it instantly.' },
    { icon: Search, title: 'Paste Job Link', desc: 'Paste the job URL or description you want to target.' },
    { icon: Sparkles, title: 'AI Optimization', desc: 'Our AI tailors your resume to match the job perfectly.' },
    { icon: FileCheck, title: 'Download & Apply', desc: 'Export your optimized resume and apply with confidence.' },
  ];

  return (
    <div className="overflow-hidden relative">
      <SplashCursor SIM_RESOLUTION={64} DYE_RESOLUTION={512} PRESSURE_ITERATIONS={10} />

      {/* Full-page grid pattern */}
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none z-0" style={{
        backgroundImage: 'linear-gradient(hsl(var(--foreground)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--foreground)) 1px, transparent 1px)',
        backgroundSize: '60px 60px',
      }} />

      {/* Page-wide orbs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="landing-orb landing-orb-1" />
        <div className="landing-orb landing-orb-2" />
        <div className="landing-orb landing-orb-3" />
        <div className="landing-orb landing-orb-4" />
      </div>

      {/* Hero Section */}
      <section className="relative py-16 sm:py-24 lg:min-h-[75vh] lg:flex lg:items-center overflow-hidden">
        <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-8 items-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
            className="text-center lg:text-left"
          >
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl md:text-6xl lg:text-6xl flex items-center justify-center lg:justify-start gap-0.5 sm:gap-1 flex-wrap">
              <span className="text-foreground">Proud</span>
              <RotatingText
                texts={['CV', 'Resume', 'Career', 'Future']}
                mainClassName="px-3 py-1 text-emerald-400 [&_.text-rotate-element]:text-emerald-400"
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
              className="mx-auto lg:mx-0 mt-4 sm:mt-6 max-w-lg text-base sm:text-lg text-muted-foreground leading-relaxed px-2 lg:px-0"
            >
              Tailor your resume to any job in seconds, then let AI watch career pages for roles that actually fit — and track every application in one place.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.65, duration: 0.6 }}
              className="mt-6 sm:mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-2"
            >
              {[
                { icon: Sparkles, label: 'AI-tailored resumes' },
                { icon: Building2, label: 'Company watchlist' },
                { icon: Kanban, label: 'Application tracking' },
              ].map((f) => (
                <span key={f.label} className="inline-flex items-center gap-1.5 rounded-full border border-border/50 bg-card/50 backdrop-blur-sm px-3 py-1.5 text-xs font-medium text-foreground/80">
                  <f.icon className="h-3.5 w-3.5 text-emerald-400" /> {f.label}
                </span>
              ))}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8, duration: 0.6 }}
              className="mt-8 sm:mt-10"
            >
              <motion.div
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 400, damping: 15 }}
                className="inline-block"
              >
                <Button
                  size="lg"
                  onClick={handleGetStarted}
                  disabled={signingIn}
                  className="gap-2 px-8 sm:px-12 text-base bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white border-0 shadow-xl shadow-emerald-500/20 h-12 sm:h-14 rounded-xl transition-shadow duration-300 hover:shadow-2xl hover:shadow-emerald-500/30"
                >
                  {signingIn ? 'Signing in...' : session ? 'Go to Dashboard' : 'Get Started'}
                  <motion.span
                    animate={{ x: [0, 4, 0] }}
                    transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
                  >
                    <ArrowRight className="h-5 w-5" />
                  </motion.span>
                </Button>
              </motion.div>
            </motion.div>
          </motion.div>

          <HeroPreviewCard />
        </div>
      </section>

      {/* How It Works — Dynamic Tiles */}
      <section className="relative py-20 sm:py-32">
        {/* Section glass backdrop */}
        <div className="absolute inset-x-0 top-8 bottom-8 mx-4 sm:mx-8 rounded-3xl bg-card/30 backdrop-blur-xl border border-border/30 pointer-events-none" />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <motion.h2
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center text-2xl font-bold text-foreground sm:text-3xl md:text-4xl mb-3"
          >
            How It Works
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-center text-muted-foreground mb-14 sm:mb-20 max-w-md mx-auto text-sm sm:text-base"
          >
            Four simple steps to land your dream job
          </motion.p>

          {/* Connecting line with dots (desktop only) */}
          <div className="hidden lg:flex absolute left-1/2 -translate-x-1/2 top-[60%] w-[65%] items-center justify-between z-0">
            <div className="absolute inset-x-0 top-1/2 h-[2px] bg-gradient-to-r from-emerald-500/5 via-emerald-500/30 to-emerald-500/5" />
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/50 to-transparent blur-sm" />
            {[0, 1, 2, 3].map((dot) => (
              <div key={dot} className="relative z-10 h-3 w-3 rounded-full bg-emerald-500/40 ring-4 ring-emerald-500/10 shadow-lg shadow-emerald-500/20" />
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            {steps.map((step, i) => (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 50, scale: 0.9 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: i * 0.15, type: 'spring', stiffness: 100 }}
                whileHover={{ y: -12, scale: 1.04 }}
                className="group relative rounded-2xl border border-border/40 bg-card/40 backdrop-blur-2xl p-8 overflow-hidden cursor-default shadow-md shadow-black/5 hover:shadow-2xl hover:shadow-emerald-500/10 transition-all duration-500"
              >
                {/* Glass inner glow */}
                <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/[0.07] to-transparent pointer-events-none" />
                {/* Hover glow */}
                <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-emerald-500/0 to-teal-500/0 group-hover:from-emerald-500/10 group-hover:to-teal-500/5 transition-all duration-500" />

                {/* Step number watermark */}
                <span className="absolute top-2 right-3 text-7xl font-black text-foreground/[0.03] group-hover:text-emerald-400/15 transition-colors duration-500 select-none">
                  {String(i + 1).padStart(2, '0')}
                </span>

                <div className="relative z-10">
                  <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/10 group-hover:bg-emerald-500/20 transition-all duration-300 ring-1 ring-emerald-500/20 group-hover:ring-emerald-500/50 group-hover:shadow-xl group-hover:shadow-emerald-500/15 backdrop-blur-sm">
                    <step.icon className="h-6 w-6 text-emerald-400 group-hover:scale-110 transition-transform duration-300" />
                  </div>
                  <h3 className="text-lg font-bold text-foreground mb-2">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
                </div>

                {/* Top accent line */}
                <div className="absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                {/* Bottom accent bar */}
                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-500/0 to-transparent group-hover:via-emerald-500/60 transition-all duration-500" />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section className="relative py-20 sm:py-32">
        {/* Section glass backdrop */}
        <div className="absolute inset-x-0 top-8 bottom-8 mx-4 sm:mx-8 rounded-3xl bg-card/30 backdrop-blur-xl border border-border/30 pointer-events-none" />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
          <motion.h2
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center text-2xl font-bold text-foreground sm:text-3xl md:text-4xl mb-3"
          >
            Simple, Transparent Pricing
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-center text-muted-foreground mb-14 sm:mb-20 max-w-md mx-auto text-sm sm:text-base"
          >
            Start free, upgrade when you need more
          </motion.p>

          {/* Connecting line across pricing cards (desktop only) */}
          <div className="hidden lg:flex absolute left-1/2 -translate-x-1/2 top-[58%] w-[75%] items-center justify-between z-0">
            <div className="absolute inset-x-0 top-1/2 h-[2px] bg-gradient-to-r from-emerald-500/5 via-emerald-500/25 to-emerald-500/5" />
            <div className="absolute inset-x-0 top-1/2 h-[1px] bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent blur-sm" />
            {[0, 1, 2, 3, 4].map((dot) => (
              <div key={dot} className={`relative z-10 rounded-full shadow-lg ${dot === 3 ? 'h-4 w-4 bg-emerald-500/70 ring-4 ring-emerald-500/20 shadow-emerald-500/40' : 'h-2.5 w-2.5 bg-emerald-500/30 ring-3 ring-emerald-500/10 shadow-emerald-500/15'}`} />
            ))}
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 lg:items-center">
           {/* Beginner */}
            <PricingCard
              delay={0}
              name="Beginner"
              price="$0"
              priceSub="forever"
              features={[
                { text: '3 AI-tailored resumes', included: true },
                { text: 'Basic history', included: true },
                { text: 'Excel export', included: false },
                { text: 'Priority support', included: false },
              ]}
              cta="Get Started"
              onCta={handleGetStarted}
              ctaLoading={signingIn}
            />

            {/* Premium 25 */}
            <PricingCard
              delay={0.1}
              name="Premium"
              price="$4.99"
              priceSub="25 resumes"
              features={[
                { text: '25 AI-tailored resumes', included: true },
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
              isPaid
            />

            {/* Pro 50 */}
            <PricingCard
              delay={0.2}
              name="Pro"
              price="$8.99"
              priceSub="50 resumes"
              features={[
                { text: '50 AI-tailored resumes', included: true },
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
              isPaid
            />

            {/* Elite 100 */}
            <PricingCard
              delay={0.3}
              name="Elite"
              price="$13.99"
              priceSub="100 resumes"
              popular
              features={[
                { text: '100 AI-tailored resumes', included: true },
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
              isPaid
            />

            {/* Enterprise */}
            <PricingCard
              delay={0.4}
              name="Enterprise"
              price="Custom"
              priceSub="contact us"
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

/* ─── Hero preview card — a lightweight mock of the app's actual match-score
   view, so the hero shows real product language instead of only describing it ─── */
function HeroPreviewCard() {
  const score = 94;
  const r = 54;
  const circumference = 2 * Math.PI * r;
  const filled = (score / 100) * circumference;

  return (
    <motion.div
      initial={{ opacity: 0, y: 30, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: 0.4, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      className="relative mx-auto w-full max-w-sm"
    >
      <div className="relative rounded-2xl border border-border/40 bg-card/50 backdrop-blur-2xl p-6 shadow-2xl shadow-emerald-500/10">
        <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-white/[0.06] to-transparent pointer-events-none" />
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10">
              <FileText className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground truncate">Senior Product Manager</p>
              <p className="text-xs text-muted-foreground truncate">Tailored for Stripe</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 mx-auto mt-5 h-32 w-32">
          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
            <circle cx="60" cy="60" r={r} className="fill-none stroke-border/50" strokeWidth="8" />
            <motion.circle
              cx="60" cy="60" r={r}
              className="fill-none stroke-emerald-400"
              strokeWidth="8"
              strokeLinecap="round"
              initial={{ strokeDasharray: `0 ${circumference}` }}
              whileInView={{ strokeDasharray: `${filled} ${circumference - filled}` }}
              viewport={{ once: true }}
              transition={{ duration: 1.2, delay: 0.6, ease: 'easeOut' }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-foreground">{score}%</span>
            <span className="text-[11px] text-muted-foreground">Match Score</span>
          </div>
        </div>

        <div className="relative z-10 mt-5 flex flex-wrap justify-center gap-1.5">
          {['Product Strategy', 'Roadmapping', 'SQL'].map((skill) => (
            <span key={skill} className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-400">
              <Check className="h-2.5 w-2.5" /> {skill}
            </span>
          ))}
        </div>

        <div className="relative z-10 mt-5 flex items-center justify-between border-t border-border/40 pt-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-emerald-400" /> 3 new matches this week</span>
          <span className="flex items-center gap-1.5"><Kanban className="h-3.5 w-3.5 text-emerald-400" /> Applied</span>
        </div>
      </div>

      {/* Floating accent card */}
      <motion.div
        initial={{ opacity: 0, y: 10, x: 10 }}
        animate={{ opacity: 1, y: 0, x: 0 }}
        transition={{ delay: 1, duration: 0.6 }}
        className="absolute -bottom-4 -left-4 hidden sm:flex items-center gap-2 rounded-xl border border-border/40 bg-card/80 backdrop-blur-xl px-3.5 py-2.5 shadow-xl"
      >
        <Sparkles className="h-4 w-4 text-emerald-400" />
        <span className="text-xs font-medium text-foreground">Cover letter ready</span>
      </motion.div>
    </motion.div>
  );
}

/* ─── Pricing Card sub-component ─── */
function PricingCard({
  name, price, priceSub, features, cta, onCta, popular, isEnterprise, isPaid, delay, ctaLoading,
}: {
  name: string;
  price: string;
  priceSub: string;
  features: { text: string; included: boolean }[];
  cta: string;
  onCta: () => void;
  popular?: boolean;
  isEnterprise?: boolean;
  isPaid?: boolean;
  delay: number;
  ctaLoading?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay, type: 'spring', stiffness: 120 }}
      whileHover={{ y: popular ? -14 : -8, scale: popular ? 1.05 : 1.03 }}
      className={`group relative rounded-2xl border p-7 flex flex-col backdrop-blur-2xl transition-all duration-500 ${
        popular
          ? 'border-emerald-500/50 bg-emerald-500/[0.08] shadow-2xl shadow-emerald-500/20 hover:shadow-[0_0_60px_-10px] hover:shadow-emerald-500/30 ring-1 ring-emerald-500/30 lg:scale-105 lg:-my-3 lg:py-10 lg:z-10'
          : 'border-border/40 bg-card/40 shadow-md shadow-black/5 hover:shadow-xl hover:shadow-emerald-500/10'
      }`}
    >
      {/* Glass inner highlight */}
      <div className={`absolute inset-0 rounded-2xl pointer-events-none ${
        popular
          ? 'bg-gradient-to-br from-emerald-400/[0.12] via-white/[0.05] to-teal-500/[0.08]'
          : 'bg-gradient-to-br from-white/[0.07] to-transparent'
      }`} />
      {/* Hover glow */}
      <div className={`absolute inset-0 rounded-2xl transition-all duration-500 pointer-events-none ${
        popular
          ? 'bg-gradient-to-br from-emerald-500/[0.06] to-teal-500/[0.04] group-hover:from-emerald-500/15 group-hover:to-teal-500/10'
          : 'bg-gradient-to-br from-emerald-500/0 to-teal-500/0 group-hover:from-emerald-500/8 group-hover:to-teal-500/5'
      }`} />
      {/* Popular outer glow */}
      {popular && <div className="absolute -inset-[1px] rounded-2xl bg-gradient-to-b from-emerald-400/20 via-transparent to-teal-500/20 pointer-events-none blur-[1px]" />}

      {popular && (
        <motion.span
          initial={{ scale: 0.8, opacity: 0 }}
          whileInView={{ scale: 1, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: delay + 0.3, type: 'spring', stiffness: 200 }}
          className="absolute -top-4 left-1/2 -translate-x-1/2 bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-500 text-white text-xs font-bold px-6 py-2 rounded-full flex items-center gap-2 shadow-xl shadow-emerald-500/40 ring-2 ring-emerald-300/30 animate-pulse"
        >
          <Crown className="h-3.5 w-3.5" /> Best Value
        </motion.span>
      )}

      {/* Top accent line */}
      <div className={`absolute top-0 left-0 right-0 h-[1px] bg-gradient-to-r from-transparent ${popular ? 'via-emerald-400/30' : 'via-white/10'} to-transparent`} />

      <h3 className="text-lg font-bold text-foreground relative z-10">{name}</h3>
      <div className="mt-3 relative z-10">
        <span className="text-3xl font-black text-foreground">{price}</span>
        <span className="text-sm text-muted-foreground ml-2">/ {priceSub}</span>
      </div>

      <div className="mt-5 mb-6 h-[1px] bg-gradient-to-r from-transparent via-border/60 to-transparent relative z-10" />

      <ul className="space-y-3.5 flex-1 relative z-10">
        {features.map((f) => (
          <li key={f.text} className="flex items-center gap-2.5 text-sm">
            {f.included ? (
              <div className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500/15 shrink-0">
                <Check className="h-3 w-3 text-emerald-400" />
              </div>
            ) : (
              <div className="flex h-5 w-5 items-center justify-center rounded-full bg-muted-foreground/10 shrink-0">
                <X className="h-3 w-3 text-muted-foreground/40" />
              </div>
            )}
            <span className={f.included ? 'text-foreground/80' : 'text-muted-foreground/50'} dangerouslySetInnerHTML={{ __html: f.text.replace(/(\d+)/g, '<strong class="font-bold">$1</strong>') }} />
          </li>
        ))}
      </ul>
      <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} transition={{ type: 'spring', stiffness: 400, damping: 15 }} className="relative z-10">
        <Button
          className={`mt-7 w-full transition-all duration-300 rounded-xl h-11 ${
            popular
              ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white shadow-lg hover:shadow-xl hover:shadow-emerald-500/30 ring-1 ring-white/10'
              : isEnterprise
                ? 'bg-card/60 hover:bg-card/80 text-foreground border border-border/60 hover:shadow-lg backdrop-blur-sm'
                : 'bg-card/60 hover:bg-card/80 text-foreground border border-border/60 hover:shadow-lg backdrop-blur-sm'
          }`}
          onClick={onCta}
          disabled={ctaLoading}
        >
          {isEnterprise && <Mail className="h-4 w-4 mr-2" />}
          {ctaLoading ? 'Signing in...' : cta}
        </Button>
      </motion.div>

      {/* Bottom accent bar */}
      <div className={`absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent ${popular ? 'via-emerald-500/50' : 'via-emerald-500/0 group-hover:via-emerald-500/40'} to-transparent transition-all duration-500 rounded-b-2xl`} />
    </motion.div>
  );
}
