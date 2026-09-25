# ProudCV

AI-powered resume tailoring: upload a resume, paste or scrape a job posting, get an AI-optimized version matched to that job, and export it as PDF/DOCX. Also includes a company watchlist with automated job discovery, an application pipeline tracker, and a credit-based paid plan (Dodo Payments).

## Tech stack

- **Frontend:** React 18 + TypeScript + Vite, shadcn/ui + Tailwind CSS, TanStack Query, React Router
- **Backend:** Supabase (Postgres + Row Level Security, Auth, Edge Functions on Deno)
- **AI/integrations:** Google Gemini (resume optimization, chat, job extraction), Firecrawl (job/career-page scraping), Dodo Payments (checkout + webhooks)

## Getting started

```sh
npm install
cp .env.example .env   # then fill in your Supabase project's values
npm run dev
```

The dev server picks a free port starting at 8080 if it's already in use.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npx tsc --noEmit -p tsconfig.app.json` | Type check |
| `npm run test` / `npm run test:watch` | Vitest |
| `npm audit` | Dependency vulnerability scan |

CI (`.github/workflows/ci.yml`) runs all of the above on every PR and push to `main`.

## Environment variables

**Frontend** (`.env`, see `.env.example`) — these are the Supabase **anon/publishable** key and URL, safe to expose client-side (protected by RLS, not secrets):
- `VITE_SUPABASE_PROJECT_ID`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_SUPABASE_URL`

**Edge Function secrets** — set these in the Supabase dashboard (Project Settings → Edge Functions → Secrets) or via `supabase secrets set`, never in this repo:

| Secret | Used by |
|---|---|
| `GEMINI_API_KEY` | `extract-job`, `extract-resume`, `optimize-resume`, `generate-cover-letter`, `rewrite-bullet`, `suggest-job-roles`, `discover-jobs`, `waylle-chat` |
| `FIRECRAWL_API_KEY` | `scrape-job-url`, `extract-company-info`, `resolve-career-page`, `discover-jobs` |
| `DODO_PAYMENTS_API_KEY` | `create-dodo-checkout` |
| `DODO_WEBHOOK_SECRET` | `dodo-webhook` (HMAC signature verification) |
| `ADMIN_ACCESS_CODE` | `admin-access` |
| `CRON_SECRET` | `discover-jobs` (verifies the request came from the scheduled `pg_cron` job, not an arbitrary caller — see `supabase/migrations/20260922100200_secure_discover_jobs_cron.sql`) |
| `BROWSER_AGENT_URL` / `BROWSER_AGENT_SECRET` | `browser-agent` (points at the companion service in `browser-agent-service/`) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | provided automatically by the Supabase Edge Functions runtime |

## Database

Migrations live in `supabase/migrations/`, applied in filename order via `supabase db push` (or the Supabase dashboard SQL editor). They're additive — each fix or schema change is its own numbered file rather than editing history in place.

## Project docs

- [`docs/QA_AUDIT_REPORT.md`](docs/QA_AUDIT_REPORT.md) — full QA/security audit: findings, evidence, remediation plan, quality scorecard
- [`docs/BUG_REPORT.md`](docs/BUG_REPORT.md) — reproducible bug list
- [`docs/TEST_PLAN.md`](docs/TEST_PLAN.md) — proposed test case backlog
