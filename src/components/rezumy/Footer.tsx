import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';

export default function Footer() {
  return (
    <footer className="border-t bg-card py-4">
      <div className="mx-auto max-w-7xl flex items-center justify-between px-4">
        <p className="text-sm text-muted-foreground">
          Powered by <span className="font-semibold text-primary">waylle</span>
        </p>
        <Link
          to="/admin-login"
          className="flex items-center gap-1 text-xs text-muted-foreground/40 hover:text-muted-foreground transition-colors"
        >
          <Shield className="h-3 w-3" /> Admin
        </Link>
      </div>
    </footer>
  );
}
