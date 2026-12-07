import { useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { WaylleLogo } from './WaylleLogo';

export default function Footer() {
  const navigate = useNavigate();
  const { setView, view } = useApp();

  const goToSection = (sectionId: string) => {
    if (view !== 'home') {
      setView('home');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <footer className="relative py-8 bg-background border-t border-border">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <WaylleLogo size={26} />
            <span className="font-display text-sm font-bold text-foreground">waylle</span>
            <span className="text-xs text-muted-foreground ml-1">
              • <span className="text-[#FE6845] font-medium">waylle.com</span>
            </span>
          </div>

          <nav className="flex flex-wrap items-center justify-center gap-5 text-xs text-muted-foreground" aria-label="Footer navigation">
            <button type="button" onClick={() => goToSection('features')} className="hover:text-foreground transition-colors">
              Features
            </button>
            <button type="button" onClick={() => goToSection('how-it-works')} className="hover:text-foreground transition-colors">
              How It Works
            </button>
            <button type="button" onClick={() => goToSection('pricing')} className="hover:text-foreground transition-colors">
              Pricing
            </button>
            <button type="button" onClick={() => setView('dashboard')} className="hover:text-foreground transition-colors">
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin-login')}
              className="text-muted-foreground/60 hover:text-foreground transition-colors"
            >
              Admin
            </button>
          </nav>
        </div>

        <div className="border-t border-border/50 pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-muted-foreground/50">
          <p>AI-powered resume tailoring, career page monitoring, and application tracking.</p>
          <p>Results may vary. Please verify important information.</p>
        </div>
      </div>
    </footer>
  );
}
