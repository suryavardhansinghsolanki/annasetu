# Legal, Food Safety, Privacy & OWASP ASVS Checklist

> [!CAUTION]
> **Mandatory Pre-Pilot Gate:** Do NOT process live human food donations, personal beneficiary details, or real financial settlements until a qualified pilot partner and legal counsel review:
> 1. **FSSAI Recovery and Distribution of Surplus Food Regulations, 2019** (registration/licensing of Surplus Food Distribution Organisations, handling, container standards, temperature logs, labelling, and record retention).
> 2. **Digital Personal Data Protection (DPDP) obligations** in India (consent notices, data minimisation, retention/deletion, breach reporting).
> 3. **Payment & Tax obligations** (no 80G tax receipts for in-kind food; only eligible registered NGOs may issue qualifying monetary receipts; never hold third-party funds without regulatory compliance).

---

## Data Minimisation, Retention & Deletion Policy
1. **No Beneficiary PII in Public Views:** Public pages (`/`, `/impact`, `/api/v1/impact/public`) expose aggregate counts only. No shelter street addresses, individual beneficiary names, phone numbers, or beneficiary photos are ever stored or exposed publicly.
2. **Evidence Photos:** Stored in private object storage (`annasetu-evidence`), never public buckets, and served exclusively to authorised scoped roles via short-lived signed URLs (`300s` TTL).
3. **Audit & Passport Immutability:** `passport_events`, `audit_events`, and `ledger_entries` are append-only operational records; personal identifiers (such as contact phone/email) may be pseudonymised/scrubbed upon verified deletion request while preserving non-personal batch audit counts.
4. **Retention Windows (Pilot Defaults):**
   - Expired OTP & QR handoff tokens: auto-purged after 30 days.
   - WhatsApp raw session logs: retained 90 days, then scrubbed.
   - Donation evidence photos: retained 180 days (or longer if flagged under an open safety incident/recall).
   - Synthetic test data (`is_synthetic = true`): kept isolated and purgeable via seed reset.

---

## OWASP ASVS Security Baseline (Enforced Across All Phases)
- **V2 Authentication:** Time-limited single-use 6-digit OTPs (5-minute TTL, hashed with HMAC-SHA256 + server pepper, 5-attempt cap), scrypt (`N=16384, r=8, p=1`) + random salt password hashing, brute-force account lockout & rate limiting.
- **V3 Session Management:** Signed short-lived JWT access tokens + rotating refresh tokens with family reuse revocation; strict `HttpOnly`/`Secure`/`SameSite` cookies + `X-CSRF-Token` double-submit validation (including `/auth/refresh` and `/auth/logout`).
- **V4 Access Control:** Default-deny RBAC + mandatory server-side `organisation_id` scoping on every resource query and transition.
- **V5 Validation & Encoding:** Strict Pydantic v2 schemas, reject unexpected fields (`extra="forbid"` where appropriate), file magic-byte/MIME/size checks, no raw HTML interpolation.
- **V7 Logging & Auditing:** `X-Request-ID` propagation, structured JSON logs, zero secret/token logging, immutable `audit_events`.
- **V8 Data Protection:** TLS/HTTPS only, `HSTS`, `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Robots-Tag: noindex` on private/API routes.
- **V13 API & Webhooks:** Versioned `/api/v1`, explicit idempotency keys on financial/planning mutations, HMAC `X-Hub-Signature-256` verification on WhatsApp webhooks.
