import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  Users, FileText, Shield, Search, AlertTriangle, Ban, CheckCircle, ArrowLeft, Activity, Clock, Tag, Download, ArrowUpDown, ChevronUp, ChevronDown, Filter, X, Eye, MessageSquare, Bot, CreditCard, DollarSign,
} from 'lucide-react';
import PromoCodesTab from './PromoCodesTab';
import ServiceRequestsTab from './ServiceRequestsTab';
import BrowserAgentTab from './BrowserAgentTab';
import PaymentsTab from './PaymentsTab';
import * as XLSX from 'xlsx';

interface UserRow {
  user_id: string;
  display_id: string;
  full_name: string | null;
  email: string | null;
  created_at: string;
  subscription?: {
    plan: string;
    resume_limit: number;
    resumes_used: number;
    status: string;
  };
  resume_count?: number;
}

interface ActivityLog {
  id: string;
  user_id: string;
  action: string;
  details: Record<string, any>;
  created_at: string;
  user_email?: string;
  user_name?: string;
}

const actionLabels: Record<string, { label: string; color: string }> = {
  resume_uploaded: { label: 'Resume Uploaded', color: 'bg-blue-500' },
  resume_deleted: { label: 'Resume Deleted', color: 'bg-red-500' },
  job_parsed: { label: 'Job Parsed', color: 'bg-purple-500' },
  matching_run: { label: 'Matching Run', color: 'bg-amber-500' },
  optimization_run: { label: 'Optimization Run', color: 'bg-emerald-500' },
  resume_downloaded: { label: 'Resume Downloaded', color: 'bg-cyan-500' },
  cover_letter_generated: { label: 'Cover Letter Generated', color: 'bg-indigo-500' },
  tailored_resume_saved: { label: 'Tailored Resume Saved', color: 'bg-teal-500' },
  signed_in: { label: 'Signed In', color: 'bg-green-500' },
  signed_out: { label: 'Signed Out', color: 'bg-gray-500' },
};

type SortField = 'display_id' | 'full_name' | 'email' | 'plan' | 'resume_count' | 'status' | 'created_at';
type SortDir = 'asc' | 'desc';

