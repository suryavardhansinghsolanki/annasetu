"""Phase 2 Auth, RBAC, email verification, admin bootstrap, approval flow, CSRF, and refresh rotation tests."""

from __future__ import annotations

import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.config import Settings
from app.db.base import Base
from app.db.models import AuditEvent, Organisation, User
from app.main import create_app


def test_admin_self_signup_and_sponsor_role_rejected(client: TestClient) -> None:
    admin_attempt = client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": "Evil Escalator",
            "email": "evil@annasetu.invalid",
            "password": "StrongPassword!123",
            "role": "admin",
        },
    )
    assert admin_attempt.status_code == 403
    assert admin_attempt.json()["code"] == "ADMIN_SELF_SIGNUP_FORBIDDEN"

    sponsor_attempt = client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": "Blocked Sponsor",
            "email": "sponsor.new@annasetu.invalid",
            "password": "StrongPassword!123",
            "role": "sponsor",
        },
    )
    assert sponsor_attempt.status_code == 422


def test_signup_email_verification_pending_approval_and_admin_unlock(
    client: TestClient, auth_headers: dict[str, dict[str, str]]
) -> None:
    # 1. Receiver signs up -> enters PENDING approval
    signup = client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": "Meera Shelter Lead",
            "email": "meera.shelter@annasetu.invalid",
            "password": "SafePassword!2026",
            "role": "receiver",
            "organisation_name": "Hope Shelter Jaipur",
            "address": "Vaishali Nagar, Jaipur",
            "license_ref": "NGO-JPR-991",
        },
    )
    assert signup.status_code == 201
    sdata = signup.json()
    assert sdata["requires_email_verification"] is True
    assert sdata["approval_status"] == "PENDING"
    verify_otp = sdata["mock_otp_preview"]

    # 2. Cannot login with password before verifying email
    pre_verify_login = client.post(
        "/api/v1/auth/login",
        json={"email": "meera.shelter@annasetu.invalid", "password": "SafePassword!2026"},
    )
    assert pre_verify_login.status_code == 403
    assert pre_verify_login.json()["code"] == "EMAIL_NOT_VERIFIED"

    # 3. Verify email with 6-digit OTP -> receives httpOnly cookies + CSRF
    verify = client.post(
        "/api/v1/auth/verify-email",
        json={"email": "meera.shelter@annasetu.invalid", "otp_code": verify_otp},
    )
    assert verify.status_code == 200
    vdata = verify.json()
    assert vdata["user"]["email_verified"] is True
    assert vdata["user"]["approval_status"] == "PENDING"
    receiver_token = vdata["access_token"]
    receiver_id = vdata["user"]["id"]
    rec_headers = {"Authorization": f"Bearer {receiver_token}"}

    # 4. Operational receiver endpoint fails closed (403 ACCOUNT_PENDING_APPROVAL) before admin approval
    blocked_demand = client.post(
        "/api/v1/demands",
        headers=rec_headers,
        json={"required_portions": 50, "open_until": "2030-01-01T12:00:00Z"},
    )
    assert blocked_demand.status_code == 403
    assert blocked_demand.json()["code"] == "ACCOUNT_PENDING_APPROVAL"

    # Non-admin cannot approve users
    self_approve = client.post(
        f"/api/v1/admin/users/{receiver_id}/approve",
        headers=rec_headers,
        json={"approval_status": "APPROVED"},
    )
    assert self_approve.status_code == 403

    # 5. Admin approves user -> operational endpoint now succeeds immediately (server DB truth!)
    approve = client.post(
        f"/api/v1/admin/users/{receiver_id}/approve",
        headers=auth_headers["admin"],
        json={"approval_status": "APPROVED", "note": "Verified NGO registration"},
    )
    assert approve.status_code == 200
    assert approve.json()["approval_status"] == "APPROVED"

    allowed_demand = client.post(
        "/api/v1/demands",
        headers=rec_headers,
        json={"required_portions": 50, "open_until": "2030-01-01T12:00:00Z"},
    )
    assert allowed_demand.status_code == 201


