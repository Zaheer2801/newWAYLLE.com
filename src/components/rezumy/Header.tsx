import { FileText, ArrowLeft, LogOut } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';

const viewLabels: Record<string, string> = {
  dashboard: 'Resume Library',
  'job-intake': 'Job Details',
  matching: 'Resume Matching',
  editor: 'Resume Editor',
  preview: 'Preview & Download',
};

export default function Header() {
  const { view, setView } = useApp();
  const showBack = view !== 'home';

  return (
    <header className="sticky top-0 z-50 border-b bg-card/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
        <div className="flex items-center gap-3">
          {showBack && (
            <Button variant="ghost" size="icon" onClick={() => {
              const back: Record<string, string> = { dashboard: 'home', 'job-intake': 'dashboard', matching: 'job-intake', editor: 'matching', preview: 'editor' };
              setView((back[view] || 'dashboard') as any);
            }}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setView('home')}>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
              <FileText className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="text-xl font-bold tracking-tight text-foreground">ProudCV</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-medium text-muted-foreground">{viewLabels[view]}</span>
          <Button variant="ghost" size="sm" onClick={() => supabase.auth.signOut()} className="gap-1 text-muted-foreground">
            <LogOut className="h-4 w-4" /> Sign Out
          </Button>
        </div>
      </div>
    </header>
  );
}
