import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Kanban, Briefcase, ExternalLink, Calendar, StickyNote, Plus, LayoutGrid, List, Trash2, Search, Zap } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useApp } from '@/context/AppContext';
import { Application, ApplicationStatus } from '@/types/resume';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { scopedKey } from '@/lib/localPrivacy';
import AssistedApplyModal from './AssistedApplyModal';

const STATUS_CONFIG: Record<ApplicationStatus, { label: string; className: string; borderAccent: string }> = {
  saved: { label: 'Saved', className: 'bg-[#7569DE]/10 text-[#7569DE]', borderAccent: 'border-t-[#7569DE]' },
  applied: { label: 'Applied', className: 'bg-[#3B82F6]/10 text-[#3B82F6]', borderAccent: 'border-t-[#3B82F6]' },
  interviewing: { label: 'Interviewing', className: 'bg-[#FFA046]/15 text-[#b55e0d] dark:text-[#FFA046]', borderAccent: 'border-t-[#FFA046]' },
  offer: { label: 'Offer', className: 'bg-[#9ECB45]/15 text-[#5d801c] dark:text-[#9ECB45]', borderAccent: 'border-t-[#9ECB45]' },
  rejected: { label: 'Rejected', className: 'bg-[#FE6845]/15 text-[#FE6845]', borderAccent: 'border-t-[#FE6845]' },
};

const STATUS_ORDER: ApplicationStatus[] = ['saved', 'applied', 'interviewing', 'offer', 'rejected'];

