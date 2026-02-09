import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { History, Briefcase, MapPin, Award, Calendar, FileText, ArrowRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useApp } from '@/context/AppContext';

export default function HistoryDashboard() {
  const { historyRecords, historyLoading, fetchHistory, setView } = useApp();

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const totalResumes = historyRecords.length;
  const avgScore = totalResumes > 0 ? Math.round(historyRecords.reduce((sum, r) => sum + (r.score || 0), 0) / totalResumes) : 0;
  const uniqueCompanies = new Set(historyRecords.map((r) => r.company)).size;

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
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
