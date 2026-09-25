# ProudCV — Reproducible Bug Report

Concise, reproducible list. Full context, severity table, and remediation guidance live in `docs/QA_AUDIT_REPORT.md`. Each entry: expected vs. actual, exact repro, exact fix location.

**Update (2026-09-22):** all 10 bugs below have code-level fixes applied in this repo. Several also require a **manual deployment/config step** the assistant could not perform in this environment (no Supabase CLI/Docker, no access to Google Cloud Console or the live production project) — those are called out explicitly under each entry and summarized in `docs/QA_AUDIT_REPORT.md`.

---

### BUG-01 — [FIXED] Blank white screen on app load
- **File:** `src/components/rezumy/JobIntake.tsx:180` (pre-fix)
- **Root cause:** A stray `import { extractTextFromFile } from '@/lib/pdfTextExtractor';` statement placed mid-function, which the import at line 17 already covered — broke the entire module graph.
- **Fix applied:** Removed the duplicate/misplaced import statement.
- **Status:** Fixed and verified — Vite HMR recompiled cleanly, confirmed live in the running dev server.

---

### BUG-02 — [FIXED] Onboarding "Complete Setup & Enter Dashboard" button does nothing
- **File:** `src/components/rezumy/CandidateOnboardingModal.tsx`
- **Root cause:** `handleFinishOnboarding` calls `updateCandidateProfile(...)`, but it was never destructured from `useApp()`, throwing an uncaught `ReferenceError` that aborted the handler before the modal could close.
- **Fix applied:** Added `updateCandidateProfile` to the `useApp()` destructure.
- **Status:** Fixed. Also hardened the file-upload handler in this same component (see BUG-10) to stop misreporting extraction failures as successful uploads.

---

### BUG-03 — [FIXED] Previewing a pipeline-tailored resume showed the wrong (or no) resume
- **Files:** `src/components/rezumy/PipelineProgressTab.tsx`, `src/components/rezumy/ResumePreview.tsx`
- **Root cause:** `setPendingResume(item.tailoredResume)` was called with one argument where the function requires `(filename, data)`; separately, `ResumePreview.tsx` read a `pendingResume` property that doesn't exist on the context (only `pendingResumeData`/`pendingResumeFilename` do).
- **Fix applied:** Call site now passes both arguments with a derived filename (`"{job title} - {company}"`); `ResumePreview.tsx` now destructures `pendingResumeData`/`pendingResumeFilename` correctly.
- **Status:** Fixed. `npx tsc --noEmit` confirms 0 errors in both files.

---

### BUG-04 — [FIXED] Missing type imports caused 20+ compile-time type errors
- **File:** `src/components/rezumy/PipelineProgressTab.tsx`
- **Root cause:** The file used `BatchJobItem`, `TemplateStyle`, `JobDescription`, `CandidateProfile`, `ResumeContent` throughout but never imported them from `@/types/resume` (they were already correctly defined there — this was a missing-import bug, not a missing-type bug).
- **Fix applied:** Added `import type { BatchJobItem, TemplateStyle, JobDescription, CandidateProfile, ResumeContent } from '@/types/resume';`.
- **Status:** Fixed. Also fixed 5 further `tsc` errors surfaced along the way in `CandidateProfileTab.tsx` (referenced a nonexistent `ResumeContent.links` field) and `AppContext.tsx` (4 activity-log action strings missing from the `ActivityAction` union in `src/lib/activityLogger.ts`). `npx tsc --noEmit -p tsconfig.app.json` is now fully clean (0 errors, was 34).

---

### BUG-05 — [FIXED, needs migration applied] Resume-credit paywall was not enforced server-side
- **File added:** `supabase/migrations/20260922100000_enforce_resume_credit_limit.sql`
- **Root cause:** The actual "resume used" row is inserted **client-side** into `tailored_resumes` (not by the `optimize-resume` edge function, which only returns AI suggestions). Its RLS `WITH CHECK` only verified row ownership, not quota — so any authenticated user could insert past their plan's limit directly.
- **Fix applied:** A `BEFORE INSERT` trigger (`enforce_resume_credit_limit_trigger`) on `tailored_resumes` that checks the caller's `subscriptions.resume_limit` against their current usage and raises an exception if exceeded. This covers every insert path, not just the UI's.
- **⚠️ Manual step required:** this migration has **not been applied** to the live Supabase project from this environment (no Supabase CLI/Docker access here). Apply it with `supabase db push` or via the Supabase dashboard SQL editor before considering this fixed in production.

---

