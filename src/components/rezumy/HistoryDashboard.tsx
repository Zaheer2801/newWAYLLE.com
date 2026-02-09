import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { History, Briefcase, MapPin, Award, Calendar, FileText, ArrowRight, Eye, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useApp } from '@/context/AppContext';
import { TailoredResumeRecord } from '@/types/resume';

export default function HistoryDashboard() {
  const { historyRecords, historyLoading, fetchHistory, setView } = useApp();
  const [previewRecord, setPreviewRecord] = useState<TailoredResumeRecord | null>(null);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const totalResumes = historyRecords.length;
  const avgScore = totalResumes > 0 ? Math.round(historyRecords.reduce((sum, r) => sum + (r.score || 0), 0) / totalResumes) : 0;
  const uniqueCompanies = new Set(historyRecords.map((r) => r.company)).size;

  const resumeContent = previewRecord?.resume_content as any;

  return (
    <div className="mx-auto max-w-7xl space-y-8 p-4 md:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Application History</h1>
          <p className="mt-1 text-muted-foreground">Track all your tailored resumes and applications</p>
        </div>
        <Button onClick={() => setView('dashboard')} className="gap-2">
          <FileText className="h-4 w-4" /> Create New Resume
        </Button>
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
              <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between transition-shadow hover:shadow-md">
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
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant="secondary" className="text-xs">{record.resume_name}</Badge>
                  {record.score != null && (
                    <Badge className={`${record.score >= 70 ? 'bg-emerald-500/10 text-emerald-600' : record.score >= 40 ? 'bg-amber-500/10 text-amber-600' : 'bg-red-500/10 text-red-600'}`}>
                      {record.score}% Match
                    </Badge>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setPreviewRecord(record)} className="gap-1">
                    <Eye className="h-3.5 w-3.5" /> Preview
                  </Button>
                </div>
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
    </div>
  );
}