export default function AdminPanel() {
  const { setView } = useApp();
  const { toast } = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [logsLoading, setLogsLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [search, setSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [stats, setStats] = useState({ totalUsers: 0, totalResumes: 0, activeSubscriptions: 0, totalActions: 0 });

  // Advanced filters
  const [planFilter, setPlanFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortField, setSortField] = useState<SortField>('created_at');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  // Activity log filters
  const [actionFilter, setActionFilter] = useState('all');
  const [logUserFilter, setLogUserFilter] = useState('all');
  const [logDateFrom, setLogDateFrom] = useState('');
  const [logDateTo, setLogDateTo] = useState('');

  // User drill-down
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null);

  const checkAdmin = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return false;
    const { data } = await (supabase as any).from('user_roles')
      .select('role')
      .eq('user_id', session.user.id)
      .eq('role', 'admin')
      .maybeSingle();
    return !!data;
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const fetchAllRows = async (table: string, selectFields: string = '*', orderCol?: string) => {
        let allData: any[] = [];
        let page = 0;
        const pageSize = 1000;
        let hasMore = true;
        while (hasMore) {
          let query = (supabase as any).from(table).select(selectFields);
          if (orderCol) query = query.order(orderCol, { ascending: false });
          const { data, error } = await query.range(page * pageSize, (page + 1) * pageSize - 1);
          if (error || !data || data.length === 0) {
            hasMore = false;
          } else {
            allData = [...allData, ...data];
            if (data.length < pageSize) hasMore = false;
            else page++;
          }
        }
        return allData;
      };

      const profiles = await fetchAllRows('profiles', '*', 'created_at');
      const subs = await fetchAllRows('subscriptions', '*');
      const resumes = await fetchAllRows('tailored_resumes', 'user_id');

      if (!profiles || profiles.length === 0) return;

      const subsMap = new Map<string, any>();
      (subs || []).forEach((s: any) => subsMap.set(s.user_id, s));

      const resumeCounts = new Map<string, number>();
      (resumes || []).forEach((r: any) => {
        resumeCounts.set(r.user_id, (resumeCounts.get(r.user_id) || 0) + 1);
      });

      const userRows: UserRow[] = profiles.map((p: any) => ({
        user_id: p.user_id,
        display_id: p.display_id,
        full_name: p.full_name,
        email: p.email,
        created_at: p.created_at,
        subscription: subsMap.get(p.user_id) ? {
          plan: subsMap.get(p.user_id).plan,
          resume_limit: subsMap.get(p.user_id).resume_limit,
          resumes_used: subsMap.get(p.user_id).resumes_used,
          status: subsMap.get(p.user_id).status,
        } : undefined,
        resume_count: resumeCounts.get(p.user_id) || 0,
      }));

      setUsers(userRows);
      setStats(prev => ({
        ...prev,
        totalUsers: userRows.length,
        totalResumes: (resumes || []).length,
        activeSubscriptions: (subs || []).filter((s: any) => s.status === 'active' && s.plan !== 'free').length,
      }));
    } catch (err) {
      console.error('Admin fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchActivityLogs = useCallback(async () => {
    setLogsLoading(true);
    try {
      const { data: logs } = await (supabase as any)
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500);

      if (!logs) { setActivityLogs([]); return; }

      const enriched: ActivityLog[] = logs.map((log: any) => {
        const user = users.find(u => u.user_id === log.user_id);
        return {
          ...log,
          user_email: user?.email || '—',
          user_name: user?.full_name || '—',
        };
      });

      setActivityLogs(enriched);
      setStats(prev => ({ ...prev, totalActions: logs.length }));
    } catch (err) {
      console.error('Activity logs fetch error:', err);
    } finally {
      setLogsLoading(false);
    }
  }, [users]);

  useEffect(() => {
    checkAdmin().then(ok => {
      setIsAdmin(ok);
      if (ok) fetchData();
      else setLoading(false);
    });
  }, [checkAdmin, fetchData]);

  useEffect(() => {
    if (users.length > 0) fetchActivityLogs();
  }, [users, fetchActivityLogs]);

  const handleSuspend = async (userId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'suspended' ? 'active' : 'suspended';
    const { error } = await (supabase as any).from('subscriptions')
      .update({ status: newStatus })
      .eq('user_id', userId);
    if (error) {
      toast({ title: 'Failed to update status', variant: 'destructive' });
    } else {
      toast({ title: `User ${newStatus === 'suspended' ? 'suspended' : 'reactivated'}` });
      fetchData();
    }
  };

  const duplicateEmails = useMemo(() => {
    const emailCount = new Map<string, number>();
    users.forEach(u => {
      if (u.email) emailCount.set(u.email, (emailCount.get(u.email) || 0) + 1);
    });
    const dupes = new Set<string>();
    emailCount.forEach((count, email) => { if (count > 1) dupes.add(email); });
    return dupes;
  }, [users]);

  // Sorting helper
  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 ml-1 opacity-40" />;
    return sortDir === 'asc' ? <ChevronUp className="h-3 w-3 ml-1" /> : <ChevronDown className="h-3 w-3 ml-1" />;
  };

  const filtered = useMemo(() => {
    const result = users.filter(u => {
      if (search) {
        const q = search.toLowerCase();
        if (!(u.display_id.toLowerCase().includes(q) || (u.full_name || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q))) return false;
      }
      if (planFilter !== 'all' && (u.subscription?.plan || 'free') !== planFilter) return false;
      if (statusFilter !== 'all' && (u.subscription?.status || 'active') !== statusFilter) return false;
      return true;
    });

    result.sort((a, b) => {
      let aVal: any, bVal: any;
      switch (sortField) {
        case 'display_id': aVal = a.display_id; bVal = b.display_id; break;
        case 'full_name': aVal = a.full_name || ''; bVal = b.full_name || ''; break;
        case 'email': aVal = a.email || ''; bVal = b.email || ''; break;
        case 'plan': aVal = a.subscription?.plan || 'free'; bVal = b.subscription?.plan || 'free'; break;
        case 'resume_count': aVal = a.resume_count || 0; bVal = b.resume_count || 0; break;
        case 'status': aVal = a.subscription?.status || 'active'; bVal = b.subscription?.status || 'active'; break;
        case 'created_at': aVal = a.created_at; bVal = b.created_at; break;
        default: aVal = ''; bVal = '';
      }
      if (typeof aVal === 'number') return sortDir === 'asc' ? aVal - bVal : bVal - aVal;
      return sortDir === 'asc' ? String(aVal).localeCompare(String(bVal)) : String(bVal).localeCompare(String(aVal));
    });

    return result;
  }, [users, search, planFilter, statusFilter, sortField, sortDir]);

  // Activity log filtering
  const filteredLogs = useMemo(() => {
    return activityLogs.filter(log => {
      if (logSearch) {
        const q = logSearch.toLowerCase();
        if (!(log.action.toLowerCase().includes(q) || (log.user_email || '').toLowerCase().includes(q) || (log.user_name || '').toLowerCase().includes(q) || JSON.stringify(log.details).toLowerCase().includes(q))) return false;
      }
      if (actionFilter !== 'all' && log.action !== actionFilter) return false;
      if (logUserFilter !== 'all' && log.user_id !== logUserFilter) return false;
      if (logDateFrom && new Date(log.created_at) < new Date(logDateFrom)) return false;
      if (logDateTo && new Date(log.created_at) > new Date(logDateTo + 'T23:59:59')) return false;
      return true;
    });
  }, [activityLogs, logSearch, actionFilter, logUserFilter, logDateFrom, logDateTo]);

  // User drill-down logs
  const selectedUserLogs = useMemo(() => {
    if (!selectedUser) return [];
    return activityLogs.filter(l => l.user_id === selectedUser.user_id);
  }, [selectedUser, activityLogs]);

  // Export functions
  const exportUsersToExcel = () => {
    const rows = filtered.map((u, i) => ({
      'S.No': i + 1,
      'ID': u.display_id,
      'Name': u.full_name || '',
      'Email': u.email || '',
      'Plan': u.subscription?.plan || 'free',
      'Resumes Created': u.resume_count || 0,
      'Resume Limit': u.subscription?.resume_limit ?? 10,
      'Status': u.subscription?.status || 'active',
      'Joined': new Date(u.created_at).toLocaleDateString(),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = Object.keys(rows[0] || {}).map(k => ({ wch: Math.max(k.length, 15) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Users');
    XLSX.writeFile(wb, `Admin_Users_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast({ title: 'Users exported to Excel!' });
  };

  const exportLogsToExcel = () => {
    const rows = filteredLogs.map((log, i) => ({
      'S.No': i + 1,
      'Date & Time': new Date(log.created_at).toLocaleString(),
      'User Name': log.user_name || '',
      'User Email': log.user_email || '',
      'Action': actionLabels[log.action]?.label || log.action,
      'Details': Object.entries(log.details || {}).map(([k, v]) => `${k}: ${v}`).join(', ') || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = Object.keys(rows[0] || {}).map(k => ({ wch: Math.max(k.length, 20) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Activity Logs');
    XLSX.writeFile(wb, `Admin_ActivityLogs_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast({ title: 'Activity logs exported to Excel!' });
  };

  const exportUserDetailToExcel = () => {
    if (!selectedUser) return;
    const rows = selectedUserLogs.map((log, i) => ({
      'S.No': i + 1,
      'Date & Time': new Date(log.created_at).toLocaleString(),
      'Action': actionLabels[log.action]?.label || log.action,
      'Details': Object.entries(log.details || {}).map(([k, v]) => `${k}: ${v}`).join(', ') || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = Object.keys(rows[0] || {}).map(k => ({ wch: Math.max(k.length, 20) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'User Activity');
    XLSX.writeFile(wb, `User_${selectedUser.display_id}_Activity_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast({ title: `Exported activity for ${selectedUser.full_name || selectedUser.display_id}` });
  };

  // Unique actions from logs for filter dropdown
  const uniqueActions = useMemo(() => [...new Set(activityLogs.map(l => l.action))], [activityLogs]);

  const hasActiveFilters = planFilter !== 'all' || statusFilter !== 'all';
  const hasActiveLogFilters = actionFilter !== 'all' || logUserFilter !== 'all' || logDateFrom || logDateTo;

  if (!isAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Card className="max-w-md">
          <CardContent className="pt-6 text-center">
            <Shield className="mx-auto h-12 w-12 text-destructive mb-4" />
            <h2 className="text-xl font-bold text-foreground">Access Denied</h2>
            <p className="text-muted-foreground mt-2">You don't have admin privileges.</p>
            <Button className="mt-4" onClick={() => setView('dashboard')}>Back to Dashboard</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      <div className="flex items-center gap-3 mb-8">
        <Button variant="ghost" size="icon" aria-label="Back to dashboard" onClick={() => setView('dashboard')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" /> Admin Panel
          </h1>
          <p className="text-sm text-muted-foreground">User management & activity monitoring</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-4 mb-8">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Users</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold text-foreground flex items-center gap-2"><Users className="h-6 w-6 text-primary" /> {stats.totalUsers}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Resumes</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold text-foreground flex items-center gap-2"><FileText className="h-6 w-6 text-primary" /> {stats.totalResumes}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Paid Subscriptions</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold text-foreground flex items-center gap-2"><CheckCircle className="h-6 w-6 text-emerald-500" /> {stats.activeSubscriptions}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Activity Logs</CardTitle></CardHeader>
          <CardContent><p className="text-3xl font-bold text-foreground flex items-center gap-2"><Activity className="h-6 w-6 text-amber-500" /> {stats.totalActions}</p></CardContent>
        </Card>
      </div>

      {duplicateEmails.size > 0 && (
        <Card className="mb-6 border-amber-500/50 bg-amber-500/5">
          <CardContent className="pt-4">
            <p className="flex items-center gap-2 text-amber-600 font-medium">
              <AlertTriangle className="h-4 w-4" /> Duplicate emails detected: {[...duplicateEmails].join(', ')}
            </p>
          </CardContent>
        </Card>
      )}

      {/* User Drill-Down Dialog */}
      {selectedUser && (
        <Card className="mb-6 border-primary/30 bg-primary/5">
          <CardContent className="pt-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                  <Eye className="h-5 w-5 text-primary" />
                  User Detail: {selectedUser.full_name || selectedUser.display_id}
                </h3>
                <p className="text-sm text-muted-foreground">{selectedUser.email} · Plan: {selectedUser.subscription?.plan || 'free'} · Resumes: {selectedUser.resume_count}</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={exportUserDetailToExcel} className="gap-1">
                  <Download className="h-3.5 w-3.5" /> Export
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setSelectedUser(null)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedUserLogs.length === 0 ? (
                    <TableRow><TableCell colSpan={3} className="text-center py-6 text-muted-foreground">No activity recorded for this user</TableCell></TableRow>
                  ) : selectedUserLogs.map(log => {
                    const info = actionLabels[log.action] || { label: log.action, color: 'bg-gray-500' };
                    return (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{new Date(log.created_at).toLocaleString()}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className={`h-2 w-2 rounded-full ${info.color}`} />
                            <span className="text-sm">{info.label}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                          {Object.keys(log.details || {}).length > 0 ? Object.entries(log.details).map(([k, v]) => `${k}: ${v}`).join(', ') : '—'}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="users" className="space-y-6">
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="users" className="gap-2"><Users className="h-4 w-4" /> Users</TabsTrigger>
          <TabsTrigger value="payments" className="gap-2"><CreditCard className="h-4 w-4" /> Payments & Revenue</TabsTrigger>
          <TabsTrigger value="activity" className="gap-2"><Activity className="h-4 w-4" /> Activity Logs</TabsTrigger>
          <TabsTrigger value="requests" className="gap-2"><MessageSquare className="h-4 w-4" /> Service Requests</TabsTrigger>
          <TabsTrigger value="promos" className="gap-2"><Tag className="h-4 w-4" /> Promo Codes</TabsTrigger>
          <TabsTrigger value="browser-agent" className="gap-2"><Bot className="h-4 w-4" /> Browser Agent</TabsTrigger>
        </TabsList>

        {/* ========== USERS TAB ========== */}
        <TabsContent value="users">
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <div className="relative max-w-xs flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search by name, email, or ID…" value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
            </div>
            <Select value={planFilter} onValueChange={setPlanFilter}>
              <SelectTrigger className="w-[130px]"><SelectValue placeholder="Plan" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Plans</SelectItem>
                <SelectItem value="free">Free</SelectItem>
                <SelectItem value="starter">Starter</SelectItem>
                <SelectItem value="pro">Pro</SelectItem>
                <SelectItem value="enterprise">Enterprise</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[130px]"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
              </SelectContent>
            </Select>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={() => { setPlanFilter('all'); setStatusFilter('all'); }} className="gap-1 text-xs">
                <X className="h-3 w-3" /> Clear Filters
              </Button>
            )}
            <div className="ml-auto">
              <Button variant="outline" size="sm" onClick={exportUsersToExcel} disabled={filtered.length === 0} className="gap-1">
                <Download className="h-3.5 w-3.5" /> Export ({filtered.length})
              </Button>
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center justify-center p-12">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('display_id')}>
                          <span className="flex items-center">ID <SortIcon field="display_id" /></span>
                        </TableHead>
                        <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('full_name')}>
                          <span className="flex items-center">Name <SortIcon field="full_name" /></span>
                        </TableHead>
                        <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('email')}>
                          <span className="flex items-center">Email <SortIcon field="email" /></span>
                        </TableHead>
                        <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('plan')}>
                          <span className="flex items-center">Plan <SortIcon field="plan" /></span>
                        </TableHead>
                        <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('resume_count')}>
                          <span className="flex items-center">Resumes <SortIcon field="resume_count" /></span>
                        </TableHead>
                        <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('status')}>
                          <span className="flex items-center">Status <SortIcon field="status" /></span>
                        </TableHead>
                        <TableHead className="cursor-pointer select-none" onClick={() => toggleSort('created_at')}>
                          <span className="flex items-center">Joined <SortIcon field="created_at" /></span>
                        </TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filtered.map(u => (
                        <TableRow key={u.user_id} className={`${duplicateEmails.has(u.email || '') ? 'bg-amber-500/5' : ''} cursor-pointer hover:bg-muted/50`} onClick={() => setSelectedUser(u)}>
                          <TableCell className="font-mono text-xs">{u.display_id}</TableCell>
                          <TableCell>{u.full_name || '—'}</TableCell>
                          <TableCell className="text-sm">{u.email || '—'}</TableCell>
                          <TableCell>
                            <Badge variant={u.subscription?.plan === 'free' ? 'secondary' : 'default'}>
                              {u.subscription?.plan || 'free'}
                            </Badge>
                          </TableCell>
                          <TableCell>{u.resume_count} / {u.subscription?.resume_limit ?? 10}</TableCell>
                          <TableCell>
                            <Badge variant={u.subscription?.status === 'suspended' ? 'destructive' : 'outline'}>
                              {u.subscription?.status || 'active'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">{new Date(u.created_at).toLocaleDateString()}</TableCell>
                          <TableCell>
                            <Button
                              variant={u.subscription?.status === 'suspended' ? 'outline' : 'destructive'}
                              size="sm"
                              onClick={(e) => { e.stopPropagation(); handleSuspend(u.user_id, u.subscription?.status || 'active'); }}
                            >
                              {u.subscription?.status === 'suspended' ? (
                                <><CheckCircle className="h-3 w-3 mr-1" /> Reactivate</>
                              ) : (
                                <><Ban className="h-3 w-3 mr-1" /> Suspend</>
                              )}
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {filtered.length === 0 && (
                        <TableRow><TableCell colSpan={8} className="text-center py-8 text-muted-foreground">No users found</TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ========== ACTIVITY LOGS TAB ========== */}
        <TabsContent value="activity">
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <div className="relative max-w-xs flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search activity logs…" value={logSearch} onChange={e => setLogSearch(e.target.value)} className="pl-10" />
            </div>
            <Select value={actionFilter} onValueChange={setActionFilter}>
              <SelectTrigger className="w-[180px]"><SelectValue placeholder="Action" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Actions</SelectItem>
                {uniqueActions.map(a => (
                  <SelectItem key={a} value={a}>{actionLabels[a]?.label || a}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={logUserFilter} onValueChange={setLogUserFilter}>
              <SelectTrigger className="w-[180px]"><SelectValue placeholder="User" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Users</SelectItem>
                {users.map(u => (
                  <SelectItem key={u.user_id} value={u.user_id}>{u.full_name || u.email || u.display_id}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="date" value={logDateFrom} onChange={e => setLogDateFrom(e.target.value)} className="w-[140px]" placeholder="From" />
            <Input type="date" value={logDateTo} onChange={e => setLogDateTo(e.target.value)} className="w-[140px]" placeholder="To" />
            {hasActiveLogFilters && (
              <Button variant="ghost" size="sm" onClick={() => { setActionFilter('all'); setLogUserFilter('all'); setLogDateFrom(''); setLogDateTo(''); }} className="gap-1 text-xs">
                <X className="h-3 w-3" /> Clear
              </Button>
            )}
            <div className="ml-auto flex gap-2">
              <Button variant="outline" size="sm" onClick={fetchActivityLogs} disabled={logsLoading}>Refresh</Button>
              <Button variant="outline" size="sm" onClick={exportLogsToExcel} disabled={filteredLogs.length === 0} className="gap-1">
                <Download className="h-3.5 w-3.5" /> Export ({filteredLogs.length})
              </Button>
            </div>
          </div>

          <Card>
            <CardContent className="p-0">
              {logsLoading ? (
                <div className="flex items-center justify-center p-12">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Time</TableHead>
                        <TableHead>User</TableHead>
                        <TableHead>Action</TableHead>
                        <TableHead>Details</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredLogs.map(log => {
                        const actionInfo = actionLabels[log.action] || { label: log.action, color: 'bg-gray-500' };
                        return (
                          <TableRow key={log.id}>
                            <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                              <div className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {new Date(log.created_at).toLocaleString()}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="text-sm font-medium">{log.user_name}</div>
                              <div className="text-xs text-muted-foreground">{log.user_email}</div>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div className={`h-2 w-2 rounded-full ${actionInfo.color}`} />
                                <span className="text-sm font-medium">{actionInfo.label}</span>
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground max-w-xs truncate">
                              {Object.keys(log.details || {}).length > 0
                                ? Object.entries(log.details).map(([k, v]) => `${k}: ${v}`).join(', ')
                                : '—'}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {filteredLogs.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                            No activity logs match your filters.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <PaymentsTab users={users} />
        </TabsContent>

        <TabsContent value="requests">
          <ServiceRequestsTab />
        </TabsContent>

        <TabsContent value="promos">
          <PromoCodesTab />
        </TabsContent>

        <TabsContent value="browser-agent">
          <BrowserAgentTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