### BUG-06 — [FIXED, needs migration applied] Promo codes could be redeemed repeatedly by the same user
- **Files:** `supabase/migrations/20260922100100_promo_code_per_user_redemption.sql`, `supabase/functions/redeem-promo-code/index.ts`
- **Root cause:** Only a global `times_used`/`max_uses` counter was checked — no record of which users had already redeemed a given code.
- **Fix applied:** New `promo_code_redemptions` table with a `(user_id, promo_code_id)` primary key; the edge function inserts into it before granting credits and rejects with 409 on a unique-violation (already-redeemed).
- **⚠️ Manual step required:** apply the migration (`supabase db push`), then redeploy the `redeem-promo-code` function (`supabase functions deploy redeem-promo-code`).

---

### BUG-07 — [FIXED in code, rotation still required] Live secret committed to git
- **File:** `src/lib/googleOAuth.ts`
- **Root cause:** A real Google OAuth Client Secret was hardcoded and committed (commit `fbbdb94`). It was dead code — the app uses the Implicit Flow (`response_type=token`), which never needs a client secret at all.
- **Fix applied:** Removed the `GOOGLE_CLIENT_SECRET` export entirely; left a comment explaining why one should never be added back.
- **⚠️ Manual step required (urgent, time-sensitive):** the exposed secret is still valid until **you rotate it in Google Cloud Console** — removing it from future commits does not undo the exposure to anyone who already has the repo. Do this independently of and before relying on the code fix.

---

### BUG-08 — [FIXED, needs deploy + one new secret] Three edge functions accepted unauthenticated requests
- **Files:** `supabase/functions/scrape-job-url/index.ts`, `supabase/functions/discover-jobs/index.ts`, `supabase/functions/waylle-chat/index.ts`, plus `supabase/migrations/20260922100200_secure_discover_jobs_cron.sql` and `20260922100300_waylle_chat_rate_limit.sql`
- **Root cause:** No auth check existed in any of the three, unlike the other 14 functions.
- **Fix applied (differs per function, since they have different intended audiences):**
  - `scrape-job-url`: now requires a valid Supabase JWT (same pattern as the other authenticated functions) — it's never meant to be called by a logged-out visitor.
  - `discover-jobs`: it's meant to run only on the `pg_cron` schedule with no user session, so instead of JWT auth it now checks a shared `x-cron-secret` header against a new `CRON_SECRET` env var. The cron job itself was updated (new migration) to send that header, sourced from a Supabase Vault secret.
  - `waylle-chat`: this is an **intentionally public** support-chat widget shown to anonymous landing-page visitors (rendered before the auth gate in `src/pages/Index.tsx`) — requiring login would break that feature. Instead it now rate-limits requests per caller (signed-in user id, or IP for anonymous visitors) via a new `chat_rate_limits` table + `check_waylle_chat_rate_limit` RPC.
- **⚠️ Manual steps required:**
  1. Apply the two new migrations (`supabase db push`).
  2. Generate a random value and set it as `CRON_SECRET` in Supabase Edge Function secrets (Project Settings → Edge Functions → Secrets, or `supabase secrets set CRON_SECRET=<value>`) — see the comment at the top of `20260922100200_secure_discover_jobs_cron.sql` for the exact steps and the vault secret it needs to match.
  3. Redeploy `scrape-job-url`, `discover-jobs`, `waylle-chat`.

---

### BUG-09 — [FIXED, needs migration + deploy] No brute-force protection on admin access code
- **Files:** `supabase/migrations/20260922100400_admin_access_rate_limit.sql`, `supabase/functions/admin-access/index.ts`
- **Root cause:** Timing-safe comparison existed, but no attempt counter, lockout, or rate limit.
- **Fix applied:** Per-IP failed-attempt tracking (`admin_access_attempts` table); after 5 failures within 15 minutes, that IP is locked out for 15 minutes — checked **before** the submitted code is even compared, so a locked-out caller can't keep probing at all.
- **⚠️ Manual step required:** apply the migration and redeploy `admin-access`.

---

