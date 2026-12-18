# PROGRESS.md — AnnaSetu Build Log

## Current Status
- **Active Phase:** Phase 7 Live Verification & Handoff Complete (Render API + DB + CORS + UptimeRobot Live & Verified; Local Full Suite Clean; Browser 5-Role Live E2E Ready for User Final Check)
- **Last Updated:** 2026-12-18
- **Live URLs:** Frontend `https://annasetu-azure.vercel.app` | API `https://annasetu-api-zdby.onrender.com`

---

## Phase Log

### Phase 7 (Live Verification & Handoff): Verified Live API, CORS Fix & Handoff Guides
- **Implemented:**
  1. Added reproducible live smoke verifier `tests/e2e/verify_deployed_live.py` (supports unauthenticated public checks + authenticated `LIVE_ADMIN_EMAIL`/`LIVE_ADMIN_PASSWORD` flow).
  2. Created `docs/USER_GUIDE_AND_HANDOFF.md` with role-by-role user guides (Admin, Donor, Safety Reviewer, Receiver, Volunteer), click-by-click **UptimeRobot** monitor steps (5-min ping keeping Render + Supabase warm), and optional custom `.com` DNS + Resend domain verification instructions.
- **Live Check Findings:**
  - **Passed Live After Render Redeploy (`task-1536`):** `https://annasetu-api-zdby.onrender.com/health` returned `200` (`environment="production"`, `dialect="postgresql"`, `postgis="3.3"`, security headers present); **CORS verified live** (`Origin: https://annasetu-azure.vercel.app` -> `Access-Control-Allow-Origin: https://annasetu-azure.vercel.app`); `/auth/demo-accounts` returned `{"demo_enabled": false, "accounts": []}`; `/auth/demo-login` returned `403`; `/api/v1/impact/public` returned real zero counts (`0` synthetic rows); UptimeRobot 5-minute monitor active on `/health`.
  - **Remaining Environment Note:** Earlier live run loaded `https://annasetu-azure.vercel.app/` title & H1 cleanly (`task-1502`), while subsequent Vercel HTTPS checks from this Windows sandbox hit intermittent ISP TCP timeouts (`216.198.79.195` / `64.29.17.195` `ERR_CONNECTION_TIMED_OUT`), leaving interactive 5-role live UI click-through to be confirmed from the user's browser or via `verify_deployed_live.py` on a network with direct Vercel access.

### Phase 6 (Go Live Preparation & Real-Data Production Mode): Code Complete & Verified
- **Implemented:**
  1. **Zero-Demo Production Frontend (`frontend/src/context/AnnaSetuContext.tsx`):** Added `VITE_APP_ENV === "production"` enforcement so production builds never load `buildInitialJaipurSeed()`, never persist synthetic entities in `localStorage`, and auto-purge synthetic records when the API reports `demo_enabled: false`.
  2. **Cross-Origin Auth Resilience (`frontend/src/lib/api.ts`):** Added volatile in-memory Bearer/CSRF fallback cleanly alongside primary `httpOnly` cookies (never stored in `localStorage`) and defaulted empty same-origin API base on non-localhost origins.
  3. **Real Supabase Storage & Pooler (`api/app/services/storage.py`, `api/app/db/session.py`):** Added Supabase private Storage bucket REST upload + short-lived signed URL generation (`STORAGE_PROVIDER="supabase"`), and `prepare_threshold=None` on `postgresql+psycopg` connections for Supabase PgBouncer Pooler compatibility.
  4. **Deploy Manifests & Guide (`render.yaml`, `.env.example`, `docs/DEPLOY_GO_LIVE.md`):** Documented verified 2026 free-tier limits (Supabase, Render, Vercel, Resend), configured production Render env keys (`ALLOW_MOCK_OTP=false`, `COOKIE_SAMESITE=none`, `EMAIL_PROVIDER=resend`, `STORAGE_PROVIDER=supabase`), and added step-by-step deploy guide.
  5. **Verified Tests (`tests/api/test_phase6_prod_readiness.py`):** Tested Supabase upload + signed URL mocking, Resend production OTP delivery without `mock_otp_preview`, disabled `/docs` & `/auth/demo-*`, and real Admin bootstrap (`is_synthetic=False`).

