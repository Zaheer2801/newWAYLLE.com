import { useState, useMemo, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DollarSign, CreditCard, Download, Search, Tag, Users, Calendar, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import * as XLSX from 'xlsx';

interface PaymentLogRecord {
  id: string;
  user_id: string;
  source: string;
  event_id: string | null;
  plan_id: string | null;
  previous_limit: number;
  new_limit: number;
  amount_paid: number | null;
  note: string | null;
  created_at: string;
  user_email?: string;
  user_name?: string;
}

interface SubscriptionRow {
  id: string;
  user_id: string;
  plan: string;
  status: string;
  amount_paid: number | null;
  currency: string | null;
  resume_limit: number;
  resumes_used: number;
  created_at: string;
  updated_at: string;
  user_email?: string;
  user_name?: string;
}

interface PaymentsTabProps {
  users: Array<{
    user_id: string;
    email: string | null;
    full_name: string | null;
    subscription?: any;
  }>;
}

export default function PaymentsTab({ users }: PaymentsTabProps) {
  const { toast } = useToast();
  const [creditLogs, setCreditLogs] = useState<PaymentLogRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');

  const usersMap = useMemo(() => {
    const map = new Map<string, { email: string; name: string }>();
    users.forEach(u => {
      map.set(u.user_id, {
        email: u.email || '—',
        name: u.full_name || u.email || '—',
      });
    });
    return map;
  }, [users]);

  const fetchPaymentsData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch Subscription Credit Logs
      let logsData: any[] = [];
      let page = 0;
      const pageSize = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await (supabase as any)
          .from('subscription_credit_log')
          .select('*')
          .order('created_at', { ascending: false })
          .range(page * pageSize, (page + 1) * pageSize - 1);

        if (error || !data || data.length === 0) {
          hasMore = false;
        } else {
          logsData = [...logsData, ...data];
          if (data.length < pageSize) hasMore = false;
          else page++;
        }
      }

      // 2. Fetch All Subscriptions
      let subsData: any[] = [];
      page = 0;
      hasMore = true;
      while (hasMore) {
        const { data, error } = await (supabase as any)
          .from('subscriptions')
          .select('*')
          .order('updated_at', { ascending: false })
          .range(page * pageSize, (page + 1) * pageSize - 1);

        if (error || !data || data.length === 0) {
          hasMore = false;
        } else {
          subsData = [...subsData, ...data];
          if (data.length < pageSize) hasMore = false;
          else page++;
        }
      }

      // Enrich credit logs
      const enrichedLogs: PaymentLogRecord[] = logsData.map(log => {
        const user = usersMap.get(log.user_id);
        return {
          ...log,
          user_email: user?.email || '—',
          user_name: user?.name || '—',
        };
      });

      // Enrich subscriptions
      const enrichedSubs: SubscriptionRow[] = subsData.map(sub => {
        const user = usersMap.get(sub.user_id);
        return {
          ...sub,
          user_email: user?.email || '—',
          user_name: user?.name || '—',
        };
      });

      setCreditLogs(enrichedLogs);
      setSubscriptions(enrichedSubs);
    } catch (err) {
      console.error('Error fetching payments data:', err);
    } finally {
      setLoading(false);
    }
  }, [usersMap]);

  useEffect(() => {
    fetchPaymentsData();
  }, [fetchPaymentsData]);

  // Financial & Payment Metrics
  const paidSubs = useMemo(() => {
    return subscriptions.filter(s => s.plan !== 'free' || (s.amount_paid && s.amount_paid > 0));
  }, [subscriptions]);

  const totalRevenue = useMemo(() => {
    // Sum from credit logs or subscriptions
    const logSum = creditLogs.reduce((sum, log) => sum + (log.amount_paid || 0), 0);
    const subSum = paidSubs.reduce((sum, sub) => sum + (sub.amount_paid || 0), 0);
    return Math.max(logSum, subSum);
  }, [creditLogs, paidSubs]);

  const paidUsersCount = useMemo(() => {
    const paidUserIds = new Set<string>();
    paidSubs.forEach(s => paidUserIds.add(s.user_id));
    creditLogs.forEach(c => {
      if (c.amount_paid && c.amount_paid > 0) paidUserIds.add(c.user_id);
    });
    return paidUserIds.size;
  }, [paidSubs, creditLogs]);

  // Combined payment events timeline
  const combinedPayments = useMemo(() => {
    // Merge logs and paid subscriptions
    const list: Array<{
      id: string;
      user_id: string;
      user_name: string;
      user_email: string;
      plan: string;
      source: string;
      amount_paid: number;
      currency: string;
      details: string;
      date: string;
    }> = [];

    creditLogs.forEach(l => {
      list.push({
        id: l.id,
        user_id: l.user_id,
        user_name: l.user_name || '—',
        user_email: l.user_email || '—',
        plan: l.plan_id || 'Subscription Plan',
        source: l.source === 'dodo_webhook' ? 'Dodo Payments' : l.source === 'promo_code' ? 'Promo Code' : 'Admin Manual',
        amount_paid: l.amount_paid || 0,
        currency: 'USD',
        details: `Limit: ${l.previous_limit} → ${l.new_limit} (${l.note || 'Credit Grant'})`,
        date: l.created_at,
      });
    });

    // Also include paid subscription records if not already in logs
    paidSubs.forEach(s => {
      const existsInLogs = list.some(l => l.user_id === s.user_id && Math.abs(new Date(l.date).getTime() - new Date(s.updated_at).getTime()) < 60000);
      if (!existsInLogs) {
        list.push({
          id: s.id,
          user_id: s.user_id,
          user_name: s.user_name || '—',
          user_email: s.user_email || '—',
          plan: s.plan.toUpperCase(),
          source: s.currency === 'INR' ? 'Razorpay' : 'Direct Payment',
          amount_paid: s.amount_paid || 0,
          currency: s.currency || 'USD',
          details: `Resume Limit: ${s.resume_limit} (Used: ${s.resumes_used})`,
          date: s.updated_at || s.created_at,
        });
      }
    });

    // Apply search and filters
    return list.filter(item => {
      if (search) {
        const q = search.toLowerCase();
        if (!(item.user_name.toLowerCase().includes(q) || item.user_email.toLowerCase().includes(q) || item.plan.toLowerCase().includes(q) || item.source.toLowerCase().includes(q))) return false;
      }
      if (sourceFilter !== 'all' && !item.source.toLowerCase().includes(sourceFilter.toLowerCase())) return false;
      if (planFilter !== 'all' && !item.plan.toLowerCase().includes(planFilter.toLowerCase())) return false;
      return true;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [creditLogs, paidSubs, search, sourceFilter, planFilter]);

  const exportPaymentsToExcel = () => {
    const rows = combinedPayments.map((p, i) => ({
      'S.No': i + 1,
      'User Name': p.user_name,
      'User Email': p.user_email,
      'Plan Purchased': p.plan,
      'Amount Paid': p.amount_paid ? `${p.currency === 'INR' ? '₹' : '$'}${p.amount_paid}` : '$0.00',
      'Payment Source': p.source,
      'Credit & Limit Details': p.details,
      'Payment Date': new Date(p.date).toLocaleString(),
      'User ID': p.user_id,
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Payment History');
    XLSX.writeFile(wb, `Waylle_Payments_${new Date().toISOString().split('T')[0]}.xlsx`);

    toast({ title: 'Payments Report Exported!', description: `Exported ${combinedPayments.length} transactions.` });
  };

  return (
    <div className="space-y-6">
      {/* Top Metrics Cards */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="bg-emerald-500/5 border-emerald-500/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Revenue Collected</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <DollarSign className="h-7 w-7" /> ${totalRevenue > 0 ? totalRevenue.toLocaleString() : '0.00'}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Paid Customers</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-foreground flex items-center gap-2">
              <Users className="h-7 w-7 text-primary" /> {paidUsersCount}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-purple-500/5 border-purple-500/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Payment Transactions</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-purple-600 dark:text-purple-400 flex items-center gap-2">
              <CreditCard className="h-7 w-7" /> {combinedPayments.length}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-amber-500/5 border-amber-500/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Paid Plans</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-amber-600 dark:text-amber-400 flex items-center gap-2">
              <CheckCircle2 className="h-7 w-7" /> {paidSubs.length}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Export Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative max-w-xs flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search user, email, plan, source..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <Select value={sourceFilter} onValueChange={setSourceFilter}>
            <SelectTrigger className="w-[150px] h-9"><SelectValue placeholder="Payment Source" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Sources</SelectItem>
              <SelectItem value="dodo">Dodo Payments</SelectItem>
              <SelectItem value="razorpay">Razorpay</SelectItem>
              <SelectItem value="promo">Promo Codes</SelectItem>
              <SelectItem value="admin">Admin Manual</SelectItem>
            </SelectContent>
          </Select>
          <Select value={planFilter} onValueChange={setPlanFilter}>
            <SelectTrigger className="w-[140px] h-9"><SelectValue placeholder="Plan" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Plans</SelectItem>
              <SelectItem value="starter">Starter</SelectItem>
              <SelectItem value="pro">Pro</SelectItem>
              <SelectItem value="enterprise">Enterprise</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button onClick={exportPaymentsToExcel} variant="outline" className="gap-2 shrink-0">
          <Download className="h-4 w-4" /> Export Payments ({combinedPayments.length})
        </Button>
      </div>

      {/* Payments History Table */}
      <Card>
        <CardHeader className="pb-3 border-b">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" />
            Payment History & Credit Audit Trail ({combinedPayments.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center py-16">
              <div className="h-7 w-7 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          ) : combinedPayments.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              No payment transactions match your filters.
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
              <Table>
                <TableHeader className="bg-muted/50 sticky top-0">
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Plan</TableHead>
                    <TableHead>Amount Paid</TableHead>
                    <TableHead>Payment Source</TableHead>
                    <TableHead>Limit & Grant Details</TableHead>
                    <TableHead className="text-right">Date & Time</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {combinedPayments.map((p, idx) => (
                    <TableRow key={p.id || idx}>
                      <TableCell>
                        <div className="font-medium text-foreground">{p.user_name}</div>
                        <div className="text-xs text-muted-foreground font-mono">{p.user_email}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="uppercase font-semibold text-xs">
                          {p.plan}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-bold text-emerald-600 dark:text-emerald-400">
                        {p.amount_paid && p.amount_paid > 0 ? (
                          `${p.currency === 'INR' ? '₹' : '$'}${p.amount_paid}`
                        ) : (
                          <span className="text-muted-foreground font-normal">Free / Included</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          className={
                            p.source.includes('Dodo')
                              ? 'bg-blue-500'
                              : p.source.includes('Razorpay')
                              ? 'bg-purple-500'
                              : p.source.includes('Promo')
                              ? 'bg-amber-500'
                              : 'bg-gray-500'
                          }
                        >
                          {p.source}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs">
                        {p.details}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(p.date).toLocaleDateString()} {new Date(p.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
