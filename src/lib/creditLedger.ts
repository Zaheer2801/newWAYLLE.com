import { Application } from '@/types/resume';
import { supabase } from '@/integrations/supabase/client';

export const STARTER_FREE_CREDITS = 45; // ~3 full AI applications
export const TOPUP_PACKS = [
  { id: 'pack_1000', credits: 1000, priceUSD: '$5.00', label: 'Starter Wallet', badge: '$5 = 1,000 Credits' },
  { id: 'pack_2200', credits: 2200, priceUSD: '$10.00', label: 'Growth Wallet (+10% bonus)', badge: 'Best Value' },
  { id: 'pack_5000', credits: 5000, priceUSD: '$20.00', label: 'Power Wallet (+25% bonus)', badge: '30+ apps/day' },
] as const;

export const FEATURE_CREDIT_COSTS = {
  baseApply: 2, // Core match + Human Surgical proofread + Extension autofill ($0.01 equiv)
  aiTailor: 6, // Gemini resume tailoring (+$0.03)
  aiCoverLetter: 4, // AI cover letter generation (+$0.02)
  urlScrape: 2, // Firecrawl web URL scrape (+$0.01)
  gmailAutoSend: 4, // Direct Gmail API send + threaded auto-reply (+$0.02)
  eodCsvReport: 2, // Daily CSV report emailed to Gmail (+$0.01/day)
} as const;

export interface AutoReplyRules {
  replyToHumanRecruiters: boolean;
  skipNoReplyAndRejections: boolean;
  includeResumePdf: boolean;
  availabilityNote: string;
}

export interface DashboardFeatureToggles {
  aiTailor: boolean;
  aiCoverLetter: boolean;
  gmailAutoSend: boolean;
  gmailAutoReply: boolean;
  eodCsvReport: boolean;
  autoReplyRules: AutoReplyRules;
}

export interface CreditLedgerEntry {
  id: string;
  action: 'starter' | 'topup' | 'apply' | 'gmail_send' | 'eod_csv' | 'refund';
  delta: number;
  balanceAfter: number;
  label: string;
  createdAt: string;
}

export interface CreditWalletState {
  balance: number;
  totalSpent: number;
  applicationsRun: number;
  ledger: CreditLedgerEntry[];
}

export const DEFAULT_FEATURE_TOGGLES: DashboardFeatureToggles = {
  aiTailor: true,
  aiCoverLetter: true,
  gmailAutoSend: false,
  gmailAutoReply: false,
  eodCsvReport: false,
  autoReplyRules: {
    replyToHumanRecruiters: true,
    skipNoReplyAndRejections: true,
    includeResumePdf: true,
    availabilityNote: 'Available Tue–Thu between 10am–4pm ET for a quick intro call.',
  },
};

export const EMPTY_WALLET_STATE: CreditWalletState = {
  balance: 0,
  totalSpent: 0,
  applicationsRun: 0,
  ledger: [],
};

function togglesKey(userId: string) {
  return `waylle_feature_toggles_${userId}`;
}

export function loadFeatureToggles(userId?: string | null): DashboardFeatureToggles {
  if (!userId) return DEFAULT_FEATURE_TOGGLES;
  try {
    const raw = localStorage.getItem(togglesKey(userId));
    if (!raw) return DEFAULT_FEATURE_TOGGLES;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_FEATURE_TOGGLES,
      ...parsed,
      autoReplyRules: {
        ...DEFAULT_FEATURE_TOGGLES.autoReplyRules,
        ...(parsed?.autoReplyRules || {}),
      },
    };
  } catch {
    return DEFAULT_FEATURE_TOGGLES;
  }
}

export function saveFeatureToggles(userId: string | null | undefined, toggles: DashboardFeatureToggles) {
  if (!userId) return;
  localStorage.setItem(togglesKey(userId), JSON.stringify(toggles));
}

/**
 * Computes exact credit cost for 1 application based on enabled Dashboard add-ons.
 */
