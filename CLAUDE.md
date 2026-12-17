# CLAUDE.md — AnnaSetu Engineering Rules & Persistent Memory

## 1. Mission & Non-Negotiable Safety Guardrails
**AnnaSetu** is a mobile-first bilingual (English + Hindi) web application and PWA that coordinates surplus prepared and packaged food rescue from donors (hotels, caterers, wedding hosts, corporate cafeterias) to verified receivers (NGOs, shelters, orphanages, old-age homes, community fridges) within safe spoilage windows, with verified OTP/QR handover and an append-only Digital Food Passport.

### Safety, Legal & Honesty Rules (Never Violate)
1. **No food-safety certification:** Software never certifies food quality or bacteria absence. Every screening & donation view must show: *"This system does not detect bacteria or certify food quality. It flags risk and blocks incomplete or unsafe donations."* Never display a green "safe to eat" badge — show remaining time window and uncertainty.
2. **Fail-closed routing:** Food already served/plated, expired, rejected, held, or recalled must **never** be routed to people.
3. **Free for beneficiaries:** Receivers and beneficiaries never pay. AnnaSetu never sells food or takes commission on donated food.
4. **Simulated money only:** No real money is collected or disbursed in this build. Every funding/sponsor/payout screen must display *"Simulation: no real money moves."*
5. **No tax-exemption promises:** Never generate 80G or tax receipts for in-kind food donations. Impact statements are operational handover summaries only.
6. **Real vs. synthetic separation:** Every synthetic/demo record carries `is_synthetic = true` and a `[SYNTHETIC DEMO]` label in UI and exports. Never present synthetic data as real rescue evidence. Impact metrics count **only** confirmed, receiver-acknowledged deliveries.
7. **Legal gate before real pilot:** Before taking real donations or beneficiary data, a qualified pilot partner and legal counsel must review compliance with FSSAI *Recovery and Distribution of Surplus Food Regulations, 2019*, India DPDP data-protection rules, and payment-handling rules.

---

## 2. Tech Stack & Verified Free-Tier Architecture
All components stay within free tiers (except optional `.com` domain at Phase 10):
- **Frontend (`frontend/`):** React + Vite + TypeScript + Tailwind CSS (PWA, mobile-first, 360px+ responsive, EN/HI toggle, Leaflet + OpenStreetMap tiles). Hosted on **Vercel** (`*.vercel.app` free Hobby tier: 100 GB/mo bandwidth, HTTPS included; migrate static assets to Cloudflare Pages if commercial traffic exceeds Hobby terms).
- **Backend (`api/`):** Python 3.12+ + FastAPI + Pydantic v2 + SQLAlchemy 2 + Alembic + Google OR-Tools. Versioned REST under `/api/v1`, structured JSON errors with `X-Request-ID`, SSE/WebSockets + polling fallback. Hosted on **Render Free Web Service** (750 instance hrs/mo; spins down after 15 min idle; mitigated with UptimeRobot 5–10 min `/health` ping; ephemeral disk — never store uploads locally).
- **Database (`db/`):** PostgreSQL + **PostGIS** (`CREATE EXTENSION IF NOT EXISTS postgis`). Primary recommendation: **Neon Free** (1 GB storage, 100 CU-hrs/mo, scales to zero after 5 min idle, never pauses for days); alternative: **Supabase Postgres** (500 MB DB, pauses after 7 days of zero queries unless pinged).
- **Private Evidence Storage:** **Supabase Storage** private bucket (`1 GB` free, `10 GB` egress/mo, signed URLs, no credit card required). Always abstracted behind `StorageService` interface.
- **Email OTP:** **Resend** (`3,000/mo`, `100/day`; without verified custom domain, `onboarding@resend.dev` sends only to account owner email) + strictly gated mock OTP provider for local/CI/E2E (`ALLOW_MOCK_OTP` must be `false` in production unless explicitly running an isolated demo).
- **WhatsApp Assistant:** **Meta Cloud API test number** (free, up to 5 verified test phones) + interactive web simulator + deterministic Hinglish/English rule-based parser first + optional **Google Gemini API free tier** extractor (`gemini-flash` family, zero card, strict fallback to rules, never auto-confirms safety fields).
- **Maps & Routing:** OpenStreetMap tiles (descriptive `User-Agent`, obey OSM Tile Usage Policy) + OSRM public demo server (`<= 1 req/s`, cache results in DB, fall back to Haversine straight-line estimates clearly labelled `"estimated"`).
- **CI/CD & Ops:** GitHub Actions, UptimeRobot (free 5-min HTTP monitor), Sentry free tier (5,000 errors/mo).

