# PROGRESS.md — AnnaSetu Build Log

## Current Status
- **Active Phase:** Local-First Build — Frontend Sequences (Deployment deferred to final phase per user instruction)
- **Last Updated:** 2026-12-18
- **Next Gate:** Complete Frontend & Local Backend verification (`ruff`, `mypy`, `pytest`, `eslint`, `tsc`, `vitest`, Playwright desktop + 360px mobile) once Python 3.12 & Node.js 22 LTS are installed, then execute final cloud deployment.

---

## Phase Log

### Phase 1 (Local-First Frontend Build): Complete (Code Written — Pending Node.js/Vitest/Playwright Run)
- **Completed:**
  - Modular React + Vite + TypeScript + Tailwind PWA in `frontend/src/` covering all 9 operational workflows, bilingual English/Hindi UI, Low-Data mode, SEO meta/OpenGraph/JSON-LD/`robots.txt`/`sitemap.xml`, and `360px` mobile-first layout.
  - Deterministic TypeScript domain engines (`frontend/src/lib/engines.ts`) and Vitest unit tests (`frontend/src/lib/engines.test.ts`, `frontend/src/App.test.tsx`) covering spoilage timers, 9 food-safety screening rules, 500-portion split, `NO_FEASIBLE_FUNDED_ROUTE`, OTP/QR single-use hashing, and 30+ Hinglish/English WhatsApp utterances.
  - Synthetic Jaipur pilot seed (`frontend/src/data/syntheticJaipurSeed.ts`) explicitly flagged `isSynthetic: true` (`[SYNTHETIC DEMO]`).

### Phase 2 (Local-First Backend APIs & DB): Complete (Code Written — Pending Python/Pytest Run)
- **Completed:**
  - Full canonical SQLAlchemy 2 schema (`api/app/db/models.py`) + Alembic migration (`db/migrations/versions/20261218_0002_full_core_schema.py`) + idempotent Jaipur synthetic seed (`db/seed/jaipur_seed.py`).
  - Hardened JWT + HMAC-SHA256 OTP/QR token hashing + RBAC/organisation scope + rate limiting (`api/app/core/auth.py`), Resend/mock OTP adapter (`api/app/services/otp.py`), magic-byte image validation & signed URLs (`api/app/services/storage.py`).
  - Core services: 9-rule food safety screening & spoilage timer (`screening.py`), Google OR-Tools + greedy fallback multi-pickup routing + OSRM cache (`routing.py`), atomic constraint-first matching (`matching.py`), single-use OTP/QR handover (`handover.py`), simulated paise ledger (`funding.py`), Hinglish/English WhatsApp parser + optional Gemini Flash adapter (`whatsapp.py`).
  - Full `/api/v1` REST routers (`auth.py`, `donations.py`, `demands.py`, `jobs.py`, `platform.py`) and comprehensive acceptance test suite (`tests/api/test_acceptance_matrix.py`, `tests/e2e/full-flows.spec.ts`, `docs/DEMO_SCRIPT.md`).

### Phase 3 (Local QA Verification & Final Deployment): Pending Local Python/Node Installation
- Waiting for **Python 3.12+** and **Node.js 22 LTS** installation on this machine to execute `ruff`, `mypy`, `pytest`, `eslint`, `tsc`, `vitest`, `playwright` (desktop + 360px mobile), export `openapi.json`, and then proceed to final live deployment.
- **Started:** 2026-12-17
- **Goals:**
  1. Research and document verified free-tier limits and trade-offs.
  2. Establish repository structure (`frontend/`, `api/`, `db/migrations/`, `db/seed/`, `tests/`, `docs/`), `CLAUDE.md`, `PROGRESS.md`, `.env.example`, `README.md`, `openapi.json`.
  3. Set up Git, Python 3.12, Node.js LTS, GitHub Actions CI, `pytest`, `ruff`, `mypy`, `vitest`, `eslint`, `tsc`, and Playwright.
  4. Build minimal secure FastAPI `/health` & `/api/v1/health` (DB + PostGIS check) + mobile-first bilingual SEO-ready PWA shell.
  5. Deploy frontend (Vercel), backend (Render), and Postgres+PostGIS (Neon/Supabase) and verify live URLs.
