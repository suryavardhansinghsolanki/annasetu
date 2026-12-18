# AnnaSetu — Complete Tech Stack (In Sequence)

This document lists the end-to-end AnnaSetu technology stack in execution sequence—from the user-facing browser/WhatsApp entry point down to the database, integrations, QA pipeline, and live cloud hosting.

---

## End-to-End Flow Sequence
1. **Client Entry:** User opens the mobile-first PWA (React + Vite + Tailwind) or sends a WhatsApp message (Meta Cloud API / Simulator).
2. **Edge & Security:** Vercel serves static PWA assets with strict CSP/HSTS/`X-Robots-Tag` headers; API requests hit FastAPI over HTTPS with `X-Request-ID`, CORS allowlist, and rate limiting.
3. **Auth & Access Control:** JWT access/refresh tokens + single-use Email OTP (Resend) + server-side RBAC and `organisation_id` scoping.
4. **Domain & Optimisation Engines:** Rule-based food-safety screening, server-authoritative spoilage timer, constraint-first matching, Google OR-Tools multi-pickup routing (OSRM + Haversine fallback), OTP/QR handover, and simulated paise ledger.
5. **Persistence & Private Storage:** PostgreSQL + PostGIS (Supabase) via SQLAlchemy 2 + Alembic, plus private Supabase Storage (`annasetu-evidence`) with short-lived signed URLs.
6. **QA, CI & Monitoring:** `ruff`, `mypy`, `pytest`, `eslint`, `tsc`, `vitest`, Playwright (desktop + `360px` mobile), GitHub Actions, UptimeRobot, and Sentry.

---

## 1. Frontend Layer (`frontend/`)
- **UI Framework:** React `^18.3.1` + React DOM `^18.3.1`
- **Language:** TypeScript `~5.6.2` (strict mode)
- **Build Tool & PWA:** Vite `^6.0.6` + `vite-plugin-pwa` `^0.21.1` (manifest, Workbox service worker, offline shell)
- **Routing:** React Router DOM `^7.18.8`
- **Styling & Typography:** Tailwind CSS `^3.4.17`, PostCSS `^8.4.49`, Autoprefixer `^10.4.20`, `@fontsource-variable/fraunces`, `@fontsource-variable/inter`, `@fontsource-variable/noto-sans-devanagari` (bilingual English + Hindi support)
- **Icons, Maps & QR:** `lucide-react` `^0.468.0`, `leaflet` `^1.9.4` (with OpenStreetMap tiles), `qrcode` `^1.5.4`
- **SEO & Crawling:** Semantic HTML5 landmarks, dynamic `<title>`/meta/Open Graph/Twitter tags (`SeoHead.tsx`), JSON-LD (`Organization` + `WebApplication`), `robots.txt` (blocking private/admin routes), `sitemap.xml`

---

## 2. Backend API & Core Logic (`api/`)
- **Runtime:** Python `3.12+` (Render uses `3.12.8`)
- **Web Framework:** FastAPI `>=0.115.0,<1.0.0` + Uvicorn (`uvicorn[standard]>=0.32.0,<1.0.0`)
- **Validation & Config:** Pydantic `>=2.9.0,<3.0.0` + `pydantic-settings` `>=2.6.0,<3.0.0` + `python-dotenv`
- **Security & Auth:** `PyJWT` `>=2.9.0,<3.0.0`, HMAC-SHA256 hashed OTP/QR tokens (`TOKEN_PEPPER`), `python-multipart` (image upload parsing + magic-byte validation), strict CORS, OWASP security headers, `X-Request-ID` tracing
- **HTTP Client:** `httpx` `>=0.28.0,<1.0.0` (Resend, Supabase Storage, OSRM, Meta WhatsApp, Gemini API)
- **Route Optimisation:** Google OR-Tools `>=9.11.4210,<10.0.0` (Pickup-and-Delivery with Time Windows + greedy nearest-feasible fallback)
- **Core Services:**
  - Rule-based food-safety screening engine (9 versioned rules, fail-closed)
  - Server-authoritative spoilage-window timer (UTC stored, IST displayed)
  - Constraint-first smart matching & atomic split allocator
  - Single-use pickup OTP + signed delivery QR + append-only Digital Food Passport
  - Simulated funding ledger (integer paise, append-only, idempotency keys)
  - Deterministic Hinglish/English WhatsApp parser + optional Gemini Flash adapter

---

## 3. Database & Storage Layer (`db/`)
- **Database Engine:** PostgreSQL + **PostGIS** + `pgcrypto` extensions
- **ORM & Driver:** SQLAlchemy `>=2.0.35,<3.0.0` + `psycopg[binary]` `>=3.2.0,<4.0.0`
- **Migrations & Schema:** Alembic `>=1.14.0,<2.0.0` (`db/alembic.ini`, `db/migrations/`) + exported `db/supabase_schema.sql`
- **Private Object Storage:** Supabase Storage (`annasetu-evidence` private bucket, short-lived signed URLs; local signed-URL adapter for dev/tests)

---

## 4. External Free-Tier Services & Integrations
- **Email OTP:** Resend free tier (`onboarding@resend.dev` before custom `.com` SPF/DKIM verification) + gated mock OTP for local/CI tests
- **WhatsApp Assistant:** Meta WhatsApp Cloud API test number (with `X-Hub-Signature-256` verification) + in-app simulator fallback
- **Optional LLM Extraction:** Google Gemini API free tier (`gemini-2.5-flash` behind rules-first interface)
- **Maps & Routing:** OpenStreetMap tiles + OSRM public demo server (`router.project-osrm.org`, DB-cached + Haversine `"estimated"` fallback)

---

## 5. Testing, Linting & CI/CD (`tests/`, `.github/`)
- **Backend QA:** `pytest` `>=8.3.0`, `pytest-asyncio`, `pytest-cov`, `ruff` `>=0.8.0`, `mypy` `>=1.13.0` (strict typing)
- **Frontend QA:** ESLint `^9.17.0`, `typescript-eslint`, TypeScript `tsc -b --noEmit`, Vitest `^2.1.8`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`
- **End-to-End (E2E):** Playwright `^1.49.1` (Desktop `1280x800` + Mobile `360x800` Chromium)
- **CI Pipeline:** GitHub Actions (`.github/workflows/ci.yml`) with `postgis/postgis:16-3.4` service container

---

## 6. Cloud Hosting & Operations (100% Free Tier)
- **Source Control:** GitHub (`suryavardhansinghsolanki/annasetu`)
- **Frontend Host:** Vercel Hobby (`https://annasetu-azure.vercel.app`)
- **Backend Host:** Render Free Web Service (`https://annasetu-api-zdby.onrender.com`, configured via `render.yaml`)
- **Database & Storage Host:** Supabase (`ap-south-1` Mumbai region — Transaction Pooler `6543` + Session Pooler `5432` + Private Storage)
- **Keep-Alive & Error Tracking:** UptimeRobot (5-min `/health` ping) + Sentry (`sentry-sdk[fastapi]`)
