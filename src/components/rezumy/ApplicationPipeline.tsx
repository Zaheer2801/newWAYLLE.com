import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Kanban, Briefcase, ExternalLink, Calendar, StickyNote } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useApp } from '@/context/AppContext';
import { ApplicationStatus } from '@/types/resume';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

const STATUS_CONFIG: Record<ApplicationStatus, { label: string; className: string }> = {
  saved: { label: 'Saved', className: 'bg-slate-500/10 text-slate-600' },
  applied: { label: 'Applied', className: 'bg-blue-500/10 text-blue-600' },
  interviewing: { label: 'Interviewing', className: 'bg-amber-500/10 text-amber-600' },
  offer: { label: 'Offer', className: 'bg-emerald-500/10 text-emerald-600' },
  rejected: { label: 'Rejected', className: 'bg-red-500/10 text-red-600' },
};

const STATUS_ORDER: ApplicationStatus[] = ['saved', 'applied', 'interviewing', 'offer', 'rejected'];

export default function ApplicationPipeline() {
  const { applications, applicationsLoading, fetchApplications, updateApplicationStatus } = useApp();
  const { toast } = useToast();
  const [filter, setFilter] = useState<ApplicationStatus | 'all'>('all');
  const [notesId, setNotesId] = useState<string | null>(null);
  const [notesText, setNotesText] = useState('');

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  const filtered = useMemo(
    () => (filter === 'all' ? applications : applications.filter((a) => a.status === filter)),
    [applications, filter]
  );

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: applications.length };
    for (const status of STATUS_ORDER) c[status] = applications.filter((a) => a.status === status).length;
    return c;
  }, [applications]);

  const saveNotes = async (id: string) => {
    try {
      await (supabase as any).from('applications').update({ notes: notesText }).eq('id', id);
      setNotesId(null);
      await fetchApplications();
      toast({ title: 'Notes saved' });
    } catch {
      toast({ title: 'Failed to save notes', variant: 'destructive' });
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-4 md:p-8">
      <div>
        <h1 className="text-3xl font-bold text-foreground">Application Pipeline</h1>
        <p className="mt-1 text-muted-foreground">Track every application from saved to offer.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setFilter('all')}
          className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${filter === 'all' ? 'bg-primary text-primary-foreground' : 'bg-accent text-foreground hover:bg-accent/70'}`}
        >
          All ({counts.all})
        </button>
        {STATUS_ORDER.map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${filter === status ? 'bg-primary text-primary-foreground' : 'bg-accent text-foreground hover:bg-accent/70'}`}
          >
            {STATUS_CONFIG[status].label} ({counts[status]})
          </button>
        ))}
      </div>

      {applicationsLoading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-16 text-center">
          <Kanban className="h-12 w-12 text-muted-foreground/40" />
          <h3 className="mt-4 text-lg font-semibold text-foreground">No applications here yet</h3>
          <p className="mt-2 max-w-md text-muted-foreground">
            Applications you save from the Company Watchlist, or track manually, will show up here.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((app, i) => (
            <motion.div key={app.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <Card className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent">
                      <Briefcase className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-foreground truncate">{app.job_title}</h3>
                      <p className="text-sm text-muted-foreground">{app.company_name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {new Date(app.updated_at).toLocaleDateString()}</span>
                        {app.job_url && (
                          <a href={app.job_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-primary">
                            <ExternalLink className="h-3 w-3" /> View posting
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge className={STATUS_CONFIG[app.status].className}>{STATUS_CONFIG[app.status].label}</Badge>
                    <Select value={app.status} onValueChange={(v) => updateApplicationStatus(app.id, v as ApplicationStatus)}>
                      <SelectTrigger className="w-[150px] h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STATUS_ORDER.map((status) => (
                          <SelectItem key={status} value={status}>{STATUS_CONFIG[status].label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="mt-3 border-t pt-3">
                  {notesId === app.id ? (
                    <div className="space-y-2">
                      <Textarea value={notesText} onChange={(e) => setNotesText(e.target.value)} placeholder="Add notes about this application..." className="min-h-[70px] text-sm" />
                      <div className="flex gap-2">
                        <button onClick={() => saveNotes(app.id)} className="text-xs font-medium text-primary hover:underline">Save</button>
                        <button onClick={() => setNotesId(null)} className="text-xs text-muted-foreground hover:underline">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => { setNotesId(app.id); setNotesText(app.notes || ''); }}
                      className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary"
                    >
                      <StickyNote className="h-3.5 w-3.5" /> {app.notes ? app.notes : 'Add notes'}
                    </button>
                  )}
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
