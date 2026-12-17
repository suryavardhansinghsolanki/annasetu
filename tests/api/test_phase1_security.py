"""Phase 1 baseline security & IDOR regression tests."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db.models import AuditEvent, Donation, FundPool, TransportJob


def _iso(delta_minutes: int) -> str:
    return (datetime.now(UTC) + timedelta(minutes=delta_minutes)).isoformat()


def _create_approved_batch(client: TestClient, auth_headers: dict[str, dict[str, str]]) -> str:
    create_resp = client.post(
        "/api/v1/donations",
        headers=auth_headers["donor"],
        json={
            "food_name": "Phase1 Veg Dal & Rice",
            "category": "COOKED_STAPLES",
            "dietary": "VEG",
            "total_portions": 60,
            "prep_at": _iso(-15),
            "declared_use_by": _iso(210),
            "pickup_window_end": _iso(60),
            "storage_class": "HOT_HELD",
            "handling_history": "Sealed steel vessels",
            "already_served": False,
            "allergens_declared": True,
            "photo_hash": "phase1-sec-photo-hash",
            "donor_declaration": True,
        },
    )
    assert create_resp.status_code == 201
    batch_id = str(create_resp.json()["id"])

    review_resp = client.post(
        f"/api/v1/donations/{batch_id}/review",
        headers=auth_headers["safety"],
        json={"decision": "APPROVE", "note": "Screening verified"},
    )
    assert review_resp.status_code == 200
    return batch_id


def test_checkpoint_idor_and_role_escalation_blocked(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    batch_id = _create_approved_batch(client, auth_headers)

    # Unrelated donor org denied
    other_donor = client.post(
        f"/api/v1/donations/{batch_id}/checkpoints",
        headers=auth_headers["unrelated_donor"],
        json={"stage": "PICKUP", "measured_celsius": 65.0, "note": "IDOR probe"},
    )
    assert other_donor.status_code == 403

    # Receiver org denied
    receiver_resp = client.post(
        f"/api/v1/donations/{batch_id}/checkpoints",
        headers=auth_headers["receiver_a"],
        json={"stage": "PICKUP", "measured_celsius": 65.0, "note": "Role probe"},
    )
    assert receiver_resp.status_code == 403

    # Unassigned volunteer denied
    vol_resp = client.post(
        f"/api/v1/donations/{batch_id}/checkpoints",
        headers=auth_headers["volunteer"],
        json={"stage": "PICKUP", "measured_celsius": 65.0, "note": "Unassigned vol"},
    )
    assert vol_resp.status_code == 403

    # Owning donor allowed
    owner_resp = client.post(
        f"/api/v1/donations/{batch_id}/checkpoints",
        headers=auth_headers["donor"],
        json={"stage": "PICKUP", "measured_celsius": 64.5, "note": "Hot hold OK"},
    )
    assert owner_resp.status_code == 200


def test_route_optimise_and_pickup_idor_blocked(
    app, client: TestClient, auth_headers: dict[str, dict[str, str]]  # type: ignore[no-untyped-def]
) -> None:
    # Non-volunteer/admin denied route optimisation
    donor_route = client.post(
        "/api/v1/routes/optimise",
        headers=auth_headers["donor"],
        json={"tasks": []},
    )
    assert donor_route.status_code == 403

    batch_id = _create_approved_batch(client, auth_headers)
    plan_resp = client.post(
        f"/api/v1/donations/{batch_id}/plan",
        headers={**auth_headers["admin"], "Idempotency-Key": "phase1-plan-1"},
    )
    assert plan_resp.status_code == 200
    job_id = plan_resp.json()["jobs"][0]["id"]
    pickup_otp = plan_resp.json()["issued_tokens_dev"][0]["pickup_otp"]

    with app.state.session_factory() as session:
        job = session.execute(select(TransportJob).where(TransportJob.id == uuid.UUID(job_id))).scalar_one()
        donation = session.execute(select(Donation).where(Donation.id == uuid.UUID(batch_id))).scalar_one()
        assert str(job.donation_id) == str(donation.id)

    # Unrelated donor cannot trigger pickup even with OTP
    bad_donor_pickup = client.post(
        f"/api/v1/jobs/{job_id}/pickup",
        headers=auth_headers["unrelated_donor"],
        json={"otp_code": pickup_otp, "actual_qty": 60},
    )
    assert bad_donor_pickup.status_code == 403

    # Unassigned driver cannot trigger pickup even with OTP
    bad_driver_pickup = client.post(
        f"/api/v1/jobs/{job_id}/pickup",
        headers=auth_headers["paid_driver"],
        json={"otp_code": pickup_otp, "actual_qty": 60},
    )
    assert bad_driver_pickup.status_code == 403

    # Receiver cannot trigger pickup
    receiver_pickup = client.post(
        f"/api/v1/jobs/{job_id}/pickup",
        headers=auth_headers["receiver_a"],
        json={"otp_code": pickup_otp, "actual_qty": 60},
    )
    assert receiver_pickup.status_code == 403


def test_otp_five_minute_ttl_and_login_audit_event(app, client: TestClient) -> None:  # type: ignore[no-untyped-def]
    req = client.post(
        "/api/v1/auth/otp/request",
        json={"identifier": "phase1.audit@annasetu.invalid", "full_name": "Audit Tester"},
    )
    assert req.status_code == 200
    body = req.json()
    assert body["expires_in_seconds"] == 300
    code = body["mock_otp_preview"]

    verify = client.post(
        "/api/v1/auth/otp/verify",
        json={"identifier": "phase1.audit@annasetu.invalid", "otp_code": code},
    )
    assert verify.status_code == 200

    with app.state.session_factory() as session:
        evt = session.execute(
            select(AuditEvent).where(AuditEvent.action == "OTP_LOGIN_VERIFIED")
        ).scalar_one_or_none()
        assert evt is not None


def test_enforce_org_ownership_denies_safety_reviewer() -> None:
    import pytest

    from app.core.auth import ActorContext, enforce_org_ownership
    from app.core.errors import AppError

    org_a = uuid.uuid4()
    org_b = uuid.uuid4()
    safety_actor = ActorContext(
        user_id=uuid.uuid4(),
        email="safety@annasetu.invalid",
        role="safety_reviewer",
        organisation_id=org_a,
    )
    with pytest.raises(AppError) as exc:
        enforce_org_ownership(safety_actor, org_b)
    assert exc.value.status_code == 403


def test_pledge_idempotency_prevents_double_credit(
    app, client: TestClient, auth_headers: dict[str, dict[str, str]]  # type: ignore[no-untyped-def]
) -> None:
    with app.state.session_factory() as session:
        pool = session.execute(select(FundPool)).scalars().first()
        assert pool is not None
        pool_id = str(pool.id)
        initial_paise = pool.available_paise

    headers = {**auth_headers["sponsor"], "Idempotency-Key": "phase1-pledge-once"}
    first = client.post("/api/v1/funds/pledge", headers=headers, json={"fund_id": pool_id, "amount_paise": 5000})
    second = client.post("/api/v1/funds/pledge", headers=headers, json={"fund_id": pool_id, "amount_paise": 5000})
    assert first.status_code == 200
    assert second.status_code == 200
    assert second.json()["available_paise"] == initial_paise + 5000
