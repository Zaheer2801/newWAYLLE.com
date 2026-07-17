import { useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Loader2, Bot, AlertTriangle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { getFunctionErrorMessage } from '@/lib/functionError';

interface RunResult {
  result: string;
  stepsTaken: number;
}

export default function BrowserAgentTab() {
  const { toast } = useToast();
  const [task, setTask] = useState('');
  const [startUrl, setStartUrl] = useState('');
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<RunResult | null>(null);

  const handleRun = async () => {
    if (!task.trim()) return;
    setRunning(true);
    setLastResult(null);
    try {
      const { data, error, response } = await supabase.functions.invoke('browser-agent', {
        body: { task: task.trim(), startUrl: startUrl.trim() || undefined },
      });
      if (error || data?.error) {
        const message = data?.error || await getFunctionErrorMessage(error, response);
        toast({ title: 'Task failed', description: message, variant: 'destructive' });
        return;
      }
      setLastResult({ result: data.result, stepsTaken: data.steps_taken });
      toast({ title: 'Task finished' });
    } catch (err: any) {
      toast({ title: 'Task failed', description: err.message || 'Try again.', variant: 'destructive' });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent">
            <Bot className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-foreground">Browser Agent</h3>
            <p className="text-sm text-muted-foreground">
              Experimental. Runs a real headless browser to complete a task step by step, via a separate service (browser-use).
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-700">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Admin-only tool for evaluating whether this fits ProudCV. It can click and submit real pages — give it specific, low-risk tasks while testing.
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">Starting URL (optional)</label>
          <Input placeholder="https://example.com" value={startUrl} onChange={(e) => setStartUrl(e.target.value)} disabled={running} />
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium text-foreground">Task</label>
          <Textarea
            placeholder='e.g. "Find the number of open jobs listed on this careers page"'
            value={task}
            onChange={(e) => setTask(e.target.value)}
            className="min-h-[100px]"
            disabled={running}
          />
        </div>

        <Button onClick={handleRun} disabled={!task.trim() || running} className="gap-2">
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
          {running ? 'Running (this can take a minute)...' : 'Run Task'}
        </Button>
      </Card>

      {lastResult && (
        <Card className="p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-foreground">Result</h4>
            <Badge variant="secondary">{lastResult.stepsTaken} step{lastResult.stepsTaken !== 1 ? 's' : ''}</Badge>
          </div>
          <p className="whitespace-pre-wrap text-sm text-foreground">{lastResult.result}</p>
        </Card>
      )}
    </div>
  );
}
