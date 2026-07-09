import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';

export default function AdminLogin() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-access', {
        body: { code },
      });
      if (error || data?.error) {
        toast({ title: 'Access denied', description: data?.error || 'Invalid access code', variant: 'destructive' });
        return;
      }

      const { error: verifyError } = await supabase.auth.verifyOtp({
        token_hash: data.token_hash,
        type: 'magiclink',
      });
      if (verifyError) {
        toast({ title: 'Login failed', description: verifyError.message, variant: 'destructive' });
        return;
      }

      toast({ title: 'Welcome, Admin!' });
      navigate('/');
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Login failed', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-md p-8 text-center">
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary shadow-lg shadow-primary/25">
          <Shield className="h-7 w-7 text-primary-foreground" />
        </div>
        <h1 className="text-2xl font-bold text-foreground">Admin Access</h1>
        <p className="mt-2 text-sm text-muted-foreground">Restricted to authorized administrators only</p>

        <form onSubmit={handleLogin} className="mt-8 space-y-4 text-left">
          <div className="space-y-2">
            <Label htmlFor="code">Access Code</Label>
            <Input id="code" type="password" value={code} onChange={(e) => setCode(e.target.value)} required placeholder="••••••••" autoFocus />
          </div>
          <Button type="submit" disabled={loading} size="lg" className="w-full">
            {loading ? 'Verifying...' : 'Enter'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