def test_cookie_csrf_and_refresh_rotation_reuse_detection(
    app, client: TestClient  # type: ignore[no-untyped-def]
) -> None:
    # Sign in via local demo login (sets httpOnly access + refresh + csrf cookies)
    demo = client.post("/api/v1/auth/demo-login", json={"role": "receiver"})
    assert demo.status_code == 200
    csrf_cookie = client.cookies.get("annasetu_csrf")
    assert csrf_cookie
    assert client.cookies.get("annasetu_access")
    old_refresh = client.cookies.get("annasetu_refresh")
    assert old_refresh

    # Mutation via cookie WITHOUT X-CSRF-Token must be blocked (403 CSRF_VALIDATION_FAILED)
    no_csrf = client.post(
        "/api/v1/demands",
        json={"required_portions": 25, "open_until": "2030-01-01T12:00:00Z"},
    )
    assert no_csrf.status_code == 403
    assert no_csrf.json()["code"] == "CSRF_VALIDATION_FAILED"

    # With matching X-CSRF-Token cookie auth succeeds
    with_csrf = client.post(
        "/api/v1/demands",
        headers={"X-CSRF-Token": csrf_cookie},
        json={"required_portions": 25, "open_until": "2030-01-01T12:00:00Z"},
    )
    assert with_csrf.status_code == 201

    # Cookie refresh & logout WITHOUT X-CSRF-Token must be blocked (403)
    no_csrf_refresh = client.post("/api/v1/auth/refresh")
    assert no_csrf_refresh.status_code == 403
    assert no_csrf_refresh.json()["code"] == "CSRF_VALIDATION_FAILED"

    no_csrf_logout = client.post("/api/v1/auth/logout")
    assert no_csrf_logout.status_code == 403
    assert no_csrf_logout.json()["code"] == "CSRF_VALIDATION_FAILED"

    # Rotate refresh token once WITH X-CSRF-Token -> succeeds and issues new refresh cookie
    refreshed = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": csrf_cookie})
    assert refreshed.status_code == 200
    new_refresh = client.cookies.get("annasetu_refresh")
    new_csrf = client.cookies.get("annasetu_csrf")
    assert new_refresh and new_refresh != old_refresh and new_csrf

    # Replay the OLD rotated refresh token -> TOKEN_REUSE_DETECTED & whole family revoked!
    client.cookies.set("annasetu_refresh", old_refresh)
    replay = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": new_csrf})
    assert replay.status_code == 401
    assert replay.json()["code"] == "TOKEN_REUSE_DETECTED"

    # Even the newer token in that compromised family is now revoked
    client.cookies.set("annasetu_refresh", new_refresh)
    after_revoke = client.post("/api/v1/auth/refresh", headers={"X-CSRF-Token": new_csrf})
    assert after_revoke.status_code == 401


def test_login_no_enumeration_lockout_and_password_reset(
    app, client: TestClient  # type: ignore[no-untyped-def]
) -> None:
    # Unknown email vs wrong password return identical error without enumeration
    unknown = client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@annasetu.invalid", "password": "WrongPassword!1"},
    )
    wrong_pw = client.post(
        "/api/v1/auth/login",
        json={"email": "donor.demo@annasetu.invalid", "password": "WrongPassword!1"},
    )
    assert unknown.status_code == 401 and wrong_pw.status_code == 401
    assert unknown.json()["message"] == wrong_pw.json()["message"]

    # 5 consecutive failures lock the account
    for _ in range(4):
        r = client.post(
            "/api/v1/auth/login",
            json={"email": "donor.demo@annasetu.invalid", "password": "WrongPassword!1"},
        )
        assert r.status_code == 401
    locked = client.post(
        "/api/v1/auth/login",
        json={"email": "donor.demo@annasetu.invalid", "password": "AnnaSetuDemo!2026"},
    )
    assert locked.status_code == 429
    assert locked.json()["code"] == "ACCOUNT_LOCKED"

    # Password forgot has no user enumeration on unknown email, resets valid user & unlocks
    forgot_unknown = client.post(
        "/api/v1/auth/password/forgot",
        json={"email": "unknown.person@annasetu.invalid"},
    )
    assert forgot_unknown.status_code == 200
    assert "mock_otp_preview" not in forgot_unknown.json()

    forgot_real = client.post(
        "/api/v1/auth/password/forgot",
        json={"email": "donor.demo@annasetu.invalid"},
    )
    assert forgot_real.status_code == 200
    reset_otp = forgot_real.json()["mock_otp_preview"]

    reset_ok = client.post(
        "/api/v1/auth/password/reset",
        json={
            "email": "donor.demo@annasetu.invalid",
            "otp_code": reset_otp,
            "new_password": "BrandNewPassword!99",
        },
    )
    assert reset_ok.status_code == 200

    login_after_reset = client.post(
        "/api/v1/auth/login",
        json={"email": "donor.demo@annasetu.invalid", "password": "BrandNewPassword!99"},
    )
    assert login_after_reset.status_code == 200

    with app.state.session_factory() as session:
        lock_evt = session.execute(select(AuditEvent).where(AuditEvent.action == "AUTH_LOCKOUT")).first()
        assert lock_evt is not None


