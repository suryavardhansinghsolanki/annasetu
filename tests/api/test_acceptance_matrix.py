"""Comprehensive acceptance criteria test matrix (T01-T12 + WhatsApp + Routing + Screening)."""

from __future__ import annotations

import hashlib
import hmac
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db.models import Donation, FundPool, TransportCapacity
from app.services.routing import GeoCoord, PickupDropTask, solve_multi_pickup_route
from app.services.screening import compute_spoilage_snapshot
from app.services.whatsapp import parse_whatsapp_message_rules


def _iso(delta_minutes: int) -> str:
    return (datetime.now(UTC) + timedelta(minutes=delta_minutes)).isoformat()


def test_t01_valid_donation_blocked_until_reviewer_approves(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    resp = client.post(
        "/api/v1/donations",
        headers=auth_headers["donor"],
        json={
            "food_name": "Dal & Jeera Rice",
            "category": "COOKED_STAPLES",
            "dietary": "VEG",
            "total_portions": 80,
            "prep_at": _iso(-20),
            "declared_use_by": _iso(200),
            "pickup_window_end": _iso(60),
            "storage_class": "HOT_HELD",
            "handling_history": "Covered steel cambros",
            "already_served": False,
            "allergens_declared": True,
            "photo_hash": "unique-t01-hash",
            "donor_declaration": True,
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["status"] == "SUBMITTED"
    assert data["screening"]["decision"] == "ELIGIBLE_FOR_FURTHER_CHECKS"

    # Fail closed: planning before safety reviewer approval must be denied (422)
    plan_early = client.post(
        f"/api/v1/donations/{data['id']}/plan",
        headers={**auth_headers["admin"], "Idempotency-Key": "t01-early"},
    )
    assert plan_early.status_code == 422


def test_t02_served_expired_and_incomplete_donations_blocked(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    # Already served -> REJECTED & cannot be overridden by reviewer
    served = client.post(
        "/api/v1/donations",
        headers=auth_headers["donor"],
        json={
            "food_name": "Buffet Leftover",
            "category": "COOKED_STAPLES",
            "dietary": "VEG",
            "total_portions": 50,
            "prep_at": _iso(-20),
            "declared_use_by": _iso(180),
            "pickup_window_end": _iso(60),
            "storage_class": "HOT_HELD",
            "handling_history": "Was on buffet",
            "already_served": True,
            "allergens_declared": True,
            "photo_hash": "t02-served",
            "donor_declaration": True,
        },
    )
    assert served.status_code == 201
    assert served.json()["status"] == "REJECTED"
    assert "ALREADY_SERVED_OR_PLATED" in served.json()["screening"]["reason_codes"]

    override = client.post(
        f"/api/v1/donations/{served.json()['id']}/review",
        headers=auth_headers["safety"],
        json={"decision": "APPROVE", "note": "Attempt override"},
    )
    assert override.status_code == 422

    # Missing photo -> REVIEW_REQUIRED
    no_photo = client.post(
        "/api/v1/donations",
        headers=auth_headers["donor"],
        json={
            "food_name": "Roti & Sabzi",
            "category": "COOKED_STAPLES",
            "dietary": "VEG",
            "total_portions": 40,
            "prep_at": _iso(-15),
            "declared_use_by": _iso(180),
            "pickup_window_end": _iso(60),
            "storage_class": "HOT_HELD",
            "handling_history": "Covered",
            "already_served": False,
            "allergens_declared": True,
            "photo_hash": None,
            "donor_declaration": True,
        },
    )
    assert no_photo.status_code == 201
    assert no_photo.json()["status"] == "REVIEW_REQUIRED"
    assert "PHOTO_EVIDENCE_MISSING" in no_photo.json()["screening"]["reason_codes"]

    # Expired window -> REJECTED
    expired = client.post(
        "/api/v1/donations",
        headers=auth_headers["donor"],
        json={
            "food_name": "Old Rice",
            "category": "COOKED_STAPLES",
            "dietary": "VEG",
            "total_portions": 40,
            "prep_at": _iso(-300),
            "declared_use_by": _iso(-10),
            "pickup_window_end": _iso(30),
            "storage_class": "HOT_HELD",
            "handling_history": "Covered",
            "already_served": False,
            "allergens_declared": True,
            "photo_hash": "t02-exp",
            "donor_declaration": True,
        },
    )
    assert expired.status_code == 201
    assert expired.json()["status"] == "REJECTED"


def test_t03_t04_t06_500_portion_split_excludes_unsuitable_and_idempotent(
    app, client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    with app.state.session_factory() as session:
        batch_500 = session.execute(select(Donation).where(Donation.code == "AS-1500")).scalar_one()
        batch_id = str(batch_500.id)

    # First plan call
    res1 = client.post(
        f"/api/v1/donations/{batch_id}/plan",
        headers={**auth_headers["admin"], "Idempotency-Key": "split-500-key"},
    )
    assert res1.status_code == 200
    body1 = res1.json()
    assert body1["total_allocated"] == 500
    assert body1["remaining_portions"] == 0
    allocated_qtys = sorted(a["allocated_portions"] for a in body1["allocations"])
    assert allocated_qtys == [130, 150, 220]

    # Duplicate retry with same Idempotency-Key returns exact same plan, zero duplicate reservations
    res2 = client.post(
        f"/api/v1/donations/{batch_id}/plan",
        headers={**auth_headers["admin"], "Idempotency-Key": "split-500-key"},
    )
    assert res2.status_code == 200
    assert res2.json() == body1


def test_t05_no_funds_returns_409_no_negative_balance(
    app, client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    with app.state.session_factory() as session:
        # Disable zero-cost volunteer so paid fallback is required, and set funds to 0
        for t in session.execute(
            select(TransportCapacity).where(TransportCapacity.estimated_rate_paise == 0)
        ).scalars():
            t.available = False
        for f in session.execute(select(FundPool)).scalars():
            f.available_paise = 0
        batch = session.execute(select(Donation).where(Donation.code == "AS-1500")).scalar_one()
        batch_id = str(batch.id)
        session.commit()

    resp = client.post(
        f"/api/v1/donations/{batch_id}/plan",
        headers={**auth_headers["admin"], "Idempotency-Key": "no-funds-key"},
    )
    assert resp.status_code == 409
    assert resp.json()["code"] == "NO_FEASIBLE_FUNDED_ROUTE"

    with app.state.session_factory() as session:
        for f in session.execute(select(FundPool)).scalars():
            assert f.available_paise >= 0


def test_t07_t08_t09_t10_t11_t12_full_lifecycle_handover_recall_rbac_and_settlement(
    app, client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    # Create fresh 100-portion batch and approve
    create = client.post(
        "/api/v1/donations",
        headers=auth_headers["donor"],
        json={
            "food_name": "Pulao & Dal",
            "category": "COOKED_STAPLES",
            "dietary": "VEG",
            "total_portions": 100,
            "prep_at": _iso(-20),
            "declared_use_by": _iso(220),
            "pickup_window_end": _iso(60),
            "storage_class": "HOT_HELD",
            "handling_history": "Sealed steel boxes",
            "already_served": False,
            "allergens_declared": True,
            "photo_hash": "t07-hash-100",
            "donor_declaration": True,
        },
    )
    assert create.status_code == 201
    batch_id = create.json()["id"]

    rev = client.post(
        f"/api/v1/donations/{batch_id}/review",
        headers=auth_headers["safety"],
        json={"decision": "APPROVE", "note": "Verified clean"},
    )
    assert rev.status_code == 200

    # Plan (assigns 0-cost volunteer first for 100 portions)
    plan = client.post(
        f"/api/v1/donations/{batch_id}/plan",
        headers={**auth_headers["admin"], "Idempotency-Key": "lifecycle-plan-1"},
    )
    assert plan.status_code == 200
    job1_id = plan.json()["jobs"][0]["id"]

    # T07: First volunteer cancels -> auto-replans to paid fallback van!
    cancel = client.post(
        f"/api/v1/jobs/{job1_id}/cancel",
        headers=auth_headers["volunteer"],
        json={"reason": "Scooter flat tyre"},
    )
    assert cancel.status_code == 200
    assert cancel.json()["replanned"] is True
    job2_id = cancel.json()["new_jobs"][0]
    tok2 = cancel.json()["issued_tokens_dev"][0]

    # Accept & verify Pickup OTP (T08)
    assert (
        client.post(f"/api/v1/jobs/{job2_id}/accept", headers=auth_headers["paid_driver"]).status_code == 200
    )
    pickup_ok = client.post(
        f"/api/v1/jobs/{job2_id}/pickup",
        headers=auth_headers["paid_driver"],
        json={"otp_code": tok2["pickup_otp"], "actual_qty": 100},
    )
    assert pickup_ok.status_code == 200

    # OTP reuse denied (409)
    pickup_reuse = client.post(
        f"/api/v1/jobs/{job2_id}/pickup",
        headers=auth_headers["paid_driver"],
        json={"otp_code": tok2["pickup_otp"], "actual_qty": 100},
    )
    assert pickup_reuse.status_code == 409

    # T09: Partial delivery (85 of 100) via single-use QR (wrong QR rejected first)
    bad_qr = client.post(
        f"/api/v1/jobs/{job2_id}/deliver",
        headers=auth_headers["admin"],
        json={"qr_token": "WRONG-QR", "received_qty": 85},
    )
    assert bad_qr.status_code == 409

    deliv_ok = client.post(
        f"/api/v1/jobs/{job2_id}/deliver",
        headers=auth_headers["admin"],
        json={"qr_token": tok2["delivery_qr"], "received_qty": 85, "residual_reason": "15 portions spilled"},
    )
    assert deliv_ok.status_code == 200
    assert deliv_ok.json()["delivered_portions"] == 85
    assert deliv_ok.json()["residual_portions"] == 15

    # QR reuse denied
    deliv_reuse = client.post(
        f"/api/v1/jobs/{job2_id}/deliver",
        headers=auth_headers["admin"],
        json={"qr_token": tok2["delivery_qr"], "received_qty": 85},
    )
    assert deliv_reuse.status_code == 409

    # Impact count reflects ONLY confirmed 85 meals, never 100!
    impact = client.get("/api/v1/impact/public")
    assert impact.status_code == 200
    assert impact.json()["confirmed_meals_saved"] == 85

    # T11: Wrong-org passport access denied (403)
    bad_passport = client.get(f"/api/v1/passport/{batch_id}", headers=auth_headers["unrelated_donor"])
    assert bad_passport.status_code == 403

    # T11 & T12: Driver cannot approve own payout (403); admin approves once, duplicate blocked (409)
    driver_payout = client.post(
        f"/api/v1/jobs/{job2_id}/payout/approve",
        headers=auth_headers["paid_driver"],
        json={"payment_ref": "PAY-SELF-1"},
    )
    assert driver_payout.status_code == 403

    admin_payout = client.post(
        f"/api/v1/jobs/{job2_id}/payout/approve",
        headers=auth_headers["admin"],
        json={"payment_ref": "SIM-PAY-001"},
    )
    assert admin_payout.status_code == 200
    assert admin_payout.json()["amount_paise"] == 15000

    dup_payout = client.post(
        f"/api/v1/jobs/{job2_id}/payout/approve",
        headers=auth_headers["admin"],
        json={"payment_ref": "SIM-PAY-002"},
    )
    assert dup_payout.status_code == 409

    # T10: Recall marks batch RECALLED and records trace
    recall = client.post(
        f"/api/v1/donations/{batch_id}/recall",
        headers=auth_headers["safety"],
        json={"reason": "Late allergen check concern"},
    )
    assert recall.status_code == 200
    assert recall.json()["status"] == "RECALLED"


def test_whatsapp_30_utterances_and_webhook_signature(client: TestClient) -> None:
    ref = datetime(2026, 12, 18, 12, 0, tzinfo=UTC)
    samples = [
        ("We have 80 vegetarian meals available. Pickup within 45 minutes.", True),
        ("Cooked at 7:30 PM, packed in boxes. Location sent.", False),
        ("120 veg thali ready hai, 30 min me pickup, cooked at 8:00 PM packed at MI Road", False),
        ("50 paneer gravy plates hot-held, abhi ready hua at Vaishali Nagar", False),
        ("200 chicken biryani meals available within 1 hour", True),
        ("40 bread packets sealed, cooked at 9 AM, location Malviya Nagar", False),
        ("300 veg meals wedding surplus, 45 min mein pickup chahiye", True),
        ("75 dal chawal plates cooked 1 hour ago in steel containers at Raja Park", False),
        ("60 non veg meals ready, pickup in 30 mins", True),
        ("90 roti sabzi boxes packed, bana tha 7:15 PM at C-Scheme", False),
        ("150 vegetarian thali available, cooked 30 mins ago, hot-held at Tonk Road", False),
        ("25 kheer cups chilled in fridge, pickup in 20 min", True),
        ("110 samosa packets dry snacks, made at 5:00 PM packed at Johari Bazar", False),
        ("180 veg pulao portions, pickup within 40 mins, freshly cooked at Mansarovar", False),
        ("95 egg curry meals, cooked at 8:30 PM hot containers at Bapu Nagar", False),
        ("45 khichdi bowls available right now", True),
        ("250 veg wedding meals, pickup within 60 minutes, location Bani Park", True),
        ("65 packed sealed meal boxes, made at 6:00 PM at Sitapura", False),
        ("35 mutton curry plates, cooked 20 mins ago, hot-held at Gopalpura", False),
        ("55 veg sandwiches packed chilled, ready at 4:30 PM near Hawa Mahal", False),
        ("140 dal makhani & rice portions, pickup in 35 mins", True),
        ("85 namkeen packets sealed dry, packed at 2 PM near Sindhi Camp", False),
        ("130 veg meals cafeteria surplus, abhi bana packed boxes at JLN Marg", False),
        ("70 dahi vada plates chilled, 25 min me pickup", True),
        ("160 puri sabzi portions, cooked 45 mins ago packed at Sodala", False),
        ("50 fish fry meals, made at 9:00 PM hot-held at Vidyadhar Nagar", False),
        ("220 vegetarian thaliyan bachi hain, 50 min mein pickup", True),
        ("100 pastry boxes bakery, packed at 11 AM near Pratap Nagar", False),
        ("48 veg biryani plates, cooked at 8:15 PM packed at Shyam Nagar", False),
        ("320 wedding veg meals ready, pickup within 45 minutes", True),
    ]
    for text, expect_missing_cooked in samples:
        parsed = parse_whatsapp_message_rules(text, reference_now=ref)
        assert parsed.missing_fields is not None
        if expect_missing_cooked:
            assert "cooked_time" in parsed.missing_fields
            assert parsed.follow_up_question is not None
        else:
            assert parsed.prep_time_iso is not None

    # Webhook signature check
    app_secret = "test_secret_123"
    client.app.state.settings.META_APP_SECRET = app_secret  # type: ignore[union-attr]
    payload = b'{"sender_phone":"+919999999999","text":"We have 80 vegetarian meals available. Pickup within 45 minutes."}'
    sig = "sha256=" + hmac.new(app_secret.encode(), payload, hashlib.sha256).hexdigest()

    bad = client.post(
        "/api/v1/whatsapp/webhook", content=payload, headers={"X-Hub-Signature-256": "sha256=bad"}
    )
    assert bad.status_code == 403

    good = client.post("/api/v1/whatsapp/webhook", content=payload, headers={"X-Hub-Signature-256": sig})
    assert good.status_code == 200
    assert "cooked_time" in good.json()["extracted"]["missing_fields"]
    client.app.state.settings.META_APP_SECRET = ""  # type: ignore[union-attr]


def test_multi_pickup_route_and_timer_transitions() -> None:
    now = datetime(2026, 12, 18, 12, 0, tzinfo=UTC)
    assert (
        compute_spoilage_snapshot(
            prep_at=now - timedelta(minutes=30),
            declared_use_by=now + timedelta(minutes=210),
            category="COOKED_STAPLES",
            now=now,
        ).state
        == "GREEN"
    )
    assert (
        compute_spoilage_snapshot(
            prep_at=now - timedelta(minutes=140),
            declared_use_by=now + timedelta(minutes=100),
            category="COOKED_STAPLES",
            now=now,
        ).state
        == "AMBER"
    )
    assert (
        compute_spoilage_snapshot(
            prep_at=now - timedelta(minutes=200),
            declared_use_by=now + timedelta(minutes=40),
            category="COOKED_STAPLES",
            now=now,
        ).state
        == "RED"
    )
    assert (
        compute_spoilage_snapshot(
            prep_at=now - timedelta(minutes=250),
            declared_use_by=now - timedelta(minutes=10),
            category="COOKED_STAPLES",
            now=now,
        ).state
        == "EXPIRED"
    )

    tasks = [
        PickupDropTask(
            "t1",
            "VEG",
            80,
            GeoCoord(26.9154, 75.8065, "Hotel 1"),
            GeoCoord(26.8832, 75.8035, "Shelter A"),
            180,
        ),
        PickupDropTask(
            "t2",
            "VEG",
            35,
            GeoCoord(26.8691, 75.7963, "Cafeteria 2"),
            GeoCoord(26.8832, 75.8035, "Shelter A"),
            160,
        ),
        PickupDropTask(
            "t3",
            "VEG",
            60,
            GeoCoord(26.8549, 75.8141, "Wedding 3"),
            GeoCoord(26.9225, 75.7999, "Shelter B"),
            200,
        ),
    ]
    res = solve_multi_pickup_route(
        start=GeoCoord(26.9124, 75.7873, "Depot"),
        tasks=tasks,
        vehicle_capacity=200,
    )
    assert res.feasible is True
    assert len(res.stops) == 6
    assert res.total_eta_minutes <= 160
