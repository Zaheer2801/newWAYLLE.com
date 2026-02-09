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

    // Count actual tailored resumes for accurate remaining
    const { count } = await supabase.from('tailored_resumes').select('id', { count: 'exact', head: true }).eq('user_id', userId);
    setActualUsed(count ?? 0);

    // Sync resumes_used if mismatched
    if (data && count !== null && data.resumes_used !== count) {
      await (supabase as any).from('subscriptions').update({ resumes_used: count }).eq('user_id', userId);
    }

    setLoading(false);
  }, [userId]);

  useEffect(() => { fetch(); }, [fetch]);

  const isPremium = subscription ? subscription.plan !== 'free' : false;
  const remaining = subscription ? Math.max(0, subscription.resume_limit - actualUsed) : 10;
  const canCreateResume = remaining > 0;

  const incrementUsage = useCallback(async () => {
    if (!userId || !subscription) return;
    const newUsed = actualUsed + 1;
    await (supabase as any).from('subscriptions')
      .update({ resumes_used: newUsed })
      .eq('user_id', userId);
    await fetch();
  }, [userId, subscription, actualUsed, fetch]);

  return { subscription, loading, isPremium, canCreateResume, remaining, incrementUsage, refetch: fetch };
}
