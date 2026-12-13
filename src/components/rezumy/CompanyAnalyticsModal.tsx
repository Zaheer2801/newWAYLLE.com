import { useState, useMemo } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { Download, Search, Building2, Briefcase, Award, Users, FileText, ChevronDown, ChevronUp } from 'lucide-react';
import { TailoredResumeRecord } from '@/types/resume';
import { useToast } from '@/hooks/use-toast';
import * as XLSX from 'xlsx';

interface CompanyAnalyticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  records: TailoredResumeRecord[];
  isPremium?: boolean;
}

const COLORS = ['#6366f1', '#ec4899', '#8b5cf6', '#10b981', '#f59e0b', '#06b6d4', '#3b82f6', '#84cc16'];

export default function CompanyAnalyticsModal({
  isOpen,
  onClose,
  records,
  isPremium = true,
}: CompanyAnalyticsModalProps) {
  const { toast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'roles' | 'companies' | 'candidates'>('roles');
  const [sortField, setSortField] = useState<'company' | 'role' | 'date' | 'score'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Total summary metrics
  const totalApps = records.length;
  const uniqueCompaniesCount = useMemo(() => new Set(records.map(r => r.company)).size, [records]);
  const uniqueRolesCount = useMemo(() => new Set(records.map(r => r.job_title)).size, [records]);
  const avgScore = useMemo(() => {
    if (records.length === 0) return 0;
    return Math.round(records.reduce((sum, r) => sum + (r.score || 0), 0) / records.length);
  }, [records]);

  // Aggregate by Role
  const roleStats = useMemo(() => {
    const map = new Map<string, { role: string; count: number; companies: Set<string>; totalScore: number }>();
    records.forEach(r => {
      const role = r.job_title || 'Unspecified Role';
      const existing = map.get(role) || { role, count: 0, companies: new Set<string>(), totalScore: 0 };
      existing.count += 1;
      if (r.company) existing.companies.add(r.company);
      existing.totalScore += (r.score || 0);
      map.set(role, existing);
    });

    return Array.from(map.values())
      .map(item => ({
        role: item.role,
        count: item.count,
        companyCount: item.companies.size,
        avgScore: Math.round(item.totalScore / item.count),
      }))
      .sort((a, b) => b.count - a.count);
  }, [records]);

  // Aggregate by Company
  const companyStats = useMemo(() => {
    const map = new Map<string, { company: string; count: number; roles: Set<string>; totalScore: number }>();
    records.forEach(r => {
      const comp = r.company || 'Unknown Company';
      const existing = map.get(comp) || { company: comp, count: 0, roles: new Set<string>(), totalScore: 0 };
      existing.count += 1;
      if (r.job_title) existing.roles.add(r.job_title);
      existing.totalScore += (r.score || 0);
      map.set(comp, existing);
    });

    return Array.from(map.values())
      .map(item => ({
        company: item.company,
        count: item.count,
        roleCount: item.roles.size,
        avgScore: Math.round(item.totalScore / item.count),
      }))
      .sort((a, b) => b.count - a.count);
  }, [records]);

  // Top 10 Roles for Bar Chart
  const topRolesChartData = useMemo(() => {
    return roleStats.slice(0, 10).map(r => ({
      name: r.role.length > 22 ? r.role.slice(0, 22) + '…' : r.role,
      fullName: r.role,
      Applications: r.count,
      AvgMatchScore: r.avgScore,
    }));
  }, [roleStats]);

  // Top 8 Companies for Pie/Bar Chart
  const topCompaniesChartData = useMemo(() => {
    return companyStats.slice(0, 8).map(c => ({
      name: c.company.length > 20 ? c.company.slice(0, 20) + '…' : c.company,
      fullName: c.company,
      value: c.count,
      avgScore: c.avgScore,
    }));
  }, [companyStats]);

  // Filtered detailed records
  const filteredRecords = useMemo(() => {
    const result = records.filter(r => {
      if (!searchTerm) return true;
      const q = searchTerm.toLowerCase();
      return (
        r.job_title?.toLowerCase().includes(q) ||
        r.company?.toLowerCase().includes(q) ||
        r.resume_name?.toLowerCase().includes(q) ||
        (r.candidate_name && r.candidate_name.toLowerCase().includes(q)) ||
        (r.job_location && r.job_location.toLowerCase().includes(q))
      );
    });

    result.sort((a, b) => {
      let aVal: any, bVal: any;
      switch (sortField) {
        case 'company': aVal = a.company || ''; bVal = b.company || ''; break;
        case 'role': aVal = a.job_title || ''; bVal = b.job_title || ''; break;
        case 'score': aVal = a.score || 0; bVal = b.score || 0; break;
        case 'date': aVal = a.tailored_date || ''; bVal = b.tailored_date || ''; break;
        default: aVal = ''; bVal = '';
      }
      if (typeof aVal === 'number') return sortDir === 'asc' ? aVal - bVal : bVal - aVal;
      return sortDir === 'asc' ? String(aVal).localeCompare(String(bVal)) : String(bVal).localeCompare(String(aVal));
    });

    return result;
  }, [records, searchTerm, sortField, sortDir]);

  const toggleSort = (field: 'company' | 'role' | 'date' | 'score') => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const exportFullAnalyticsReport = () => {
    if (records.length === 0) {
      toast({ title: 'No records to export', variant: 'destructive' });
      return;
    }

    // 1. Applications Sheet
    const appRows = filteredRecords.map((r, index) => ({
      'S.No': index + 1,
      'Candidate Name': r.candidate_name || 'N/A',
      'Position Applied (Role)': r.job_title || 'N/A',
      'Company Name': r.company || 'N/A',
      'Applied Date': new Date(r.tailored_date).toLocaleString(),
      'Location': r.job_location || 'Not specified',
      'Position Type': (r as any).position_type || 'N/A',
      'Match Score (%)': r.score ? `${r.score}%` : 'N/A',
      'HR Contact': (r as any).hr_contact || 'N/A',
      'Resume Used': r.resume_name || 'N/A',
      'Job Description URL': (r as any).job_url || 'N/A',
    }));

    // 2. Roles Breakdown Sheet
    const roleRows = roleStats.map((r, i) => ({
      'Rank': i + 1,
      'Role Title': r.role,
      'Total Applications': r.count,
      'Unique Companies': r.companyCount,
      'Avg Match Score (%)': `${r.avgScore}%`,
    }));

    // 3. Companies Breakdown Sheet
    const companyRows = companyStats.map((c, i) => ({
      'Rank': i + 1,
      'Company Name': c.company,
      'Total Applications Received': c.count,
      'Distinct Roles Applied': c.roleCount,
      'Avg Match Score (%)': `${c.avgScore}%`,
    }));

    const wb = XLSX.utils.book_new();

    const wsApps = XLSX.utils.json_to_sheet(appRows);
    XLSX.utils.book_append_sheet(wb, wsApps, 'Candidate Applications');

    const wsRoles = XLSX.utils.json_to_sheet(roleRows);
    XLSX.utils.book_append_sheet(wb, wsRoles, 'Roles Breakdown');

    const wsCompanies = XLSX.utils.json_to_sheet(companyRows);
    XLSX.utils.book_append_sheet(wb, wsCompanies, 'Companies Breakdown');

    const filename = `Waylle_Company_Analytics_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(wb, filename);

    toast({
      title: 'Report Exported Successfully!',
      description: `Downloaded ${records.length} application records across 3 sheets.`,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-w-5xl max-h-[90vh] flex flex-col p-6 overflow-hidden">
        <DialogHeader className="pb-4 border-b">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <DialogTitle className="text-2xl font-bold flex items-center gap-2">
                <Building2 className="h-6 w-6 text-primary" />
                Company & Roles Application Analytics
              </DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground mt-1">
                Deep dive into which companies and roles have the most candidate applications.
              </DialogDescription>
            </div>
            <Button onClick={exportFullAnalyticsReport} className="gap-2 shrink-0">
              <Download className="h-4 w-4" /> Export Complete Report ({totalApps})
            </Button>
          </div>
        </DialogHeader>

        {/* Top Key Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4">
          <Card className="bg-primary/5 border-primary/20 p-3">
            <p className="text-xs text-muted-foreground font-medium">Total Applications</p>
            <p className="text-2xl font-bold text-foreground flex items-center gap-1.5 mt-1">
              <FileText className="h-5 w-5 text-primary" /> {totalApps}
            </p>
          </Card>
          <Card className="bg-emerald-500/5 border-emerald-500/20 p-3">
            <p className="text-xs text-muted-foreground font-medium">Companies Applied</p>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 mt-1">
              <Building2 className="h-5 w-5" /> {uniqueCompaniesCount}
            </p>
          </Card>
          <Card className="bg-purple-500/5 border-purple-500/20 p-3">
            <p className="text-xs text-muted-foreground font-medium">Unique Job Roles</p>
            <p className="text-2xl font-bold text-purple-600 dark:text-purple-400 flex items-center gap-1.5 mt-1">
              <Briefcase className="h-5 w-5" /> {uniqueRolesCount}
            </p>
          </Card>
          <Card className="bg-amber-500/5 border-amber-500/20 p-3">
            <p className="text-xs text-muted-foreground font-medium">Avg Match Score</p>
            <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5 mt-1">
              <Award className="h-5 w-5" /> {avgScore}%
            </p>
          </Card>
        </div>

        {/* Tabs for Visualizations & Detailed Tables */}
        <Tabs value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="flex-1 flex flex-col min-h-0">
          <TabsList className="grid grid-cols-3 mb-3">
            <TabsTrigger value="roles" className="gap-2">
              <Briefcase className="h-4 w-4" /> Roles Breakdown
            </TabsTrigger>
            <TabsTrigger value="companies" className="gap-2">
              <Building2 className="h-4 w-4" /> Companies Breakdown
            </TabsTrigger>
            <TabsTrigger value="candidates" className="gap-2">
              <Users className="h-4 w-4" /> All Candidate Applications ({totalApps})
            </TabsTrigger>
          </TabsList>

          {/* ===== TAB 1: ROLES BREAKDOWN ===== */}
          <TabsContent value="roles" className="flex-1 overflow-y-auto space-y-4 pr-1">
            <Card className="p-4">
              <h4 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Briefcase className="h-4 w-4 text-primary" /> Most Applied Job Roles (Top 10)
              </h4>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topRolesChartData} margin={{ top: 10, right: 20, left: 0, bottom: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="name" angle={-25} textAnchor="end" interval={0} tick={{ fontSize: 11 }} />
                    <YAxis />
                    <Tooltip
                      formatter={(val: any, name: string) => [val, name === 'Applications' ? 'Applications' : 'Avg Score %']}
                      labelFormatter={(label, payload) => payload?.[0]?.payload?.fullName || label}
                    />
                    <Bar dataKey="Applications" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-4">
              <h4 className="text-sm font-semibold text-foreground mb-3">Role Distribution Summary</h4>
              <div className="overflow-x-auto max-h-60 overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rank</TableHead>
                      <TableHead>Role Title</TableHead>
                      <TableHead className="text-right">Applications</TableHead>
                      <TableHead className="text-right">Companies</TableHead>
                      <TableHead className="text-right">Avg Score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {roleStats.map((r, i) => (
                      <TableRow key={r.role}>
                        <TableCell className="font-mono text-xs text-muted-foreground">{i + 1}</TableCell>
                        <TableCell className="font-medium text-foreground">{r.role}</TableCell>
                        <TableCell className="text-right">
                          <Badge variant="secondary">{r.count}</Badge>
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">{r.companyCount}</TableCell>
                        <TableCell className="text-right font-medium text-primary">{r.avgScore}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          </TabsContent>

          {/* ===== TAB 2: COMPANIES BREAKDOWN ===== */}
          <TabsContent value="companies" className="flex-1 overflow-y-auto space-y-4 pr-1">
            <div className="grid md:grid-cols-2 gap-4">
              <Card className="p-4">
                <h4 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-primary" /> Top Companies by Application Volume
                </h4>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topCompaniesChartData} layout="vertical" margin={{ top: 5, right: 20, left: 40, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis type="number" />
                      <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 11 }} />
                      <Tooltip labelFormatter={(l, p) => p?.[0]?.payload?.fullName || l} />
                      <Bar dataKey="value" fill="#10b981" radius={[0, 4, 4, 0]} name="Applications" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-4 flex flex-col justify-center">
                <h4 className="text-sm font-semibold text-foreground mb-3 text-center">Company Market Share</h4>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={topCompaniesChartData}
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        dataKey="value"
                        label={({ name, value }) => `${name} (${value})`}
                      >
                        {topCompaniesChartData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip labelFormatter={(l, p) => p?.[0]?.payload?.fullName || l} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>

            <Card className="p-4">
              <h4 className="text-sm font-semibold text-foreground mb-3">All Companies Directory</h4>
              <div className="overflow-x-auto max-h-60 overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rank</TableHead>
                      <TableHead>Company Name</TableHead>
                      <TableHead className="text-right">Applications Received</TableHead>
                      <TableHead className="text-right">Distinct Roles</TableHead>
                      <TableHead className="text-right">Avg Match Score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {companyStats.map((c, i) => (
                      <TableRow key={c.company}>
                        <TableCell className="font-mono text-xs text-muted-foreground">{i + 1}</TableCell>
                        <TableCell className="font-medium text-foreground">{c.company}</TableCell>
                        <TableCell className="text-right">
                          <Badge variant="outline">{c.count}</Badge>
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">{c.roleCount}</TableCell>
                        <TableCell className="text-right font-medium text-emerald-600 dark:text-emerald-400">{c.avgScore}%</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          </TabsContent>

          {/* ===== TAB 3: CANDIDATE APPLICATION RECORDS ===== */}
          <TabsContent value="candidates" className="flex-1 overflow-y-auto space-y-3 pr-1">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search candidates, roles, companies, locations..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="pl-9 h-9"
                />
              </div>
              <Button variant="outline" size="sm" onClick={exportFullAnalyticsReport} className="gap-2">
                <Download className="h-4 w-4" /> Download Excel
              </Button>
            </div>

            <div className="border rounded-lg overflow-x-auto max-h-96">
              <Table>
                <TableHeader className="bg-muted/50 sticky top-0">
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead onClick={() => toggleSort('role')} className="cursor-pointer hover:bg-muted/80">
                      <span className="flex items-center gap-1">Role {sortField === 'role' && (sortDir === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}</span>
                    </TableHead>
                    <TableHead onClick={() => toggleSort('company')} className="cursor-pointer hover:bg-muted/80">
                      <span className="flex items-center gap-1">Company {sortField === 'company' && (sortDir === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}</span>
                    </TableHead>
                    <TableHead onClick={() => toggleSort('date')} className="cursor-pointer hover:bg-muted/80">
                      <span className="flex items-center gap-1">Applied Date {sortField === 'date' && (sortDir === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}</span>
                    </TableHead>
                    <TableHead onClick={() => toggleSort('score')} className="cursor-pointer hover:bg-muted/80 text-right">
                      <span className="flex items-center justify-end gap-1">Match Score {sortField === 'score' && (sortDir === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRecords.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                        No application records match your search.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredRecords.map((r, i) => (
                      <TableRow key={r.id || i}>
                        <TableCell className="font-mono text-xs text-muted-foreground">{i + 1}</TableCell>
                        <TableCell>
                          <div className="font-medium text-foreground">{r.job_title}</div>
                          <div className="text-xs text-muted-foreground">{r.job_location || (r as any).position_type || 'Full-time'}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-normal">{r.company}</Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {new Date(r.tailored_date).toLocaleDateString()} {new Date(r.tailored_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge className={r.score && r.score >= 70 ? 'bg-emerald-500' : r.score && r.score >= 40 ? 'bg-amber-500' : 'bg-red-500'}>
                            {r.score ? `${r.score}%` : 'N/A'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
