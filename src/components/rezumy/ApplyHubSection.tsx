import { useEffect, useMemo, useState } from 'react';
import { Puzzle, Download, Copy, Check, Bot, Loader2, ShieldCheck, AlertTriangle, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useApp } from '@/context/AppContext';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { getFunctionErrorMessage } from '@/lib/functionError';
import { buildAutofillPayload, useWaylleExtensionBridge } from '@/lib/extensionBridge';

export default function ApplyHubSection() {
  const { candidateProfile, resumes } = useApp();
  const { toast } = useToast();
  const [copiedJson, setCopiedJson] = useState(false);
  const [agentUrl, setAgentUrl] = useState('');
  const [agentTask, setAgentTask] = useState('');
  const [agentRunning, setAgentRunning] = useState(false);
  const [agentOutput, setAgentOutput] = useState<string | null>(null);
  const { extensionConnected, lastSyncedAt, syncToExtension } = useWaylleExtensionBridge();

  const resume = resumes[0]?.content;
  const payloadObj = useMemo(() => buildAutofillPayload(candidateProfile, resume), [candidateProfile, resume]);
  const fullName = payloadObj.fullName;
  const autofillPayload = useMemo(() => JSON.stringify(payloadObj, null, 2), [payloadObj]);

  useEffect(() => {
    if (extensionConnected) syncToExtension(payloadObj);
  }, [extensionConnected, payloadObj, syncToExtension]);

  const handleCopyJson = () => {
    navigator.clipboard.writeText(autofillPayload);
    syncToExtension(payloadObj);
    setCopiedJson(true);
    toast({
      title: extensionConnected ? 'Synced to Extension & copied' : 'Autofill JSON copied',
      description: extensionConnected
        ? 'Your Waylle Chrome Extension profile is updated automatically.'
        : 'Paste this into the Waylle Chrome Extension popup.',
    });
    setTimeout(() => setCopiedJson(false), 1600);
  };

  const handleRunCloudAgent = async () => {
    if (!agentTask.trim()) return;
    setAgentRunning(true);
    setAgentOutput(null);
    try {
      const { data, error, response } = await supabase.functions.invoke('browser-agent', {
        body: { task: agentTask.trim(), startUrl: agentUrl.trim() || undefined },
      });
      if (error || data?.error) {
        const msg = data?.error || await getFunctionErrorMessage(error, response);
        toast({ title: 'Cloud Browser Agent', description: msg, variant: 'destructive' });
        return;
      }
      setAgentOutput(data.result || 'Task completed.');
      toast({ title: 'Cloud Browser Agent finished' });
    } catch (err: any) {
      toast({ title: 'Agent failed', description: err?.message || 'Could not reach browser-agent service.', variant: 'destructive' });
    } finally {
      setAgentRunning(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Chrome Extension & Local Autofill */}
      <Card className="relative overflow-hidden p-6 space-y-4">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#7569DE]" />
        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[#7569DE] text-white flex items-center justify-center shrink-0">
              <Puzzle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-foreground">Chrome Extension Autofill</h3>
              <p className="text-xs text-muted-foreground">
                One-click form filling on Greenhouse, Lever, Ashby & Workday without sharing passwords.
              </p>
            </div>
          </div>
          <Badge variant="secondary" className="text-[10px]">
            {extensionConnected ? 'MV3 · Connected' : 'MV3 v1.1'}
          </Badge>
        </div>

        <div className="rounded-xl border border-border bg-muted/35 p-4 space-y-2 text-xs text-foreground/85">
          <p className="font-semibold text-foreground">3-Step Setup:</p>
          <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
            <li>Download and unzip <code className="text-[#7569DE] font-semibold">waylle-extension.zip</code>.</li>
            <li>Load unpacked in <code className="text-[#7569DE] font-semibold">chrome://extensions</code> (Developer Mode).</li>
            <li>Your profile auto-syncs when loaded (or click <strong>Copy Autofill JSON</strong> below).</li>
          </ol>
        </div>

        <div className="flex flex-wrap gap-2">
          <a href="/waylle-extension.zip" download="waylle-extension.zip">
            <Button className="gap-1.5 bg-[#7569DE] hover:bg-[#6558d3] text-white">
              <Download className="h-4 w-4" /> Download Extension (.zip)
            </Button>
          </a>
          <Button variant="outline" onClick={handleCopyJson} className="gap-1.5">
            {copiedJson ? <Check className="h-4 w-4 text-[#9ECB45]" /> : extensionConnected ? <RefreshCw className="h-4 w-4 text-[#7569DE]" /> : <Copy className="h-4 w-4" />}
            {extensionConnected ? 'Sync & Copy JSON' : 'Copy Autofill JSON'}
          </Button>
        </div>

        <div className="border-t pt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-[#9ECB45] shrink-0" />
          <span>
            {extensionConnected && lastSyncedAt
              ? `Auto-synced with Chrome Extension (${fullName || 'profile ready'}).`
              : `Synced with Candidate Profile (${fullName || 'Incomplete profile — update in Candidate Profile'}).`}
          </span>
        </div>
      </Card>

      {/* Cloud Browser Agent */}
      <Card className="relative overflow-hidden p-6 space-y-4">
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#FE6845]" />
        <div className="flex items-start justify-between gap-3 pt-1">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[#FE6845] text-white flex items-center justify-center shrink-0">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-foreground">Cloud Browser Agent</h3>
              <p className="text-xs text-muted-foreground">
                Run headless browser tasks via your <code className="font-mono">browser-agent</code> service for ATS inspection & pre-fill.
              </p>
            </div>
          </div>
          <Badge className="bg-[#FFA046]/20 text-[#9c4c06] dark:text-[#FFA046] border-0 text-[10px]">Beta</Badge>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-[#FFA046]/35 bg-[#FFA046]/10 p-3 text-xs text-foreground/85">
          <AlertTriangle className="h-4 w-4 text-[#FFA046] shrink-0 mt-0.5" />
          <span>Requires a signed-in Supabase session and deployed <code className="font-mono">BROWSER_AGENT_URL</code> secret.</span>
        </div>

        <div className="space-y-2.5">
          <Input
            placeholder="Target ATS or career URL (https://boards.greenhouse.io/...)"
            value={agentUrl}
            onChange={(e) => setAgentUrl(e.target.value)}
            disabled={agentRunning}
          />
          <Textarea
            placeholder='e.g. "Extract the required screening questions on this application page"'
            value={agentTask}
            onChange={(e) => setAgentTask(e.target.value)}
            className="min-h-[84px]"
            disabled={agentRunning}
          />
          <Button
            onClick={handleRunCloudAgent}
            disabled={!agentTask.trim() || agentRunning}
            className="gap-1.5 bg-[#FE6845] hover:bg-[#eb5937] text-white"
          >
            {agentRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
            {agentRunning ? 'Running Cloud Agent...' : 'Run Cloud Agent Task'}
          </Button>
        </div>

        {agentOutput && (
          <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs whitespace-pre-wrap text-foreground">
            {agentOutput}
          </div>
        )}
      </Card>
    </div>
  );
}
