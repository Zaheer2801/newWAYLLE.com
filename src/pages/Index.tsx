import React, { Component, ReactNode, lazy, Suspense } from 'react';
import { useApp } from '@/context/AppContext';
import Header from '@/components/rezumy/Header';
import Footer from '@/components/rezumy/Footer';
import LandingPage from '@/components/rezumy/LandingPage';
import Auth from '@/pages/Auth';
import { AnimatePresence, motion } from 'framer-motion';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ViewErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Unhandled UI error caught by boundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center p-8 text-center min-h-[400px] space-y-4">
          <h3 className="text-xl font-bold text-foreground">Something went wrong loading this section.</h3>
          <p className="text-xs text-muted-foreground max-w-md">
            {this.state.error?.message || 'An unexpected rendering issue occurred.'}
          </p>
          <button
            onClick={() => {
              this.setState({ hasError: false, error: null });
              window.location.reload();
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-lg shadow"
          >
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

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
const CandidateProfileTab = lazy(() => import('@/components/rezumy/CandidateProfileTab'));
const SidebarNavigation = lazy(() => import('@/components/rezumy/SidebarNavigation'));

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

  const isSidebarView = ['dashboard', 'candidate-profile', 'job-intake', 'watchlist', 'pipeline', 'history', 'admin'].includes(view);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="flex-1 flex flex-col">
        <ViewErrorBoundary>
          <Suspense fallback={<LoadingSpinner />}>
            {isSidebarView ? (
              <div className="flex-1 flex flex-col md:flex-row max-w-[1600px] w-full mx-auto">
                <SidebarNavigation />
                <div className="flex-1 min-w-0 p-4 md:p-8">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={view}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.15 }}
                    >
                      {view === 'dashboard' && <Dashboard />}
                      {view === 'candidate-profile' && <CandidateProfileTab />}
                      {view === 'job-intake' && <JobIntake />}
                      {view === 'watchlist' && <CompanyWatchlist />}
                      {view === 'pipeline' && <ApplicationPipeline />}
                      {view === 'history' && <HistoryDashboard />}
                      {view === 'admin' && <AdminPanel />}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={view}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
              >
                {view === 'resume-review' && <ResumeReview />}
                {view === 'job-intake' && <JobIntake />}
                {view === 'matching' && <MatchResults />}
                {view === 'editor' && <ResumeEditor />}
                {view === 'preview' && <ResumePreview />}
              </motion.div>
            </AnimatePresence>
          )}
        </Suspense>
      </ViewErrorBoundary>
      </main>
      <Footer />
      <Suspense fallback={null}>
        <WaylleChat />
      </Suspense>
    </div>
  );
}