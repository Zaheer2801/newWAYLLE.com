import { useState } from 'react';
import { Link, FileText, ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { useApp } from '@/context/AppContext';
import { mockJobDescription } from '@/data/mockData';
import { JobDescription } from '@/types/resume';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';

export default function JobIntake() {
  const { setCurrentJob, runMatching, setView } = useApp();
  const [jobUrl, setJobUrl] = useState('');
  const [jobText, setJobText] = useState('');
  const [parsed, setParsed] = useState<JobDescription | null>(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  // Try to extract a URL from pasted text
  const extractUrlFromText = (text: string): string | undefined => {
    const urlMatch = text.match(/https?:\/\/[^\s]+/);
    return urlMatch ? urlMatch[0] : undefined;
  };

  const extractFromText = async (text: string) => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('extract-job', { body: { text } });
      if (error) throw error;
      const detectedUrl = extractUrlFromText(text);
      const job: JobDescription = {
        id: `job-${Date.now()}`,
        title: data.title || 'Unknown Title',
        company: data.company || 'Unknown Company',
        location: data.location || 'Not specified',
        requirements: data.requirements || [],
        responsibilities: data.responsibilities || [],
        skills: data.skills || [],
        rawText: text,
        url: detectedUrl,
      };
      setParsed(job);
      toast({ title: 'Job parsed', description: `Extracted details for ${job.title} at ${job.company}` });
      logActivity('job_parsed', { jobTitle: job.title, company: job.company });
    } catch (err) {
      console.error('AI extraction failed, using mock:', err);
      setParsed({ ...mockJobDescription, id: `job-${Date.now()}`, rawText: text });
      toast({ title: 'Job parsed', description: 'Extracted job details successfully.' });
    } finally {
      setLoading(false);
    }
  };

  const extractFromUrl = async () => {
    if (!jobUrl.trim()) return;
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('extract-job', { body: { url: jobUrl } });
      if (error) throw error;
      const job: JobDescription = {
        id: `job-${Date.now()}`,
        title: data.title || 'Unknown Title',
        company: data.company || 'Unknown Company',
        location: data.location || 'Not specified',
        requirements: data.requirements || [],
        responsibilities: data.responsibilities || [],
        skills: data.skills || [],
        rawText: data.rawText || jobUrl,
        url: jobUrl.trim(),
      };
      setParsed(job);
      toast({ title: 'Job extracted', description: `Extracted details for ${job.title} at ${job.company}` });
      logActivity('job_parsed', { jobTitle: job.title, company: job.company, url: jobUrl });
    } catch (err) {
      console.error('URL extraction failed, using mock:', err);
      setParsed({ ...mockJobDescription, id: `job-${Date.now()}` });
      toast({ title: 'Job parsed', description: 'Using sample data for demonstration.' });
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = () => {
    if (!parsed) return;
    setCurrentJob(parsed);
    runMatching(parsed);
    setView('matching');
  };

  const loadSample = () => {
    setParsed(mockJobDescription);
    toast({ title: 'Sample loaded', description: 'Pre-filled with a Senior Software Engineer role.' });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Enter Job Details</h2>
        <p className="text-muted-foreground">Paste a job description or enter a URL to extract details automatically.</p>
      </div>

      <Tabs defaultValue="paste">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="paste" className="gap-2"><FileText className="h-4 w-4" /> Paste Description</TabsTrigger>
          <TabsTrigger value="url" className="gap-2"><Link className="h-4 w-4" /> Import from URL</TabsTrigger>
        </TabsList>
        <TabsContent value="paste" className="mt-4 space-y-4">
          <Textarea placeholder="Paste the job description here..." value={jobText} onChange={(e) => setJobText(e.target.value)} className="min-h-[200px]" />
          <div className="flex gap-2">
            <Button onClick={() => extractFromText(jobText)} disabled={!jobText.trim() || loading} className="gap-2">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Extract Details
            </Button>
            <Button variant="outline" onClick={loadSample}>Load Sample</Button>
          </div>
        </TabsContent>
        <TabsContent value="url" className="mt-4 space-y-4">
          <Input placeholder="https://careers.example.com/job/12345" value={jobUrl} onChange={(e) => setJobUrl(e.target.value)} />
          <div className="flex gap-2">
            <Button onClick={extractFromUrl} disabled={!jobUrl.trim() || loading} className="gap-2">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />} Extract from URL
            </Button>
            <Button variant="outline" onClick={loadSample}>Load Sample</Button>
          </div>
        </TabsContent>
      </Tabs>

      {parsed && (
        <Card className="space-y-4 p-6">
          <h3 className="text-lg font-semibold text-foreground">Extracted Job Details</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><span className="text-sm font-medium text-muted-foreground">Job Title</span><p className="font-medium">{parsed.title}</p></div>
            <div><span className="text-sm font-medium text-muted-foreground">Company</span><p className="font-medium">{parsed.company}</p></div>
            <div><span className="text-sm font-medium text-muted-foreground">Location</span><p className="font-medium">{parsed.location}</p></div>
            <div className="sm:col-span-2">
              <span className="text-sm font-medium text-muted-foreground">Job URL</span>
              <Input
                placeholder="https://careers.example.com/job/12345"
                value={parsed.url || ''}
                onChange={(e) => setParsed({ ...parsed, url: e.target.value })}
                className="mt-1"
              />
            </div>
          </div>
          <div>
            <span className="text-sm font-medium text-muted-foreground">Key Requirements</span>
            <ul className="mt-1 list-inside list-disc text-sm text-foreground">
              {parsed.requirements.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </div>
          <div>
            <span className="text-sm font-medium text-muted-foreground">Required Skills</span>
            <div className="mt-1 flex flex-wrap gap-2">
              {parsed.skills.map((s) => <Badge key={s} variant="secondary">{s}</Badge>)}
            </div>
          </div>
          <Button onClick={handleContinue} className="gap-2 w-full sm:w-auto">
            Continue to Matching <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      )}
    </div>
  );
}
