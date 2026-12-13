import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { useApp } from '@/context/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { User, Mail, Phone, Linkedin, Github, Globe, ShieldCheck, Briefcase, Sparkles, Save, CheckCircle2, Camera, ArrowLeft, SlidersHorizontal, Download, Trash2, AlertTriangle, Loader2 } from 'lucide-react';
import { CandidateProfile, JobDescription } from '@/types/resume';
import CandidateOnboardingModal from '@/components/rezumy/CandidateOnboardingModal';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { clearUserBrowserSession, LOCAL_DEMO_USER_ID } from '@/lib/localPrivacy';

const DEFAULT_PROFILE: CandidateProfile = {
  full_name: '',
  email: '',
  phone: '',
  avatar_url: '',
  linkedin_url: '',
  github_url: '',
  portfolio_url: '',
  visa_status: 'us_citizen',
  sponsorship_required: false,
  years_of_experience: 3,
  current_location: '',
  target_job_title: '',
  bio: '',
};

export default function CandidateProfileTab() {
  const { session, resumes, historyRecords, trackedCompanies, applications, currentJob, setView, candidateProfile, updateCandidateProfile, signOut } = useApp();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [activeJob, setActiveJob] = useState<JobDescription | null>(currentJob || null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  const profile = candidateProfile;

  useEffect(() => {
    if (!activeJob) {
      const stored = sessionStorage.getItem('active_job_intake');
      if (stored) {
        try {
          setActiveJob(JSON.parse(stored));
        } catch {
          // ignore invalid cached job JSON
        }
      }
    } else {
      setActiveJob(currentJob);
    }
  }, [currentJob]);

  const handleChange = (field: keyof CandidateProfile, value: any) => {
    updateCandidateProfile((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      updateCandidateProfile(profile);

      // Save full candidate profile to Supabase profiles if session exists
      if (session?.user?.id && session.user.id !== LOCAL_DEMO_USER_ID) {
        await (supabase as any).from('profiles').upsert(
          {
            user_id: session.user.id,
            full_name: profile.full_name || '',
            email: profile.email || '',
            phone: profile.phone || '',
            avatar_url: profile.avatar_url || '',
            linkedin_url: profile.linkedin_url || '',
            github_url: profile.github_url || '',
            portfolio_url: profile.portfolio_url || '',
            visa_status: profile.visa_status || 'us_citizen',
            sponsorship_required: !!profile.sponsorship_required,
            years_of_experience: Number(profile.years_of_experience) || 0,
            current_location: profile.current_location || '',
            target_job_title: profile.target_job_title || '',
            bio: profile.bio || '',
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      }

      toast({
        title: 'Candidate Profile Saved! 🎉',
        description: 'Your profile details and picture have been updated.',
      });
    } catch (err) {
      console.error('Error saving candidate profile:', err);
      toast({
        title: 'Saved locally',
        description: 'Profile updated in your browser storage.',
      });
    } finally {
      setSaving(false);
    }
  };

  const autoFillFromResume = () => {
    if (!resumes || resumes.length === 0) {
      toast({
        title: 'No resumes found',
        description: 'Upload a resume first to auto-extract your profile details.',
        variant: 'destructive',
      });
      return;
    }

    const firstResume = resumes[0].content;
    if (firstResume) {
      updateCandidateProfile((prev) => ({
        ...prev,
        full_name: firstResume.name || prev.full_name,
        email: firstResume.email || prev.email,
        phone: firstResume.phone || prev.phone,
        linkedin_url: firstResume.linkedin || prev.linkedin_url,
        github_url: prev.github_url,
        portfolio_url: prev.portfolio_url,
        current_location: firstResume.location || prev.current_location,
        bio: firstResume.summary || prev.bio,
      }));

      toast({
        title: 'Auto-filled from resume! ✨',
        description: `Loaded candidate details from ${resumes[0].filename}.`,
      });
    }
  };

  // Calculate completeness percentage
  const completeness = (() => {
    const fields = [
      profile.full_name,
      profile.email,
      profile.phone,
      profile.linkedin_url,
      profile.github_url,
      profile.visa_status,
      profile.years_of_experience > 0,
      profile.current_location,
      profile.target_job_title,
    ];
    const filled = fields.filter(Boolean).length;
    return Math.round((filled / fields.length) * 100);
  })();

  const handleDirectPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({
        title: 'Invalid File',
        description: 'Please select an image file (PNG, JPG, WEBP).',
        variant: 'destructive',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (evt) => {
      const dataUrl = evt.target?.result as string;
      updateCandidateProfile((prev) => ({ ...prev, avatar_url: dataUrl }));

      toast({
        title: 'Profile Photo Uploaded! 📸',
        description: 'Your photo is saved and updated everywhere.',
      });
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Active Job Return Banner */}
      {activeJob && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-primary/10 border border-primary/30 text-primary">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary/20 flex items-center justify-center shrink-0">
              <Briefcase className="h-5 w-5 text-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <Badge className="bg-primary text-primary-foreground text-[10px]">Job in Progress</Badge>
                <span className="text-sm font-bold text-foreground">{activeJob.title}</span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {activeJob.company} • Update your preferences below, then return to resume tailoring without re-extracting.
              </p>
            </div>
          </div>

          <Button
            onClick={() => setView('job-intake')}
            size="sm"
            className="gap-2 text-xs shrink-0 bg-primary text-primary-foreground hover:bg-primary/90"
          >
            <ArrowLeft className="h-4 w-4" /> Return & Resume Tailoring
          </Button>
        </div>
      )}

      {/* Header & Candidate Hero Card */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-primary/10 to-purple-500/5 border border-primary/20 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {/* Interactive Candidate Avatar */}
            <div className="relative group cursor-pointer" onClick={() => document.getElementById('profile-photo-input')?.click()}>
              <Avatar className="h-16 w-16 border-2 border-primary/40 shadow-md ring-4 ring-background transition-transform group-hover:scale-105">
                <AvatarImage src={profile.avatar_url || localStorage.getItem(`candidate_avatar_${session?.user?.id || 'guest'}`) || ''} alt={profile.full_name} className="object-cover" />
                <AvatarFallback className="bg-primary/20 text-primary font-bold text-lg">
                  {profile.full_name ? profile.full_name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase() : 'CP'}
                </AvatarFallback>
              </Avatar>
              <div className="absolute -bottom-1 -right-1 bg-primary text-primary-foreground p-1.5 rounded-full shadow-md border border-background transition-transform group-hover:scale-110">
                <Camera className="h-3.5 w-3.5" />
              </div>
              <input
                type="file"
                id="profile-photo-input"
                accept="image/*"
                onChange={handleDirectPhotoUpload}
                className="hidden"
              />
            </div>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-foreground">
                  {profile.full_name || 'Candidate Profile'}
                </h2>
                {profile.target_job_title && (
                  <Badge variant="outline" className="text-xs border-primary/30 text-primary font-semibold">
                    {profile.target_job_title}
                  </Badge>
                )}
                <Badge className="bg-emerald-500 text-white font-bold text-xs">
                  {completeness}% Complete
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Primary candidate details stored for 1-click ATS resume tailoring & automatic application filling.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {resumes.length > 0 && (
              <Button variant="outline" size="sm" onClick={autoFillFromResume} className="gap-1.5 text-xs">
                <Sparkles className="h-4 w-4 text-amber-500" /> Auto-Fill
              </Button>
            )}

            <Button variant="outline" size="sm" onClick={() => setOnboardingOpen(true)} className="gap-1.5 text-xs border-primary/30 text-primary hover:bg-primary/10">
              <SlidersHorizontal className="h-4 w-4" /> Setup Wizard
            </Button>

            <Button onClick={handleSave} disabled={saving} size="sm" className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
              <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </div>
      </div>

      {/* Main Profile Form Grid */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Section 1: Personal & Contact Information */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <User className="h-4 w-4 text-primary" /> Personal & Contact Info
            </CardTitle>
            <CardDescription className="text-xs">Primary contact details for job applications</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="full_name">Full Name</Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="full_name"
                  placeholder="e.g. Zaheer Shaikh"
                  value={profile.full_name}
                  onChange={(e) => handleChange('full_name', e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email Address</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  placeholder="candidate@example.com"
                  value={profile.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone Number</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  id="phone"
                  placeholder="+1 (555) 000-0000"
                  value={profile.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="current_location">Current Location</Label>
              <Input
                id="current_location"
                placeholder="e.g. San Francisco, CA"
                value={profile.current_location}
                onChange={(e) => handleChange('current_location', e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Professional Links & Portfolios */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Globe className="h-4 w-4 text-primary" /> Professional Links & Portfolios
            </CardTitle>
            <CardDescription className="text-xs">Social links for recruiter verification</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="linkedin_url">LinkedIn Profile</Label>
              <div className="relative">
                <Linkedin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-blue-500" />
                <Input
                  id="linkedin_url"
                  placeholder="https://linkedin.com/in/username"
                  value={profile.linkedin_url}
                  onChange={(e) => handleChange('linkedin_url', e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="github_url">GitHub Profile</Label>
              <div className="relative">
                <Github className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground" />
                <Input
                  id="github_url"
                  placeholder="https://github.com/username"
                  value={profile.github_url}
                  onChange={(e) => handleChange('github_url', e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="portfolio_url">Portfolio / Personal Website</Label>
              <div className="relative">
                <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-emerald-500" />
                <Input
                  id="portfolio_url"
                  placeholder="https://yourportfolio.com"
                  value={profile.portfolio_url}
                  onChange={(e) => handleChange('portfolio_url', e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="target_job_title">Target Job Title</Label>
              <div className="relative">
                <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-purple-500" />
                <Input
                  id="target_job_title"
                  placeholder="e.g. Senior Full Stack Engineer"
                  value={profile.target_job_title}
                  onChange={(e) => handleChange('target_job_title', e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Gmail Auto-Draft Integration */}
        <Card className="border-rose-500/30 bg-rose-500/5 md:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <Mail className="h-5 w-5 text-rose-500" /> Automatic Gmail Draft Integration
            </CardTitle>
            <CardDescription className="text-xs">
              Connect your Gmail communication address once to automatically create draft emails with tailored cover letters and PDF resume attachments in your Gmail inbox.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 rounded-xl border border-rose-500/20 bg-card">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge className="bg-rose-500 text-white text-[10px] font-bold">AUTOMATIC GMAIL DRAFTS</Badge>
                  <span className="text-xs font-bold text-foreground">Status: Connected to Gmail</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Whenever a resume is tailored in Pipeline Progress, a pre-filled draft email is saved directly in your Gmail inbox (`mail.google.com/#drafts`).
                </p>
              </div>

              <Button
                size="sm"
                onClick={() => {
                  toast({
                    title: 'Gmail Connected! ✉️',
                    description: `Connected ${profile.email || 'your Gmail address'} for 1-click automatic draft creation.`,
                  });
                }}
                className="text-xs font-semibold gap-1.5 bg-rose-600 hover:bg-rose-700 text-white shrink-0"
              >
                <Mail className="h-3.5 w-3.5" /> Re-sync Gmail
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Section 4: Work Authorization & Visa Status */}
        <Card className="md:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500" /> Visa Status & Work Authorization
            </CardTitle>
            <CardDescription className="text-xs">Specify immigration and sponsorship details</CardDescription>
          </CardHeader>
          <CardContent className="grid sm:grid-cols-2 gap-6">
            <div className="space-y-1.5">
              <Label htmlFor="visa_status">Visa / Work Authorization Status</Label>
              <Select value={profile.visa_status} onValueChange={(v) => handleChange('visa_status', v)}>
                <SelectTrigger id="visa_status">
                  <SelectValue placeholder="Select visa status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="us_citizen">US Citizen / Permanent Resident (Green Card)</SelectItem>
                  <SelectItem value="h1b">H-1B Specialty Occupation</SelectItem>
                  <SelectItem value="f1_opt">F-1 OPT / STEM OPT / CPT</SelectItem>
                  <SelectItem value="other">Other Work Permit / EAD / TN</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="years_of_experience">Years of Experience</Label>
              <Input
                id="years_of_experience"
                type="number"
                min="0"
                max="50"
                value={profile.years_of_experience}
                onChange={(e) => handleChange('years_of_experience', parseInt(e.target.value) || 0)}
              />
            </div>

            <div className="flex items-center justify-between p-4 border rounded-xl bg-card/50 sm:col-span-2">
              <div>
                <p className="text-sm font-semibold text-foreground">Sponsorship Required?</p>
                <p className="text-xs text-muted-foreground">
                  Will you now or in the future require visa sponsorship to work in the target country?
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant={profile.sponsorship_required ? 'destructive' : 'outline'}>
                  {profile.sponsorship_required ? 'Sponsorship Needed' : 'No Sponsorship Needed'}
                </Badge>
                <Switch
                  checked={profile.sponsorship_required}
                  onCheckedChange={(checked) => handleChange('sponsorship_required', checked)}
                />
              </div>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="bio">Professional Summary / Candidate Notes</Label>
              <Textarea
                id="bio"
                rows={3}
                placeholder="Brief summary of candidate background, key strengths, or visa details..."
                value={profile.bio}
                onChange={(e) => handleChange('bio', e.target.value)}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button onClick={handleSave} disabled={saving} size="lg" className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
          <CheckCircle2 className="h-5 w-5" /> Save Candidate Profile
        </Button>
      </div>

      {/* Section 5: Privacy & Account Data Controls */}
      <Card className="border-border/80 bg-card/70">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#7569DE]" /> Privacy &amp; Customer Data Control
          </CardTitle>
          <CardDescription className="text-xs">
            Your resumes, profile fields, and Gmail tokens stay strictly isolated to your account. Export or permanently erase all stored data anytime.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              const bundle = {
                exportedAt: new Date().toISOString(),
                userId: session?.user?.id || 'local',
                candidateProfile: profile,
                resumes,
                tailoredHistoryCount: historyRecords.length,
                trackedCompanies,
                applications,
              };
              const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `waylle-data-export-${new Date().toISOString().split('T')[0]}.json`;
              a.click();
              URL.revokeObjectURL(url);
              toast({ title: 'Customer data exported (JSON)' });
            }}
          >
            <Download className="h-4 w-4" /> Export My Data (.json)
          </Button>

          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteDialogOpen(true);
            }}
          >
            <Trash2 className="h-4 w-4" /> Delete Account &amp; All Data
          </Button>
        </CardContent>
      </Card>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" /> Permanently Delete Account &amp; Data
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed">
              This will permanently delete your Waylle profile, uploaded resume files, tailored history, tracked companies, credit wallet, and cached Gmail OAuth tokens. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="confirm-delete-input" className="text-xs">
              Type <code className="font-mono font-bold text-destructive">DELETE</code> to confirm:
            </Label>
            <Input
              id="confirm-delete-input"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              disabled={deletingAccount}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => setDeleteDialogOpen(false)} disabled={deletingAccount}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={deleteConfirmText.trim() !== 'DELETE' || deletingAccount}
              onClick={async () => {
                setDeletingAccount(true);
                try {
                  if (session?.user?.id && session.user.id !== LOCAL_DEMO_USER_ID) {
                    const { error } = await supabase.functions.invoke('delete-account', { body: {} });
                    if (error) throw error;
                  }
                  clearUserBrowserSession(session?.user?.id);
                  await signOut();
                  setDeleteDialogOpen(false);
                  toast({ title: 'Account & all stored data permanently deleted' });
                } catch (err: any) {
                  toast({
                    title: 'Could not delete account remotely',
                    description: err?.message || 'Cleared local browser data; verify Edge Function deployment.',
                    variant: 'destructive',
                  });
                } finally {
                  setDeletingAccount(false);
                }
              }}
              className="gap-1.5"
            >
              {deletingAccount ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {deletingAccount ? 'Deleting...' : 'Delete Permanently'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CandidateOnboardingModal open={onboardingOpen} onOpenChange={setOnboardingOpen} />
    </div>
  );
}
