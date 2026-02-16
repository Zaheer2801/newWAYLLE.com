import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Clock, CheckCircle, AlertCircle, MessageSquare } from 'lucide-react';

interface ServiceRequest {
  id: string;
  user_id: string | null;
  user_email: string | null;
  user_name: string | null;
  message: string;
  status: string;
  created_at: string;
}

export default function ServiceRequestsTab() {
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await (supabase as any)
        .from('service_requests')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) setRequests(data);
    } catch (err) {
      console.error('Failed to fetch service requests:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const updateStatus = async (id: string, status: string) => {
    const { error } = await (supabase as any)
      .from('service_requests')
      .update({ status })
      .eq('id', id);
    if (error) {
      toast({ title: 'Failed to update status', variant: 'destructive' });
    } else {
      toast({ title: `Request marked as ${status}` });
      fetchRequests();
    }
  };

  const statusColors: Record<string, string> = {
    pending: 'destructive',
    'in-progress': 'default',
    resolved: 'secondary',
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-primary" />
          <h3 className="text-lg font-semibold text-foreground">Service Requests from Chatbot</h3>
          <Badge variant="outline">{requests.length}</Badge>
        </div>
        <Button variant="outline" size="sm" onClick={fetchRequests} disabled={loading}>
          Refresh
        </Button>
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
                    <TableHead>Time</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Message</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                        No service requests yet. When users ask for help in the chatbot, their messages will appear here.
                      </TableCell>
                    </TableRow>
                  ) : (
                    requests.map((req) => (
                      <TableRow key={req.id}>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {new Date(req.created_at).toLocaleString()}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm font-medium">{req.user_name || 'Anonymous'}</div>
                          <div className="text-xs text-muted-foreground">{req.user_email || '—'}</div>
                        </TableCell>
                        <TableCell className="max-w-xs">
                          <p className="text-sm text-foreground">{req.message}</p>
                        </TableCell>
                        <TableCell>
                          <Badge variant={statusColors[req.status] as any || 'outline'}>
                            {req.status === 'pending' && <AlertCircle className="h-3 w-3 mr-1" />}
                            {req.status === 'resolved' && <CheckCircle className="h-3 w-3 mr-1" />}
                            {req.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Select value={req.status} onValueChange={(val) => updateStatus(req.id, val)}>
                            <SelectTrigger className="w-[130px] h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="pending">Pending</SelectItem>
                              <SelectItem value="in-progress">In Progress</SelectItem>
                              <SelectItem value="resolved">Resolved</SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))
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
