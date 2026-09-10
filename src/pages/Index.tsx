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

// Helper to handle dynamic chunk imports safely across live deployments
function lazyWithRetry<T extends React.ComponentType<any>>(
  componentImport: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    const pageHasBeenRefreshed = JSON.parse(
      window.sessionStorage.getItem('page_chunk_refreshed') || 'false'
    );
    try {
      const component = await componentImport();
      window.sessionStorage.removeItem('page_chunk_refreshed');
      return component;
    } catch (error: any) {
      const msg = error?.message || '';
      if (!pageHasBeenRefreshed && (msg.includes('Failed to fetch') || msg.includes('dynamically imported module') || msg.includes('Importing a module script failed'))) {
        window.sessionStorage.setItem('page_chunk_refreshed', 'true');
        window.location.reload();
        return new Promise(() => {}) as any;
      }
      throw error;
    }
  });
}

// Core workflow components (loaded directly for zero-latency tab switches)
import JobIntake from '@/components/rezumy/JobIntake';
import MatchResults from '@/components/rezumy/MatchResults';

// Lazy-load secondary components with deployment retry fallback
const Dashboard = lazyWithRetry(() => import('@/components/rezumy/Dashboard'));
const ResumeReview = lazyWithRetry(() => import('@/components/rezumy/ResumeReview'));
const ResumeEditor = lazyWithRetry(() => import('@/components/rezumy/ResumeEditor'));
const ResumePreview = lazyWithRetry(() => import('@/components/rezumy/ResumePreview'));
const HistoryDashboard = lazyWithRetry(() => import('@/components/rezumy/HistoryDashboard'));
const AdminPanel = lazyWithRetry(() => import('@/components/rezumy/AdminPanel'));
const WaylleChat = lazyWithRetry(() => import('@/components/rezumy/WaylleChat'));
const CompanyWatchlist = lazyWithRetry(() => import('@/components/rezumy/CompanyWatchlist'));
const ApplicationPipeline = lazyWithRetry(() => import('@/components/rezumy/ApplicationPipeline'));
const CandidateProfileTab = lazyWithRetry(() => import('@/components/rezumy/CandidateProfileTab'));
const SidebarNavigation = lazyWithRetry(() => import('@/components/rezumy/SidebarNavigation'));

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

  const isSidebarView = ['dashboard', 'candidate-profile', 'watchlist', 'pipeline', 'history', 'admin'].includes(view);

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