# AnnaSetu

**Hyperlocal Surplus Food Rescue & Cold-Chain Redistribution Network**

AnnaSetu connects hotels, wedding hosts, caterers, and corporate cafeterias with verified shelters, community kitchens, and community fridges inside food-specific spoilage windows — using constraint-first matching, multi-pickup routing, OTP/QR handover verification, and an append-only Digital Food Passport.

> [!IMPORTANT]
> **Safety & Legal Notice:** This software does not detect bacteria or certify food quality. It flags risk and blocks incomplete, served, expired, or recalled donations. Beneficiaries never pay, and no real money is processed by the simulated funding ledger. All pre-seeded demo entities are clearly labelled `[SYNTHETIC DEMO]`. Before onboarding real donors, receivers, or beneficiary data, a qualified pilot partner and legal counsel must review compliance with the FSSAI *Recovery and Distribution of Surplus Food Regulations, 2019* and applicable data-protection/payment laws.

---

## Architecture & Free-Tier Stack
- **Frontend (`frontend/`):** React + Vite + TypeScript + Tailwind CSS (mobile-first bilingual EN/HI PWA, SEO metadata, Leaflet + OpenStreetMap). Deployed on **Vercel**.
- **Backend (`api/`):** Python FastAPI + Pydantic v2 + SQLAlchemy 2 + Alembic + Google OR-Tools. Deployed on **Render Free Web Service**.
- **Database (`db/`):** PostgreSQL + **PostGIS** (Neon Free / Supabase Postgres).
- **Private Evidence Storage:** Supabase Storage (private bucket + short-lived signed URLs).
- **Email & Messaging:** Resend (Email OTP) + Meta WhatsApp Cloud API test number + deterministic Hinglish/English parser + optional Gemini Flash free tier.
- **CI/CD & QA:** GitHub Actions, `pytest`, `ruff`, `mypy`, `vitest`, `eslint`, `tsc`, Playwright (desktop + 360px mobile).

---

## Repository Structure
- [`frontend/`](frontend/) — Mobile-first bilingual PWA & SEO public pages
- [`api/`](api/) — FastAPI backend, security middleware, services, routers
- [`db/migrations/`](db/migrations/) — Alembic schema migrations
- [`db/seed/`](db/seed/) — Idempotent seed data (`is_synthetic` flagged)
- [`tests/`](tests/) — Backend unit/integration & Playwright E2E test suites
- [`docs/`](docs/) — Legal/privacy checklist, reference docs, demo guides
- [`CLAUDE.md`](CLAUDE.md) — Engineering rules, security/SEO guardrails, commands
- [`PROGRESS.md`](PROGRESS.md) — Phase-by-phase build log and open items
- [`.env.example`](.env.example) — Documented environment variables template
- [`openapi.json`](openapi.json) — Exported API v1 contract

---

## Quick Local Start
1. Copy `.env.example` to `.env` and fill local database/secret settings.
2. Backend:
   ```bash
   python -m venv .venv
   # Activate venv, then:
   pip install -r api/requirements.txt -r api/requirements-dev.txt
   alembic -c db/alembic.ini upgrade head
   uvicorn app.main:app --app-dir api --reload --port 8000
   ```
3. Frontend:
   ```bash
   npm --prefix frontend ci
   npm --prefix frontend run dev
   ```
4. Verify:
   - `ruff check api db tests`
   - `mypy api`
   - `pytest tests/api -v`
   - `npm --prefix frontend run lint && npm --prefix frontend run typecheck && npm --prefix frontend run test`
   - `npx playwright test`
