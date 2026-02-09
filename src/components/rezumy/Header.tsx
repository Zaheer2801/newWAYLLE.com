import { FileText, ArrowLeft, LogOut, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';

const viewLabels: Record<string, string> = {
  dashboard: 'Resume Library',
  'resume-review': 'Resume Review',
  'job-intake': 'Job Details',
  matching: 'Resume Matching',
  editor: 'Resume Editor',
  preview: 'Preview & Download',
  history: 'Application History',
};

export default function Header() {
  const { view, setView, session, signOut } = useApp();
  const showBack = view !== 'home';

  return (
    <header className={`sticky top-0 z-50 border-b backdrop-blur-md ${view === 'home' ? 'bg-transparent border-transparent absolute w-full' : 'bg-card/80'}`}>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <div className="flex items-center gap-3">
          {showBack && (
            <Button variant="ghost" size="icon" onClick={() => {
              const back: Record<string, string> = { dashboard: 'home', 'resume-review': 'dashboard', 'job-intake': 'dashboard', matching: 'job-intake', editor: 'matching', preview: 'editor', history: 'dashboard' };
              setView((back[view] || 'home') as any);
            }}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView('home')}>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
              <FileText className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className={`text-xl font-bold tracking-tight ${view === 'home' ? 'text-white' : 'text-foreground'}`}>ProudCV</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {view !== 'home' && <span className="text-sm font-medium text-muted-foreground hidden sm:block">{viewLabels[view]}</span>}
          {session ? (
            <div className="flex items-center gap-2">
              {view !== 'history' && view !== 'home' && (
                <Button variant="ghost" size="sm" onClick={() => setView('history')} className="gap-1 text-muted-foreground">
                  <LayoutDashboard className="h-4 w-4" /> History
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={signOut} className={`gap-1 ${view === 'home' ? 'text-white/70 hover:text-white hover:bg-white/10' : 'text-muted-foreground'}`}>
                <LogOut className="h-4 w-4" /> Sign Out
              </Button>
            </div>
          ) : view === 'home' ? null : null}
        </div>
      </div>
    </header>
  );
}