---

## 3. Repository Layout
```text
frontend/        React + Vite + TS + Tailwind PWA
api/             FastAPI application, services, routers, schemas, models
db/migrations/   Alembic migrations (PostGIS + UUID + UTC timestamps)
db/seed/         Idempotent seed data scripts (synthetic records strictly flagged)
tests/           Backend unit/integration tests + Playwright E2E tests
docs/            Architecture, legal/privacy notes, demo script, reference docs
.github/         GitHub Actions CI workflows
CLAUDE.md        Rules, conventions, architecture, commands
PROGRESS.md      Phase log, decisions, open questions, known issues
.env.example     Documented environment template (no secrets)
openapi.json     Exported OpenAPI v1 specification
README.md        Setup, deployment, and safety documentation
```

---

## 4. Coding, Security & SEO Conventions
### Core Engineering Rules
- **Data invariants:** UUID primary keys, UTC timestamps in DB (`TIMESTAMPTZ`), IST (`Asia/Kolkata`) display in UI, integer portions, integer paise for simulated money, separate status history / append-only audit & passport events.
- **Concurrency & Idempotency:** Row locks (`SELECT ... FOR UPDATE`) or compare-and-set version checks on every allocation, reservation, job assignment, and ledger transition. Mandatory `Idempotency-Key` on planning, payout, and state-transition mutations.
- **Error contract:** Every error returns JSON `{ "code": "...", "message": "...", "request_id": "...", "details": ... }`. Never leak stack traces, DB internals, or secrets in responses.

### Security Rules (OWASP ASVS Baseline)
- Strict RBAC + server-side `organisation_id` ownership checks on every protected route. Never trust client-supplied role or org IDs.
- Hash passwords with Argon2/bcrypt; hash OTPs and delivery QR tokens at rest with SHA-256 + server pepper/HMAC; single-use + short expiry + job/purpose binding.
- Security headers on all API and frontend responses: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security` (HTTPS), and strict `Content-Security-Policy`.
- Validate all file uploads by magic bytes, MIME allowlist (`image/jpeg`, `image/png`, `image/webp`), and size limit; store privately and serve via short-lived signed URLs.
- Rate limit auth, OTP, webhook, and public endpoints. Verify Meta WhatsApp `X-Hub-Signature-256`.
- Redact beneficiary addresses, phone numbers, and photos from all public endpoints (`/impact/public`, public views, and search engine crawlers).

### SEO & Accessibility Rules
- Public pages (`/`, `/impact`, `/about`) must have unique `<title>`, `<meta name="description">`, canonical link, Open Graph + Twitter tags, JSON-LD (`Organization`, `WebApplication`) with truthful metadata only, semantic HTML5 landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`), single `<h1>` per view, and clean `robots.txt` + `sitemap.xml`.
- Private/auth/admin/donor/volunteer routes and raw API endpoints must send `noindex, nofollow` so sensitive operational screens are never indexed.
- Mobile-first (`360px` minimum viewport verified in Playwright), keyboard-navigable, WCAG AA contrast, large tap targets (`>= 44px`), English/Hindi toggle everywhere.

---

## 5. Git & Phase Workflow
- **Branch per phase:** `phase-0-setup`, `phase-1-foundation`, ... merging to `main` only after Gate passes and user replies `APPROVED`.
- Small, clear commits; never commit `.env`, credentials, or private keys.
- Run every phase through: **PLAN -> BUILD (tests first) -> VERIFY (unit + integration + Playwright desktop & 360px mobile + lint + typecheck) -> DEPLOY -> REPORT -> WAIT FOR `APPROVED`**.

---

## 6. Standard Commands
### Backend (`api/` & `db/`)
- Install deps: `python -m pip install -r api/requirements.txt -r api/requirements-dev.txt`
- Run dev server: `uvicorn app.main:app --app-dir api --reload --port 8000`
- Run migrations: `alembic -c db/alembic.ini upgrade head`
- Lint & format check: `ruff check api db tests`
- Type check: `mypy api`
- Unit & integration tests: `pytest tests/api -v`
- Export OpenAPI: `python api/scripts/export_openapi.py`

### Frontend (`frontend/`)
- Install deps: `npm --prefix frontend ci`
- Dev server: `npm --prefix frontend run dev`
- Lint: `npm --prefix frontend run lint`
- Type check: `npm --prefix frontend run typecheck`
- Unit tests: `npm --prefix frontend run test`
- Production build: `npm --prefix frontend run build`

### End-to-End (`tests/e2e/`)
- Playwright (desktop + 360px mobile): `npx playwright test`
