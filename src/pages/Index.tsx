import { AppProvider, useApp } from '@/context/AppContext';
import Header from '@/components/rezumy/Header';
import Footer from '@/components/rezumy/Footer';
import Dashboard from '@/components/rezumy/Dashboard';
import ResumeReview from '@/components/rezumy/ResumeReview';
import JobIntake from '@/components/rezumy/JobIntake';
import MatchResults from '@/components/rezumy/MatchResults';
import ResumeEditor from '@/components/rezumy/ResumeEditor';
import ResumePreview from '@/components/rezumy/ResumePreview';
import { AnimatePresence, motion } from 'framer-motion';

function AppContent() {
  const { view } = useApp();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <motion.div
            key={view}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
          >
            {view === 'dashboard' && <Dashboard />}
            {view === 'resume-review' && <ResumeReview />}
            {view === 'job-intake' && <JobIntake />}
            {view === 'matching' && <MatchResults />}
            {view === 'editor' && <ResumeEditor />}
            {view === 'preview' && <ResumePreview />}
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
    </div>
  );
}

export default function Index() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
