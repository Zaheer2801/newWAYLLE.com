import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Check, Crown, Sparkles, Loader2, Tag } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useApp } from '@/context/AppContext';

declare global {
  interface Window {
    Razorpay: any;
  }
}

interface PricingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

const plans = [
  {
    id: 'plan_25',
    name: 'Premium',
    priceUSD: '$4.99',
    resumes: 25,
    features: ['25 AI-tailored resumes', 'Full history access', 'Excel export'],
    popular: false,
  },
  {
    id: 'plan_50',
    name: 'Pro',
    priceUSD: '$8.99',
    resumes: 50,
    features: ['50 AI-tailored resumes', 'Full history access', 'Excel export', 'Priority support'],
    popular: false,
  },
  {
    id: 'plan_100',
    name: 'Elite',
    priceUSD: '$13.99',
    resumes: 100,
    features: ['100 AI-tailored resumes', 'Full history access', 'Excel export', 'Priority support', 'Best value'],
    popular: true,
  },
];

export default function PricingDialog({ open, onOpenChange, onSuccess }: PricingDialogProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [promoApplied, setPromoApplied] = useState(false);
  const [applyingPromo, setApplyingPromo] = useState(false);
  const { toast } = useToast();
  const { setView, session } = useApp();

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (window.Razorpay) { resolve(true); return; }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handlePurchase = async (planId: string) => {
    setLoading(planId);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) { toast({ title: 'Failed to load payment gateway', variant: 'destructive' }); return; }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { toast({ title: 'Please sign in first', variant: 'destructive' }); return; }

      const { data, error } = await supabase.functions.invoke('create-razorpay-order', {
        body: { plan_id: planId },
      });

      if (error || data?.error) {
        toast({ title: data?.error || 'Failed to create order', variant: 'destructive' });
        return;
      }

      // Close dialog BEFORE opening Razorpay to avoid focus trap conflict
      onOpenChange(false);

      // Small delay to let dialog unmount
      await new Promise(r => setTimeout(r, 200));

      const options = {
        key: data.key_id,
        amount: data.amount,
        currency: data.currency,
        name: 'ProudCV',
        description: planId === 'plan_25' ? '25 Resumes Pack' : planId === 'plan_50' ? '50 Resumes Pack' : '100 Resumes Pack',
        order_id: data.order_id,
        handler: async (response: any) => {
          const { error: verifyError } = await supabase.functions.invoke('verify-razorpay-payment', {
            body: {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              plan_id: planId,
            },
          });
          if (verifyError) {
            toast({ title: 'Payment verification failed', variant: 'destructive' });
          } else {
            toast({ title: 'Payment successful! Your plan has been upgraded.' });
            onSuccess();
            onOpenChange(false);
          }
        },
        prefill: {
          email: session.user.email,
          name: session.user.user_metadata?.full_name || '',
          contact: '',
        },
        theme: { color: '#10b981' },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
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
            <Crown className="h-5 w-5 text-amber-500" /> Upgrade to Premium
          </DialogTitle>
          <DialogDescription>
            You've used all your free resumes. Choose a plan to continue tailoring resumes.
          </DialogDescription>
        </DialogHeader>

        {/* Promo Code */}
        <div className="flex items-center gap-2 pt-2">
          <Tag className="h-4 w-4 text-muted-foreground shrink-0" />
          <Input
            placeholder="Enter promo code"
            value={promoCode}
            onChange={(e) => { setPromoCode(e.target.value); setPromoApplied(false); }}
            className="flex-1"
            maxLength={20}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={!promoCode.trim() || applyingPromo}
            onClick={async () => {
              if (!session) { toast({ title: 'Please sign in first', variant: 'destructive' }); return; }
              setApplyingPromo(true);
              try {
                const code = promoCode.trim().toUpperCase();
                const { data: promo, error } = await (supabase as any)
                  .from('promo_codes')
                  .select('*')
                  .eq('code', code)
                  .eq('is_active', true)
                  .single();

                if (error || !promo) {
                  toast({ title: 'Invalid or expired promo code', variant: 'destructive' });
                  return;
                }
                if (promo.max_uses > 0 && promo.times_used >= promo.max_uses) {
                  toast({ title: 'This promo code has reached its usage limit', variant: 'destructive' });
                  return;
                }
                if (promo.expires_at && new Date(promo.expires_at) < new Date()) {
                  toast({ title: 'This promo code has expired', variant: 'destructive' });
                  return;
                }

                // Determine how many resumes to add
                const resumesToAdd = promo.extra_resumes > 0
                  ? promo.extra_resumes
                  : (promo.discount_percent >= 100 ? 50 : 0); // 100% discount = free Pro plan (50 resumes)

                if (resumesToAdd > 0) {
                  const { data: sub } = await (supabase as any)
                    .from('subscriptions')
                    .select('*')
                    .eq('user_id', session.user.id)
                    .single();

                  if (sub) {
                    await (supabase as any).from('subscriptions').update({
                      resume_limit: sub.resume_limit + resumesToAdd,
                      plan: sub.plan === 'free' ? 'promo' : sub.plan,
                    }).eq('user_id', session.user.id);
                  } else {
                    await (supabase as any).from('subscriptions').insert({
                      user_id: session.user.id,
                      plan: 'promo',
                      resume_limit: 10 + resumesToAdd,
                      resumes_used: 0,
                      status: 'active',
                    });
                  }
                }

                // Increment times_used
                await (supabase as any).from('promo_codes').update({
                  times_used: promo.times_used + 1,
                }).eq('id', promo.id);

                toast({ title: `Promo applied! +${resumesToAdd} resumes added.` });
                onOpenChange(false);
                onSuccess();
                setView('dashboard');
              } catch (err) {
                toast({ title: 'Failed to apply promo code', variant: 'destructive' });
              } finally {
                setApplyingPromo(false);
              }
            }}
          >
            {applyingPromo ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Apply'}
          </Button>
        </div>
        {promoApplied && (
          <p className="text-xs text-emerald-500 flex items-center gap-1 ml-6">
            <Check className="h-3 w-3" /> Code "{promoCode}" will be verified during payment
          </p>
        )}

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
              <p className="text-xs text-muted-foreground">{plan.resumes} resumes</p>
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
