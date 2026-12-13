import { useState, useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { getFunctionErrorMessage } from '@/lib/functionError';
import { extractTextFromFile } from '@/lib/pdfTextExtractor';
import { CandidateProfile, Resume, ResumeContent } from '@/types/resume';
import {
  User,
  Briefcase,
  Upload,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
  Loader2,
  ShieldCheck,
  FileText,
  Building2,
  Globe,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import mammoth from 'mammoth';

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs`;

interface CandidateOnboardingModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onComplete?: () => void;
}

export default function CandidateOnboardingModal({
  open,
  onOpenChange,
  onComplete,
}: CandidateOnboardingModalProps) {
  const { session, resumes, addResume, setIsAiLoading, updateCandidateProfile } = useApp();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Profile Form State
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [targetJobTitle, setTargetJobTitle] = useState('');

  const [yearsOfExp, setYearsOfExp] = useState<number>(5);
  const [visaStatus, setVisaStatus] = useState<string>('US Citizen / Green Card');
  const [sponsorshipRequired, setSponsorshipRequired] = useState<boolean>(false);
  const [bio, setBio] = useState('');

  // Resume Upload State
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  // Pre-fill email from session on mount
  useEffect(() => {
    if (session?.user?.email) {
      setEmail(session.user.email);
      if (!fullName) {
        setFullName(session.user.user_metadata?.full_name || session.user.email.split('@')[0]);
      }
    }

    const userId = session?.user?.id || 'guest';
    const saved = localStorage.getItem(`candidate_profile_${userId}`);
    if (saved) {
      try {
        const parsed: CandidateProfile = JSON.parse(saved);
        if (parsed.full_name) setFullName(parsed.full_name);
        if (parsed.phone) setPhone(parsed.phone);
        if (parsed.current_location) setLocation(parsed.current_location);
        if (parsed.target_job_title) setTargetJobTitle(parsed.target_job_title);
        if (parsed.years_of_experience) setYearsOfExp(parsed.years_of_experience);
        if (parsed.visa_status) setVisaStatus(parsed.visa_status);
        if (parsed.sponsorship_required !== undefined) setSponsorshipRequired(parsed.sponsorship_required);
        if (parsed.bio) setBio(parsed.bio);
      } catch {
        // ignore invalid cached onboarding JSON
      }
    }
  }, [session, open]);



  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setIsUploading(true);
    toast({ title: 'Extracting Master Resume...', description: 'Parsing your resume content.' });

    let text = '';
    try {
      text = await extractTextFromFile(file);
    } catch (err: any) {
      toast({ title: 'Could not read file', description: err.message || 'Please upload a readable PDF or DOCX file.', variant: 'destructive' });
      setIsUploading(false);
      return;
    }

    if (!text || text.trim().length < 20) {
      toast({ title: 'Could not read file', description: 'Please upload a readable PDF or DOCX file.', variant: 'destructive' });
      setIsUploading(false);
      return;
    }

    const filename = file.name.replace(/\.\w+$/, '').replace(/[_-]/g, ' ');
    try {
      const { data, error, response } = await supabase.functions.invoke('extract-resume', { body: { text } });

      const newResume: Resume = {
        id: `resume-${Date.now()}`,
        filename,
        uploadDate: new Date().toISOString().split('T')[0],
        fileSize: '—',
        lastModified: new Date().toISOString().split('T')[0],
        content: (data as ResumeContent) || {
          name: fullName || 'Candidate Name',
          email: email || 'candidate@example.com',
          phone: phone || '',
          location: location || '',
          linkedin: '',
          summary: text.slice(0, 200),
          experience: [],
          education: [],
          skills: [{ category: 'Core', skills: ['Professional'] }],
          certifications: [],
        },
      };

      addResume(newResume);
      setUploadedFileName(file.name);
      toast({ title: 'Master Resume Uploaded! 📄', description: `${filename} added to your Resume Library.` });
    } catch (err: any) {
      // Raw text WAS extracted successfully above — only the AI structuring
      // call failed, so fall back to a minimal resume record rather than
      // losing the upload entirely.
      const newResume: Resume = {
        id: `resume-${Date.now()}`,
        filename,
        uploadDate: new Date().toISOString().split('T')[0],
        fileSize: '—',
        lastModified: new Date().toISOString().split('T')[0],
        content: {
          name: fullName || 'Candidate Name',
          email: email || 'candidate@example.com',
          phone: phone || '',
          location: location || '',
          linkedin: '',
          summary: text.slice(0, 200),
          experience: [],
          education: [],
          skills: [{ category: 'Core', skills: ['Professional'] }],
          certifications: [],
        },
      };
      addResume(newResume);
      setUploadedFileName(file.name);
      toast({ title: 'Resume Parsing Warning', description: 'Uploaded with limited details — you can edit them later.', variant: 'default' });
    } finally {
      setIsUploading(false);
    }
  };

  const saveProfileData = () => {
    updateCandidateProfile((prev) => ({
      ...prev,
      full_name: fullName || 'Candidate',
      email: email || '',
      phone: phone || '',
      visa_status: visaStatus,
      sponsorship_required: sponsorshipRequired,
      years_of_experience: yearsOfExp,
      current_location: location,
      target_job_title: targetJobTitle || 'Software Engineer',
      bio,
    }));
  };

  const handleFinishOnboarding = () => {
    const userId = session?.user?.id || 'guest';
    localStorage.setItem(`candidate_onboarding_completed_${userId}`, 'true');
    saveProfileData();
    toast({
      title: 'Welcome to Waylle!',
      description: 'Your profile and preferences have been saved. Ready to tailor resumes.',
    });
    onOpenChange(false);
    if (onComplete) onComplete();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-6 sm:p-8">
        {/* Step Progress Bar */}
        <div className="space-y-3 pb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Badge className="bg-primary/20 text-primary hover:bg-primary/30 border-0 text-[10px] font-bold">
                STEP {step} OF 3
              </Badge>
              <h2 className="text-lg font-bold text-foreground">Welcome Candidate Setup</h2>
            </div>
            <span className="text-xs font-mono font-semibold text-muted-foreground">
              {step === 1 ? '33%' : step === 2 ? '66%' : '100%'}
            </span>
          </div>
          <Progress value={step === 1 ? 33 : step === 2 ? 66 : 100} className="h-1.5" />
        </div>

        {/* STEP 1: Basic Details & Target Job Titles */}
        {step === 1 && (
          <div className="space-y-4 pt-2">
            <DialogHeader className="p-0">
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <User className="h-5 w-5 text-primary" /> Profile Details & Target Roles
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Enter your basic contact information and primary target job title so we can personalize your AI resume outputs.
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Full Name</label>
                <Input
                  placeholder="e.g. Zaheer Abbas Shaik"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Email Address</label>
                <Input
                  placeholder="name@domain.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Phone Number</label>
                <Input
                  placeholder="+1 (555) 019-2834"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Current Location</label>
                <Input
                  placeholder="e.g. San Jose, CA"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1 pt-1">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Briefcase className="h-3.5 w-3.5 text-primary" /> Primary Target Job Title
              </label>
              <Input
                placeholder="e.g. Senior SAP Logistics Lead, Cloud DevOps SRE, Product Manager"
                value={targetJobTitle}
                onChange={(e) => setTargetJobTitle(e.target.value)}
                className="h-9 text-xs"
              />
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-border">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleFinishOnboarding}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Skip for now
              </Button>

              <Button
                type="button"
                onClick={() => setStep(2)}
                className="text-xs font-semibold gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                Next: Experience & Visa <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: Experience & Work Authorization */}
        {step === 2 && (
          <div className="space-y-4 pt-2">
            <DialogHeader className="p-0">
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" /> Experience & Work Authorization
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Set your total years of professional experience and visa status to automate job eligibility checking.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 p-4 rounded-xl bg-accent/40 border border-border">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-foreground">Total Years of Professional Experience</label>
                <Badge className="bg-primary text-primary-foreground font-mono text-xs">{yearsOfExp} Years</Badge>
              </div>
              <div className="flex gap-2 flex-wrap">
                {[1, 2, 3, 5, 7, 10, 12, 15].map((y) => (
                  <Button
                    key={y}
                    type="button"
                    size="sm"
                    variant={yearsOfExp === y ? 'default' : 'outline'}
                    onClick={() => setYearsOfExp(y)}
                    className="h-7 text-xs px-2.5 flex-1 min-w-[36px]"
                  >
                    {y}y
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground">Visa / Work Authorization Status</label>
                <Select value={visaStatus} onValueChange={setVisaStatus}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="US Citizen / Green Card" className="text-xs">
                      🇺🇸 US Citizen / Permanent Resident (GC)
                    </SelectItem>
                    <SelectItem value="H1B / OPT / EAD" className="text-xs">
                      🌐 H1B / OPT / EAD Visa Holder
                    </SelectItem>
                    <SelectItem value="Need Sponsorship" className="text-xs">
                      💼 Require Visa Sponsorship
                    </SelectItem>
                    <SelectItem value="No Restriction" className="text-xs">
                      ✅ Authorized to work with no restriction
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl border border-border bg-card">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-foreground">Require Visa Sponsorship?</p>
                  <p className="text-[11px] text-muted-foreground">Flag roles that exclude sponsorship</p>
                </div>
                <Switch checked={sponsorshipRequired} onCheckedChange={setSponsorshipRequired} />
              </div>
            </div>

            <div className="flex justify-between pt-4 border-t border-border">
              <Button type="button" variant="outline" size="sm" onClick={() => setStep(1)} className="text-xs gap-1">
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </Button>
              <Button
                type="button"
                onClick={() => setStep(3)}
                className="text-xs font-semibold gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90"
              >
                Next: Master Resume Upload <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: Master Resume Upload & Complete */}
        {step === 3 && (
          <div className="space-y-4 pt-2">
            <DialogHeader className="p-0">
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" /> Master Resume & Library Setup
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Upload your primary master resume (PDF or DOCX). This will seed your Resume Library for 1-click ATS tailoring.
              </DialogDescription>
            </DialogHeader>

            <Card className="p-6 border-dashed border-2 border-primary/30 flex flex-col items-center justify-center text-center space-y-3 bg-primary/5">
              <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                <Upload className="h-6 w-6" />
              </div>

              <div>
                <p className="text-xs font-bold text-foreground">
                  {uploadedFileName ? `Uploaded: ${uploadedFileName}` : 'Drag & drop or click to upload master resume'}
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Supports PDF and DOCX files</p>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => fileRef.current?.click()}
                  disabled={isUploading}
                  className="text-xs gap-1.5"
                >
                  {isUploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  {uploadedFileName ? 'Choose Another File' : 'Select Resume File'}
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.docx,.doc,.txt"
                  className="hidden"
                  onChange={(e) => handleFileUpload(e.target.files)}
                />
              </div>

              {uploadedFileName && (
                <Badge className="bg-emerald-500 text-white font-semibold text-[11px] gap-1 mt-2">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Resume Ready in Library
                </Badge>
              )}
            </Card>

            <div className="flex justify-between pt-4 border-t border-border">
              <Button type="button" variant="outline" size="sm" onClick={() => setStep(2)} className="text-xs gap-1">
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </Button>
              <Button
                type="button"
                onClick={handleFinishOnboarding}
                className="text-xs font-bold gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Sparkles className="h-4 w-4 text-amber-300 fill-amber-300" /> Complete Setup & Enter Dashboard
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
