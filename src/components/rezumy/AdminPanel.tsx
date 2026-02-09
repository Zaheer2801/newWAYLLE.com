import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import {
  Users, FileText, Shield, Search, AlertTriangle, Ban, CheckCircle, ArrowLeft,
} from 'lucide-react';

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

export default function AdminPanel() {
  const { setView } = useApp();
  const { toast } = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [search, setSearch] = useState('');
  const [stats, setStats] = useState({ totalUsers: 0, totalResumes: 0, activeSubscriptions: 0 });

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
      // Fetch profiles
      const { data: profiles } = await (supabase as any).from('profiles').select('*').order('created_at', { ascending: false });
      // Fetch subscriptions
      const { data: subs } = await (supabase as any).from('subscriptions').select('*');
      // Fetch resume counts per user
      const { data: resumes } = await (supabase as any).from('tailored_resumes').select('user_id');

      if (!profiles) return;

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
      setStats({
        totalUsers: userRows.length,
        totalResumes: (resumes || []).length,
        activeSubscriptions: (subs || []).filter((s: any) => s.status === 'active' && s.plan !== 'free').length,
      });
    } catch (err) {
      console.error('Admin fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAdmin().then(ok => {
      setIsAdmin(ok);
      if (ok) fetchData();
      else setLoading(false);
    });
  }, [checkAdmin, fetchData]);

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

  // Detect duplicate emails
  const duplicateEmails = (() => {
    const emailCount = new Map<string, number>();
    users.forEach(u => {
      if (u.email) emailCount.set(u.email, (emailCount.get(u.email) || 0) + 1);
    });
    const dupes = new Set<string>();
    emailCount.forEach((count, email) => { if (count > 1) dupes.add(email); });
    return dupes;
  })();

  const filtered = users.filter(u => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      u.display_id.toLowerCase().includes(q) ||
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q)
    );
  });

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
        <Button variant="ghost" size="icon" onClick={() => setView('dashboard')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" /> Admin Panel
          </h1>
          <p className="text-sm text-muted-foreground">User management & monitoring</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid gap-4 sm:grid-cols-3 mb-8">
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
      </div>

      {/* Duplicates warning */}
      {duplicateEmails.size > 0 && (
        <Card className="mb-6 border-amber-500/50 bg-amber-500/5">
          <CardContent className="pt-4">
            <p className="flex items-center gap-2 text-amber-600 font-medium">
              <AlertTriangle className="h-4 w-4" /> Duplicate emails detected: {[...duplicateEmails].join(', ')}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Search */}
      <div className="relative mb-6 max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search by name, email, or ID…" value={search} onChange={e => setSearch(e.target.value)} className="pl-10" />
      </div>

      {/* Users table */}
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
                    <TableHead>ID</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Resumes</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Joined</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map(u => (
                    <TableRow key={u.user_id} className={duplicateEmails.has(u.email || '') ? 'bg-amber-500/5' : ''}>
                      <TableCell className="font-mono text-xs">{u.display_id}</TableCell>
                      <TableCell>{u.full_name || '—'}</TableCell>
                      <TableCell className="text-sm">{u.email || '—'}</TableCell>
                      <TableCell>
                        <Badge variant={u.subscription?.plan === 'free' ? 'secondary' : 'default'}>
                          {u.subscription?.plan || 'free'}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {u.resume_count} / {u.subscription?.resume_limit ?? 10}
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.subscription?.status === 'suspended' ? 'destructive' : 'outline'}>
                          {u.subscription?.status || 'active'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {new Date(u.created_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <Button
                          variant={u.subscription?.status === 'suspended' ? 'outline' : 'destructive'}
                          size="sm"
                          onClick={() => handleSuspend(u.user_id, u.subscription?.status || 'active')}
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
    </div>
  );
}
