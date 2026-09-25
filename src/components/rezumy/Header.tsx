import { useState, useEffect } from 'react';
import { ArrowLeft, LogOut, LayoutDashboard, Sun, Moon, Crown, Shield, Building2, Kanban, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';
import { useTheme } from '@/components/ThemeProvider';
import { FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

const viewLabels: Record<string, string> = {
  dashboard: 'Resume Library',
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

export default function Header() {
  const { view, setView, session, signOut } = useApp();
  const { theme, toggleTheme } = useTheme();
  const [isAdmin, setIsAdmin] = useState(false);
  const showBack = view !== 'home';
  const isHome = view === 'home';

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) { setIsAdmin(false); return; }
    (supabase as any).from('user_roles')
      .select('role')
      .eq('user_id', userId)
      .eq('role', 'admin')
      .maybeSingle()
      .then(({ data }: any) => setIsAdmin(!!data));
  }, [session?.user?.id]);

  return (
    <header className="sticky top-0 z-50 border-b backdrop-blur-md bg-card/80 border-border">
      <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between px-3 sm:px-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {showBack && (
            <Button variant="ghost" size="icon" aria-label="Go back" className="shrink-0 h-8 w-8 sm:h-9 sm:w-9" onClick={() => {
              const back: Record<string, string> = { dashboard: 'home', 'candidate-profile': 'dashboard', 'resume-review': 'dashboard', 'job-intake': 'dashboard', matching: 'job-intake', editor: 'matching', preview: 'editor', history: 'dashboard', admin: 'dashboard', watchlist: 'dashboard', pipeline: 'dashboard' };
              setView((back[view] || 'home') as any);
            }}>
              <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
          )}
          <div className="flex items-center gap-2 cursor-pointer shrink-0" onClick={() => setView('home')}>
            <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center">
              <FileText className="h-4 w-4 sm:h-5 sm:w-5 text-white" />
            </div>
            <span className="text-lg sm:text-xl font-bold tracking-tight text-foreground">ProudCV</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {view !== 'home' && (
            <span className="text-sm font-semibold text-foreground hidden sm:inline-block bg-muted/60 px-3 py-1 rounded-full border border-border">
              {viewLabels[view] || 'Dashboard'}
            </span>
          )}

          <Button
            variant="ghost"
            size="icon"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={toggleTheme}
            className="h-8 w-8 sm:h-9 sm:w-9 text-muted-foreground"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 sm:h-5 sm:w-5" /> : <Moon className="h-4 w-4 sm:h-5 sm:w-5" />}
          </Button>
        </div>
      </div>
    </header>
  );
}