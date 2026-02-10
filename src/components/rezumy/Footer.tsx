import { useNavigate } from 'react-router-dom';

export default function Footer() {
  const navigate = useNavigate();

  return (
    <footer className="relative py-6 bg-[hsl(220,25%,6%)] border-t border-white/5">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 flex flex-col items-center gap-3">
        <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-white/30">
            Powered by <span className="text-emerald-400/60 font-medium">waylle</span>
          </p>
          <button
            onClick={() => navigate('/admin-login')}
            className="text-xs text-white/20 hover:text-white/40 transition-colors"
          >
            Admin
          </button>
        </div>
        <p className="text-[10px] text-white/20 text-center">
          AI can make mistakes. Please verify important information.
        </p>
      </div>
    </footer>
  );
}
