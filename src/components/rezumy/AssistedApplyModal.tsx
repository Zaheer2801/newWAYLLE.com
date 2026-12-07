import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Copy, Check, ExternalLink, Puzzle, Zap, Download, CheckCircle2, ClipboardList, MessageCircleQuestion, RefreshCw } from 'lucide-react';
import { CandidateProfile, JobDescription, ResumeContent } from '@/types/resume';
import { useToast } from '@/hooks/use-toast';
import { buildAutofillPayload, useWaylleExtensionBridge } from '@/lib/extensionBridge';

interface AssistedApplyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: CandidateProfile;
  resume?: ResumeContent | null;
  job?: JobDescription | null;
  jobTitleFallback?: string;
  companyFallback?: string;
  jobUrlFallback?: string | null;
  coverLetter?: string | null;
  onMarkApplied?: () => Promise<void> | void;
}

export default function AssistedApplyModal({
  open,
  onOpenChange,
  profile,
  resume,
  job,
  jobTitleFallback,
  companyFallback,
  jobUrlFallback,
  coverLetter,
  onMarkApplied,
}: AssistedApplyModalProps) {
  const { toast } = useToast();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [markingApplied, setMarkingApplied] = useState(false);
  const { extensionConnected, syncToExtension } = useWaylleExtensionBridge();

  const payloadObj = useMemo(() => buildAutofillPayload(profile, resume, coverLetter), [profile, resume, coverLetter]);
  const fullName = payloadObj.fullName;
  const firstName = payloadObj.firstName;
  const lastName = payloadObj.lastName;
  const email = payloadObj.email;
  const phone = payloadObj.phone;
  const location = payloadObj.location;
  const linkedin = payloadObj.linkedin;
  const github = payloadObj.github;
  const portfolio = payloadObj.portfolio;
  const summary = payloadObj.summary;
  const targetCompany = job?.company || companyFallback || 'this company';
  const targetRole = job?.title || jobTitleFallback || profile.target_job_title || 'this role';
  const targetUrl = job?.url || jobUrlFallback || '';

  useEffect(() => {
    if (open && extensionConnected) {
      syncToExtension(payloadObj);
    }
  }, [open, extensionConnected, payloadObj, syncToExtension]);

  const fields = [
    { key: 'full_name', label: 'Full Name', value: fullName },
    { key: 'first_name', label: 'First Name', value: firstName },
    { key: 'last_name', label: 'Last Name', value: lastName },
    { key: 'email', label: 'Email', value: email },
    { key: 'phone', label: 'Phone', value: phone },
    { key: 'location', label: 'Location', value: location },
    { key: 'linkedin', label: 'LinkedIn URL', value: linkedin },
    { key: 'github', label: 'GitHub URL', value: github },
    { key: 'portfolio', label: 'Portfolio / Website', value: portfolio },
    { key: 'experience', label: 'Years of Experience', value: String(profile.years_of_experience || 0) },
    { key: 'work_auth', label: 'Work Authorization', value: profile.visa_status === 'us_citizen' ? 'US Citizen' : profile.visa_status },
    { key: 'sponsorship', label: 'Requires Sponsorship?', value: profile.sponsorship_required ? 'Yes' : 'No' },
  ].filter((f) => f.value);

  const screeningAnswers = [
    {
      question: 'Are you legally authorized to work in the country for this role?',
      answer: profile.sponsorship_required
        ? 'Currently authorized; may require future visa sponsorship.'
        : 'Yes, I am authorized to work without sponsorship.',
    },
    {
      question: `Why are you interested in ${targetCompany} and the ${targetRole} position?`,
      answer: `I'm excited about ${targetCompany}'s work and how it aligns with my ${profile.years_of_experience || 3}+ years of experience. My background in ${(job?.skills || []).slice(0, 3).join(', ') || 'delivering measurable product and engineering outcomes'} maps directly to the core goals of the ${targetRole} role.`,
    },
    {
      question: 'What is your professional summary / elevator pitch?',
      answer: summary || `Experienced ${targetRole} focused on delivering measurable impact and cross-functional execution.`,
    },
  ];

  const extensionPayload = useMemo(() => JSON.stringify(payloadObj, null, 2), [payloadObj]);

  const copyValue = (key: string, value: string, label: string) => {
    navigator.clipboard.writeText(value);
    if (key === 'ext-json' || key === 'ext-json-tab') {
      syncToExtension(payloadObj);
    }
    setCopiedKey(key);
    toast({ title: `${label} copied` });
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleOpenAndMark = async () => {
    if (targetUrl) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    }
    if (onMarkApplied) {
      setMarkingApplied(true);
      try {
        await onMarkApplied();
      } finally {
        setMarkingApplied(false);
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <Zap className="h-5 w-5 text-[#7569DE]" /> Assisted Apply Kit
          </DialogTitle>
          <DialogDescription>
            Autofill ATS forms in seconds for <strong>{targetRole}</strong> at <strong>{targetCompany}</strong> — without handing over your logins or risking bot spam.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="fields" className="pt-2">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="fields" className="gap-1.5 text-xs"><ClipboardList className="h-3.5 w-3.5" /> Quick-Fill Fields</TabsTrigger>
            <TabsTrigger value="screening" className="gap-1.5 text-xs"><MessageCircleQuestion className="h-3.5 w-3.5" /> Screening Q&A</TabsTrigger>
            <TabsTrigger value="extension" className="gap-1.5 text-xs"><Puzzle className="h-3.5 w-3.5" /> Chrome Extension</TabsTrigger>
          </TabsList>

          <TabsContent value="fields" className="space-y-4 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#7569DE]/25 bg-[#7569DE]/5 p-3">
              <div className="text-xs">
                <p className="font-semibold text-foreground">Sync with Waylle Chrome Extension</p>
                <p className="text-muted-foreground">Copy your autofill bundle once, then paste it into the extension popup.</p>
              </div>
              <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => copyValue('ext-json', extensionPayload, 'Extension Autofill Profile')}>
                {copiedKey === 'ext-json' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} Copy Autofill JSON
              </Button>
            </div>

            {fields.length === 0 ? (
              <Card className="p-6 text-center text-xs text-muted-foreground">
                Complete your Candidate Profile to populate 1-click ATS fields here.
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {fields.map((f) => (
                  <div key={f.key} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{f.label}</p>
                      <p className="text-xs font-medium text-foreground truncate">{f.value}</p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Copy ${f.label}`}
                      className="h-7 w-7 shrink-0"
                      onClick={() => copyValue(f.key, f.value, f.label)}
                    >
                      {copiedKey === f.key ? <Check className="h-3.5 w-3.5 text-[#9ECB45]" /> : <Copy className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {coverLetter && (
              <Card className="p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground">Generated Cover Letter Ready</p>
                  <p className="text-xs text-muted-foreground truncate">{coverLetter.slice(0, 100)}...</p>
                </div>
                <Button size="sm" variant="outline" className="shrink-0 text-xs gap-1" onClick={() => copyValue('cl', coverLetter, 'Cover letter')}>
                  {copiedKey === 'cl' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} Copy
                </Button>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="screening" className="space-y-3 pt-3">
            {screeningAnswers.map((item, idx) => (
              <Card key={idx} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-foreground">{item.question}</p>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs gap-1 shrink-0"
                    onClick={() => copyValue(`qa-${idx}`, item.answer, 'Answer')}
                  >
                    {copiedKey === `qa-${idx}` ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} Copy
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.answer}</p>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="extension" className="space-y-4 pt-3">
            <Card className="p-5 space-y-3 border-[#7569DE]/25 bg-[#7569DE]/5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <Badge className="mb-1.5 bg-[#7569DE]/15 text-[#7569DE] border-[#7569DE]/30 text-[10px]">
                    {extensionConnected ? 'Manifest V3 · Auto-Synced' : 'Manifest V3 • Local & Private'}
                  </Badge>
                  <h4 className="font-display text-base font-bold text-foreground">Waylle Assisted Apply Extension</h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Autofills Greenhouse, Lever, Ashby, Workday & standard career forms in 1 click.
                  </p>
                </div>
                <a href="/waylle-extension.zip" download="waylle-extension.zip">
                  <Button size="sm" className="gap-1.5 shrink-0">
                    <Download className="h-4 w-4" /> Download .ZIP
                  </Button>
                </a>
              </div>

              <ol className="list-decimal list-inside space-y-1.5 text-xs text-foreground/85 border-t border-border/50 pt-3">
                <li>Download and unzip <code className="text-[#7569DE] font-semibold">waylle-extension.zip</code>.</li>
                <li>Open <code className="text-[#7569DE] font-semibold">chrome://extensions</code> and enable <strong>Developer mode</strong>.</li>
                <li>Click <strong>Load unpacked</strong>, select the unzipped folder — Waylle syncs automatically (or paste JSON below).</li>
              </ol>

              <div className="pt-1">
                <Button size="sm" variant="outline" className="gap-1.5 text-xs" onClick={() => copyValue('ext-json-tab', extensionPayload, 'Extension Autofill Profile')}>
                  {copiedKey === 'ext-json-tab' ? <Check className="h-3.5 w-3.5" /> : extensionConnected ? <RefreshCw className="h-3.5 w-3.5 text-[#7569DE]" /> : <Copy className="h-3.5 w-3.5" />}
                  {extensionConnected ? 'Sync & Copy Autofill JSON' : 'Copy My Autofill JSON'}
                </Button>
              </div>
            </Card>
          </TabsContent>
        </Tabs>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 mt-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Close</Button>
          <div className="flex flex-wrap gap-2">
            {targetUrl && (
              <a href={targetUrl} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <ExternalLink className="h-3.5 w-3.5" /> Open Posting
                </Button>
              </a>
            )}
            {onMarkApplied && (
              <Button size="sm" onClick={handleOpenAndMark} disabled={markingApplied} className="gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {markingApplied ? 'Saving...' : targetUrl ? 'Open & Mark Applied' : 'Mark as Applied'}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
