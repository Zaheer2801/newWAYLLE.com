import { describe, expect, it } from 'vitest';
import {
  buildDailyApplicationsCsv,
  computeApplicationCredits,
  DEFAULT_FEATURE_TOGGLES,
  loadWalletState,
  spendCredits,
  STARTER_FREE_CREDITS,
  topUpCredits,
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

  it('starts with 45 free starter credits, spends cleanly, and tops up 1,000 credits for $5', () => {
    const uid = 'test-wallet-user';
    localStorage.clear();
    const initial = loadWalletState(uid);
    expect(initial.balance).toBe(STARTER_FREE_CREDITS);

    const spend1 = spendCredits(uid, 16, 'apply', 'Applied to Stripe');
    expect(spend1.ok).toBe(true);
    expect(spend1.state.balance).toBe(29);
    expect(spend1.state.applicationsRun).toBe(1);

    const failTooMuch = spendCredits(uid, 100, 'apply', 'Blocked');
    expect(failTooMuch.ok).toBe(false);
    expect(failTooMuch.state.balance).toBe(29);

    const topped = topUpCredits(uid, 1000, '$5.00 Starter Wallet');
    expect(topped.balance).toBe(1029);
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