### Phase 5 (Security Hardening & Full Verification): Complete & Verified Locally
- **Implemented & Fixed:**
  1. **CSRF & Session Cookie Hardening (`api/app/core/auth.py`, `api/app/api/v1/auth.py`, `api/app/core/config.py`, `frontend/src/lib/api.ts`):** Extracted shared `verify_csrf_double_submit` and enforced `X-CSRF-Token` validation on `/auth/refresh` and `/auth/logout`; updated `api.ts` refresh retries to attach `X-CSRF-Token`; added `COOKIE_SAMESITE="none"` Secure-flag production guard; added `PASSWORD_LOGIN_FAILED` audit logging; added bounded rate-limiter bucket pruning (`10,000` cap) and rate limits on `/auth/refresh`, `/auth/demo-login`, and `/auth/admin/bootstrap`.
  2. **Upload DoS, Path Traversal & Webhook Fail-Closed (`api/app/api/v1/donations.py`, `api/app/api/v1/platform.py`):** Bounded evidence reads (`MAX_UPLOAD_BYTES + 1` -> `413 FILE_TOO_LARGE`), enforced `^[0-9a-f]{32}\.(jpg|png|webp)$` + `.resolve().is_relative_to(...)` on evidence retrieval, blocked empty `META_APP_SECRET` webhooks in `production` (`403 WEBHOOK_SECRET_UNCONFIGURED`), capped webhook payload size (`64 KiB`), and caught malformed JSON (`400`).
  3. **Production Runtime Dependency Audit Fixes (`frontend/package.json`, `frontend/src/App.tsx`):** Upgraded `react-router-dom` from `6.28.1` to `^7.18.8` (resolving open-redirect/ReDoS runtime CVEs; removed deprecated `<BrowserRouter future>` prop) and upgraded `pytest>=9.2.0` + `pytest-asyncio>=1.5.0`.
  4. **OWASP & Accessibility Docs/E2E (`docs/LEGAL_AND_DATA_PRIVACY.md`, `tests/api/test_phase5_security_hardening.py`, `tests/e2e/verify_live_ui.py`):** Aligned OWASP ASVS `scrypt` / CSRF documentation, added penetration/concurrency/cold-start tests (`test_phase5_security_hardening.py`), and verified security headers, keyboard Tab focus, single `<main>`/`<h1>`, `<img alt>`, and mobile bottom-nav landmarks.
- **Verified Evidence:**
  - `npm --prefix frontend audit --omit=dev`: `found 0 vulnerabilities`; `pip-audit --local -s osv` (cached/OSV check on identical Python deps): `No known vulnerabilities found` (note: external OSV feed blipped on retry without cache).
  - `npm --prefix frontend run lint`, `typecheck`, `test` (`8/8`), `build` (`33` PWA entries): all exited `0`.
  - `ruff check`, `mypy` (`28` files), `pytest tests/api -v` (`38/38` passed): all exited `0`.
  - `tests/e2e/verify_live_ui.py`: passed all 15 routes on Desktop (`1280px`) and Mobile (`360px`) with `0` overflow, `0` errors, security headers & accessibility checks clean.

### Phase 4 (UI Redesign & Responsive Polish): Complete & Verified Locally
- **Implemented & Fixed:**
  1. **Design System & Shell (`frontend/src/index.css`, `frontend/src/components/ui.tsx`, `Layout.tsx`, `Brand.tsx`):** Custom light/dark tokens (`--forest`, `--canvas`), bundled fonts (`Inter`, `Fraunces`, `Noto Sans Devanagari`), collapsible desktop sidebar rail + `Ctrl+K` page search, mobile fixed bottom navigation + `More` drawer, and unified components (`Button`, `Input`, `Select`, `Card`, `Badge`, `Tabs`, `Table`, `Chart`, `Stat`, `Toast`, `Skeleton`, `Modal`, `Drawer`, `EmptyState`).
  2. **Mobile & Desktop Overflow Fix (`frontend/src/pages/DonorDashboardPage.tsx`):** Added `relative overflow-hidden` on the photo upload `<label>` and `sr-only left-0 top-0` on `<input type="file">`, eliminating horizontal overflow on `/donor` at both `1280px` desktop and `360px` mobile viewports.
