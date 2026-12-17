"""Phase 3 Role Portals & Server Access Matrix tests (try to break role/org isolation)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient


def _iso(delta_minutes: int) -> str:
    return (datetime.now(UTC) + timedelta(minutes=delta_minutes)).isoformat()


def _create_approved_and_planned(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> tuple[str, list[dict[str, object]], list[dict[str, object]]]:
    create_resp = client.post(
        "/api/v1/donations",
        headers=auth_headers["donor"],
        json={
            "food_name": "Phase3 Portal Thali",
            "category": "COOKED_STAPLES",
            "dietary": "VEG",
            "total_portions": 100,
            "prep_at": _iso(-15),
            "declared_use_by": _iso(220),
            "pickup_window_end": _iso(60),
            "storage_class": "HOT_HELD",
            "handling_history": "Clean stainless vessels",
            "already_served": False,
            "allergens_declared": True,
            "photo_hash": "phase3-portal-photo-hash",
            "donor_declaration": True,
        },
    )
    assert create_resp.status_code == 201
    batch_id = str(create_resp.json()["id"])

    review_resp = client.post(
        f"/api/v1/donations/{batch_id}/review",
        headers=auth_headers["safety"],
        json={"decision": "APPROVE", "note": "Verified under pilot checklist"},
    )
    assert review_resp.status_code == 200

    plan_resp = client.post(
        f"/api/v1/donations/{batch_id}/plan",
        headers={**auth_headers["admin"], "Idempotency-Key": "phase3-portal-plan-1"},
    )
    assert plan_resp.status_code == 200
    pdata = plan_resp.json()
    return batch_id, pdata["allocations"], pdata["jobs"]


def test_donor_portal_scoped_and_cross_org_denied(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    batch_id, _, _ = _create_approved_and_planned(client, auth_headers)

    own_donations = client.get("/api/v1/donations", headers=auth_headers["donor"])
    assert own_donations.status_code == 200
    assert any(d["id"] == batch_id for d in own_donations.json())

    other_donations = client.get("/api/v1/donations", headers=auth_headers["unrelated_donor"])
    assert other_donations.status_code == 200
    assert all(d["id"] != batch_id for d in other_donations.json())

    # Unrelated donor cannot read passport or donor portal impact of donor.demo
    assert client.get(f"/api/v1/passport/{batch_id}", headers=auth_headers["unrelated_donor"]).status_code == 403
    impact = client.get("/api/v1/donor/impact", headers=auth_headers["donor"])
    assert impact.status_code == 200
    assert "Not an 80G" in str(impact.json()["statement_notice"])

    # Donor blocked from non-donor endpoints
    for forbidden in ("/api/v1/demands", "/api/v1/jobs", "/api/v1/funds", "/api/v1/admin/users", "/api/v1/dashboard"):
        assert client.get(forbidden, headers=auth_headers["donor"]).status_code == 403


def test_receiver_portal_accept_decline_and_idor_blocked(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    _batch_id, allocs, _ = _create_approved_and_planned(client, auth_headers)
    assert len(allocs) >= 1
    alloc_id = str(allocs[0]["id"])

    # Determine which seeded receiver owns alloc_id via server scoping
    owner_key = "receiver_a"
    other_key = "receiver_b"
    for candidate in ("receiver_a", "receiver_b", "receiver_c"):
        resp = client.get("/api/v1/allocations", headers=auth_headers[candidate])
        assert resp.status_code == 200
        if any(a["id"] == alloc_id for a in resp.json()):
            owner_key = candidate
            other_key = "receiver_b" if candidate != "receiver_b" else "receiver_a"
            break

    owner_allocs = client.get("/api/v1/allocations", headers=auth_headers[owner_key])
    assert any(a["id"] == alloc_id for a in owner_allocs.json())

    # Other receiver cannot view, accept, or decline owner's allocation (IDOR blocked)
    other_allocs = client.get("/api/v1/allocations", headers=auth_headers[other_key])
    assert other_allocs.status_code == 200
    assert all(a["id"] != alloc_id for a in other_allocs.json())
    assert client.post(f"/api/v1/allocations/{alloc_id}/accept", headers=auth_headers[other_key]).status_code == 403
    assert client.post(f"/api/v1/allocations/{alloc_id}/decline", headers=auth_headers[other_key]).status_code == 403

    # Owner accepts then declines -> portions released cleanly back to ELIGIBLE batch
    acc = client.post(f"/api/v1/allocations/{alloc_id}/accept", headers=auth_headers[owner_key])
    assert acc.status_code == 200 and acc.json()["status"] == "ACCEPTED"

    dec = client.post(f"/api/v1/allocations/{alloc_id}/decline", headers=auth_headers[owner_key])
    assert dec.status_code == 200 and dec.json()["status"] == "DECLINED"

    # Receiver blocked from donations, jobs, funds, dashboard
    for forbidden in ("/api/v1/donations", "/api/v1/jobs", "/api/v1/funds", "/api/v1/dashboard"):
        assert client.get(forbidden, headers=auth_headers[owner_key]).status_code == 403


def test_volunteer_portal_own_jobs_shift_and_hours(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    _, _, jobs = _create_approved_and_planned(client, auth_headers)
    job_id = str(jobs[0]["id"])

    vol_jobs = client.get("/api/v1/jobs", headers=auth_headers["volunteer"])
    assert vol_jobs.status_code == 200
    assert any(j["id"] == job_id for j in vol_jobs.json())

    # Unassigned paid_driver does NOT see volunteer's assigned job
    other_jobs = client.get("/api/v1/jobs", headers=auth_headers["paid_driver"])
    assert other_jobs.status_code == 200
    assert all(j["id"] != job_id for j in other_jobs.json())

    profile = client.get("/api/v1/volunteer/profile", headers=auth_headers["volunteer"])
    assert profile.status_code == 200
    before_shift = profile.json()["shift_active"]

    toggled = client.patch("/api/v1/volunteer/shift", headers=auth_headers["volunteer"])
    assert toggled.status_code == 200
    assert toggled.json()["shift_active"] is (not before_shift)

    # Toggle back for clean seed state
    client.patch("/api/v1/volunteer/shift", headers=auth_headers["volunteer"])

    for forbidden in ("/api/v1/donations", "/api/v1/demands", "/api/v1/funds", "/api/v1/admin/users"):
        assert client.get(forbidden, headers=auth_headers["volunteer"]).status_code == 403


def test_safety_reviewer_strict_matrix_no_funds_or_user_management(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    # Safety Reviewer CAN inspect donations and read-only rules
    assert client.get("/api/v1/donations", headers=auth_headers["safety"]).status_code == 200
    assert client.get("/api/v1/admin/rules", headers=auth_headers["safety"]).status_code == 200

    # Safety Reviewer is DENIED funds, user management, org management, rule mutation, dashboard, demands, jobs
    forbidden_gets = (
        "/api/v1/funds",
        "/api/v1/admin/users",
        "/api/v1/admin/audit",
        "/api/v1/organisations",
        "/api/v1/dashboard",
        "/api/v1/demands",
        "/api/v1/jobs",
    )
    for path in forbidden_gets:
        assert client.get(path, headers=auth_headers["safety"]).status_code == 403

    rule_put = client.put(
        "/api/v1/admin/rules",
        headers=auth_headers["safety"],
        json={"version": "hacked", "rules_json": {}, "weights_json": {}},
    )
    assert rule_put.status_code == 403

    # Admin accesses everything cleanly
    for admin_path in forbidden_gets:
        assert client.get(admin_path, headers=auth_headers["admin"]).status_code == 200
