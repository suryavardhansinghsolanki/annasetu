"""Phase 0 security configuration, headers, and CORS tests."""

from __future__ import annotations

import pytest
from app.core.config import Settings
from fastapi.testclient import TestClient


def test_security_headers_present_on_api_responses(client: TestClient) -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.headers.get("X-Content-Type-Options") == "nosniff"
    assert resp.headers.get("X-Frame-Options") == "DENY"
    assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert resp.headers.get("X-Robots-Tag") == "noindex, nofollow"
    assert "frame-ancestors 'none'" in (resp.headers.get("Content-Security-Policy") or "")


def test_cors_blocks_unlisted_origin(client: TestClient) -> None:
    resp = client.options(
        "/api/v1/health",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert resp.headers.get("access-control-allow-origin") is None


def test_cors_allows_configured_origin(client: TestClient) -> None:
    resp = client.options(
        "/api/v1/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert resp.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_production_settings_reject_placeholder_secrets() -> None:
    with pytest.raises(ValueError, match="JWT_SECRET_KEY"):
        Settings(
            APP_ENV="production",
            JWT_SECRET_KEY="CHANGE_ME_LOCAL_DEV_ONLY_MIN_32_CHARS_RANDOM_SECRET",
            TOKEN_PEPPER="a-real-random-pepper-with-at-least-32-characters",
            ALLOW_MOCK_OTP=False,
            CORS_ORIGINS="https://annasetu.vercel.app",
            DATABASE_URL="postgresql+psycopg://u:p@db.example.com:5432/app",
        )


def test_production_settings_reject_wildcard_cors() -> None:
    with pytest.raises(ValueError, match="CORS_ORIGINS"):
        Settings(
            APP_ENV="production",
            JWT_SECRET_KEY="A_very_strong_random_secret_key_for_prod_testing_1234",
            TOKEN_PEPPER="Another_very_strong_random_pepper_for_prod_testing_56",
            ALLOW_MOCK_OTP=False,
            CORS_ORIGINS="*",
            DATABASE_URL="postgresql+psycopg://u:p@db.example.com:5432/app",
        )


def test_database_url_normalizes_postgres_schemes() -> None:
    settings = Settings(
        DATABASE_URL="postgres://user:pass@ep-cool.neon.tech/neondb?sslmode=require"
    )
    assert settings.sqlalchemy_database_url.startswith("postgresql+psycopg://")
