import { lazy, Suspense } from 'react';
import { useApp } from '@/context/AppContext';
import Header from '@/components/rezumy/Header';
import Footer from '@/components/rezumy/Footer';
import LandingPage from '@/components/rezumy/LandingPage';
import Auth from '@/pages/Auth';
import { AnimatePresence, motion } from 'framer-motion';

// Lazy-load heavy components for faster initial load
const Dashboard = lazy(() => import('@/components/rezumy/Dashboard'));
const ResumeReview = lazy(() => import('@/components/rezumy/ResumeReview'));
const JobIntake = lazy(() => import('@/components/rezumy/JobIntake'));
const MatchResults = lazy(() => import('@/components/rezumy/MatchResults'));
const ResumeEditor = lazy(() => import('@/components/rezumy/ResumeEditor'));
const ResumePreview = lazy(() => import('@/components/rezumy/ResumePreview'));
const HistoryDashboard = lazy(() => import('@/components/rezumy/HistoryDashboard'));
const AdminPanel = lazy(() => import('@/components/rezumy/AdminPanel'));
const WaylleChat = lazy(() => import('@/components/rezumy/WaylleChat'));
const CompanyWatchlist = lazy(() => import('@/components/rezumy/CompanyWatchlist'));
const ApplicationPipeline = lazy(() => import('@/components/rezumy/ApplicationPipeline'));

const LoadingSpinner = () => (
  <div className="flex min-h-[50vh] items-center justify-center">
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
  </div>
);

export default function Index() {
  const { view, session, sessionLoading } = useApp();

  if (sessionLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  if (view === 'home') {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Header />
        <main className="flex-1">
          <LandingPage />
        </main>
        <Footer />
        <Suspense fallback={null}>
          <WaylleChat />
        </Suspense>
      </div>
    );
  }

  if (!session) {
    return <Auth />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1">
        <Suspense fallback={<LoadingSpinner />}>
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
              {view === 'watchlist' && <CompanyWatchlist />}
              {view === 'pipeline' && <ApplicationPipeline />}
            </motion.div>
          </AnimatePresence>
        </Suspense>
      </main>
      <Footer />
      <Suspense fallback={null}>
        <WaylleChat />
      </Suspense>
    </div>
  );
}