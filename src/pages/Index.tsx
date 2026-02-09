import { useApp } from '@/context/AppContext';
import Header from '@/components/rezumy/Header';
import Footer from '@/components/rezumy/Footer';
import LandingPage from '@/components/rezumy/LandingPage';
import Dashboard from '@/components/rezumy/Dashboard';
import ResumeReview from '@/components/rezumy/ResumeReview';
import JobIntake from '@/components/rezumy/JobIntake';
import MatchResults from '@/components/rezumy/MatchResults';
import ResumeEditor from '@/components/rezumy/ResumeEditor';
import ResumePreview from '@/components/rezumy/ResumePreview';
import HistoryDashboard from '@/components/rezumy/HistoryDashboard';
import AdminPanel from '@/components/rezumy/AdminPanel';
import WaylleChat from '@/components/rezumy/WaylleChat';
import Auth from '@/pages/Auth';
import { AnimatePresence, motion } from 'framer-motion';

export default function Index() {
  const { view, session, sessionLoading } = useApp();

  // Show loading while checking session
  if (sessionLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  // Landing page is always accessible
  if (view === 'home') {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Header />
        <main className="flex-1">
          <LandingPage />
        </main>
        <Footer />
        <WaylleChat />
      </div>
    );
  }

  // All other views require authentication
  if (!session) {
    return <Auth />;
  }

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
            {view === 'history' && <HistoryDashboard />}
            {view === 'admin' && <AdminPanel />}
          </motion.div>
        </AnimatePresence>
      </main>
      <Footer />
      <WaylleChat />
    </div>
  );
}
