# AnnaSetu Production Handoff: User Guides, UptimeRobot & Optional `.com` Domain

**Live Deployments:**
- **Frontend (Vercel):** https://annasetu-azure.vercel.app
- **Backend API (Render):** https://annasetu-api-zdby.onrender.com (`/health`)

---

## 1. Immediate Post-Deploy Checklist (Before Final User Onboarding)
1. **Fix Render CORS (CRITICAL):** In **Render Dashboard -> `annasetu-api` -> Environment**, set:
   - `CORS_ORIGINS` = `https://annasetu-azure.vercel.app` (exact origin, **no trailing slash**)
   - `FRONTEND_URL` = `https://annasetu-azure.vercel.app`
   - `API_BASE_URL` = `https://annasetu-api-zdby.onrender.com`
   - Save & trigger **Manual Deploy -> Deploy latest commit** if Render doesn't auto-restart.
2. **Verify Vercel Env Var:** In **Vercel -> Settings -> Environment Variables**, confirm `VITE_API_BASE_URL` = `https://annasetu-api-zdby.onrender.com`, `VITE_APP_ENV` = `production`, `VITE_SHOW_DEMO_BANNER` = `false`, and `VITE_SITE_URL` = `https://annasetu-azure.vercel.app` (redeploy Vercel once if you changed any variable).
3. **Important Resend Free-Tier Rule (`onboarding@resend.dev`):** Until you verify a custom domain in Resend, OTP verification/login emails deliver **only to your own Resend account email** (which works for your bootstrap Admin account). To onboard external Donor/Receiver/Volunteer Gmail/company addresses, verify your own domain in Resend (Section 3 below).

---

## 2. Short User Guides for Every Role (5 Roles)

### A. Admin (`/admin`)
- **Login:** Sign in on `/auth` with your `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_PASSWORD`. Admins cannot self-register on `/signup`.
- **Daily Flow:**
  1. Open **User Approval Queue** to `Approve`, `Reject`, or `Suspend` newly registered Receiver NGOs, Volunteers, and Safety Reviewers.
  2. Open **Organisations** to verify kitchens/shelters and view dietary/storage limits.
  3. Use **Admin Provisioning** to invite additional trusted Administrators, **Safety Rules** to tune pilot windows/scoring weights, and **Audit Trail** to review every mutation.

### B. Donor — Hotel / Caterer / Wedding Host (`/donor`, `/events`, `/passport`)
- **Signup:** On `/auth -> Sign up -> Donor`, submit organisation details and verify the 6-digit email OTP. Wait for Admin verification if required before posting.
- **Daily Flow (< 60 seconds):**
  1. Pick a quick meal template (or fill food category, dietary veg/non-veg, portions, prepared time, consume-by time, storage, allergens, unserved confirmation).
  2. Upload photo evidence (`JPEG`/`PNG`/`WEBP`, <= 5 MB) — duplicate image hashes trigger manual safety review automatically.
  3. Check your **Impact Statement** tab (handover history export; note: never a tax/80G receipt). Use **Wedding/Event Mode** (`/events`) to schedule large-event surplus pre-alerts.

### C. Safety Reviewer (`/safety`, `/passport`)
- **Signup & Access:** Register as **Safety Reviewer** and verify email; Admin must approve before `/safety` unlocks. Reviewers see NO sponsor ledger and NO user management.
- **Daily Flow:**
  1. Inspect batches in `ELIGIBLE_FOR_FURTHER_CHECKS` or `MANUAL_REVIEW` with plain-language reason codes and spoilage-window timers (`Green >50%`, `Amber 25-50%`, `Red <25%`).
  2. Click **Approve** (only after reviewing details — system never auto-dispatches before human review), **Hold**, or **Reject**.
  3. If an incident occurs after dispatch, click **Recall Batch** to hold uncollected allocations and alert receivers.

