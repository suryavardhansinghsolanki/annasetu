# AnnaSetu Phase 6 Go-Live Guide (100% Free Tier)

> Checked free-tier trade-offs (web search): **Supabase** (500 MB DB, 1 GB Storage, pauses after 7 days inactivity unless pinged), **Render** (free Web Service 512 MB RAM, sleeps after 15 min idle, ~50s cold start), **Vercel Hobby** (100 GB bandwidth/mo, non-commercial personal use), **Resend** (3,000 emails/mo, 100/day; `onboarding@resend.dev` delivers only to your Resend account email until you verify a custom domain in Phase 7).

## Step 1 — Push Latest Code to GitHub
Run from `d:\Hackathon\ENIGMA 2.0\Project`:
```powershell
git -c http.schannelCheckRevoke=false push -u origin main
```

## Step 2 — Supabase (PostgreSQL + PostGIS + Private Evidence Bucket)
1. Open your Supabase project -> **SQL Editor -> New query**.
2. Paste and run the full contents of `db/supabase_schema.sql` (enables PostGIS + creates all tables + stamps `alembic_version = 20261218_0003` with **zero synthetic demo rows**).
3. Go to **Storage -> Buckets -> New bucket**:
   - Name: `annasetu-evidence`
   - Keep **Public bucket UNCHECKED** (private evidence, served via signed URLs only).
4. Collect credentials from **Project Settings**:
   - **Connect (top button) -> Transaction / Session Pooler URI** -> copy URI & replace `[YOUR-PASSWORD]` -> use for `DATABASE_URL` and `DIRECT_DATABASE_URL`.
   - **Settings -> API** -> copy **Project URL** (`SUPABASE_URL`) and **`service_role` secret** (`SUPABASE_SERVICE_ROLE_KEY`).

## Step 3 — Resend (Real Email OTP)
1. Sign in to **Resend -> API Keys -> Create API Key** (`Sending access`).
2. Copy the key (`re_...`) for `RESEND_API_KEY`.
3. Keep `EMAIL_FROM="AnnaSetu <onboarding@resend.dev>"` until you connect your `.com` domain in Phase 7 (note: test signups/logins using your Resend account email while on `onboarding@resend.dev`).

## Step 4 — Deploy Backend on Render
1. Go to **Render Dashboard -> New + -> Blueprint**.
2. Connect GitHub repo `suryavardhansinghsolanki/annasetu` (Render auto-reads `render.yaml`, Free plan, Singapore region).
3. Fill the prompted env vars:
   - `DATABASE_URL` and `DIRECT_DATABASE_URL` (from Step 2)
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (from Step 2)
   - `RESEND_API_KEY` (from Step 3)
   - `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD` (your real Admin login)
   - Leave `JWT_SECRET_KEY`, `TOKEN_PEPPER`, `ADMIN_BOOTSTRAP_SECRET` auto-generated.
   - Temporarily set `API_BASE_URL=https://annasetu-api.onrender.com`, `FRONTEND_URL=https://annasetu.vercel.app`, `CORS_ORIGINS=https://annasetu.vercel.app` (update if Render/Vercel assign slightly different subdomains).
4. Deploy and confirm `https://<your-render-service>.onrender.com/health` returns `"status": "ok"` and `"connected": true`.

## Step 5 — Deploy Frontend on Vercel
1. Go to **Vercel Dashboard -> Add New... -> Project** -> import `suryavardhansinghsolanki/annasetu`.
2. Set **Root Directory** to `frontend` and **Framework Preset** to `Vite`.
3. Add **Environment Variables**:
   - `VITE_APP_ENV` = `production`
   - `VITE_SHOW_DEMO_BANNER` = `false`
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com` (exact Render URL from Step 4)
   - `VITE_SITE_URL` = `https://<your-vercel-project>.vercel.app`
4. Deploy, then update `FRONTEND_URL` and `CORS_ORIGINS` on Render if your `.vercel.app` URL changed, and redeploy Render if edited.
5. Share both live URLs (`Vercel` + `Render`) and reply **`next phase`** to verify everything live in Phase 7!
