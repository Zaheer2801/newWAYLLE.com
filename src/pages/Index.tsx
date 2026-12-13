import React, { Component, ReactNode, lazy, Suspense } from 'react';
import { useApp } from '@/context/AppContext';
import Header from '@/components/rezumy/Header';
import Footer from '@/components/rezumy/Footer';
import LandingPage from '@/components/rezumy/LandingPage';
import Auth from '@/pages/Auth';
import { AnimatePresence, motion } from 'framer-motion';
import { handleOAuthRedirectHash } from '@/lib/googleOAuth';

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

// Direct imports for all application components to guarantee instant, 0-latency tab switching with 0 chunk load errors
import Dashboard from '@/components/rezumy/Dashboard';
import ResumeReview from '@/components/rezumy/ResumeReview';
import JobIntake from '@/components/rezumy/JobIntake';
import MatchResults from '@/components/rezumy/MatchResults';
import ResumeEditor from '@/components/rezumy/ResumeEditor';
import ResumePreview from '@/components/rezumy/ResumePreview';
import HistoryDashboard from '@/components/rezumy/HistoryDashboard';
import AdminPanel from '@/components/rezumy/AdminPanel';
import CompanyWatchlist from '@/components/rezumy/CompanyWatchlist';
import ApplicationPipeline from '@/components/rezumy/ApplicationPipeline';
import CandidateProfileTab from '@/components/rezumy/CandidateProfileTab';
import SidebarNavigation from '@/components/rezumy/SidebarNavigation';
import PipelineProgressTab from '@/components/rezumy/PipelineProgressTab';
import CandidateOnboardingModal from '@/components/rezumy/CandidateOnboardingModal';
import { WaylleIntroAnimation } from '@/components/rezumy/WaylleLogo';

const WaylleChat = lazy(() => import('@/components/rezumy/WaylleChat'));

const LoadingSpinner = () => (
  <div className="flex min-h-[50vh] items-center justify-center">
    <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
  </div>
);

export default function Index() {
  const { view, session, sessionLoading } = useApp();
  const [onboardingOpen, setOnboardingOpen] = React.useState(false);
  const [introOpen, setIntroOpen] = React.useState(() => {
    if (typeof window === 'undefined') return false;
    return !sessionStorage.getItem('waylle_intro_played');
  });

  const handleIntroComplete = React.useCallback(() => {
    sessionStorage.setItem('waylle_intro_played', 'true');
    setIntroOpen(false);
  }, []);

  React.useEffect(() => {
    const replay = () => setIntroOpen(true);
    window.addEventListener('waylle:replayIntro', replay);
    return () => window.removeEventListener('waylle:replayIntro', replay);
  }, []);

  React.useEffect(() => {
    if (session?.user?.id) {
      const userId = session.user.id;
      handleOAuthRedirectHash(userId);
      const saved = localStorage.getItem(`candidate_profile_${userId}`);
      const completed = localStorage.getItem(`candidate_onboarding_completed_${userId}`);
      if (!saved && !completed) {
        setOnboardingOpen(true);
      }
    }
  }, [session]);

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
        <WaylleIntroAnimation open={introOpen} onComplete={handleIntroComplete} />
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

  const isSidebarView = ['dashboard', 'pricing', 'pipeline-progress', 'candidate-profile', 'watchlist', 'pipeline', 'history', 'admin'].includes(view);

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
                  <div key={view} className="animate-in fade-in duration-150">
                    {(view === 'dashboard' || view === 'pricing') && <Dashboard hideGuide={onboardingOpen} />}
                    {view === 'pipeline-progress' && <PipelineProgressTab />}
                    {view === 'candidate-profile' && <CandidateProfileTab />}
                    {view === 'watchlist' && <CompanyWatchlist />}
                    {view === 'pipeline' && <ApplicationPipeline />}
                    {view === 'history' && <HistoryDashboard />}
                    {view === 'admin' && <AdminPanel />}
                  </div>
                </div>
              </div>
            ) : (
              <div key={view} className="animate-in fade-in duration-150">
                {view === 'resume-review' && <ResumeReview />}
                {view === 'job-intake' && <JobIntake />}
                {view === 'matching' && <MatchResults />}
                {view === 'editor' && <ResumeEditor />}
                {view === 'preview' && <ResumePreview />}
              </div>
            )}
          </Suspense>
        </ViewErrorBoundary>
      </main>
      <Footer />
      <Suspense fallback={null}>
        <WaylleChat />
      </Suspense>
      <CandidateOnboardingModal open={onboardingOpen} onOpenChange={setOnboardingOpen} />
    </div>
  );
}