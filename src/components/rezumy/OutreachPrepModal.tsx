import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Copy, Check, Mail, MessageSquare, HelpCircle, Sparkles } from 'lucide-react';
import { CandidateProfile, JobDescription, MatchResult, ResumeContent } from '@/types/resume';
import { useToast } from '@/hooks/use-toast';

interface OutreachPrepModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resume: ResumeContent;
  job?: JobDescription | null;
  profile?: CandidateProfile | null;
  match?: MatchResult;
}

export default function OutreachPrepModal({
  open,
  onOpenChange,
  resume,
  job,
  profile,
  match,
}: OutreachPrepModalProps) {
  const { toast } = useToast();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const company = job?.company || 'your team';
  const role = job?.title || profile?.target_job_title || 'the open role';
  const candidateName = profile?.full_name || resume.name || 'Candidate';
  const topSkills = (match?.matchedSkills?.length ? match.matchedSkills : resume.skills.flatMap((s) => s.skills)).slice(0, 4);
  const gapSkills = (match?.missingSkills || []).slice(0, 3);
  const latestExp = resume.experience?.[0];

  const emailSubject = `${role} application — ${candidateName}`;
  const emailBody = `Hi ${company} team,

I recently applied for the ${role} opening and wanted to send a short note with context beyond my resume.

Most recently as ${latestExp ? `${latestExp.title} at ${latestExp.company}` : 'a practitioner in this space'}, I've worked closely with ${topSkills.length ? topSkills.join(', ') : 'these core systems'}. ${resume.summary ? resume.summary.split('.').slice(0, 1).join('.') + '.' : ''}

If helpful, I'd be glad to share a quick walkthrough of how my work lines up with the ${role} scope.

Best,
${candidateName}
${profile?.linkedin_url || resume.linkedin || ''}
${profile?.phone || resume.phone || ''}`.trim();

  const linkedinDm = `Hi! Just applied for the ${role} role at ${company}. I've spent my recent work on ${topSkills.slice(0, 3).join(', ') || 'similar systems'}${latestExp ? ` at ${latestExp.company}` : ''} — happy to connect and share quick context if helpful.`.slice(0, 295);

  const interviewQuestions = [
    {
      q: `Walk me through your most impactful project using ${topSkills[0] || 'your core skill set'} at ${latestExp?.company || 'your last company'}.`,
      tip: `Highlight measurable results from your top bullets and tie them directly to ${role} at ${company}.`,
    },
    {
      q: `Why ${company}, and why this ${role} position specifically?`,
      tip: `Reference ${company}'s product direction${job?.companyProfile?.mission ? ` (${job.companyProfile.mission})` : ''} and how your background accelerates their roadmap.`,
    },
    {
      q: gapSkills.length > 0
        ? `This role calls for ${gapSkills.join(', ')}. How have you ramped up on adjacent tools or gaps quickly?`
        : `How do you prioritize competing requirements and tight deadlines in a fast-moving environment?`,
      tip: gapSkills.length > 0
        ? `Acknowledge ${gapSkills[0]} honestly, then bridge to the closest verified experience you have.`
        : `Use STAR (Situation, Task, Action, Result) with concrete numbers.`,
    },
    {
      q: `Tell me about a time you collaborated across engineering, product, or stakeholders to unblock a delivery.`,
      tip: `Focus on communication clarity, tradeoffs made, and final business outcome.`,
    },
    {
      q: `What questions do you have for us about the ${role} role in the first 90 days?`,
      tip: `Ask what success looks like at day 90 and what the team's biggest current bottleneck is.`,
    },
  ];

  const copyText = (key: string, text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast({ title: `${label} copied` });
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <Sparkles className="h-5 w-5 text-[#7569DE]" /> Outreach & Interview Prep Kit
          </DialogTitle>
          <DialogDescription>
            Tailored recruiter outreach and likely interview questions for <strong>{role}</strong> at <strong>{company}</strong>.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="email" className="pt-2">
          <TabsList className="grid grid-cols-3 w-full">
            <TabsTrigger value="email" className="gap-1.5 text-xs"><Mail className="h-3.5 w-3.5" /> Cold Email</TabsTrigger>
            <TabsTrigger value="linkedin" className="gap-1.5 text-xs"><MessageSquare className="h-3.5 w-3.5" /> LinkedIn DM</TabsTrigger>
            <TabsTrigger value="interview" className="gap-1.5 text-xs"><HelpCircle className="h-3.5 w-3.5" /> Interview Prep</TabsTrigger>
          </TabsList>

          <TabsContent value="email" className="space-y-3 pt-3">
            <Card className="p-4 space-y-2 bg-muted/30">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted-foreground">Subject: {emailSubject}</span>
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => copyText('subj', emailSubject, 'Subject')}>
                  {copiedKey === 'subj' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} Copy
                </Button>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-foreground leading-relaxed border-t pt-3">
                {emailBody}
              </pre>
            </Card>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => window.open(`mailto:?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`, '_blank')}
              >
                <Mail className="h-3.5 w-3.5" /> Open in Mail App
              </Button>
              <Button size="sm" className="gap-1.5" onClick={() => copyText('email', `Subject: ${emailSubject}\n\n${emailBody}`, 'Outreach email')}>
                {copiedKey === 'email' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} Copy Full Email
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="linkedin" className="space-y-3 pt-3">
            <Card className="p-4 space-y-2 bg-muted/30">
              <div className="flex items-center justify-between">
                <Badge variant="secondary" className="text-[10px]">{linkedinDm.length}/300 chars (LinkedIn invite limit)</Badge>
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={() => copyText('dm', linkedinDm, 'LinkedIn DM')}>
                  {copiedKey === 'dm' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} Copy
                </Button>
              </div>
              <p className="text-sm text-foreground leading-relaxed pt-1">{linkedinDm}</p>
            </Card>
          </TabsContent>

          <TabsContent value="interview" className="space-y-3 pt-3">
            {interviewQuestions.map((item, idx) => (
              <Card key={idx} className="p-4 space-y-1.5">
                <p className="text-sm font-semibold text-foreground">{idx + 1}. {item.q}</p>
                <p className="text-xs text-muted-foreground"><strong className="text-[#7569DE]">Tip:</strong> {item.tip}</p>
              </Card>
            ))}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
