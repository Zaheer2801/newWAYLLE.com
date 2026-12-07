import { useState, useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { useSubscription } from '@/hooks/useSubscription';
import PricingDialog from '@/components/rezumy/PricingDialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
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
} from 'lucide-react';
import { AppView } from '@/types/resume';

export default function SidebarNavigation() {
  const { view, setView, session, signOut, historyRecords, candidateProfile, updateCandidateProfile } = useApp();
  const { subscription, isPremium, refetch: refetchSub } = useSubscription(session?.user?.id);
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [showPricing, setShowPricing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const candidateName = candidateProfile.full_name || session?.user?.user_metadata?.full_name || (session?.user?.email ? session.user.email.split('@')[0] : 'Candidate Profile');
  const candidateEmail = candidateProfile.email || session?.user?.email || '';
  const avatarUrl = candidateProfile.avatar_url || '';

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
    setView(viewId);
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
    { id: 'dashboard', label: 'Command Center', icon: FileText },
    { id: 'pipeline-progress', label: 'Batch Studio', icon: Layers, badge: 'BATCH' },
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
        <div className="p-4 rounded-2xl bg-[#7569DE]/10 border border-[#7569DE]/25 text-center space-y-2 relative overflow-hidden">
          <div className="flex justify-center">
            <div className="h-9 w-9 rounded-full bg-[#FFA046]/20 text-[#b55e0d] dark:text-[#FFA046] flex items-center justify-center">
              <Crown className="h-5 w-5" />
            </div>
          </div>
          <h4 className="font-display font-bold text-sm text-foreground">
            {isPremium ? 'Pro Subscription' : 'Upgrade Credits'}
          </h4>
          <p className="text-xs text-muted-foreground">
            {isPremium ? 'Unlimited resume tailoring unlocked!' : 'Get one-time credit packs & 100 tracked companies.'}
          </p>
          <Button
            size="sm"
            onClick={() => setShowPricing(true)}
            className="w-full bg-[#7569DE] hover:bg-[#6558d3] text-white text-xs font-semibold gap-1.5 mt-1 rounded-full"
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
    </aside>
  );
}
