# ProudCV — Proposed Test Plan

Current automated coverage is a single placeholder test (`src/test/example.test.ts`). This document proposes a prioritized starter suite. Test cases are grouped by area, each with: preconditions, steps, expected result, and priority (P0 = write first). None of these are implemented yet in this pass — treat this as the backlog referenced by `docs/QA_AUDIT_REPORT.md` section C (P1: "stand up a starter automated test suite").

Test runner: **Vitest** (`vitest.config.ts` already configured with `jsdom` + `@testing-library`-compatible setup via `src/test/setup.ts`). Run with `npm run test` / `npm run test:watch`.

---

## 1. Regression tests for bugs found this audit (P0 — write these first)

### TC-JOBINTAKE-01 — JobIntake module compiles and exports a valid component
- **Precondition:** none
- **Steps:** `import JobIntake from '@/components/rezumy/JobIntake'` in a test file; render with a minimal `AppContext` mock.
- **Expected:** Component renders without throwing (guards against BUG-01's class of error — a syntax/import error that breaks the whole module).
- **Priority:** P0

### TC-ONB-03 — Completing onboarding step 3 calls `onComplete` and closes the modal
- **Precondition:** Render `CandidateOnboardingModal` with `open=true`, a mock `AppProvider` (or mocked `useApp` return including a spy `updateCandidateProfile`), and a spy `onComplete` prop.
- **Steps:** Advance through steps 1 → 2 → 3 (or render directly at step 3 via test-only prop/state seam if added), click "Complete Setup & Enter Dashboard".
- **Expected:** `updateCandidateProfile` is called; `onOpenChange(false)` is called; `onComplete` is called. This is a direct regression test for BUG-02 (missing destructure caused a silent `ReferenceError`).
- **Priority:** P0

### TC-PIPE-04 — Previewing a pipeline-tailored resume shows that resume's content
- **Precondition:** Mock `AppContext` with `setPendingResume` as a spy, `pendingResumeData`/`pendingResumeFilename` as real state (or spies).
- **Steps:** Call the pipeline's `handleOpenPreviewModal(item)` with a `BatchJobItem` that has `tailoredResume` set; then render `ResumePreview`.
- **Expected:** `setPendingResume` is called with **two** arguments `(filename, resumeContent)`; `ResumePreview` reads `pendingResumeData` (not `pendingResume`) and displays that exact content, not `resumes[0]`. Regression test for BUG-03 — write this test to *fail* against current code, confirming the bug, then keep it as the regression guard once BUG-03 is fixed.
- **Priority:** P0 (write now as a failing test documenting the bug; will pass once BUG-03's fix lands)

### TC-TYPES-01 — `tsc --noEmit` is clean
- **Steps:** CI step running `npx tsc --noEmit -p tsconfig.app.json`, failing the build on any error.
- **Expected:** 0 errors. Regression guard for BUG-04 and any future missing-import class of bug.
- **Priority:** P0 (CI gate, not a vitest test)

---

## 2. Auth & session

### TC-AUTH-01 — Google OAuth sign-in button triggers `signInWithOAuth`
- **Steps:** Render `Auth`, mock `supabase.auth.signInWithOAuth`, click "Sign in with Google".
- **Expected:** Called once with `{ provider: 'google', options: { redirectTo: window.location.origin } }`.
- **Priority:** P1

### TC-AUTH-02 — OAuth failure shows a destructive toast, not a silent failure
- **Steps:** Mock `signInWithOAuth` to resolve with an `error`.
- **Expected:** `toast` called with `variant: 'destructive'` and the error message surfaced.
- **Priority:** P1

### TC-AUTH-03 — "Continue in Local System" sets a session and navigates to pipeline view
- **Steps:** Render `Auth`, click "Continue in Local System".
- **Expected:** `localStorage['proudcv_local_guest_session'] === 'true'`; app view becomes `'pipeline-progress'`.
- **Priority:** P1
- **Follow-up (manual, once browser tooling is available):** confirm the mock session's fake JWT genuinely cannot read/write real Supabase data (should fail RLS) — this is flagged as unverified in the audit report (S-15).

### TC-AUTH-04 — Admin login rejects an invalid access code
- **Steps:** Mock `supabase.functions.invoke('admin-access', ...)` to resolve with `{ data: { error: 'Invalid access code' } }`.
- **Expected:** Destructive toast shown, no navigation occurs.
- **Priority:** P1

### TC-AUTH-05 (Edge Function, needs a Deno/Supabase test harness) — `admin-access` rejects a wrong code with 401 and does not create/modify any user
- **Precondition:** Local Supabase stack (`supabase start`) with `ADMIN_ACCESS_CODE` set in `.env.local` for functions.
- **Steps:** POST `{ code: 'wrong' }` to the function.
- **Expected:** 401, no row created in `user_roles` or `auth.users`.
- **Priority:** P1 — **blocked in this environment** (no local Supabase/Docker stack); runnable once one is provisioned.

---

## 3. Resume upload & parsing

### TC-UPLOAD-01 — Valid PDF resume upload populates the resume library
- **Steps:** Mock `extractTextFromFile` to return realistic text; mock the `extract-resume` function call; upload a `File` via `handleUpload`/`handleFileUpload`.
- **Expected:** `addResume` called with a well-formed `Resume` object; success toast shown.
- **Priority:** P1

### TC-UPLOAD-02 — Empty/near-empty extracted text is rejected with a clear message
- **Steps:** Mock `extractTextFromFile` to return `''` or a 5-character string.
- **Expected:** Destructive toast "Could not read file...", `addResume` **not** called.
- **Priority:** P1

### TC-UPLOAD-03 — Oversized file is rejected before parsing (once BUG-10 is fixed)
- **Steps:** Construct a mock `File` with `size` > the enforced max.
- **Expected:** Upload rejected with a clear message before `extractTextFromFile` is even called.
- **Priority:** P2 — depends on BUG-10 fix landing first.

### TC-UPLOAD-04 — Non-resume file type is rejected
- **Steps:** Upload a `.exe`/`.zip` renamed to `.pdf` (bypassing the `accept` hint).
- **Expected:** Server-side/parse-time rejection with a user-facing error, not a silent crash or garbage data saved to the library.
- **Priority:** P2 — depends on BUG-10 fix (currently would likely fail).

---

## 4. Job intake & matching

### TC-JOB-01 — Pasting job text and parsing succeeds
- **Steps:** Mock `extract-job` function to return a well-formed job payload; call `extractFromText`.
- **Expected:** `updateParsedJob` called, `currentJob` set, success toast shown, `logActivity('job_parsed', ...)` fired.
- **Priority:** P1

### TC-JOB-02 — Job extraction failure falls back to mock data gracefully
- **Steps:** Mock `extract-job` to throw.
- **Expected:** Falls back to `mockJobDescription` merged with the raw text, toast still shows success (existing "soft fallback" behavior) — confirm this is the intended UX, since it currently masks real extraction failures from the user.
- **Priority:** P2 (also flag as a UX question: should a failed AI extraction silently present mock data as if it succeeded?)

### TC-JOB-03 — Invalid/unreachable job URL shows the error modal, not a silent failure
- **Steps:** Mock `extract-job` (URL mode) to return an error.
- **Expected:** `urlErrorModalOpen === true` with a helpful message; `loading` resets to `false`.
- **Priority:** P1

---

## 5. Payments & credits (P0 given the findings in this audit)

### TC-PAY-01 — Checkout request always uses server-side plan pricing
- **Steps:** Call `create-dodo-checkout` with a tampered/unknown `plan_id`.
- **Expected:** 400 "Invalid plan", no Dodo product/checkout created. (Regression guard confirming S-24 stays fixed.)
- **Priority:** P1

### TC-PAY-02 — Webhook rejects an unsigned/forged payload
- **Steps:** POST to `dodo-webhook` with no `webhook-signature` header, and separately with a wrong signature.
- **Expected:** 401 in both cases, no credits granted, no row inserted into `processed_webhook_events`.
- **Priority:** P0 (protects real money — regression guard for the one confirmed-strong control, S-21)

### TC-PAY-03 — Webhook replay of the same `event_id` is a no-op
- **Steps:** POST the same valid, signed webhook payload twice.
- **Expected:** Second call returns `{ duplicate: true }`, credits granted only once.
- **Priority:** P0

### TC-PAY-04 (new, once BUG-05 is fixed) — `optimize-resume` rejects a user with 0 remaining credits
- **Steps:** Seed a `subscriptions` row with `resume_limit === resumes_used`; call `optimize-resume`.
- **Expected:** 402/403, no `tailored_resumes` row created, no Gemini call made.
- **Priority:** P0 — write this test *now* as a failing test documenting BUG-05, keep as the regression guard once fixed.

### TC-PROMO-01 (new, once BUG-06 is fixed) — Same user cannot redeem the same code twice
- **Steps:** Call `redeem-promo-code` twice with the same valid code and the same user JWT.
- **Expected:** Second call rejected (409 or similar); `resume_limit` increased only once.
- **Priority:** P0 — write now as a failing test documenting BUG-06.

### TC-PROMO-02 — Expired promo code is rejected
- **Steps:** Seed a promo code with `expires_at` in the past.
- **Expected:** 400 "This promo code has expired".
- **Priority:** P1

### TC-PROMO-03 — Promo code at `max_uses` is rejected for a new user
- **Steps:** Seed `times_used === max_uses` (> 0).
- **Expected:** 400 "usage limit" error.
- **Priority:** P1

---

## 6. Authorization / RBAC

### TC-RBAC-01 — Non-admin authenticated user cannot read admin-only tables directly
- **Steps:** Using a non-admin JWT, attempt `supabase.from('contact_requests').select('*')` (or another admin-only table per RLS).
- **Expected:** RLS denies — empty result or error, not the real data. (Regression guard for S-23.)
- **Priority:** P1 — requires a local Supabase stack to run against real RLS; currently blocked in this environment.

### TC-RBAC-02 — Non-admin user cannot write to `user_roles`
- **Steps:** Using a non-admin JWT, attempt `supabase.from('user_roles').insert({ user_id: self, role: 'admin' })`.
- **Expected:** Denied by RLS. (Regression guard for S-23's role-escalation fix.)
- **Priority:** P0 given the severity of what a bypass would mean — requires local Supabase stack.

### TC-RBAC-03 — Non-admin user cannot directly UPDATE their own `subscriptions.resume_limit`
- **Steps:** Using a non-admin JWT, attempt `supabase.from('subscriptions').update({ resume_limit: 9999 }).eq('user_id', self)`.
- **Expected:** Denied by RLS. (Regression guard for the fix documented in migration `20260704120000_...sql`, S-22.)
- **Priority:** P0 — requires local Supabase stack.

---

## 7. Accessibility (manual + tooling, once browser automation is available)

### TC-A11Y-01 — Every icon-only button has an accessible name
- **Tooling:** `axe-core` via Playwright/Cypress, or manual screen-reader pass (VoiceOver/NVDA).
- **Expected:** 0 violations for `button-name` rule.
- **Priority:** P2 — blocked in this environment (no browser automation tool installed); do as a manual pass in the interim per the heuristic list in the audit report (S-16).

### TC-A11Y-02 — Dialogs trap focus and restore it on close
- **Steps:** Open `CandidateOnboardingModal` / `PricingDialog`, Tab through, press Escape.
- **Expected:** Focus stays within the dialog while open; returns to the triggering element on close (this is a Radix Dialog default — verify it hasn't been overridden).
- **Priority:** P2

### TC-A11Y-03 — Color contrast meets WCAG AA in both light and dark theme
- **Tooling:** axe-core contrast check, or manual with a contrast checker.
- **Priority:** P3

---

## 8. Responsive / mobile

### TC-RESP-01 — Landing page has no horizontal scroll at 375px width
- **Tooling:** Playwright viewport emulation, or manual DevTools device toolbar.
- **Priority:** P2 — blocked in this environment (no browser automation).

### TC-RESP-02 — Onboarding modal and pricing dialog remain usable (not clipped/overflowing) at 375px width
- **Priority:** P2 — blocked in this environment.

---

## What's already been "tested" (evidence in `docs/QA_AUDIT_REPORT.md`)
- Static analysis (lint/typecheck/build/audit) — done, results in report section B.
- Two live bugs (BUG-01, BUG-02) reproduced and fixed directly in a running dev server this session.
- Everything else above is a **proposed** test — not yet implemented as code in this pass, so it can be reviewed/prioritized before investing implementation effort, per the audit's P1 recommendation to stand up a real CI-gated suite.

## Commands to run existing tests
```bash
npm run test        # vitest run (currently: 1 file, 1 trivial test)
npm run test:watch  # vitest watch mode, for TDD-ing the new cases above
```
