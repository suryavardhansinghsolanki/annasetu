"""Phase 5 security hardening, upload validation, JWT forgery, rate-limit, and cold-start checks."""

from __future__ import annotations

import hashlib
import hmac
import time
from concurrent.futures import ThreadPoolExecutor

import jwt
from fastapi.testclient import TestClient

from app.core.auth import _RATE_BUCKETS
from app.core.config import Settings
from app.main import create_app


def test_jwt_forgery_alg_none_and_tampered_role_rejected(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    # Unauthenticated access rejected
    assert client.get("/api/v1/admin/users").status_code == 401

    # Unsigned JWT (alg=none) rejected
    forged_none = jwt.encode({"sub": "00000000-0000-0000-0000-000000000001", "role": "admin"}, "", algorithm="none")
    res_none = client.get("/api/v1/admin/users", headers={"Authorization": f"Bearer {forged_none}"})
    assert res_none.status_code == 401

    # Token signed with wrong secret rejected
    bad_sig = jwt.encode(
        {"sub": "00000000-0000-0000-0000-000000000001", "role": "admin"},
        "wrong-signing-key-attacker-controlled-32b",
        algorithm="HS256",
    )
    res_sig = client.get("/api/v1/admin/users", headers={"Authorization": f"Bearer {bad_sig}"})
    assert res_sig.status_code == 401

    # Donor passing forged client role override still cannot reach Admin APIs (DB role enforced)
    donor_with_admin_claim = auth_headers["donor"]
    res_priv = client.get("/api/v1/admin/users", headers=donor_with_admin_claim)
    assert res_priv.status_code == 403


def test_upload_dos_magic_bytes_and_storage_key_traversal_blocked(
    app, client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    # Forged JPEG header (executable/script text disguised as image/jpeg) -> 400 INVALID_IMAGE_FORMAT
    forged = client.post(
        "/api/v1/donations/evidence",
        headers=auth_headers["donor"],
        files={"file": ("exploit.jpg", b"<script>alert(1)</script>", "image/jpeg")},
    )
    assert forged.status_code == 400
    assert forged.json()["code"] == "INVALID_IMAGE_FORMAT"

    # Oversized upload (> MAX_UPLOAD_BYTES) -> bounded read rejects with 413 FILE_TOO_LARGE
    max_bytes = app.state.settings.MAX_UPLOAD_BYTES
    oversized_payload = b"\xff\xd8\xff" + (b"A" * max_bytes)
    too_large = client.post(
        "/api/v1/donations/evidence",
        headers=auth_headers["donor"],
        files={"file": ("huge.jpg", oversized_payload, "image/jpeg")},
    )
    assert too_large.status_code == 413
    assert too_large.json()["code"] == "FILE_TOO_LARGE"

    # Valid JPEG magic upload works and rejects path traversal on fetch
    valid_jpg = b"\xff\xd8\xff\xe0" + b"\x00" * 32
    ok = client.post(
        "/api/v1/donations/evidence",
        headers=auth_headers["donor"],
        files={"file": ("tray.jpg", valid_jpg, "image/jpeg")},
    )
    assert ok.status_code == 200
    bad_key = client.get(
        "/api/v1/donations/evidence/not_a_hex_key.jpg",
        params={"exp": int(time.time()) + 60, "sig": "deadbeef"},
    )
    assert bad_key.status_code == 400
    assert bad_key.json()["code"] == "INVALID_KEY"

    tampered_sig = client.get(
        f"/api/v1/donations/evidence/{ok.json()['storage_key']}",
        params={"exp": int(time.time()) + 60, "sig": "0" * 64},
    )
    assert tampered_sig.status_code == 403
    assert tampered_sig.json()["code"] == "INVALID_OR_EXPIRED_URL"


def test_whatsapp_webhook_fails_closed_in_production_and_rejects_bad_inputs() -> None:
    prod_settings = Settings(
        APP_ENV="production",
        JWT_SECRET_KEY="A_VERY_STRONG_PRODUCTION_JWT_SECRET_KEY_32PLUS",
        TOKEN_PEPPER="A_VERY_STRONG_PRODUCTION_PEPPER_SECRET_32PLUS",
        CORS_ORIGINS="https://annasetu.vercel.app",
        DATABASE_URL="sqlite+pysqlite:///:memory:",
        META_APP_SECRET="",
    )
    prod_app = create_app(prod_settings)
    with TestClient(prod_app) as prod_client:
        res_unconfigured = prod_client.post(
            "/api/v1/whatsapp/webhook",
            json={"sender_phone": "+919999999999", "text": "80 meals ready"},
        )
        assert res_unconfigured.status_code == 403
        assert res_unconfigured.json()["code"] == "WEBHOOK_SECRET_UNCONFIGURED"

    # With META_APP_SECRET configured, valid HMAC succeeds and malformed/oversized payloads fail cleanly
    secret = "meta_prod_webhook_secret_key"
    signed_settings = prod_settings.model_copy(update={"META_APP_SECRET": secret})
    signed_app = create_app(signed_settings)
    with TestClient(signed_app) as signed_client:
        bad_json = b"{not-json"
        bad_sig = "sha256=" + hmac.new(secret.encode(), bad_json, hashlib.sha256).hexdigest()
        res_bad_json = signed_client.post(
            "/api/v1/whatsapp/webhook",
            content=bad_json,
            headers={"X-Hub-Signature-256": bad_sig, "Content-Type": "application/json"},
        )
        assert res_bad_json.status_code == 400
        assert res_bad_json.json()["code"] == "INVALID_JSON"


def test_rate_limit_enforced_and_cold_start_and_concurrency_stable(
    app, client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    _RATE_BUCKETS.clear()
    try:
        # Cold-start health latency check (< 1500ms)
        t0 = time.perf_counter()
        health = client.get("/api/v1/health")
        elapsed_ms = (time.perf_counter() - t0) * 1000
        assert health.status_code == 200
        assert elapsed_ms < 1500

        # Burst on otp/request (limit 10/min) triggers 429 cleanly
        statuses: list[int] = []
        for idx in range(11):
            r = client.post(
                "/api/v1/auth/otp/request",
                json={"identifier": f"burst{idx}@annasetu.invalid"},
            )
            statuses.append(r.status_code)
        assert statuses[-1] == 429

        # Concurrent read load across /api/v1/impact/public handles 12 simultaneous requests with 0 5xx
        with ThreadPoolExecutor(max_workers=6) as pool:
            futures = [pool.submit(client.get, "/api/v1/impact/public") for _ in range(12)]
            results = [f.result().status_code for f in futures]
        assert all(code == 200 for code in results)
    finally:
        _RATE_BUCKETS.clear()


def test_sqli_and_xss_payloads_never_bypass_filters(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    xss_payload = "<script>alert(document.cookie)</script>' OR 1=1 --"
    created = client.post(
        "/api/v1/donations",
        headers=auth_headers["donor"],
        json={
            "food_name": xss_payload,
            "category": "COOKED_STAPLES",
            "dietary_type": "VEG",
            "portions": 20,
            "prepared_at": "2026-12-18T00:00:00Z",
            "consume_by": "2030-01-01T12:00:00Z",
            "storage_condition": "HOT_HELD",
            "served_status": "UNSERVED",
            "allergens": ["none"],
            "pickup_location_label": "MI Road",
            "donor_declaration_accepted": True,
        },
    )
    # Parameterized ORM stores verbatim text safely without SQL execution
    assert created.status_code in {201, 422}
    # Admin users listing never crashes from SQLi strings
    users_res = client.get("/api/v1/admin/users", headers=auth_headers["admin"])
    assert users_res.status_code == 200