export default function ApplicationPipeline() {
  const { applications, applicationsLoading, fetchApplications, addApplication, updateApplicationStatus, candidateProfile, resumes, session } = useApp();
  const isDemo = session?.user?.id === 'local-dev-user-id';
  const { toast } = useToast();
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [filter, setFilter] = useState<ApplicationStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [notesId, setNotesId] = useState<string | null>(null);
  const [notesText, setNotesText] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [applyKitApp, setApplyKitApp] = useState<Application | null>(null);
  const [newApp, setNewApp] = useState({ companyName: '', jobTitle: '', jobUrl: '', status: 'saved' as ApplicationStatus, notes: '' });

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((a) => {
      if (viewMode === 'list' && filter !== 'all' && a.status !== filter) return false;
      if (q && !a.job_title.toLowerCase().includes(q) && !a.company_name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [applications, filter, searchQuery, viewMode]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: applications.length };
    for (const status of STATUS_ORDER) c[status] = applications.filter((a) => a.status === status).length;
    return c;
  }, [applications]);

  const saveNotes = async (id: string) => {
    try {
      if (isDemo) {
        const next = applications.map((a) => (a.id === id ? { ...a, notes: notesText, updated_at: new Date().toISOString() } : a));
        localStorage.setItem(scopedKey('local_applications', session?.user?.id), JSON.stringify(next));
      } else {
        const { error } = await (supabase as any).from('applications').update({ notes: notesText }).eq('id', id);
        if (error) throw error;
      }
      setNotesId(null);
      await fetchApplications();
      toast({ title: 'Notes saved' });
    } catch {
      toast({ title: 'Failed to save notes', variant: 'destructive' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      if (isDemo) {
        const next = applications.filter((a) => a.id !== id);
        localStorage.setItem(scopedKey('local_applications', session?.user?.id), JSON.stringify(next));
      } else {
        const { error } = await (supabase as any).from('applications').delete().eq('id', id);
        if (error) throw error;
      }
      await fetchApplications();
      toast({ title: 'Application removed' });
    } catch {
      toast({ title: 'Failed to delete application', variant: 'destructive' });
    }
  };

  const handleAddApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newApp.companyName.trim() || !newApp.jobTitle.trim()) return;
    setAdding(true);
    try {
      await addApplication({
        companyName: newApp.companyName.trim(),
        jobTitle: newApp.jobTitle.trim(),
        jobUrl: newApp.jobUrl.trim() || null,
      });
      if (newApp.status !== 'saved' || newApp.notes.trim()) {
        if (isDemo) {
          const appsKey = scopedKey('local_applications', session?.user?.id);
          const raw = localStorage.getItem(appsKey);
          const list = raw ? JSON.parse(raw) : [];
          if (Array.isArray(list) && list.length > 0) {
            list[0] = {
              ...list[0],
              status: newApp.status,
              notes: newApp.notes.trim() || null,
              applied_at: newApp.status === 'applied' ? new Date().toISOString() : null,
            };
            localStorage.setItem(appsKey, JSON.stringify(list));
            await fetchApplications();
          }
        } else {
          const { data } = await (supabase as any)
            .from('applications')
            .select('id')
            .eq('company_name', newApp.companyName.trim())
            .eq('job_title', newApp.jobTitle.trim())
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          if (data?.id) {
            await (supabase as any)
              .from('applications')
              .update({
                status: newApp.status,
                notes: newApp.notes.trim() || null,
                applied_at: newApp.status === 'applied' ? new Date().toISOString() : null,
              })
              .eq('id', data.id);
            await fetchApplications();
          }
        }
      }
      setNewApp({ companyName: '', jobTitle: '', jobUrl: '', status: 'saved', notes: '' });
      setAddOpen(false);
      toast({ title: 'Application added to pipeline' });
    } catch {
      toast({ title: 'Could not add application', description: 'Sign in with Google to save applications to your pipeline.', variant: 'destructive' });
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Application Pipeline</h1>
          <p className="mt-1 text-muted-foreground">Track every application from saved to offer.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-border bg-muted p-1">
            <Button
              variant={viewMode === 'board' ? 'default' : 'ghost'}
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => setViewMode('board')}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Board
            </Button>
            <Button
              variant={viewMode === 'list' ? 'default' : 'ghost'}
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => setViewMode('list')}
            >
              <List className="h-3.5 w-3.5" /> List
            </Button>
          </div>
          <Button size="sm" onClick={() => setAddOpen(true)} className="gap-1.5 h-9">
            <Plus className="h-4 w-4" /> Add Application
          </Button>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-xs w-full">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Filter by role or company..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>

        {viewMode === 'list' && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setFilter('all')}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${filter === 'all' ? 'bg-primary text-primary-foreground' : 'bg-accent text-foreground hover:bg-accent/70'}`}
            >
              All ({counts.all})
            </button>
            {STATUS_ORDER.map((status) => (
              <button
                key={status}
                onClick={() => setFilter(status)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${filter === status ? 'bg-primary text-primary-foreground' : 'bg-accent text-foreground hover:bg-accent/70'}`}
              >
                {STATUS_CONFIG[status].label} ({counts[status]})
              </button>
            ))}
          </div>
        )}
      </div>

      {applicationsLoading ? (
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : filtered.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-16 text-center px-4">
          <Kanban className="h-12 w-12 text-muted-foreground/40" />
          <h3 className="mt-4 text-lg font-semibold text-foreground">No applications here yet</h3>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Applications you save from the Company Watchlist, or log manually, will show up here.
          </p>
          <Button size="sm" onClick={() => setAddOpen(true)} className="mt-4 gap-1.5">
            <Plus className="h-4 w-4" /> Add First Application
          </Button>
        </Card>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 items-start">
          {STATUS_ORDER.map((status) => {
            const columnApps = filtered.filter((a) => a.status === status);
            return (
              <div key={status} className={`rounded-xl border border-border bg-muted/30 p-3 border-t-4 ${STATUS_CONFIG[status].borderAccent} space-y-3`}>
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                    {STATUS_CONFIG[status].label}
                  </span>
                  <Badge variant="secondary" className="text-[11px]">{columnApps.length}</Badge>
                </div>

                <div className="space-y-2.5 min-h-[120px]">
                  {columnApps.length === 0 ? (
                    <p className="text-xs text-muted-foreground/60 text-center py-8">No items</p>
                  ) : (
                    columnApps.map((app) => (
                      <Card key={app.id} className="p-3.5 space-y-2.5 shadow-sm hover:shadow-md transition-shadow">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-foreground leading-snug line-clamp-2">{app.job_title}</h3>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">{app.company_name}</p>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${app.job_title}`}
                            className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                            onClick={() => handleDelete(app.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {new Date(app.updated_at).toLocaleDateString()}</span>
                          {app.job_url && (
                            <a href={app.job_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-primary">
                              <ExternalLink className="h-3 w-3" /> Posting
                            </a>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <Select value={app.status} onValueChange={(v) => updateApplicationStatus(app.id, v as ApplicationStatus)}>
                            <SelectTrigger className="flex-1 h-8 text-xs"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {STATUS_ORDER.map((s) => (
                                <SelectItem key={s} value={s} className="text-xs">{STATUS_CONFIG[s].label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8 text-[11px] px-2 gap-1 shrink-0"
                            onClick={() => setApplyKitApp(app)}
                          >
                            <Zap className="h-3 w-3 text-[#7569DE]" /> Apply
                          </Button>
                        </div>

                        <div className="border-t pt-2">
                          {notesId === app.id ? (
                            <div className="space-y-2">
                              <Textarea value={notesText} onChange={(e) => setNotesText(e.target.value)} placeholder="Add notes..." className="min-h-[60px] text-xs" />
                              <div className="flex gap-2">
                                <button onClick={() => saveNotes(app.id)} className="text-xs font-medium text-primary hover:underline">Save</button>
                                <button onClick={() => setNotesId(null)} className="text-xs text-muted-foreground hover:underline">Cancel</button>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => { setNotesId(app.id); setNotesText(app.notes || ''); }}
                              className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-primary text-left line-clamp-2"
                            >
                              <StickyNote className="h-3 w-3 shrink-0" /> {app.notes ? app.notes : 'Add notes'}
                            </button>
                          )}
                        </div>
                      </Card>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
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
                      <SelectTrigger className="w-[140px] h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {STATUS_ORDER.map((status) => (
                          <SelectItem key={status} value={status}>{STATUS_CONFIG[status].label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-9 text-xs gap-1"
                      onClick={() => setApplyKitApp(app)}
                    >
                      <Zap className="h-3.5 w-3.5 text-[#7569DE]" /> Apply Kit
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${app.job_title}`}
                      className="h-9 w-9 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDelete(app.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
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

      {/* Add Application Modal */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Application</DialogTitle>
            <DialogDescription>Log a role manually to track it across your pipeline.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddApplication} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label htmlFor="app-company">Company *</Label>
              <Input
                id="app-company"
                required
                placeholder="e.g., Stripe"
                value={newApp.companyName}
                onChange={(e) => setNewApp((p) => ({ ...p, companyName: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-title">Job Title *</Label>
              <Input
                id="app-title"
                required
                placeholder="e.g., Senior Product Manager"
                value={newApp.jobTitle}
                onChange={(e) => setNewApp((p) => ({ ...p, jobTitle: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-url">Job Posting URL</Label>
              <Input
                id="app-url"
                type="url"
                placeholder="https://..."
                value={newApp.jobUrl}
                onChange={(e) => setNewApp((p) => ({ ...p, jobUrl: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Initial Stage</Label>
              <Select value={newApp.status} onValueChange={(v) => setNewApp((p) => ({ ...p, status: v as ApplicationStatus }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUS_ORDER.map((s) => (
                    <SelectItem key={s} value={s}>{STATUS_CONFIG[s].label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-notes">Notes</Label>
              <Textarea
                id="app-notes"
                placeholder="Recruiter contact, referral details, or next steps..."
                value={newApp.notes}
                onChange={(e) => setNewApp((p) => ({ ...p, notes: e.target.value }))}
                className="min-h-[70px]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={adding}>
                {adding ? 'Adding...' : 'Save Application'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AssistedApplyModal
        open={!!applyKitApp}
        onOpenChange={(open) => { if (!open) setApplyKitApp(null); }}
        profile={candidateProfile}
        resume={resumes[0]?.content || null}
        jobTitleFallback={applyKitApp?.job_title}
        companyFallback={applyKitApp?.company_name}
        jobUrlFallback={applyKitApp?.job_url}
        onMarkApplied={applyKitApp ? async () => {
          await updateApplicationStatus(applyKitApp.id, 'applied');
          toast({ title: 'Marked as Applied' });
          setApplyKitApp(null);
        } : undefined}
      />
    </div>
  );
}
