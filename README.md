# Waylle (`waylle.com`) — Precision Career Studio

Tailor your resume truthfully, audit every bullet for human voice authenticity, monitor target company career pages, and autofill ATS applications in one workflow — without monthly subscription traps or spammy auto-apply bots.

> Built directly upon the full ProudCV foundation (`proudcv2`), preserving complete project history alongside the Waylle studio rebrand, modular credit wallet, zero-AI surgical proofreader, Direct Gmail pipeline, and Manifest V3 Chrome extension.

---

## Core Capabilities

- **Career Command Center (`Dashboard`):** Unified hub combining the 4-step **Quick Start Guide**, **Match Feed**, **Resume Library**, **Auto-Apply & Chrome Extension**, and **Receipts & Follow-Ups**.
- **Human Surgical Mode & Authenticity Audit:**
  - Deterministic Proofreader (`src/lib/humanProofreader.ts`) cleans spacing/typos while preserving natural candidate phrasing.
  - Real-time **Human Voice & Authenticity Audit** (`src/lib/authenticityAudit.ts`) tracks AI-trace tells, factual retention, bullet cadence, and fabricated metric flags.
  - Supports **Surgical**, **Balanced**, and **Aggressive** tailoring intensity plus PDF & DOCX exports (`ATS Standard Clean`, `Modern Tech`, `Executive Classic`, `Minimalist`).
- **Modular Credit Wallet (`45` Free Credits → `$5 = 1,000 Credits`):**
  - Start with `45` free starter credits (`~3` workflows), with opt-in per-feature add-on toggles (`Surgical Proofread`, `AI Resume Tailor`, `AI Cover Letter`, `Direct Gmail Send`, `End-of-Day CSV`).
- **Company Watchlist & Role Discovery:** Track target company career pages, curated starter packs, role titles, experience years, and work-authorization preferences.
- **Application Pipeline Kanban & Direct Gmail Automation:**
  - Full **Saved → Applied → Interviewing → Offer → Rejected** pipeline board and history ledger.
  - **Direct Gmail Send** (`src/lib/gmailDraftService.ts`) with recruiter-thread auto-reply rules (skipping `no-reply` and rejection messages) and **End-of-Day `.csv` Digest** export/email.
- **Waylle Assisted Apply Chrome Extension (`chrome-extension/`, MV3 `v1.1.0`):**
  - Automatic same-origin profile sync (`window.postMessage` via `waylle-bridge.js`) plus manual JSON fallback.
  - Fills standard inputs, `aria-labelledby`, Workday `data-automation-id` fields, and `Yes`/`No` work-authorization / sponsorship radio groups across Greenhouse, Lever, Ashby, and Workday forms.
  - Packaged download ready at `/waylle-extension.zip` (`public/waylle-extension.zip`).

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query, React Router, Three.js (`three`)
- **Backend & Edge Functions:** Supabase (Postgres + RLS, Auth, Deno Edge Functions in `supabase/functions/`)
- **Document Processing & Export:** `pdfjs-dist`, `mammoth`, `jspdf`, `docx`, `xlsx`, `html2canvas`
- **AI & Integrations:** Google Gemini, Firecrawl, Gmail OAuth / Direct API, Dodo Payments, Chrome Extension (`MV3`)

---

## Getting Started

```sh
npm install
cp .env.example .env   # fill in your Supabase URL and publishable key
npm run dev
```

Vite serves the app at `http://localhost:8080` (automatically selecting the next free port if busy).

### Loading the Chrome Extension (Unpacked)

1. Run `npm run build:extension` (or download `/waylle-extension.zip` inside **Command Center → Auto-Apply & Extension**).
2. Open `chrome://extensions`, enable **Developer mode**, and click **Load unpacked** selecting [`chrome-extension/`](chrome-extension/).
3. Open Waylle (`http://localhost:8080` or `https://waylle.com`) to auto-sync your Candidate Profile, then open any ATS form and click **Autofill This Page**.

---

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Package Chrome extension zip (`build:extension`) + production Vite build |
| `npm run build:extension` | Rebuild `public/waylle-extension.zip` from `chrome-extension/` |
| `npx tsc --noEmit -p tsconfig.app.json` | Run TypeScript strict app typecheck |
| `npm run test` | Run Vitest unit suite (`vitest run`) |
| `npm run lint` | Run ESLint across repository |

---

## Environment Variables & Secrets

- **Frontend (`.env`):** `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, `VITE_GOOGLE_CLIENT_ID` (optional for Gmail OAuth flow)
- **Supabase Edge Function Secrets** (configure via Supabase Dashboard or `supabase secrets set`, never commit secrets):
  - `GEMINI_API_KEY`, `FIRECRAWL_API_KEY`, `DODO_PAYMENTS_API_KEY`, `DODO_WEBHOOK_SECRET`, `ADMIN_ACCESS_CODE`, `CRON_SECRET`, `BROWSER_AGENT_URL`, `BROWSER_AGENT_SECRET`

---

## Project Structure

- `src/components/rezumy/` — Command Center, Watchlist, Match Results, Resume Editor & Preview, Pipeline Kanban, Assisted Apply, Credit Wallet, Onboarding Guide
- `src/lib/` — Human Proofreader, Authenticity Audit, Credit Ledger, Gmail Service, Extension Bridge, PDF Text Extractor & Local Parsers
- `chrome-extension/` — Manifest V3 Chrome Extension source (`manifest.json`, `waylle-bridge.js`, `content.js`, `popup.*`, `icons/`)
- `supabase/functions/` & `supabase/migrations/` — Deno Edge Functions and ordered Postgres schema migrations
- `docs/` — QA audit report, bug report, and test plan (`docs/QA_AUDIT_REPORT.md`, `docs/BUG_REPORT.md`, `docs/TEST_PLAN.md`)
