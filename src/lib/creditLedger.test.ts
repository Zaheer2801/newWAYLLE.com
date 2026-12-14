import { describe, expect, it } from 'vitest';
import {
  buildDailyApplicationsCsv,
  computeApplicationCredits,
  DEFAULT_FEATURE_TOGGLES,
  EMPTY_WALLET_STATE,
  fetchServerWallet,
  spendServerCredits,
} from './creditLedger';
import type { Application } from '@/types/resume';

describe('creditLedger', () => {
  it('computes modular application credits strictly from enabled features', () => {
    const baseOnly = computeApplicationCredits({
      ...DEFAULT_FEATURE_TOGGLES,
      aiTailor: false,
      aiCoverLetter: false,
      gmailAutoSend: false,
    });
    expect(baseOnly.total).toBe(2);

    const fullDirectGmail = computeApplicationCredits({
      ...DEFAULT_FEATURE_TOGGLES,
      aiTailor: true,
      aiCoverLetter: true,
      gmailAutoSend: true,
    });
    expect(fullDirectGmail.total).toBe(16);
  });

  it('fails closed for unauthenticated users instead of issuing local credits', async () => {
    localStorage.clear();
    const empty = await fetchServerWallet('');
    expect(empty).toEqual(EMPTY_WALLET_STATE);
    expect(empty.balance).toBe(0);

    const denied = await spendServerCredits(null, 16, 'apply', 'Unauthenticated spend');
    expect(denied.ok).toBe(false);
    expect(denied.state.balance).toBe(0);
    expect(denied.error).toContain('Sign in with Google');
  });

  it('builds escaped End-of-Day CSV report for today applications', () => {
    const todayIso = new Date().toISOString();
    const apps: Application[] = [
      {
        id: 'a1',
        user_id: 'u1',
        discovered_job_id: null,
        tailored_resume_id: null,
        company_name: 'Stripe, Inc.',
        job_title: 'Senior "Checkout" PM',
        job_url: 'https://stripe.com/jobs',
        status: 'applied',
        applied_at: todayIso,
        notes: 'Gmail Auto-Send',
        updated_at: todayIso,
        created_at: todayIso,
      },
    ];
    const report = buildDailyApplicationsCsv(apps);
    expect(report.todayCount).toBe(1);
    expect(report.filename).toMatch(/^waylle-daily-report-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(report.csv).toContain('"Stripe, Inc."');
    expect(report.csv).toContain('"Senior ""Checkout"" PM"');
  });
});
