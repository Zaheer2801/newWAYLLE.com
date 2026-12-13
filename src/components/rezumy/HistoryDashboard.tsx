import { useEffect, useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { History, Briefcase, MapPin, Award, Calendar, FileText, ArrowRight, Eye, Download, Pencil, Check, X, Crown, Lock, Filter, Search, Zap, Kanban } from 'lucide-react';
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
import { scopedKey } from '@/lib/localPrivacy';
import { useSubscription } from '@/hooks/useSubscription';
import PricingDialog from '@/components/rezumy/PricingDialog';
import CompanyAnalyticsModal from './CompanyAnalyticsModal';
import AssistedApplyModal from './AssistedApplyModal';
import * as XLSX from 'xlsx';

export default function HistoryDashboard() {
  const { historyRecords, historyLoading, fetchHistory, setView, session, addApplication, candidateProfile } = useApp();
  const { toast } = useToast();
  const { subscription, isPremium, remaining, refetch: refetchSub } = useSubscription(session?.user?.id);
  const [previewRecord, setPreviewRecord] = useState<TailoredResumeRecord | null>(null);
  const [applyRecord, setApplyRecord] = useState<TailoredResumeRecord | null>(null);
  const [trackingId, setTrackingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editFields, setEditFields] = useState({ job_url: '', position_type: '', hr_contact: '' });
  const [showPricing, setShowPricing] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all');
  const [positionTypeFilter, setPositionTypeFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [scoreFilter, setScoreFilter] = useState('all');

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // Derived filter options
  const uniqueCompanies = useMemo(() => [...new Set(historyRecords.map(r => r.company))].sort(), [historyRecords]);
  const uniquePositionTypes = useMemo(() => [...new Set(historyRecords.map(r => (r as any).position_type).filter(Boolean))].sort(), [historyRecords]);

  // Filtered records
  const filteredRecords = useMemo(() => {
    return historyRecords.filter(r => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (!(r.job_title.toLowerCase().includes(q) || r.company.toLowerCase().includes(q) || r.resume_name.toLowerCase().includes(q) || (r.job_location || '').toLowerCase().includes(q))) return false;
      }
      if (companyFilter !== 'all' && r.company !== companyFilter) return false;
      if (positionTypeFilter !== 'all' && (r as any).position_type !== positionTypeFilter) return false;
      if (dateFrom && new Date(r.tailored_date) < new Date(dateFrom)) return false;
      if (dateTo && new Date(r.tailored_date) > new Date(dateTo + 'T23:59:59')) return false;
      if (scoreFilter !== 'all') {
        const score = r.score || 0;
        if (scoreFilter === 'high' && score < 70) return false;
        if (scoreFilter === 'medium' && (score < 40 || score >= 70)) return false;
        if (scoreFilter === 'low' && score >= 40) return false;
      }
      return true;
    });
  }, [historyRecords, searchQuery, companyFilter, positionTypeFilter, dateFrom, dateTo, scoreFilter]);

  const hasActiveFilters = companyFilter !== 'all' || positionTypeFilter !== 'all' || dateFrom || dateTo || scoreFilter !== 'all' || searchQuery;

  const totalResumes = filteredRecords.length;
  const avgScore = totalResumes > 0 ? Math.round(filteredRecords.reduce((sum, r) => sum + (r.score || 0), 0) / totalResumes) : 0;
  const companiesCount = new Set(filteredRecords.map((r) => r.company)).size;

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
      if (session?.user?.id === 'local-dev-user-id') {
        const key = scopedKey('local_tailored_resumes', session?.user?.id);
        const stored = JSON.parse(localStorage.getItem(key) || '[]');
        const next = stored.map((rec: any) => (rec.id === id ? { ...rec, ...editFields } : rec));
        localStorage.setItem(key, JSON.stringify(next));
      } else {
        await (supabase as any).from('tailored_resumes').update(editFields).eq('id', id);
      }
      setEditingId(null);
      await fetchHistory();
      toast({ title: 'Updated!' });
    } catch {
      toast({ title: 'Failed to update', variant: 'destructive' });
    }
  };

  const handleTrackInPipeline = async (record: TailoredResumeRecord) => {
    setTrackingId(record.id);
    try {
      const jobUrl = (record as any).job_url || record.job_description?.url || null;
      await addApplication({
        discoveredJobId: null,
        companyName: record.company,
        jobTitle: record.job_title,
        jobUrl,
        tailoredResumeId: record.id,
        initialStatus: 'saved',
      });
      toast({
        title: 'Tracked in Pipeline',
        description: `${record.job_title} at ${record.company} added to your Application Pipeline.`,
      });
    } catch (err: any) {
      toast({ title: 'Could not add to pipeline', description: err?.message || 'Try again.', variant: 'destructive' });
    } finally {
      setTrackingId(null);
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setCompanyFilter('all');
    setPositionTypeFilter('all');
    setDateFrom('');
    setDateTo('');
    setScoreFilter('all');
  };

  const exportToExcel = () => {
    if (!isPremium) {
      setShowPricing(true);
      toast({ title: 'Excel export is available for active subscribers only', description: 'Upgrade to unlock this feature.', variant: 'destructive' });
      return;
    }
    const rows = filteredRecords.map((r, i) => ({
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
    XLSX.writeFile(wb, `Waylle_Applications_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast({ title: `Exported ${filteredRecords.length} records to Excel!` });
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
          {filteredRecords.length > 0 && (
            <Button variant="outline" onClick={exportToExcel} className="gap-2">
              <Download className="h-4 w-4" /> Export ({filteredRecords.length})
              {!isPremium && <Lock className="h-3 w-3 text-muted-foreground" />}
            </Button>
          )}
          <Button onClick={() => setView('dashboard')} className="gap-2">
            <FileText className="h-4 w-4" /> Create New Resume
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <div className="relative max-w-xs flex-1 min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search job, company, resume…" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10 h-9" />
          </div>
          <Select value={companyFilter} onValueChange={setCompanyFilter}>
            <SelectTrigger className="w-[150px] h-9"><SelectValue placeholder="Company" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Companies</SelectItem>
              {uniqueCompanies.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
          {uniquePositionTypes.length > 0 && (
            <Select value={positionTypeFilter} onValueChange={setPositionTypeFilter}>
              <SelectTrigger className="w-[150px] h-9"><SelectValue placeholder="Position Type" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                {uniquePositionTypes.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Select value={scoreFilter} onValueChange={setScoreFilter}>
            <SelectTrigger className="w-[140px] h-9"><SelectValue placeholder="Score" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Scores</SelectItem>
              <SelectItem value="high">High (70%+)</SelectItem>
              <SelectItem value="medium">Medium (40-69%)</SelectItem>
              <SelectItem value="low">Low (&lt;40%)</SelectItem>
            </SelectContent>
          </Select>
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-[140px] h-9" />
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-[140px] h-9" />
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1 text-xs h-9">
              <X className="h-3 w-3" /> Clear
            </Button>
          )}
        </div>
      </Card>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Resumes Tailored', value: totalResumes, icon: FileText, color: 'text-primary', clickable: true, badge: 'View All' },
          { label: 'Avg Match Score', value: `${avgScore}%`, icon: Award, color: 'text-primary', clickable: false },
          { label: 'Companies Applied', value: companiesCount, icon: Briefcase, color: 'text-primary', clickable: true, badge: 'Charts & Analytics 📊' },
        ].map((stat) => (
          <Card
            key={stat.label}
            onClick={() => stat.clickable && setAnalyticsOpen(true)}
            className={`flex items-center justify-between p-6 transition-all ${
              stat.clickable ? 'cursor-pointer hover:border-primary/50 hover:shadow-md group' : ''
            }`}
          >
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent group-hover:scale-105 transition-transform">
                <stat.icon className={`h-6 w-6 ${stat.color}`} />
              </div>
              <div>
                <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                <p className="text-sm text-muted-foreground flex items-center gap-1">
                  {stat.label}
                </p>
              </div>
            </div>
            {stat.badge && (
              <Badge variant="outline" className="text-[11px] group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                {stat.badge}
              </Badge>
            )}
          </Card>
        ))}
      </div>

      {/* History List */}
      {historyLoading ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : filteredRecords.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-20 text-center">
          <History className="h-12 w-12 text-muted-foreground/40" />
          <h3 className="mt-4 text-lg font-semibold text-foreground">
            {hasActiveFilters ? 'No results match your filters' : 'No history yet'}
          </h3>
          <p className="mt-2 max-w-md text-muted-foreground">
            {hasActiveFilters ? 'Try adjusting your filters to see more results.' : 'Start by uploading a resume and tailoring it for a job. Your history will appear here.'}
          </p>
          {hasActiveFilters ? (
            <Button onClick={clearFilters} variant="outline" className="mt-6 gap-2">Clear Filters</Button>
          ) : (
            <Button onClick={() => setView('dashboard')} className="mt-6 gap-2">
              Get Started <ArrowRight className="h-4 w-4" />
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((record, i) => (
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
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary" className="text-xs">{record.resume_name}</Badge>
                    {record.score != null && (
                      <Badge className={`${record.score >= 70 ? 'bg-emerald-500/10 text-emerald-600' : record.score >= 40 ? 'bg-amber-500/10 text-amber-600' : 'bg-red-500/10 text-red-600'}`}>
                        {record.score}% Match
                      </Badge>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={trackingId === record.id}
                      onClick={() => handleTrackInPipeline(record)}
                      className="gap-1 text-xs"
                    >
                      <Kanban className="h-3.5 w-3.5 text-[#7569DE]" /> Track in Pipeline
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => setApplyRecord(record)}
                      className="gap-1 text-xs bg-[#FE6845] hover:bg-[#e55a38] text-white"
                    >
                      <Zap className="h-3.5 w-3.5" /> Apply Kit
                    </Button>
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
      <CompanyAnalyticsModal
        isOpen={analyticsOpen}
        onClose={() => setAnalyticsOpen(false)}
        records={historyRecords}
        isPremium={isPremium}
      />

      {applyRecord && (
        <AssistedApplyModal
          open={!!applyRecord}
          onOpenChange={(open) => { if (!open) setApplyRecord(null); }}
          profile={candidateProfile}
          resume={applyRecord.resume_content}
          job={applyRecord.job_description}
          jobTitleFallback={applyRecord.job_title}
          companyFallback={applyRecord.company}
          jobUrlFallback={(applyRecord as any).job_url || applyRecord.job_description?.url || null}
          onMarkApplied={async () => {
            await addApplication({
              discoveredJobId: null,
              companyName: applyRecord.company,
              jobTitle: applyRecord.job_title,
              jobUrl: (applyRecord as any).job_url || applyRecord.job_description?.url || null,
              tailoredResumeId: applyRecord.id,
              initialStatus: 'applied',
            });
            setApplyRecord(null);
            toast({
              title: 'Application logged!',
              description: `Recorded ${applyRecord.job_title} at ${applyRecord.company} as Applied in Pipeline.`,
            });
          }}
        />
      )}
    </div>
  );
}
