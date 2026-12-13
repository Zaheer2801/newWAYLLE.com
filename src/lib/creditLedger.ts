import { Application } from '@/types/resume';
import { supabase } from '@/integrations/supabase/client';
import { LOCAL_DEMO_USER_ID } from './localPrivacy';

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

function walletKey(userId?: string | null) {
  return `waylle_credit_wallet_${userId || 'local-dev-user-id'}`;
}

function togglesKey(userId?: string | null) {
  return `waylle_feature_toggles_${userId || 'local-dev-user-id'}`;
}

export function loadFeatureToggles(userId?: string | null): DashboardFeatureToggles {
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
  localStorage.setItem(togglesKey(userId), JSON.stringify(toggles));
}

export function loadWalletState(userId?: string | null): CreditWalletState {
  try {
    const raw = localStorage.getItem(walletKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.balance === 'number') return parsed as CreditWalletState;
    }
  } catch {
    // ignore storage errors
  }
  const initial: CreditWalletState = {
    balance: STARTER_FREE_CREDITS,
    totalSpent: 0,
    applicationsRun: 0,
    ledger: [
      {
        id: 'led-starter',
        action: 'starter',
        delta: STARTER_FREE_CREDITS,
        balanceAfter: STARTER_FREE_CREDITS,
        label: 'Free starter trial (~3 full applications)',
        createdAt: new Date().toISOString(),
      },
    ],
  };
  saveWalletState(userId, initial);
  return initial;
}

export function saveWalletState(userId: string | null | undefined, state: CreditWalletState) {
  localStorage.setItem(walletKey(userId), JSON.stringify(state));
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

export function spendCredits(
  userId: string | null | undefined,
  amount: number,
  action: CreditLedgerEntry['action'],
  label: string,
  countAsApplication = true
): { ok: boolean; state: CreditWalletState; error?: string } {
  const current = loadWalletState(userId);
  if (amount <= 0) return { ok: true, state: current };
  if (current.balance < amount) {
    return {
      ok: false,
      state: current,
      error: `Needs ${amount} credits (${current.balance} left). Top up $5 for 1,000 credits to continue.`,
    };
  }
  const balanceAfter = current.balance - amount;
  const entry: CreditLedgerEntry = {
    id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action,
    delta: -amount,
    balanceAfter,
    label,
    createdAt: new Date().toISOString(),
  };
  const next: CreditWalletState = {
    balance: balanceAfter,
    totalSpent: current.totalSpent + amount,
    applicationsRun: current.applicationsRun + (countAsApplication ? 1 : 0),
    ledger: [entry, ...current.ledger].slice(0, 40),
  };
  saveWalletState(userId, next);
  return { ok: true, state: next };
}

export function topUpCredits(
  userId: string | null | undefined,
  credits: number,
  packLabel: string
): CreditWalletState {
  const current = loadWalletState(userId);
  const balanceAfter = current.balance + credits;
  const entry: CreditLedgerEntry = {
    id: `led-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    action: 'topup',
    delta: credits,
    balanceAfter,
    label: `Top-up: ${packLabel} (+${credits.toLocaleString()} credits)`,
    createdAt: new Date().toISOString(),
  };
  const next: CreditWalletState = {
    ...current,
    balance: balanceAfter,
    ledger: [entry, ...current.ledger].slice(0, 40),
  };
  saveWalletState(userId, next);
  return next;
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
 * authenticated Supabase user, falling back to local demo cache when offline/demo.
 */
export async function fetchServerWallet(userId: string): Promise<CreditWalletState> {
  if (!userId || userId === LOCAL_DEMO_USER_ID) {
    return loadWalletState(userId);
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
      return loadWalletState(userId);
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

    const state: CreditWalletState = {
      balance: Number(walletRow.balance ?? STARTER_FREE_CREDITS),
      totalSpent: Number(walletRow.total_spent ?? 0),
      applicationsRun: Number(walletRow.applications_run ?? 0),
      ledger: mappedLedger,
    };
    saveWalletState(userId, state);
    return state;
  } catch {
    return loadWalletState(userId);
  }
}

/**
 * Deducts credits atomically in Postgres via spend_waylle_credits RPC when signed in,
 * or in local demo storage when running local demo mode.
 */
export async function spendServerCredits(
  userId: string | null | undefined,
  amount: number,
  action: CreditLedgerEntry['action'],
  label: string,
  countAsApplication = true
): Promise<{ ok: boolean; state: CreditWalletState; error?: string }> {
  if (!userId || userId === LOCAL_DEMO_USER_ID) {
    return spendCredits(userId, amount, action, label, countAsApplication);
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
      return spendCredits(userId, amount, action, label, countAsApplication);
    }
    const refreshed = await fetchServerWallet(userId);
    if (!row.ok) {
      return { ok: false, state: refreshed, error: row.error_message || 'Insufficient credits' };
    }
    return { ok: true, state: refreshed };
  } catch {
    return spendCredits(userId, amount, action, label, countAsApplication);
  }
}

export async function saveServerFeatureToggles(userId: string | null | undefined, toggles: DashboardFeatureToggles): Promise<void> {
  saveFeatureToggles(userId, toggles);
  if (!userId || userId === LOCAL_DEMO_USER_ID) return;
  try {
    await (supabase as any)
      .from('profiles')
      .update({ feature_toggles: toggles, updated_at: new Date().toISOString() })
      .eq('user_id', userId);
  } catch {
    // Local cache remains in sync if schema update is pending deployment
  }
}

export async function fetchServerFeatureToggles(userId: string | null | undefined): Promise<DashboardFeatureToggles> {
  const local = loadFeatureToggles(userId);
  if (!userId || userId === LOCAL_DEMO_USER_ID) return local;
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
    // ignore if column not yet deployed
  }
  return local;
}