def test_admin_bootstrap_and_demo_disabled_in_production() -> None:
    prod_settings = Settings(
        APP_ENV="production",
        DATABASE_URL="sqlite+pysqlite:///:memory:",
        JWT_SECRET_KEY="prod_super_strong_jwt_secret_key_for_testing_9999",
        TOKEN_PEPPER="prod_super_strong_token_pepper_for_testing_8888",
        ALLOW_MOCK_OTP=False,
        CORS_ORIGINS="https://annasetu.vercel.app",
        ADMIN_BOOTSTRAP_SECRET="BootstrapOneTimeSecretKey!2026",
    )
    prod_app = create_app(prod_settings)
    Base.metadata.create_all(bind=prod_app.state.db_engine)
    with TestClient(prod_app, base_url="https://testserver") as prod_client:
        # Demo login & accounts disabled in production
        demo_list = prod_client.get("/api/v1/auth/demo-accounts")
        assert demo_list.status_code == 200
        assert demo_list.json()["demo_enabled"] is False
        assert demo_list.json()["accounts"] == []

        demo_post = prod_client.post("/api/v1/auth/demo-login", json={"role": "admin"})
        assert demo_post.status_code == 403
        assert demo_post.json()["code"] == "DEMO_DISABLED_IN_PRODUCTION"

        # Bootstrap first real admin using secret
        boot = prod_client.post(
            "/api/v1/auth/admin/bootstrap",
            json={
                "email": "founder.admin@annasetu.in",
                "full_name": "Primary Zone Admin",
                "password": "FounderAdminPassword!2026",
                "bootstrap_secret": "BootstrapOneTimeSecretKey!2026",
            },
        )
        assert boot.status_code == 201

        # Second bootstrap attempt blocked once primary admin exists
        boot_again = prod_client.post(
            "/api/v1/auth/admin/bootstrap",
            json={
                "email": "second.admin@annasetu.in",
                "full_name": "Rogue Admin",
                "password": "RogueAdminPassword!2026",
                "bootstrap_secret": "BootstrapOneTimeSecretKey!2026",
            },
        )
        assert boot_again.status_code == 409

        # Primary admin logs in and provisions a second admin cleanly
        login_admin = prod_client.post(
            "/api/v1/auth/login",
            json={"email": "founder.admin@annasetu.in", "password": "FounderAdminPassword!2026"},
        )
        assert login_admin.status_code == 200
        csrf = prod_client.cookies.get("annasetu_csrf") or ""
        invite = prod_client.post(
            "/api/v1/admin/admins",
            headers={"X-CSRF-Token": csrf},
            json={
                "email": "ops.admin@annasetu.in",
                "full_name": "Ops Zone Admin",
                "password": "OpsAdminPassword!2026",
            },
        )
        assert invite.status_code == 201

    with prod_app.state.session_factory() as session:
        admins = list(session.execute(select(User).where(User.role == "admin")).scalars())
        assert len(admins) == 2
        assert all(isinstance(a.id, uuid.UUID) for a in admins)
        assert session.execute(select(Organisation)).first() is None


def test_signup_requires_email_verification_and_resend_invalidates_old_otp(
    client: TestClient,
) -> None:
    signup_resp = client.post(
        "/api/v1/auth/signup",
        json={
            "full_name": "Jaipur Caterer",
            "email": "new.caterer@annasetu.test",
            "password": "StrongPassword!123",
            "role": "donor",
            "organisation_name": "Jaipur Royal Kitchen",
            "address": "MI Road, Jaipur",
        },
    )
    assert signup_resp.status_code == 201
    first_otp = signup_resp.json()["mock_otp_preview"]

    # Login before email verification must be blocked with 403 EMAIL_NOT_VERIFIED
    unverified_login = client.post(
        "/api/v1/auth/login",
        json={"email": "new.caterer@annasetu.test", "password": "StrongPassword!123"},
    )
    assert unverified_login.status_code == 403
    assert unverified_login.json()["code"] == "EMAIL_NOT_VERIFIED"

    # Resend OTP issues a fresh code and invalidates the older one
    resend_resp = client.post(
        "/api/v1/auth/verify-email/resend",
        json={"email": "new.caterer@annasetu.test"},
    )
    assert resend_resp.status_code == 200
    second_otp = resend_resp.json()["mock_otp_preview"]

    old_verify = client.post(
        "/api/v1/auth/verify-email",
        json={"email": "new.caterer@annasetu.test", "otp_code": first_otp},
    )
    assert old_verify.status_code == 401

    new_verify = client.post(
        "/api/v1/auth/verify-email",
        json={"email": "new.caterer@annasetu.test", "otp_code": second_otp},
    )
    assert new_verify.status_code == 200
    assert new_verify.json()["user"]["email_verified"] is True

    # Password login succeeds after email verification
    verified_login = client.post(
        "/api/v1/auth/login",
        json={"email": "new.caterer@annasetu.test", "password": "StrongPassword!123"},
    )
    assert verified_login.status_code == 200