export function computeApplicationCredits(
  toggles: DashboardFeatureToggles,
  options: { includeUrlScrape?: boolean; isGmailSend?: boolean } = {}
): { total: number; items: Array<{ label: string; credits: number }> } {
  const items: Array<{ label: string; credits: number }> = [
    { label: 'Core Match + Surgical Proofread', credits: FEATURE_CREDIT_COSTS.baseApply },
  ];
  if (toggles.aiTailor) {
    items.push({ label: 'AI Resume Tailoring', credits: FEATURE_CREDIT_COSTS.aiTailor });
  }
  if (toggles.aiCoverLetter) {
    items.push({ label: 'AI Cover Letter', credits: FEATURE_CREDIT_COSTS.aiCoverLetter });
  }
  if (options.includeUrlScrape) {
    items.push({ label: 'Web URL Scraping', credits: FEATURE_CREDIT_COSTS.urlScrape });
  }
  if (options.isGmailSend ?? toggles.gmailAutoSend) {
    items.push({ label: 'Direct Gmail Auto-Send / Reply', credits: FEATURE_CREDIT_COSTS.gmailAutoSend });
  }

  return {
    total: items.reduce((sum, item) => sum + item.credits, 0),
    items,
  };
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const str = val == null ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates an RFC 4180 CSV report of today's (or all) submitted applications
 * for the End-of-Day Gmail report attachment.
 */
export function buildDailyApplicationsCsv(
  applications: Application[],
  targetDate = new Date()
): { csv: string; filename: string; todayCount: number; totalCount: number; dateStr: string } {
  const dateStr = targetDate.toISOString().split('T')[0];
  const todayApps = applications.filter((app) => {
    const appDate = (app.applied_at || app.created_at || '').split('T')[0];
    return appDate === dateStr;
  });
  const rowsToExport = todayApps.length > 0 ? todayApps : applications;

  const headers = ['Date', 'Company', 'Job Title', 'Status', 'Applied At', 'Job URL', 'Notes'];
  const rows = rowsToExport.map((app) => [
    (app.applied_at || app.created_at || dateStr).split('T')[0],
    app.company_name,
    app.job_title,
    app.status,
    app.applied_at ? new Date(app.applied_at).toLocaleTimeString() : '—',
    app.job_url || '',
    app.notes || '',
  ]);

  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');

  return {
    csv,
    filename: `waylle-daily-report-${dateStr}.csv`,
    todayCount: todayApps.length,
    totalCount: applications.length,
    dateStr,
  };
}

/**
 * Fetches server-authoritative wallet balance and recent ledger entries for an
 * authenticated Supabase user. Fails closed (empty wallet) when unauthenticated or unreachable.
 */
export async function fetchServerWallet(userId: string): Promise<CreditWalletState> {
  if (!userId) {
    return EMPTY_WALLET_STATE;
  }
  try {
    const [{ data: walletRow, error: wErr }, { data: entries }] = await Promise.all([
      (supabase as any)
        .from('user_wallets')
        .select('balance, total_spent, applications_run')
        .eq('user_id', userId)
        .maybeSingle(),
      (supabase as any)
        .from('credit_ledger_entries')
        .select('id, action, delta, balance_after, label, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(40),
    ]);

    if (wErr || !walletRow) {
      return EMPTY_WALLET_STATE;
    }

    const mappedLedger: CreditLedgerEntry[] = Array.isArray(entries)
      ? entries.map((e: any) => ({
          id: String(e.id),
          action: e.action,
          delta: Number(e.delta),
          balanceAfter: Number(e.balance_after),
          label: String(e.label || ''),
          createdAt: String(e.created_at),
        }))
      : [];

    return {
      balance: Number(walletRow.balance ?? STARTER_FREE_CREDITS),
      totalSpent: Number(walletRow.total_spent ?? 0),
      applicationsRun: Number(walletRow.applications_run ?? 0),
      ledger: mappedLedger,
    };
  } catch {
    return EMPTY_WALLET_STATE;
  }
}

/**
 * Deducts credits atomically in Postgres via spend_waylle_credits RPC.
 * Fails closed if unauthenticated or if the cloud RPC errors.
 */
export async function spendServerCredits(
  userId: string | null | undefined,
  amount: number,
  action: CreditLedgerEntry['action'],
  label: string,
  countAsApplication = true
): Promise<{ ok: boolean; state: CreditWalletState; error?: string }> {
  if (!userId) {
    return {
      ok: false,
      state: EMPTY_WALLET_STATE,
      error: 'Sign in with Google to use cloud credits.',
    };
  }
  if (amount <= 0) {
    const state = await fetchServerWallet(userId);
    return { ok: true, state };
  }
  try {
    const { data, error } = await (supabase as any).rpc('spend_waylle_credits', {
      p_amount: amount,
      p_action: action,
      p_label: label,
      p_increment_app: countAsApplication,
    });
    const row = Array.isArray(data) ? data[0] : data;
    if (error || !row) {
      const current = await fetchServerWallet(userId);
      return {
        ok: false,
        state: current,
        error: error?.message || 'Cloud credit deduction failed. Please try again.',
      };
    }
    const refreshed = await fetchServerWallet(userId);
    if (!row.ok) {
      return { ok: false, state: refreshed, error: row.error_message || 'Insufficient credits' };
    }
    return { ok: true, state: refreshed };
  } catch {
    return {
      ok: false,
      state: EMPTY_WALLET_STATE,
      error: 'Network error while verifying cloud credits.',
    };
  }
}

export async function saveServerFeatureToggles(userId: string | null | undefined, toggles: DashboardFeatureToggles): Promise<void> {
  if (!userId) return;
  saveFeatureToggles(userId, toggles);
  try {
    await (supabase as any)
      .from('profiles')
      .update({ feature_toggles: toggles, updated_at: new Date().toISOString() })
      .eq('user_id', userId);
  } catch {
    // Cloud profile cache stays in sync when connectivity resumes
  }
}

export async function fetchServerFeatureToggles(userId: string | null | undefined): Promise<DashboardFeatureToggles> {
  if (!userId) return DEFAULT_FEATURE_TOGGLES;
  const local = loadFeatureToggles(userId);
  try {
    const { data, error } = await (supabase as any)
      .from('profiles')
      .select('feature_toggles')
      .eq('user_id', userId)
      .maybeSingle();
    if (!error && data?.feature_toggles) {
      const merged: DashboardFeatureToggles = {
        ...DEFAULT_FEATURE_TOGGLES,
        ...data.feature_toggles,
        autoReplyRules: {
          ...DEFAULT_FEATURE_TOGGLES.autoReplyRules,
          ...(data.feature_toggles.autoReplyRules || {}),
        },
      };
      saveFeatureToggles(userId, merged);
      return merged;
    }
  } catch {
    // fallback to user-scoped UI preference cache if column unavailable
  }
  return local;
}
