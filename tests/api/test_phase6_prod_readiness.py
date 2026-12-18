"""Phase 6 production deployment readiness tests (Supabase Storage, Resend OTP, pooler, zero-demo mode)."""

from __future__ import annotations

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.errors import AppError
from app.db.base import Base
from app.main import create_app
from app.services.otp import deliver_otp
from app.services.storage import store_private_evidence


def test_supabase_storage_upload_and_signed_url(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[tuple[str, str, dict[str, str]]] = []

    class FakeResponse:
        def __init__(self, status_code: int, json_data: dict[str, object] | None = None) -> None:
            self.status_code = status_code
            self._json = json_data or {}

        @property
        def is_success(self) -> bool:
            return 200 <= self.status_code < 300

        def json(self) -> dict[str, object]:
            return self._json

    class FakeClient:
        def __init__(self, *args: object, **kwargs: object) -> None:
            pass

        def __enter__(self) -> FakeClient:
            return self

        def __exit__(self, *args: object) -> None:
            return None

        def post(self, url: str, headers: dict[str, str] | None = None, **kwargs: object) -> FakeResponse:
            calls.append(("POST", url, headers or {}))
            if "/object/sign/" in url:
                return FakeResponse(200, {"signedURL": "/object/sign/annasetu-evidence/key.jpg?token=abc"})
            return FakeResponse(200, {"Key": "annasetu-evidence/key.jpg"})

    monkeypatch.setattr(httpx, "Client", FakeClient)

    missing_cfg = Settings(STORAGE_PROVIDER="supabase", SUPABASE_URL="", SUPABASE_SERVICE_ROLE_KEY="")
    with pytest.raises(AppError) as err:
        store_private_evidence(raw_bytes=b"\xff\xd8\xff\xe0" + b"\x00" * 16, content_type="image/jpeg", settings=missing_cfg)
    assert err.value.code == "STORAGE_UNCONFIGURED"

    cfg = Settings(
        STORAGE_PROVIDER="supabase",
        SUPABASE_URL="https://demo-ref.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY="sb_secret_modern_key_example",
        SUPABASE_STORAGE_BUCKET="annasetu-evidence",
    )
    stored = store_private_evidence(
        raw_bytes=b"\xff\xd8\xff\xe0" + b"\x00" * 16,
        content_type="image/jpeg",
        settings=cfg,
    )
    assert len(calls) == 2
    assert "/storage/v1/object/annasetu-evidence/" in calls[0][1]
    assert "Authorization" not in calls[0][2]
    assert calls[0][2]["apikey"] == "sb_secret_modern_key_example"
    assert "/storage/v1/object/sign/annasetu-evidence/" in calls[1][1]
    assert stored.signed_url == "https://demo-ref.supabase.co/storage/v1/object/sign/annasetu-evidence/key.jpg?token=abc"


@pytest.mark.asyncio
async def test_resend_otp_production_never_returns_mock_preview(monkeypatch: pytest.MonkeyPatch) -> None:
    sent_payloads: list[dict[str, object]] = []

    class FakeResp:
        status_code = 200
        is_success = True

    class FakeAsyncClient:
        def __init__(self, *args: object, **kwargs: object) -> None:
            pass

        async def __aenter__(self) -> FakeAsyncClient:
            return self

        async def __aexit__(self, *args: object) -> None:
            return None

        async def post(self, url: str, headers: dict[str, str], json: dict[str, object]) -> FakeResp:
            sent_payloads.append({"url": url, "headers": headers, "json": json})
            return FakeResp()

    monkeypatch.setattr(httpx, "AsyncClient", FakeAsyncClient)

    prod = Settings(
        APP_ENV="production",
        JWT_SECRET_KEY="A_STRONG_PROD_JWT_SECRET_AT_LEAST_32_CHARS",
        TOKEN_PEPPER="A_STRONG_PROD_TOKEN_PEPPER_32_CHARS_MIN",
        CORS_ORIGINS="https://annasetu.vercel.app",
        EMAIL_PROVIDER="resend",
        RESEND_API_KEY="re_test_key_123",
        EMAIL_FROM="AnnaSetu <onboarding@resend.dev>",
        ALLOW_MOCK_OTP=False,
    )
    result = await deliver_otp("real.admin@annasetu.org", "654321", prod)
    assert result.provider == "resend"
    assert result.delivered is True
    assert result.mock_otp_preview is None
    assert len(sent_payloads) == 1
    assert sent_payloads[0]["url"] == "https://api.resend.com/emails"


def test_production_app_disables_demo_docs_and_bootstraps_real_admin() -> None:
    prod_settings = Settings(
        APP_ENV="production",
        DATABASE_URL="sqlite+pysqlite:///:memory:",
        JWT_SECRET_KEY="A_STRONG_PROD_JWT_SECRET_AT_LEAST_32_CHARS",
        TOKEN_PEPPER="A_STRONG_PROD_TOKEN_PEPPER_32_CHARS_MIN",
        CORS_ORIGINS="https://annasetu.vercel.app",
        ALLOW_MOCK_OTP=False,
        ADMIN_BOOTSTRAP_EMAIL="founder@annasetu.org",
        ADMIN_BOOTSTRAP_PASSWORD="RealFounderPass!2026",
    )
    app = create_app(prod_settings)
    Base.metadata.create_all(bind=app.state.db_engine)
    from app.api.v1.auth import ensure_bootstrap_admin

    with app.state.session_factory() as session:
        admin = ensure_bootstrap_admin(session, prod_settings)
        assert admin is not None and admin.is_synthetic is False and admin.role == "admin"

    with TestClient(app) as client:
        assert client.get("/docs").status_code == 404
        demo_acc = client.get("/api/v1/auth/demo-accounts")
        assert demo_acc.status_code == 200
        assert demo_acc.json() == {"demo_enabled": False, "accounts": []}
        assert client.post("/api/v1/auth/demo-login", json={"role": "admin"}).status_code == 403
        login_res = client.post(
            "/api/v1/auth/login",
            json={"email": "founder@annasetu.org", "password": "RealFounderPass!2026"},
        )
        assert login_res.status_code == 200
        assert login_res.json()["user"]["role"] == "admin"
        assert login_res.json()["user"]["is_synthetic"] is False
