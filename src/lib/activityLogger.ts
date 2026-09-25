import { supabase } from '@/integrations/supabase/client';

export type ActivityAction =
  | 'resume_uploaded'
  | 'resume_deleted'
  | 'job_parsed'
  | 'matching_run'
  | 'optimization_run'
  | 'resume_downloaded'
  | 'cover_letter_generated'
  | 'tailored_resume_saved'
  | 'gmail_draft_opened'
  | 'signed_in'
  | 'signed_out'
  | 'company_tracked'
  | 'job_preferences_saved'
  | 'application_saved'
  | 'application_status_updated';

export async function logActivity(action: ActivityAction, details: Record<string, any> = {}) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    await (supabase as any).from('activity_logs').insert({
      user_id: session.user.id,
      action,
      details,
    });
  } catch (err) {
    console.error('Failed to log activity:', err);
  }
}
