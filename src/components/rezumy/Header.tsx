import { ArrowLeft, LayoutDashboard, Sun, Moon, LogIn, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';
import { useTheme } from '@/components/ThemeProvider';
import { WaylleLogo } from './WaylleLogo';

const viewLabels: Record<string, string> = {
  dashboard: 'Command Center',
  'pipeline-progress': 'Batch Studio',
  'candidate-profile': 'Candidate Profile',
  'resume-review': 'Resume Review',
  'job-intake': 'Job Details',
  matching: 'Resume Matching',
  editor: 'Resume Editor',
  preview: 'Preview & Download',
  history: 'Application History',
  admin: 'Admin Panel',
  watchlist: 'Company Watchlist',
  pipeline: 'Application Pipeline',
};

const LANDING_NAV = [
  { label: 'Features', id: 'features' },
  { label: 'How It Works', id: 'how-it-works' },
  { label: 'Pricing', id: 'pricing' },
];

export default function Header() {
  const { view, setView, session } = useApp();
  const { theme, toggleTheme } = useTheme();
  const showBack = view !== 'home';
  const isHome = view === 'home';

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <header className="sticky top-0 z-50 border-b bg-background border-border">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {showBack && (
            <Button variant="ghost" size="icon" aria-label="Go back" className="shrink-0 h-8 w-8 sm:h-9 sm:w-9" onClick={() => {
              const back: Record<string, string> = {
                dashboard: 'home',
                'pipeline-progress': 'dashboard',
                'candidate-profile': 'dashboard',
                'resume-review': 'dashboard',
                'job-intake': 'dashboard',
                matching: 'job-intake',
                editor: 'matching',
                preview: 'editor',
                history: 'dashboard',
                admin: 'dashboard',
                watchlist: 'dashboard',
                pipeline: 'dashboard',
              };
              setView((back[view] || 'home') as any);
            }}>
              <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
          )}
          <button type="button" className="flex items-center gap-2 cursor-pointer shrink-0 bg-transparent border-0 p-0" onClick={() => setView('home')}>
            <WaylleLogo size={32} />
            <span className="font-display text-xl font-bold tracking-tight text-foreground">waylle</span>
          </button>
        </div>

        {isHome && (
          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {LANDING_NAV.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}

        <div className="flex items-center gap-2.5">
          {!isHome && (
            <span className="text-xs font-semibold text-foreground hidden sm:inline-block bg-muted px-3 py-1 rounded-full border border-border">
              {viewLabels[view] || 'Dashboard'}
            </span>
          )}

          {isHome && (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Replay intro animation"
                title="Replay intro animation"
                onClick={() => window.dispatchEvent(new Event('waylle:replayIntro'))}
                className="h-9 w-9 rounded-full text-muted-foreground hover:text-foreground"
              >
                <Play className="h-3.5 w-3.5" />
              </Button>
              <Button
                size="sm"
                variant={session ? 'default' : 'outline'}
                onClick={() => setView('dashboard')}
                className="hidden sm:inline-flex gap-1.5 h-9 px-4 text-xs font-semibold rounded-full"
              >
                {session ? (
                  <>
                    <LayoutDashboard className="h-3.5 w-3.5" /> Dashboard
                  </>
                ) : (
                  <>
                    <LogIn className="h-3.5 w-3.5" /> Sign In
                  </>
                )}
              </Button>
            </>
          )}

          <Button
            variant="ghost"
            size="icon"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={toggleTheme}
            className="h-9 w-9 rounded-full text-muted-foreground hover:text-foreground"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
      </div>
    </header>
  );
}