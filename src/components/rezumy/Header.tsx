import { useState, useEffect } from 'react';
import { ArrowLeft, LogOut, LayoutDashboard, Sun, Moon, Crown, Shield, Building2, Kanban } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';
import { useTheme } from '@/components/ThemeProvider';
import { FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

const viewLabels: Record<string, string> = {
  dashboard: 'Resume Library',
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
    if (!session) { setIsAdmin(false); return; }
    (supabase as any).from('user_roles')
      .select('role')
      .eq('user_id', session.user.id)
      .eq('role', 'admin')
      .maybeSingle()
      .then(({ data }: any) => setIsAdmin(!!data));
  }, [session]);

  return (
    <header className="sticky top-0 z-50 border-b backdrop-blur-md bg-card/80 border-border">
      <div className="mx-auto flex h-14 sm:h-16 max-w-7xl items-center justify-between px-3 sm:px-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {showBack && (
            <Button variant="ghost" size="icon" className="shrink-0 h-8 w-8 sm:h-9 sm:w-9" onClick={() => {
              const back: Record<string, string> = { dashboard: 'home', 'resume-review': 'dashboard', 'job-intake': 'dashboard', matching: 'job-intake', editor: 'matching', preview: 'editor', history: 'dashboard', admin: 'dashboard', watchlist: 'dashboard', pipeline: 'dashboard' };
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
        <div className="flex items-center gap-1 sm:gap-2">
          {view !== 'home' && view !== 'dashboard' && <span className="text-sm font-medium text-muted-foreground hidden md:block">{viewLabels[view]}</span>}

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="h-8 w-8 sm:h-9 sm:w-9 text-muted-foreground"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 sm:h-5 sm:w-5" /> : <Moon className="h-4 w-4 sm:h-5 sm:w-5" />}
          </Button>

          {session && (
            <div className="flex items-center gap-0.5 sm:gap-1">
              {isAdmin && view !== 'admin' && (
                <Button variant="ghost" size="sm" onClick={() => setView('admin')} className="gap-1 text-primary hidden sm:inline-flex">
                  <Shield className="h-4 w-4" /> Admin
                </Button>
              )}
              {isAdmin && view !== 'admin' && (
                <Button variant="ghost" size="icon" onClick={() => setView('admin')} className="text-primary sm:hidden h-8 w-8">
                  <Shield className="h-4 w-4" />
                </Button>
              )}
              {view !== 'watchlist' && view !== 'home' && (
                <Button variant="ghost" size="sm" onClick={() => setView('watchlist')} className="gap-1 text-muted-foreground hidden sm:inline-flex">
                  <Building2 className="h-4 w-4" /> Watchlist
                </Button>
              )}
              {view !== 'watchlist' && view !== 'home' && (
                <Button variant="ghost" size="icon" onClick={() => setView('watchlist')} className="text-muted-foreground sm:hidden h-8 w-8">
                  <Building2 className="h-4 w-4" />
                </Button>
              )}
              {view !== 'pipeline' && view !== 'home' && (
                <Button variant="ghost" size="sm" onClick={() => setView('pipeline')} className="gap-1 text-muted-foreground hidden sm:inline-flex">
                  <Kanban className="h-4 w-4" /> Pipeline
                </Button>
              )}
              {view !== 'pipeline' && view !== 'home' && (
                <Button variant="ghost" size="icon" onClick={() => setView('pipeline')} className="text-muted-foreground sm:hidden h-8 w-8">
                  <Kanban className="h-4 w-4" />
                </Button>
              )}
              {view !== 'history' && view !== 'home' && (
                <Button variant="ghost" size="sm" onClick={() => setView('history')} className="gap-1 text-muted-foreground hidden sm:inline-flex">
                  <LayoutDashboard className="h-4 w-4" /> History
                </Button>
              )}
              {view !== 'history' && view !== 'home' && (
                <Button variant="ghost" size="icon" onClick={() => setView('history')} className="text-muted-foreground sm:hidden h-8 w-8">
                  <LayoutDashboard className="h-4 w-4" />
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={signOut} className="gap-1 hidden sm:inline-flex text-muted-foreground">
                <LogOut className="h-4 w-4" /> Sign Out
              </Button>
              <Button variant="ghost" size="icon" onClick={signOut} className="sm:hidden h-8 w-8 text-muted-foreground">
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}