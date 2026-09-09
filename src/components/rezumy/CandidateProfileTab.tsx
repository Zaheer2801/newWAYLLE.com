import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { useApp } from '@/context/AppContext';
import { supabase } from '@/integrations/supabase/client';
import { User, Mail, Phone, Linkedin, Github, Globe, ShieldCheck, Briefcase, Sparkles, Save, CheckCircle2, Camera, ArrowLeft } from 'lucide-react';
import { CandidateProfile, JobDescription } from '@/types/resume';

const DEFAULT_PROFILE: CandidateProfile = {
  full_name: '',
  email: '',
  phone: '',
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
  const { session, resumes, currentJob, setView } = useApp();
  const { toast } = useToast();
  const [profile, setProfile] = useState<CandidateProfile>(DEFAULT_PROFILE);
  const [saving, setSaving] = useState(false);
  const [activeJob, setActiveJob] = useState<JobDescription | null>(currentJob || null);

  useEffect(() => {
    if (!activeJob) {
      const stored = sessionStorage.getItem('active_job_intake');
      if (stored) {
        try {
          setActiveJob(JSON.parse(stored));
        } catch (e) {}
      }
    } else {
      setActiveJob(currentJob);
    }
  }, [currentJob]);

  // Load candidate profile from localStorage or Supabase on mount
  useEffect(() => {
    const savedLocal = localStorage.getItem(`candidate_profile_${session?.user?.id || 'guest'}`);
    if (savedLocal) {
      try {
        setProfile(JSON.parse(savedLocal));
        return;
      } catch (e) {
        console.error('Failed to parse local profile:', e);
      }
    }

    // Pre-fill email from session if available
    if (session?.user?.email) {
      setProfile(prev => ({
        ...prev,
        email: prev.email || session.user.email || '',
        full_name: prev.full_name || session.user.user_metadata?.full_name || '',
      }));
    }
  }, [session]);

  const handleChange = (field: keyof CandidateProfile, value: any) => {
    setProfile(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // 1. Save to local storage
      const key = `candidate_profile_${session?.user?.id || 'guest'}`;
      localStorage.setItem(key, JSON.stringify(profile));

      // 2. Save to Supabase profiles / metadata if session exists
      if (session?.user?.id) {
        await (supabase as any).from('profiles').upsert({
          user_id: session.user.id,
          full_name: profile.full_name,
          email: profile.email,
          updated_at: new Date().toISOString(),
        });
      }

      toast({
        title: 'Candidate Profile Saved! 🎉',
        description: 'Your profile details have been updated successfully.',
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
      setProfile(prev => ({
        ...prev,
        full_name: firstResume.name || prev.full_name,
        email: firstResume.email || prev.email,
        phone: firstResume.phone || prev.phone,
        linkedin_url: firstResume.links?.linkedin || prev.linkedin_url,
        github_url: firstResume.links?.github || prev.github_url,
        portfolio_url: firstResume.links?.website || prev.portfolio_url,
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
      const userId = session?.user?.id || 'guest';
      
      localStorage.setItem(`candidate_avatar_${userId}`, dataUrl);
      setProfile(prev => ({ ...prev, avatar_url: dataUrl }));
      window.dispatchEvent(new Event('avatarUpdated'));

      toast({
        title: 'Profile Photo Uploaded! 📸',
        description: 'Your new picture has been updated across your profile.',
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

      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-5 rounded-2xl border border-primary/20">
        <div>
          <div className="flex items-center gap-2">
            <User className="h-6 w-6 text-primary" />
            <h2 className="text-2xl font-bold text-foreground">Candidate Profile</h2>
            <Badge variant="secondary" className="font-semibold">
              {completeness}% Complete
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Store candidate contact, links, visa status, and experience for automatic resume tailoring.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <input
              type="file"
              id="profile-photo-input"
              accept="image/*"
              onChange={handleDirectPhotoUpload}
              className="hidden"
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => document.getElementById('profile-photo-input')?.click()}
              className="gap-1.5 text-xs border-primary/30 text-primary hover:bg-primary/10"
            >
              <Camera className="h-4 w-4" /> Upload Photo
            </Button>
          </div>

          {resumes.length > 0 && (
            <Button variant="outline" size="sm" onClick={autoFillFromResume} className="gap-1.5 text-xs">
              <Sparkles className="h-4 w-4 text-amber-500" /> Auto-Fill
            </Button>
          )}

          <Button onClick={handleSave} disabled={saving} className="gap-2">
            <Save className="h-4 w-4" /> {saving ? 'Saving...' : 'Save Profile'}
          </Button>
        </div>
      </div>

      {/* Main Profile Form */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Section 1: Contact Information */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <User className="h-4 w-4 text-primary" /> Personal & Contact Info
            </CardTitle>
            <CardDescription className="text-xs">Primary contact details for applications</CardDescription>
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
                  onChange={e => handleChange('full_name', e.target.value)}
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
                  onChange={e => handleChange('email', e.target.value)}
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
                  onChange={e => handleChange('phone', e.target.value)}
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
                onChange={e => handleChange('current_location', e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Online Profiles & Links */}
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
                  onChange={e => handleChange('linkedin_url', e.target.value)}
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
                  onChange={e => handleChange('github_url', e.target.value)}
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
                  onChange={e => handleChange('portfolio_url', e.target.value)}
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
                  onChange={e => handleChange('target_job_title', e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Work Authorization & Visa Status */}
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
              <Select value={profile.visa_status} onValueChange={v => handleChange('visa_status', v)}>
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
                onChange={e => handleChange('years_of_experience', parseInt(e.target.value) || 0)}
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
                  onCheckedChange={checked => handleChange('sponsorship_required', checked)}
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
                onChange={e => handleChange('bio', e.target.value)}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end gap-3 pt-2">
        <Button onClick={handleSave} disabled={saving} size="lg" className="gap-2">
          <CheckCircle2 className="h-5 w-5" /> Save Candidate Profile
        </Button>
      </div>
    </div>
  );
}
