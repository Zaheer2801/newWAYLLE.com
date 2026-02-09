import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface Subscription {
  id: string;
  plan: string;
  resume_limit: number;
  resumes_used: number;
  status: string;
}

export function useSubscription(userId: string | undefined) {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    if (!userId) { setLoading(false); return; }
    setLoading(true);
    const { data } = await (supabase as any).from('subscriptions').select('*').eq('user_id', userId).single();
    setSubscription(data || null);
    setLoading(false);
  }, [userId]);

  useEffect(() => { fetch(); }, [fetch]);

  const isPremium = subscription ? subscription.plan !== 'free' : false;
  const canCreateResume = subscription ? subscription.resumes_used < subscription.resume_limit : true;
  const remaining = subscription ? Math.max(0, subscription.resume_limit - subscription.resumes_used) : 10;

  const incrementUsage = useCallback(async () => {
    if (!userId || !subscription) return;
    await (supabase as any).from('subscriptions')
      .update({ resumes_used: subscription.resumes_used + 1 })
      .eq('user_id', userId);
    await fetch();
  }, [userId, subscription, fetch]);

  return { subscription, loading, isPremium, canCreateResume, remaining, incrementUsage, refetch: fetch };
}
