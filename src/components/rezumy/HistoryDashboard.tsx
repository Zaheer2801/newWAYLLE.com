import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { History, Briefcase, MapPin, Award, Calendar, FileText, ArrowRight, Eye, Download, Pencil, Check, X, Crown, Lock } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useApp } from '@/context/AppContext';
import { TailoredResumeRecord } from '@/types/resume';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useSubscription } from '@/hooks/useSubscription';
import PricingDialog from '@/components/rezumy/PricingDialog';
import * as XLSX from 'xlsx';

export default function HistoryDashboard() {
  const { historyRecords, historyLoading, fetchHistory, setView, session } = useApp();
  const { toast } = useToast();
  const { subscription, isPremium, remaining, refetch: refetchSub } = useSubscription(session?.user?.id);
  const [previewRecord, setPreviewRecord] = useState<TailoredResumeRecord | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFields, setEditFields] = useState({ job_url: '', position_type: '', hr_contact: '' });
  const [showPricing, setShowPricing] = useState(false);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const totalResumes = historyRecords.length;
  const avgScore = totalResumes > 0 ? Math.round(historyRecords.reduce((sum, r) => sum + (r.score || 0), 0) / totalResumes) : 0;
  const uniqueCompanies = new Set(historyRecords.map((r) => r.company)).size;

  const resumeContent = previewRecord?.resume_content as any;

  const startEdit = (record: TailoredResumeRecord) => {
    setEditingId(record.id);
    setEditFields({
      job_url: (record as any).job_url || '',
      position_type: (record as any).position_type || '',
      hr_contact: (record as any).hr_contact || '',
    });
  };

  const saveEdit = async (id: string) => {
    try {
      await (supabase as any).from('tailored_resumes').update(editFields).eq('id', id);
      setEditingId(null);
      await fetchHistory();
      toast({ title: 'Updated!' });
    } catch {
      toast({ title: 'Failed to update', variant: 'destructive' });
    }
  };

  const exportToExcel = () => {
    if (!isPremium) {
      setShowPricing(true);
      toast({ title: 'Excel export is available for active subscribers only', description: 'Upgrade to unlock this feature.', variant: 'destructive' });
      return;
    }
    const rows = historyRecords.map((r, i) => ({
      'S.No': i + 1,
      'Date': new Date(r.tailored_date).toLocaleDateString(),
      'Company': r.company,
      'Position Applied': r.job_title,
      'Location': r.job_location || '',
      'Type of Position': (r as any).position_type || '',
      'HR Contact': (r as any).hr_contact || '',
      'Match Score': r.score ? `${r.score}%` : '',
      'Resume Used': r.resume_name,
      'Job Description URL': (r as any).job_url || '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const colWidths = Object.keys(rows[0] || {}).map(key => ({
      wch: Math.max(key.length, ...rows.map(r => String((r as any)[key] || '').length)) + 2
    }));
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Applications');
    XLSX.writeFile(wb, `ProudCV_Applications_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast({ title: 'Excel exported!' });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Application History</h1>
          <p className="mt-1 text-muted-foreground">Track all your tailored resumes and applications</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {subscription && (
            <Badge variant="outline" className="gap-1 text-xs">
              {remaining} resumes left
              {isPremium && <Crown className="h-3 w-3 text-amber-500" />}
            </Badge>
          )}
          <Button variant="outline" size="sm" onClick={() => setShowPricing(true)} className="gap-1">
            <Crown className="h-4 w-4 text-amber-500" /> Upgrade
          </Button>
          {historyRecords.length > 0 && (
            <Button variant="outline" onClick={exportToExcel} className="gap-2">
              <Download className="h-4 w-4" /> Export Excel
              {!isPremium && <Lock className="h-3 w-3 text-muted-foreground" />}
            </Button>
          )}
          <Button onClick={() => setView('dashboard')} className="gap-2">
            <FileText className="h-4 w-4" /> Create New Resume
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Resumes Tailored', value: totalResumes, icon: FileText, color: 'text-primary' },
          { label: 'Avg Match Score', value: `${avgScore}%`, icon: Award, color: 'text-primary' },
          { label: 'Companies Applied', value: uniqueCompanies, icon: Briefcase, color: 'text-primary' },
        ].map((stat) => (
          <Card key={stat.label} className="flex items-center gap-4 p-6">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent">
              <stat.icon className={`h-6 w-6 ${stat.color}`} />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{stat.value}</p>
              <p className="text-sm text-muted-foreground">{stat.label}</p>
            </div>
          </Card>
        ))}
      </div>

      {/* History List */}
      {historyLoading ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : historyRecords.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-20 text-center">
          <History className="h-12 w-12 text-muted-foreground/40" />
          <h3 className="mt-4 text-lg font-semibold text-foreground">No history yet</h3>
          <p className="mt-2 max-w-md text-muted-foreground">
            Start by uploading a resume and tailoring it for a job. Your history will appear here.
          </p>
          <Button onClick={() => setView('dashboard')} className="mt-6 gap-2">
            Get Started <ArrowRight className="h-4 w-4" />
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {historyRecords.map((record, i) => (
            <motion.div
              key={record.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <Card className="p-5 transition-shadow hover:shadow-md">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent">
                      <Briefcase className="h-5 w-5 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-foreground truncate">{record.job_title}</h3>
                      <p className="text-sm text-muted-foreground">{record.company}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {record.job_location && (
                          <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {record.job_location}</span>
                        )}
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" /> {new Date(record.tailored_date).toLocaleDateString()}
                        </span>
                        {(record as any).position_type && (
                          <Badge variant="outline" className="text-xs">{(record as any).position_type}</Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="text-xs">{record.resume_name}</Badge>
                    {record.score != null && (
                      <Badge className={`${record.score >= 70 ? 'bg-emerald-500/10 text-emerald-600' : record.score >= 40 ? 'bg-amber-500/10 text-amber-600' : 'bg-red-500/10 text-red-600'}`}>
                        {record.score}% Match
                      </Badge>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => startEdit(record)} className="gap-1">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setPreviewRecord(record)} className="gap-1">
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </Button>
                  </div>
                </div>

                {/* Inline edit fields */}
                {editingId === record.id && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-3 border-t pt-4">
                    <div>
                      <label className="text-xs font-medium text-muted-foreground">Job URL</label>
                      <Input
                        placeholder="https://..."
                        value={editFields.job_url}
                        onChange={(e) => setEditFields(f => ({ ...f, job_url: e.target.value }))}
                        className="mt-1 h-8 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground">Position Type</label>
                      <Select value={editFields.position_type} onValueChange={(v) => setEditFields(f => ({ ...f, position_type: v }))}>
                        <SelectTrigger className="mt-1 h-8 text-sm">
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Full-time">Full-time</SelectItem>
                          <SelectItem value="Part-time">Part-time</SelectItem>
                          <SelectItem value="Contract">Contract</SelectItem>
                          <SelectItem value="Internship">Internship</SelectItem>
                          <SelectItem value="Freelance">Freelance</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground">HR Contact</label>
                      <Input
                        placeholder="Name / Email / Phone"
                        value={editFields.hr_contact}
                        onChange={(e) => setEditFields(f => ({ ...f, hr_contact: e.target.value }))}
                        className="mt-1 h-8 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-3 flex gap-2 justify-end">
                      <Button size="sm" variant="ghost" onClick={() => setEditingId(null)} className="h-7 gap-1 text-xs">
                        <X className="h-3 w-3" /> Cancel
                      </Button>
                      <Button size="sm" onClick={() => saveEdit(record.id)} className="h-7 gap-1 text-xs">
                        <Check className="h-3 w-3" /> Save
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      {/* Resume Preview Dialog */}
      <Dialog open={!!previewRecord} onOpenChange={(open) => !open && setPreviewRecord(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <span>{previewRecord?.job_title} — {previewRecord?.company}</span>
              {previewRecord?.score != null && (
                <Badge className="bg-emerald-500/10 text-emerald-600">{previewRecord.score}% Match</Badge>
              )}
            </DialogTitle>
          </DialogHeader>
          {resumeContent && (
            <div className="space-y-5 pt-2">
              <div className="text-center">
                <h2 className="text-xl font-bold text-foreground">{resumeContent.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {[resumeContent.location, resumeContent.email, resumeContent.phone, resumeContent.linkedin].filter(Boolean).join(' • ')}
                </p>
              </div>

              {resumeContent.summary && (
                <div>
                  <h3 className="border-b-2 border-primary pb-1 text-xs font-bold uppercase tracking-wider text-foreground">Professional Summary</h3>
                  <p className="mt-2 text-sm leading-relaxed text-foreground">{resumeContent.summary}</p>
                </div>
              )}

              {resumeContent.experience?.length > 0 && (
                <div>
                  <h3 className="border-b-2 border-primary pb-1 text-xs font-bold uppercase tracking-wider text-foreground">Professional Experience</h3>
                  {resumeContent.experience.map((exp: any, i: number) => (
                    <div key={i} className="mt-3">
                      <div className="flex items-baseline justify-between">
                        <h4 className="font-semibold text-foreground">{exp.title}</h4>
                        <span className="text-xs text-muted-foreground">{exp.dateRange}</span>
                      </div>
                      <p className="text-sm text-muted-foreground">{exp.company} | {exp.location}</p>
                      <ul className="mt-1.5 space-y-0.5">
                        {exp.bullets?.map((b: string, j: number) => (
                          <li key={j} className="text-sm text-foreground">• {b}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {resumeContent.education?.length > 0 && (
                <div>
                  <h3 className="border-b-2 border-primary pb-1 text-xs font-bold uppercase tracking-wider text-foreground">Education</h3>
                  {resumeContent.education.map((edu: any, i: number) => (
                    <div key={i} className="mt-2 flex items-baseline justify-between">
                      <div>
                        <h4 className="font-semibold text-foreground">{edu.degree}</h4>
                        <p className="text-sm text-muted-foreground">{edu.university} • {edu.location}</p>
                      </div>
                      <span className="text-xs text-muted-foreground">{edu.year}</span>
                    </div>
                  ))}
                </div>
              )}

              {resumeContent.skills?.length > 0 && (
                <div>
                  <h3 className="border-b-2 border-primary pb-1 text-xs font-bold uppercase tracking-wider text-foreground">Skills</h3>
                  <div className="mt-2 space-y-1">
                    {resumeContent.skills.map((cat: any) => (
                      <p key={cat.category} className="text-sm text-foreground">
                        <span className="font-medium">{cat.category}:</span> {cat.skills?.join(', ')}
                      </p>
                    ))}
                  </div>
                </div>
              )}

              {resumeContent.certifications?.length > 0 && (
                <div>
                  <h3 className="border-b-2 border-primary pb-1 text-xs font-bold uppercase tracking-wider text-foreground">Certifications</h3>
                  <ul className="mt-2 space-y-0.5">
                    {resumeContent.certifications.map((cert: string, i: number) => (
                      <li key={i} className="text-sm text-foreground">• {cert}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <PricingDialog open={showPricing} onOpenChange={setShowPricing} onSuccess={refetchSub} />
    </div>
  );
}