- **Verified Evidence:**
  - `npm --prefix frontend run lint`, `typecheck`, `test` (`8/8` across 2 files), `build` (`vite build`, `32` PWA entries): all exited `0`.
  - `ruff check`: `All checks passed!`; `mypy api`: `0` issues (`28` source files); `pytest tests/api -v`: `33/33` passed.
  - `tests/e2e/verify_live_ui.py`: passed all 15 routes on Desktop (`1280px`) and Mobile (`360px`) with `0` horizontal overflow, `0` console/page errors, and full role/auth/matching/transport/passport/WhatsApp E2E checks.

### Phase 3 (Role Portals & Supabase SQL): Complete & Verified Locally
- **Implemented:**
  1. **Supabase PostgreSQL + PostGIS DDL (`db/supabase_schema.sql`):** Exact Postgres DDL generated via `alembic -c db/alembic.ini upgrade head --sql` covering PostGIS + `pgcrypto`, all core + Phase 2 auth tables, constraints, indexes, and `alembic_version` (`20261218_0003`).
  2. **Scoped Server Portal APIs:** Added/hardened `GET /donations` (rich screening + Donor/Safety/Admin only), `GET /donor/impact`, `GET /demands` (`receiver`/`admin`), `GET /allocations` & `POST /allocations/{id}/accept|decline`, `GET /jobs` (driver-scoped), `GET /volunteer/profile`, `PATCH /volunteer/shift` (+ auto-provisioning Volunteer `TransportCapacity` on Admin approval), and locked `GET /funds`, `GET /dashboard`, and `GET /organisations` away from Safety Reviewer / non-authorised roles.
  3. **Live Portal Wiring:** Upgraded `AdminConsolePage`, `DonorDashboardPage`, `ReceiverDashboardPage`, `VolunteerTransportPage`, and `SafetyReviewPage` to call real FastAPI endpoints with server scoping and clean local fallbacks.
- **Verified Evidence:**
  - `ruff check`: `0` errors; `mypy api`: `0` errors (`28` files).
  - `pytest tests/api -v`: `33/33` passed (including 4 new Access Matrix & IDOR suites in `tests/api/test_phase3_portals.py`).
  - `npm --prefix frontend run lint`, `typecheck`, `test` (`8/8`), `build`: all clean.
  - `tests/e2e/verify_live_ui.py`: passed Volunteer live shift toggle, Donor live batch post, Safety Reviewer live approval + `403` on `/admin` & `/sponsor`, Admin master console, and all 15 routes on Desktop `1280px` & Mobile `360px` (`0` overflow, `0` failed/aborted local requests, `0` console errors).

### Phase 2 (Auth & RBAC Core): Complete & Verified Locally
- **Implemented:**
  1. **Schema & Migration (`20261218_0003`):** Added server `role`, `scrypt` `password_hash`, `email_verified`, `approval_status`, lockout fields, role onboarding metadata on `users`, purpose-bound `otp_challenges`, and `refresh_tokens` rotation table.
  2. **Auth, Cookies & Security (`api/app/api/v1/auth.py`, `api/app/core/auth.py`):** Signup across 4 non-admin roles (blocking `admin`/`sponsor` self-signup), 5-min 6-digit email verification OTP, password + OTP login with 5-attempt lockout & no user enumeration, `httpOnly` + `SameSite` + CSRF (`X-CSRF-Token`) cookies, refresh rotation with family revocation on reuse, forgot/reset password, and `logout`.
  3. **Bootstrap, Approvals & Local Demo:** Idempotent `ADMIN_BOOTSTRAP_EMAIL/PASSWORD` & one-time `/auth/admin/bootstrap`, Admin `/admin/admins`, `/admin/users` approval/suspension queue unlocking `PENDING` Receiver/Volunteer/Safety accounts, and 5 local-only demo accounts strictly disabled in `production`.
  4. **Frontend Auth Wiring:** Real session hydration via `/auth/me`, signup/login/verify/reset UI (`AuthOnboardingPage.tsx`), `PENDING` approval gate in `RoleGuard.tsx`, Admin approval queue in `AdminConsolePage.tsx`, and host-matched `API_BASE`.
