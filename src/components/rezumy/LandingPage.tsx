import { motion } from 'framer-motion';
import { Upload, Sparkles, FileText, Download, ArrowRight, CheckCircle2, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useApp } from '@/context/AppContext';

const steps = [
  {
    icon: Upload,
    title: 'Upload Your Resume',
    description: 'Drop your PDF or DOCX file. Our AI extracts and structures every detail automatically.',
  },
  {
    icon: FileText,
    title: 'Add the Job Description',
    description: 'Paste the job posting. We parse requirements, skills, and responsibilities instantly.',
  },
  {
    icon: Sparkles,
    title: 'AI-Powered Optimization',
    description: 'Get line-by-line suggestions tailored to the role. Accept, reject, or edit each one.',
  },
  {
    icon: Download,
    title: 'Download & Apply',
    description: 'Export your polished resume and a custom cover letter as PDF or DOCX.',
  },
];

const features = [
  'AI resume scoring & gap analysis',
  'Line-by-line tailored suggestions',
  'One-click cover letter generation',
  'PDF & DOCX export',
  'Smart keyword matching',
  'Professional formatting',
];

export default function LandingPage() {
  const { setView } = useApp();

  return (
    <div className="overflow-hidden">
      {/* Hero */}
      <section className="relative mx-auto max-w-7xl px-4 py-20 md:py-32">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-primary/5 blur-3xl pointer-events-none" />
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          className="relative text-center"
        >
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.1, duration: 0.5 }}
            className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-primary/25"
          >
            <FileText className="h-8 w-8 text-primary-foreground" />
          </motion.div>

          <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl md:text-6xl">
            Land Your Dream Job with{' '}
            <span className="bg-gradient-to-r from-primary to-accent-foreground bg-clip-text text-transparent">
              ProudCV
            </span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground md:text-xl"
          >
            AI-powered resume optimization that tailors your CV to every job description.
            Get higher match scores, smarter suggestions, and professional exports — in minutes.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.5 }}
            className="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center"
          >
            <Button size="lg" onClick={() => setView('dashboard')} className="gap-2 px-8 text-base shadow-lg shadow-primary/20">
              Get Started <ArrowRight className="h-5 w-5" />
            </Button>
            <Button size="lg" variant="outline" onClick={() => {
              document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
            }} className="px-8 text-base">
              How It Works
            </Button>
          </motion.div>
        </motion.div>
      </section>

      {/* Features Strip */}
      <section className="border-y bg-card/50">
        <div className="mx-auto max-w-7xl px-4 py-8">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {features.map((feature, i) => (
              <motion.div
                key={feature}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08, duration: 0.4 }}
                className="flex items-center gap-2 text-sm text-foreground"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                {feature}
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-20 md:py-28">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center"
        >
          <h2 className="text-3xl font-bold text-foreground sm:text-4xl">How It Works</h2>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">
            Four simple steps to a job-winning resume. No guesswork, no generic templates.
          </p>
        </motion.div>

        <div className="mt-16 grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, i) => (
            <motion.div
              key={step.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.15, duration: 0.5 }}
            >
              <Card className="group relative h-full p-6 transition-shadow hover:shadow-xl hover:shadow-primary/5">
                <div className="absolute -top-4 left-6 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-md">
                  {i + 1}
                </div>
                <div className="mt-4 mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-accent transition-colors group-hover:bg-primary/10">
                  <step.icon className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
              </Card>
            </motion.div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="border-t bg-card/50">
        <div className="mx-auto max-w-3xl px-4 py-20 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
          >
            <Shield className="mx-auto h-10 w-10 text-primary" />
            <h2 className="mt-6 text-3xl font-bold text-foreground">Ready to stand out?</h2>
            <p className="mt-4 text-muted-foreground">
              Upload your resume and let AI do the heavy lifting. Your next career move starts here.
            </p>
            <Button size="lg" onClick={() => setView('dashboard')} className="mt-8 gap-2 px-10 text-base shadow-lg shadow-primary/20">
              Start Optimizing <ArrowRight className="h-5 w-5" />
            </Button>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
