import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { scopedKey } from '@/lib/localPrivacy';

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

    if (userId === 'local-dev-user-id') {
      try {
        const raw = localStorage.getItem(scopedKey('local_tailored_resumes', userId));
        const list = raw ? JSON.parse(raw) : [];
        setActualUsed(Array.isArray(list) ? list.length : 0);
      } catch {
        setActualUsed(0);
      }
      setSubscription({ id: 'local-free', plan: 'free', resume_limit: 5, resumes_used: 0, status: 'active' });
      setLoading(false);
      return;
    }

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
    if (!userId) return;
    await fetch();
  }, [userId, fetch]);

  return { subscription, loading, isPremium, canCreateResume, remaining, incrementUsage, refetch: fetch };
}