- **Verified Evidence:**
  - `ruff check`: `0` errors; `mypy api`: `0` errors (`28` files).
  - `pytest tests/api -v`: `29/29` passed (`tests/api/test_phase2_auth_rbac.py` + `T01`–`T12`).
  - `npm --prefix frontend run lint`, `typecheck`, `test` (`8/8`), `build`: all clean.
  - `tests/e2e/verify_live_ui.py`: real signup -> email OTP -> pending approval 403 -> Admin approval -> password login -> RBAC 403 + all 15 routes verified on Desktop (`1280px`) & Mobile (`360px`) with `0` overflow & `0` console errors.

### Phase 1 (Audit & Baseline): Complete & Verified Locally
- **Audit Findings Fixed:**
  1. Closed IDOR & missing role guard on `POST /api/v1/donations/{id}/checkpoints` (`donations.py`): restricted to verified owning donor, assigned volunteer, safety reviewer, or admin.
  2. Closed IDOR on `POST /api/v1/jobs/{id}/pickup` (`jobs.py`) and restricted `POST /api/v1/routes/optimise` to `volunteer`/`admin`.
  3. Restricted `POST /api/v1/donations/evidence` and `POST /api/v1/events` to verified donor orgs/admins.
  4. Removed `safety_reviewer` cross-org bypass from `enforce_org_ownership` (`auth.py`) so only `admin` bypasses org isolation.
  5. Enforced 5-minute OTP TTL (`300s`) and `OTP_LOGIN_VERIFIED` audit logging (`auth.py`), plus idempotency key support on `POST /api/v1/funds/pledge` (`platform.py`).
  6. Removed broken `file:..` self-dependency from `frontend/package.json` and stubbed `window.scrollTo` in `frontend/src/test/setup.ts`.
- **Deferred to Phase 2–4 (by plan):** Full email+password signup, email verification, admin bootstrap, cookie/JWT refresh+CSRF, removing client-side demo OTP bypass, and optional Sponsor role removal pending user confirmation.
- **Deferred Network Checks:** `git push origin main` and `npm audit` / `pip-audit` timed out in sandbox (no GitHub auth/`gh` CLI + outbound registry timeout).
- **Verified Evidence:**
  - `ruff check`: clean (`0` errors); `mypy api`: clean (`28` source files).
  - `pytest tests/api -v`: `24/24` passed (including 5 new Phase 1 IDOR/RBAC/OTP/idempotency tests in `tests/api/test_phase1_security.py`).
  - `npm --prefix frontend run lint`, `typecheck`, `test` (`8/8` passed), `build`: all clean.
  - `tests/e2e/verify_live_ui.py`: desktop (`1280x800`) & mobile (`360x800`) Playwright verified across all 15 routes (`0` overflow, `0` console errors).

### Phase 0–2 (Initial Local-First Full-Stack Build & QA): Complete & Verified
- **Verified Evidence (2026-12-18, Python 3.14.11 + Node v22.12.0):**
  - `ruff check --config api/pyproject.toml api db tests`: 0 errors.
  - `mypy --config-file api/pyproject.toml api`: 0 errors across 28 source files.
  - `pytest -c api/pyproject.toml tests/api -v`: **19/19 passed** (`T01`–`T12` acceptance matrix, 30 Hinglish/English WhatsApp utterances + HMAC signature, OR-Tools multi-pickup routing, spoilage timer states, RBAC/org isolation, health & security checks).
  - `alembic -c db/alembic.ini upgrade head`: `20261217_0001 -> 20261218_0002` applied cleanly.
  - `npm --prefix frontend run lint` (`eslint .`): 0 errors, 0 warnings.
  - `npm --prefix frontend run typecheck` (`tsc -b --noEmit`): 0 errors.
  - `npm --prefix frontend run test` (`vitest run`): **8/8 passed** across 2 test files.
  - `npm --prefix frontend run build`: clean Vite PWA bundle (`248.45 kB` / `79.24 kB` gzipped entry, 30 precached entries).
  - `tests/e2e/verify_live_ui.py` (Playwright + headless Chrome against live `uvicorn` + `vite preview`): **Passed** across all 15 routes on both **Desktop (`1280x800`)** and **Mobile (`360x800`)** with zero JS page errors, zero local asset failures, and zero horizontal overflow.
  - `openapi.json`: exported at repository root.

### Final Phase (Cloud Deployment & `.com` / `.vercel.app`): Ready for User Setup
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
