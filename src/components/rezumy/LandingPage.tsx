import { motion } from 'framer-motion';
import { ArrowRight, Upload, Search, Sparkles, FileCheck, Check, X, Crown, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';
import { lovable } from '@/integrations/lovable/index';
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
    <div className="overflow-hidden relative">
      <SplashCursor />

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
      <section className="relative min-h-[60vh] sm:min-h-[70vh] flex items-center justify-center overflow-hidden">
        <div className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 text-center">
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
          >
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl md:text-6xl lg:text-7xl flex items-center justify-center gap-0.5 sm:gap-1 flex-wrap">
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
              className="mx-auto mt-4 sm:mt-6 max-w-lg text-base sm:text-lg text-muted-foreground leading-relaxed px-2"
            >
              AI-powered resume tailoring for every job application.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7, duration: 0.6 }}
              className="mt-8 sm:mt-12"
            >
              <motion.div
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 400, damping: 15 }}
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
        </div>
      </section>

      {/* How It Works — Dynamic Tiles */}
      <section className="relative py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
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
            className="text-center text-muted-foreground mb-12 sm:mb-20 max-w-md mx-auto text-sm sm:text-base"
          >
            Four simple steps to land your dream job
          </motion.p>

          {/* Connecting line (desktop only) */}
          <div className="hidden lg:block absolute left-1/2 -translate-x-1/2 top-[58%] w-[60%] h-px bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            {steps.map((step, i) => (
              <motion.div
                key={step.title}
                initial={{ opacity: 0, y: 50, scale: 0.9 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: i * 0.15, type: 'spring', stiffness: 100 }}
                whileHover={{ y: -10, scale: 1.04 }}
                className="group relative rounded-2xl border border-border/60 bg-card/60 backdrop-blur-md p-7 overflow-hidden cursor-default shadow-sm hover:shadow-xl hover:shadow-emerald-500/5 transition-shadow duration-500"
              >
                {/* Glow effect on hover */}
                <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-emerald-500/0 to-teal-500/0 group-hover:from-emerald-500/10 group-hover:to-teal-500/5 transition-all duration-500" />

                {/* Step number watermark */}
                <span className="absolute top-3 right-4 text-6xl font-black text-foreground/[0.04] group-hover:text-emerald-400/15 transition-colors duration-500 select-none">
                  {String(i + 1).padStart(2, '0')}
                </span>

                <div className="relative z-10">
                  <div className="mb-6 flex h-13 w-13 items-center justify-center rounded-xl bg-emerald-500/10 group-hover:bg-emerald-500/20 transition-all duration-300 ring-1 ring-emerald-500/20 group-hover:ring-emerald-500/40 group-hover:shadow-lg group-hover:shadow-emerald-500/10">
                    <step.icon className="h-6 w-6 text-emerald-400 group-hover:scale-110 transition-transform duration-300" />
                  </div>
                  <h3 className="text-lg font-bold text-foreground mb-2">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
                </div>

                {/* Bottom accent bar */}
                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-500/0 to-transparent group-hover:via-emerald-500/60 transition-all duration-500" />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section className="relative py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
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
            className="text-center text-muted-foreground mb-12 sm:mb-20 max-w-md mx-auto text-sm sm:text-base"
          >
            Start free, upgrade when you need more
          </motion.p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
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
      whileHover={{ y: -6, scale: 1.02 }}
      className={`group relative rounded-2xl border p-7 flex flex-col backdrop-blur-md transition-shadow duration-500 ${
        popular
          ? 'border-emerald-500/60 bg-emerald-500/[0.06] shadow-xl shadow-emerald-500/10 hover:shadow-2xl hover:shadow-emerald-500/15'
          : 'border-border/60 bg-card/60 shadow-sm hover:shadow-lg hover:shadow-emerald-500/5'
      }`}
    >
      {/* Hover glow */}
      <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-emerald-500/0 to-teal-500/0 group-hover:from-emerald-500/5 group-hover:to-teal-500/5 transition-all duration-500 pointer-events-none" />

      {popular && (
        <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-semibold px-4 py-1.5 rounded-full flex items-center gap-1.5 shadow-lg shadow-emerald-500/25">
          <Crown className="h-3 w-3" /> Best Value
        </span>
      )}
      <h3 className="text-lg font-bold text-foreground relative z-10">{name}</h3>
      <div className="mt-3 relative z-10">
        <span className="text-3xl font-black text-foreground">{price}</span>
        <span className="text-sm text-muted-foreground ml-2">/ {priceSub}</span>
      </div>
      <ul className="mt-6 space-y-3.5 flex-1 relative z-10">
        {features.map((f) => (
          <li key={f.text} className="flex items-center gap-2.5 text-sm">
            {f.included ? (
              <Check className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <X className="h-4 w-4 text-muted-foreground/40 shrink-0" />
            )}
            <span className={f.included ? 'text-foreground/70' : 'text-muted-foreground/50'} dangerouslySetInnerHTML={{ __html: f.text.replace(/(\d+)/g, '<strong class="font-bold">$1</strong>') }} />
          </li>
        ))}
      </ul>
      <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} transition={{ type: 'spring', stiffness: 400, damping: 15 }} className="relative z-10">
        <Button
          className={`mt-7 w-full transition-all duration-300 rounded-xl h-11 ${
            popular
              ? 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white shadow-lg hover:shadow-xl hover:shadow-emerald-500/25'
              : isEnterprise
                ? 'bg-card hover:bg-muted text-foreground border border-border hover:shadow-md'
                : 'bg-card hover:bg-muted text-foreground border border-border hover:shadow-md'
          }`}
          onClick={onCta}
          disabled={ctaLoading}
        >
          {isEnterprise && <Mail className="h-4 w-4 mr-2" />}
          {ctaLoading ? 'Signing in...' : cta}
        </Button>
      </motion.div>

      {/* Bottom accent bar */}
      <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-500/0 to-transparent group-hover:via-emerald-500/40 transition-all duration-500 rounded-b-2xl" />
    </motion.div>
  );
}
