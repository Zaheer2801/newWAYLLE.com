import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, Crown, Sparkles, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface PricingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

const plans = [
  {
    id: 'pack_1000',
    name: 'Starter Wallet',
    priceUSD: '$5.00',
    credits: 1000,
    features: ['1,000 modular credits (~62–500 apps)', '2 cr base · +6 AI tailor · +4 Gmail send', 'Full history & Excel/CSV export'],
    popular: false,
  },
  {
    id: 'pack_2200',
    name: 'Growth Wallet',
    priceUSD: '$10.00',
    credits: 2200,
    features: ['2,200 credits (+10% bonus)', 'Credits never expire', 'All AI & Direct Gmail features unlocked'],
    popular: true,
  },
  {
    id: 'pack_5000',
    name: 'Power Wallet',
    priceUSD: '$20.00',
    credits: 5000,
    features: ['5,000 credits (+25% bonus)', '30+ applications/day ready', 'Priority support & full export suite'],
    popular: false,
  },
];

export default function PricingDialog({ open, onOpenChange, onSuccess }: PricingDialogProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const { toast } = useToast();

  const handlePurchase = async (planId: string) => {
    setLoading(planId);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { toast({ title: 'Please sign in first', variant: 'destructive' }); return; }

      const { data, error } = await supabase.functions.invoke('create-dodo-checkout', {
        body: {
          plan_id: planId,
          return_url: window.location.origin + '/?payment=success',
        },
      });

      if (error || data?.error) {
        toast({ title: data?.error || 'Failed to create checkout', variant: 'destructive' });
        return;
      }

      if (data?.checkout_url) {
        // Redirect to DODO Payments checkout
        window.location.href = data.checkout_url;
      } else {
        toast({ title: 'No checkout URL received', variant: 'destructive' });
      }
    } catch (err) {
      toast({ title: 'Something went wrong', variant: 'destructive' });
    } finally {
      setLoading(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Crown className="h-5 w-5 text-amber-500" /> Top Up Waylle Credits
          </DialogTitle>
          <DialogDescription>
            Pay only for enabled workflow features (from 2 credits per app). Credits never expire.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-3 pt-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`relative rounded-xl border-2 p-6 transition-all ${
                plan.popular
                  ? 'border-primary bg-primary/5 shadow-lg'
                  : 'border-border hover:border-primary/50'
              }`}
            >
              {plan.popular && (
                <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground gap-1">
                  <Sparkles className="h-3 w-3" /> Best Value
                </Badge>
              )}
              <h3 className="text-lg font-bold text-foreground">{plan.name}</h3>
              <p className="text-xs text-muted-foreground">{plan.credits.toLocaleString()} credits</p>
              <div className="mt-2">
                <span className="text-3xl font-extrabold text-foreground">{plan.priceUSD}</span>
              </div>
              <ul className="mt-4 space-y-2">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm text-foreground">
                    <Check className="h-4 w-4 text-emerald-500 shrink-0" /> {f}
                  </li>
                ))}
              </ul>
              <Button
                className="mt-6 w-full"
                variant={plan.popular ? 'default' : 'outline'}
                onClick={() => handlePurchase(plan.id)}
                disabled={!!loading}
              >
                {loading === plan.id ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Purchase'}
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
