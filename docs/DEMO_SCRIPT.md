# AnnaSetu Reproducible Judge & QA Demo Script

> **Notice:** All pre-seeded entities in this script are clearly marked `[SYNTHETIC DEMO]`. Simulation balances move zero real money, and software screening never certifies food safety.

## 1. Safety Gate & 60-Second Donor Post (`/donor` & `/safety`)
1. Open **Donor (`/donor`)** -> click `"Banquet 500-Portion Test"` or submit a served-food test batch with `"already served"` checked.
2. Observe that served or expired food is immediately **`REJECTED`** (`ALREADY_SERVED_OR_PLATED` / `SAFE_WINDOW_EXPIRED`), and missing photo/allergens routes to **`REVIEW_REQUIRED`**.
3. Open **Safety (`/safety`)** -> verify hard-rejected batches cannot be overridden, and approve valid `SUBMITTED` batches (`ELIGIBLE`).

## 2. Smart Matching & 500-Portion Split (`/matching`)
1. Select **`AS-1500`** (500 VEG HOT_HELD portions) and click **Run Smart Match & Reserve**.
2. Verify Stage 1 excludes **Shelter D (Unsuitable Ambient Storage)** with `0` portions (`UNSUITABLE_STORAGE`), and splits exact quantities: **Community Kitchen A (220)** + **Shelter B (150)** + **NGO C (130)** = **500** (`0` unallocated).
3. Click **Simulate Zero Funds (409 Test)** on a paid-only scenario -> observe safe refusal `HTTP 409 NO_FEASIBLE_FUNDED_ROUTE` and zero negative balances.

## 3. Transport Cancellation, Replan & Multi-Pickup Map (`/volunteer` & `/routes`)
1. Open **Transport (`/volunteer`)** -> cancel the first volunteer's job offer -> observe reserved funds released and automatic reassignment to the paid fallback van.
2. Open **Routes (`/routes`)** -> inspect the 3-donor → 2-shelter Jaipur Leaflet map (toggle **Low Data** in the header to verify mobile data-saving behaviour).

## 4. Single-Use OTP/QR Handover & Recall (`/passport`, `/receiver`, `/sponsor`, `/impact`)
1. Open **Passport (`/passport`)** -> verify Pickup OTP once -> attempt to reuse the same OTP and verify `409 REPLAY DENIED`.
2. Confirm Delivery QR with **partial quantity** (e.g., 85 of 100) + residual reason -> attempt QR reuse (`409 REPLAY DENIED`).
3. Open **Impact (`/impact`)** -> confirm **Meals Saved** counts strictly the confirmed delivered portions (`85`), never offered/unconfirmed totals.
4. Open **Sponsor (`/sponsor`)** -> attempt payout approval as **Volunteer** (`403 FORBIDDEN`), switch role to **Admin** and settle once, then attempt a second settlement (`409 DUPLICATE SETTLEMENT BLOCKED`).
5. Trigger **Recall** from **Safety (`/safety`)** -> check **Receiver (`/receiver`)** to see uncollected allocations held and click **Acknowledge Recall**.

## 5. Wedding Event Mode & WhatsApp Hinglish Assistant (`/events` & `/whatsapp`)
1. On **Events (`/events`)**, click **Tap "Food Ready" Now** to convert a pre-committed wedding event into a live batch.
2. On **WhatsApp (`/whatsapp`)**, send `"We have 80 vegetarian meals available. Pickup within 45 minutes."` -> verify the assistant flags missing cooked time, location, and storage, then reply `"Cooked at 7:30 PM, packed in boxes. Location sent."` to confirm and create the listing.
