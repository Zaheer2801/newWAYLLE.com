import { useState, useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { useSubscription } from '@/hooks/useSubscription';
import PricingDialog from '@/components/rezumy/PricingDialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import {
  FileText,
  User,
  Building2,
  Kanban,
  LayoutDashboard,
  Shield,
  Camera,
  Crown,
  Sparkles,
  LogOut,
  Layers,
  Lock,
  KeyRound,
  Send,
} from 'lucide-react';
import { AppView } from '@/types/resume';

export default function SidebarNavigation() {
  const { view, setView, session, signOut, historyRecords, candidateProfile, updateCandidateProfile } = useApp();
  const { subscription, isPremium, refetch: refetchSub } = useSubscription(session?.user?.id);
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showPricing, setShowPricing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isDevUnlocked, setIsDevUnlocked] = useState(false);
  const [devModalOpen, setDevModalOpen] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [passcodeError, setPasscodeError] = useState('');
  const [targetDevView, setTargetDevView] = useState<AppView | null>(null);

  const candidateName = candidateProfile.full_name || session?.user?.user_metadata?.full_name || (session?.user?.email ? session.user.email.split('@')[0] : 'Candidate Profile');
  const candidateEmail = candidateProfile.email || session?.user?.email || '';
  const avatarUrl = candidateProfile.avatar_url || '';

  // Clean up any persistent unlock keys so entry ALWAYS requires passcode
  useEffect(() => {
    localStorage.removeItem('pipeline_dev_unlocked');
    sessionStorage.removeItem('pipeline_dev_unlocked');
  }, []);

  useEffect(() => {
    // Check Admin status
    const userId = session?.user?.id;
    if (userId) {
      (supabase as any)
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .eq('role', 'admin')
        .maybeSingle()
        .then(({ data }: any) => setIsAdmin(!!data));
    } else {
      setIsAdmin(false);
    }
  }, [session?.user?.id]);

  const handleNavClick = (viewId: AppView) => {
    if (viewId === 'pipeline-progress') {
      if (!isDevUnlocked) {
        setTargetDevView(viewId);
        setDevModalOpen(true);
        return;
      }
    } else {
      // Instantly re-lock when navigating away to any other tab
      setIsDevUnlocked(false);
    }
    setView(viewId);
  };

  const handleUnlockDev = () => {
    const validPasscodes = ['522601'];
    if (validPasscodes.includes(passcode.trim())) {
      setIsDevUnlocked(true);
      toast({
        title: 'Developer Mode Unlocked! 🔓',
        description: 'Access granted for this session. Passcode will be required on re-entry.',
      });
      setDevModalOpen(false);
      setPasscode('');
      setPasscodeError('');
      if (targetDevView) setView(targetDevView);
    } else {
      setPasscodeError('Invalid passcode. Please enter the correct passcode.');
    }
  };

  const handleRequestPasscode = () => {
    toast({
      title: 'Passcode Request Submitted! 📩',
      description: 'Your request for developer mode testing access has been sent to the admin team.',
    });
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file type', description: 'Please select an image file.', variant: 'destructive' });
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      updateCandidateProfile((prev) => ({ ...prev, avatar_url: dataUrl }));

      toast({
        title: 'Profile Picture Updated! 📸',
        description: 'Your new avatar has been saved.',
      });
    };
    reader.readAsDataURL(file);
  };

  const navItems: Array<{ id: AppView; label: string; icon: any; badge?: string | number }> = [
    { id: 'dashboard', label: 'Resume Library', icon: FileText },
    { id: 'pipeline-progress', label: 'Pipeline Progress', icon: Layers, badge: 'DEV MODE' },
    { id: 'candidate-profile', label: 'Candidate Profile', icon: User },
    { id: 'watchlist', label: 'Company Watchlist', icon: Building2 },
    { id: 'pipeline', label: 'Application Pipeline', icon: Kanban },
    { id: 'history', label: 'Application History', icon: LayoutDashboard, badge: historyRecords.length > 0 ? historyRecords.length : undefined },
  ];

  if (isAdmin) {
    navItems.push({ id: 'admin', label: 'Admin Panel', icon: Shield });
  }

  const getInitials = (name: string) => {
    if (!name) return 'CP';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <aside className="w-full md:w-64 shrink-0 flex flex-col justify-between bg-card border-r border-border min-h-[calc(100vh-3.5rem)] p-4 space-y-6">
      <div className="space-y-6">
        {/* Profile Picture Upload & Candidate Info Card */}
        <div className="flex flex-col items-center text-center p-4 rounded-2xl bg-gradient-to-b from-primary/10 via-primary/5 to-transparent border border-primary/15 relative group">
          {/* Avatar Container with Upload Hover Overlay */}
          <div className="relative cursor-pointer mb-3" onClick={() => fileInputRef.current?.click()}>
            <Avatar className="h-20 w-20 border-2 border-primary/30 shadow-md ring-4 ring-background transition-transform group-hover:scale-105">
              <AvatarImage src={avatarUrl} alt={candidateName} className="object-cover" />
              <AvatarFallback className="bg-primary/20 text-primary font-bold text-lg">
                {getInitials(candidateName)}
              </AvatarFallback>
            </Avatar>

            {/* Camera Overlay Badge */}
            <div className="absolute bottom-0 right-0 bg-primary text-primary-foreground p-1.5 rounded-full shadow-lg border-2 border-background transition-transform hover:scale-110">
              <Camera className="h-3.5 w-3.5" />
            </div>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleAvatarUpload}
              accept="image/*"
              className="hidden"
            />
          </div>

          <h3 className="font-bold text-foreground text-base truncate max-w-[180px]">
            {candidateName}
          </h3>
          <p className="text-xs text-muted-foreground truncate max-w-[190px] font-mono mt-0.5">
            {candidateEmail || 'Click photo to upload avatar'}
          </p>
        </div>

        {/* Navigation Items List */}
        <div className="space-y-1">
          <p className="px-3 py-1.5 text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
            Menu Navigation
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = view === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-colors ${
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-md font-semibold'
                    : 'font-medium text-muted-foreground hover:text-foreground hover:bg-accent/60'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${isActive ? 'text-primary-foreground' : 'text-muted-foreground'}`} />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <Badge
                    variant={isActive ? 'outline' : 'secondary'}
                    className={`text-[10px] px-1.5 py-0.5 ${isActive ? 'border-primary-foreground/40 text-primary-foreground' : ''}`}
                  >
                    {item.badge}
                  </Badge>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Upgrade Premium Box at Bottom */}
      <div className="space-y-3 pt-4 border-t border-border">
        <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 via-purple-500/10 to-primary/15 border border-amber-500/30 text-center space-y-2 relative overflow-hidden">
          <div className="flex justify-center">
            <div className="h-9 w-9 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Crown className="h-5 w-5" />
            </div>
          </div>
          <h4 className="font-bold text-sm text-foreground">
            {isPremium ? 'Pro Subscription' : 'Upgrade Premium'}
          </h4>
          <p className="text-xs text-muted-foreground">
            {isPremium ? 'Unlimited resume tailoring unlocked!' : 'Elevate your reach with unlimited resumes & AI matching.'}
          </p>
          <Button
            size="sm"
            onClick={() => setShowPricing(true)}
            className="w-full bg-gradient-to-r from-amber-500 to-primary hover:from-amber-600 hover:to-primary/90 text-white shadow-md text-xs font-semibold gap-1.5 mt-1"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isPremium ? 'Manage Plan' : 'Upgrade Now'}
          </Button>
        </div>

        {session && (
          <Button
            variant="ghost"
            size="sm"
            onClick={signOut}
            className="w-full justify-start text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10 gap-2"
          >
            <LogOut className="h-4 w-4" /> Sign Out
          </Button>
        )}
      </div>

      <PricingDialog open={showPricing} onOpenChange={setShowPricing} onSuccess={refetchSub} />

      {/* Developer Mode Passcode Modal */}
      <Dialog open={devModalOpen} onOpenChange={setDevModalOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader className="space-y-2 text-center sm:text-left">
            <div className="h-12 w-12 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center mb-1 mx-auto sm:mx-0 border border-amber-500/30">
              <Lock className="h-6 w-6" />
            </div>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              Pipeline Progress (Developer Mode)
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
              This batch pipeline feature is currently in Developer Mode for internal admin testing. Enter the testing passcode to unlock, or submit a request for access.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-primary" /> Enter Developer Passcode
              </label>
              <Input
                type="password"
                placeholder="Enter developer passcode"
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  setPasscodeError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleUnlockDev();
                }}
                className="h-10 text-sm"
              />
              {passcodeError && <p className="text-xs font-medium text-destructive mt-1">{passcodeError}</p>}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <Button
                type="button"
                onClick={handleUnlockDev}
                className="flex-1 font-bold text-xs gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <Lock className="h-3.5 w-3.5" /> Unlock Developer Access
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={handleRequestPasscode}
                className="text-xs font-semibold gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
              >
                <Send className="h-3.5 w-3.5" /> Request Passcode
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </aside>
  );
}