### D. Receiver — NGO / Shelter / Community Fridge (`/receiver`, `/passport`)
- **Signup & Access:** Register with NGO/shelter capacity & storage type (`HOT_HELD`, `REFRIGERATED`, `AMBIENT`), verify email, await Admin approval.
- **Daily Flow:**
  1. Post open meal demand with required portions and cutoff time.
  2. Accept or decline incoming allocations (declining automatically releases capacity and replans cleanly).
  3. Show/scan the single-use **Delivery QR**, enter actual portions distributed (beneficiaries never pay), and update Community Fridge stock counts.

### E. Volunteer / Transport Partner (`/volunteer`, `/routes`, `/passport`)
- **Signup & Access:** Register with vehicle/capacity details, verify email, await Admin approval.
- **Daily Flow:**
  1. Toggle **Shift Active** on `/volunteer` to receive job offers showing pickup, drop, load, distance, and window.
  2. Accept an offer (or cancel early to trigger automatic replanning); open `/routes` for turn-by-turn stops keeping Veg/Non-Veg isolated.
  3. Verify the 6-digit single-use **Pickup OTP** from the donor kitchen, deliver to shelter for QR scan, and track verified service hours.

---

## 3. Free Uptime Monitoring (UptimeRobot — Keeps Render & Supabase Warm)
> Why: Render Free sleeps after 15 minutes idle (~50s wake), and Supabase Free pauses after 7 days of zero traffic. A periodic ping to `/health` (which executes `SELECT 1` on Postgres) keeps **both** warm at $0 cost.

1. Sign in to [UptimeRobot](https://uptimerobot.com/) -> **+ Add New Monitor**.
2. **Monitor Type:** `HTTP(s)`
3. **Friendly Name:** `AnnaSetu API Health`
4. **URL (or IP):** `https://annasetu-api-zdby.onrender.com/health`
5. **Monitoring Interval:** `5 minutes` (minimum on free plan).
6. Expand **Keyword Monitoring** (optional): **Alert When** `Not Exists` -> **Keyword** `"connected":true`.
7. Add a second monitor (optional) for Frontend `https://annasetu-azure.vercel.app/` (`HTTP(s)`, 5 minutes).
8. Click **Create Monitor** -> select your email alert contact.

---

## 4. Optional Custom `.com` Domain + DNS + Resend Verification
1. **Buy domain (only paid step):** Cloudflare Registrar (`$0` markup wholesale, typically ~$10–$12/yr for `.com`), Namecheap, or Hostinger (check live price at checkout; keep `.vercel.app` cleanly if staying $0).
2. **Frontend Custom Domain (Vercel):**
   - **Vercel Project -> Settings -> Domains -> Add** `annasetu.com` and `www.annasetu.com` (redirect apex -> `www` or vice versa per Vercel's prompt).
   - Add the exact **A record (`76.76.21.21` or Vercel-shown IP)** / **CNAME (`cname.vercel-dns.com`)** in your domain DNS.
3. **Backend Custom Domain (Render):**
   - **Render Service -> Settings -> Custom Domains -> Add Custom Domain:** `api.annasetu.com`.
   - Create DNS **CNAME**: `api` -> `annasetu-api-zdby.onrender.com` (set Cloudflare proxy to **DNS Only / Grey Cloud** until TLS verifies).
4. **Verify Sending Domain in Resend (Unlocks OTPs to ALL User Emails):**
   - **Resend -> Domains -> Add Domain** (`annasetu.com` or `mail.annasetu.com`).
   - Add the **DKIM** and **SPF** TXT/MX records Resend shows into your DNS, click **Verify DNS Records**.
5. **Update Env Vars & Re-Verify:**
   - Render: `API_BASE_URL=https://api.annasetu.com`, `FRONTEND_URL=https://annasetu.com`, `CORS_ORIGINS=https://annasetu.com,https://www.annasetu.com`, `EMAIL_FROM=AnnaSetu <noreply@annasetu.com>`, `COOKIE_SAMESITE=lax` (or `none` if needed).
   - Vercel: `VITE_API_BASE_URL=https://api.annasetu.com`, `VITE_SITE_URL=https://annasetu.com` -> Redeploy Vercel.
   - Re-run smoke check: `python tests/e2e/verify_deployed_live.py --api-url https://api.annasetu.com --web-url https://annasetu.com`.
