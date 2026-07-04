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
  const [actualUsed, setActualUsed] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetch = useCallback(async () => {
    if (!userId) { setLoading(false); return; }
    setLoading(true);

    // Fetch subscription
    const { data } = await (supabase as any).from('subscriptions').select('*').eq('user_id', userId).single();
    setSubscription(data || null);

    // Count actual tailored resumes for accurate remaining. This live count,
    // not the cached resumes_used column, is what actually gates usage —
    // resumes_used is server-maintained only and no longer client-writable.
    const { count } = await supabase.from('tailored_resumes').select('id', { count: 'exact', head: true }).eq('user_id', userId);
    setActualUsed(count ?? 0);

    setLoading(false);
  }, [userId]);

  useEffect(() => { fetch(); }, [fetch]);

  const isPremium = subscription ? subscription.plan !== 'free' : false;
  const remaining = subscription ? Math.max(0, subscription.resume_limit - actualUsed) : 3;
  const canCreateResume = remaining > 0;

  const incrementUsage = useCallback(async () => {
    if (!userId || !subscription) return;
    await fetch();
  }, [userId, subscription, fetch]);

  return { subscription, loading, isPremium, canCreateResume, remaining, incrementUsage, refetch: fetch };
}