### BUG-10 — [FIXED] No max file size enforced on resume/bulk-import uploads
- **Files:** `src/lib/pdfTextExtractor.ts` (resume uploads — the shared choke point used by `JobIntake.tsx`, `CandidateOnboardingModal.tsx`, and `Dashboard.tsx`), `src/components/rezumy/CompanyWatchlist.tsx` (bulk company-list import, which also parses user-uploaded `.xlsx`/`.xls` files — the one exploitable path for the `xlsx` package's known ReDoS/prototype-pollution advisories, see `docs/QA_AUDIT_REPORT.md` S-04)
- **Fix applied:** `extractTextFromFile` now rejects files over 10MB before attempting to parse them; `CompanyWatchlist`'s bulk-file parser rejects files over 5MB. Also fixed a related bug in `CandidateOnboardingModal.tsx`'s upload handler that was silently reporting extraction failures (including this new size-limit rejection) as a successful upload.
- **Status:** Fixed, no deployment step needed (frontend-only).

---

## Additional fixes made while addressing the above

- **`npm audit`: 34 → 7 remaining vulnerabilities.** Fixed `jspdf` (critical), `mammoth`, `postcss`, and the `tar`/`@mapbox/node-pre-gyp` chain (critical, via a `package.json` `overrides` pin) with no breaking changes. The 7 remaining (`vite`, `vitest`, `react-router-dom`/`react-router`, `xlsx`) all require semver-major upgrades that risk breaking the working build, or (for `xlsx`) have no upstream fix at all — deliberately **not** force-upgraded blind; see `docs/QA_AUDIT_REPORT.md` for the risk assessment on each.
- **22 icon-only buttons** across 9 components now have `aria-label`s (was S-16 in the original audit).
- **Zero-coverage `npm run test`** now has 5 real tests (`src/lib/pdfTextExtractor.test.ts`) covering `cleanSpacedText` and the new file-size guard, on top of the original placeholder.
- **CI added** (`.github/workflows/ci.yml`) — runs lint, typecheck, test, build, and `npm audit --audit-level=high` on every PR and push to `main`.
- **README rewritten** with real setup steps and a documented list of required Edge Function secrets; `.env.example` added.

## Additional fix: bundle code-splitting (S-14)

`src/pages/Index.tsx`'s "no lazy-loaded views" decision (see below) was left untouched, but the heavy **export libraries** — `jspdf` (pulls in `html2canvas` transitively) and `docx` — were converted from static top-level imports to `await import(...)` inside the specific download handlers that use them (`ResumePreview.tsx`: `handleDownloadPDF`, `handleDownloadDOCX`, `downloadCoverLetterPDF`, `downloadCoverLetterDOCX`; `PipelineProgressTab.tsx`: `handleDownloadPDF`; `src/lib/gmailDraftService.ts`: `generateBase64Pdf`, with `buildRawMimeMessage` and its one caller updated to `await` through the now-async chain). This only defers *libraries* used at export-click time, not the views themselves, so it doesn't touch the documented "0-latency tab switching" trade-off at all.

Result: initial gzipped bundle dropped from **1,018 KB → 789 KB** (~23%), with `jspdf` (129 KB gzip) now loading on-demand instead of upfront. Verified: `tsc --noEmit` clean, build succeeds, all 6 tests pass, lint unchanged (0 new issues).

## Deliberately not fixed (with reasoning)
- **`xlsx` full migration:** no upstream fix exists for its ReDoS/prototype-pollution advisories. A full replacement (e.g. `exceljs`) touches 5 files' worth of write logic plus the one read path — a larger, separate change. Mitigated in the interim with a file-size cap on the one exploitable (parsing) path (BUG-10).
- **`vite`/`vitest`/`react-router-dom` major-version bumps:** all three remaining `npm audit` items need a semver-major upgrade. The `vite`/`vitest` advisories are dev-server/test-runner-only (not shipped to production); the `react-router-dom` advisory (open redirect via `<Link>`/`useNavigate`) isn't reachable in this app's actual usage (no dynamic/user-controlled navigation targets, no SSR). Deferred rather than risking a 3-major-version jump on a live working build with no way to browser-test the result.
- **Dodo checkout product reuse (S-20, low severity):** would require creating real products in the live Dodo Payments dashboard to get stable product IDs — an action requiring live payment-provider credentials this environment doesn't have. Left as a documented follow-up.

---

## Summary
| # | Bug | Status | Severity |
|---|---|---|---|
| BUG-01 | Blank screen on load (stray import) | **Fixed** | Critical |
| BUG-02 | Onboarding completion button no-op | **Fixed** | High |
| BUG-03 | Wrong/blank resume in pipeline preview | **Fixed** | High |
| BUG-04 | Missing type imports, 20+ tsc errors | **Fixed** | High |
| BUG-05 | Paywall bypass via direct API call | **Fixed in code** — needs migration applied | Critical |
| BUG-06 | Promo code repeat-redemption | **Fixed in code** — needs migration applied | Critical |
| BUG-07 | Leaked Google OAuth secret in git | **Fixed in code** — secret rotation still required | Critical |
| BUG-08 | 3 unauthenticated edge functions | **Fixed in code** — needs migrations + deploy + new secret | High |
| BUG-09 | No admin brute-force protection | **Fixed in code** — needs migration + deploy | High |
| BUG-10 | No upload size limit | **Fixed** | Medium |