- **Decisions Made:**
  - Confirmed solo/lead paced execution across Phases 0–10.
  - User already holds GitHub, Vercel, Supabase, and Resend accounts.
  - Email OTP via Resend + gated dev/mock fallback; WhatsApp via Meta Cloud API test number + simulator + rule-based Hinglish/English parser + optional Gemini Flash free tier.
  - Pilot city: Jaipur, Rajasthan; Bilingual English + Hindi; deep green palette.
  - **Real vs Synthetic Policy:** Real infrastructure, real OTP/LLM/OSRM/DB/storage integrations, and real user-entered organisations supported natively; any pre-seeded demo organisations/rescues are strictly marked `is_synthetic = true` (`[SYNTHETIC DEMO]`) until real partner details and legal/FSSAI reviews are completed.
- **Artifacts / Verification:** Pending Phase 0 completion.

---

## Architectural Decisions Log
- **2026-12-17 — Stack Selection (Free Tier):**
  - Frontend on **Vercel** (user-owned account, free Hobby tier, HTTPS, fast CDN; note 100 GB/mo limit and non-commercial Hobby terms; switchable to Cloudflare Pages if commercial volume grows).
  - Backend on **Render Free Web Service** (750 hrs/mo, needed because FastAPI + OR-Tools + background scheduler + SSE exceed serverless function limits; mitigated with UptimeRobot 5–10 min `/health` ping).
  - Database on **Neon Free Postgres + PostGIS** (recommended: 1 GB, 100 CU-hrs/mo, never sleeps for days) or **Supabase Postgres** (500 MB, requires keepalive ping to avoid 7-day pause).
  - Private Storage on **Supabase Storage** (user-owned account, 1 GB free, signed URLs, zero credit card required).

---

## Open Questions & User Action Items (for Phase 0 Deployment)
1. **GitHub Repository:** Confirm repo name (recommended: `annasetu`) and authenticate GitHub CLI or create the repo so we can push `phase-0-setup`.
2. **PostgreSQL + PostGIS Connection (`DATABASE_URL`):** Choose either:
   - Create a free **Neon** project (recommended: 1 GB + no 7-day idle pause) and share the connection string securely, **or**
   - Provide your existing **Supabase** project Postgres connection URI (with PostGIS enabled) + `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` (we will also use Supabase Storage).
3. **Render Account & Backend Deploy:** Create a free Render account (sign in with GitHub) to connect the repo's `api/` service.
4. **Vercel Token / Link:** Link the GitHub repo's `frontend/` directory to Vercel.
5. **Real Pilot Partner & Admin/Safety Emails (optional now, required before real-data pilot):**
   - Provide your real email(s) for Admin and Safety Reviewer accounts (note: Resend's free `onboarding@resend.dev` sender delivers only to your Resend account email before Phase 10 custom domain verification).
   - Provide real authorised NGO/donor details if you want real entities onboarded; otherwise synthetic Jaipur demo records stay clearly labelled `[SYNTHETIC DEMO]`.
   - **Legal Gate Reminder:** Have a qualified pilot partner and legal counsel review FSSAI *Recovery and Distribution of Surplus Food Regulations, 2019*, DPDP data privacy, and payment obligations before processing any real food or beneficiary data.

---

## Known Issues
- **Workstation CLI & Outbound Network Block (Phase 0 Verification Blocker):** `git`, `python`, `node`, `npm`, and `gh` are not yet installed on this Windows machine. Attempts to install via `winget` and probe `pypi.org`, `nodejs.org`, `www.python.org`, `api.github.com`, and `cdn.winget.microsoft.com` timed out (`WinHttpSendRequest 12002` / `curl` timeout), while `github.com` and `registry.npmjs.org` returned `200 OK`. Waiting for user to resolve network/firewall access or install Git, Python 3.12, Node.js 22 LTS, and GitHub CLI locally, plus provide cloud deployment credentials/connections.
