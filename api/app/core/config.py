"""Application settings and startup security validations."""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, computed_field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

SAFETY_DISCLAIMER = (
    "This system does not detect bacteria or certify food quality. "
    "It flags risk and blocks incomplete or unsafe donations."
)

_WEAK_SECRET_PREFIXES = ("CHANGE_ME", "secret", "dev-secret", "example", "test-only")


class Settings(BaseSettings):
    """Typed environment settings with strict production safety checks."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    APP_NAME: str = "AnnaSetu"
    APP_VERSION: str = "0.1.0"
    APP_ENV: Literal["development", "test", "staging", "production"] = "development"
    API_V1_PREFIX: str = "/api/v1"
    LOG_LEVEL: str = "INFO"

    FRONTEND_URL: str = "http://localhost:5173"
    API_BASE_URL: str = "http://localhost:8000"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"
    TRUSTED_HOSTS: str = "localhost,127.0.0.1"

    DATABASE_URL: str = "sqlite+pysqlite:///:memory:"
    DIRECT_DATABASE_URL: str | None = None
    DB_POOL_SIZE: int = Field(default=5, ge=1, le=20)
    DB_MAX_OVERFLOW: int = Field(default=5, ge=0, le=20)

    JWT_SECRET_KEY: str = "CHANGE_ME_LOCAL_DEV_ONLY_MIN_32_CHARS_RANDOM_SECRET"  # noqa: S105
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TTL_MINUTES: int = Field(default=30, ge=5, le=120)
    JWT_REFRESH_TTL_DAYS: int = Field(default=7, ge=1, le=30)
    TOKEN_PEPPER: str = "CHANGE_ME_RANDOM_PEPPER_FOR_OTP_AND_QR_HASHING"  # noqa: S105
    ADMIN_BOOTSTRAP_EMAIL: str = ""
    ADMIN_BOOTSTRAP_PASSWORD: str = ""
    ADMIN_BOOTSTRAP_SECRET: str = ""
    COOKIE_SECURE: bool | None = None
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"

    EMAIL_PROVIDER: Literal["resend", "brevo", "gmail_api", "mock"] = "mock"
    RESEND_API_KEY: str = ""
    BREVO_API_KEY: str = ""
    GMAIL_CLIENT_ID: str = ""
    GMAIL_CLIENT_SECRET: str = ""
    GMAIL_REFRESH_TOKEN: str = ""
    GMAIL_SENDER_EMAIL: str = ""
    EMAIL_FROM: str = "AnnaSetu <onboarding@resend.dev>"
    ALLOW_MOCK_OTP: bool = True

    STORAGE_PROVIDER: Literal["supabase", "local"] = "local"
    SUPABASE_URL: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_STORAGE_BUCKET: str = "annasetu-evidence"
    SIGNED_URL_TTL_SECONDS: int = Field(default=300, ge=30, le=3600)
    MAX_UPLOAD_BYTES: int = Field(default=5_242_880, ge=1024, le=10_485_760)

    WHATSAPP_PROVIDER: Literal["meta", "simulator"] = "simulator"
    META_WA_TOKEN: str = ""
    META_WA_PHONE_NUMBER_ID: str = ""
    META_WA_VERIFY_TOKEN: str = ""
    META_APP_SECRET: str = ""

    LLM_PROVIDER: Literal["rules_only", "gemini"] = "rules_only"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

    OSRM_BASE_URL: str = "https://router.project-osrm.org"
    OSM_USER_AGENT: str = "AnnaSetu/0.1.0"
    OSRM_TIMEOUT_SECONDS: float = Field(default=4.0, ge=1.0, le=15.0)

    SENTRY_DSN: str = ""
    RATE_LIMIT_PER_MINUTE: int = Field(default=60, ge=10, le=600)

    @computed_field  # type: ignore[prop-decorator]
    @property
    def cookie_secure_flag(self) -> bool:
        return self.COOKIE_SECURE if self.COOKIE_SECURE is not None else self.APP_ENV == "production"

    @computed_field  # type: ignore[prop-decorator]
    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @computed_field  # type: ignore[prop-decorator]
    @property
    def sqlalchemy_database_url(self) -> str:
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+psycopg://", 1)
        if url.startswith("postgresql://") and "+psycopg" not in url:
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        return url

    @model_validator(mode="after")
    def validate_production_security(self) -> Settings:
        if self.APP_ENV == "production":
            if len(self.JWT_SECRET_KEY) < 32 or self.JWT_SECRET_KEY.startswith(_WEAK_SECRET_PREFIXES):
                raise ValueError(
                    "JWT_SECRET_KEY must be at least 32 characters and non-placeholder in production."
                )
            if len(self.TOKEN_PEPPER) < 32 or self.TOKEN_PEPPER.startswith(_WEAK_SECRET_PREFIXES):
                raise ValueError(
                    "TOKEN_PEPPER must be at least 32 characters and non-placeholder in production."
                )
            if "*" in self.cors_origin_list or not self.cors_origin_list:
                raise ValueError("CORS_ORIGINS must specify explicit origins without '*' in production.")
            if self.COOKIE_SAMESITE == "none" and not self.cookie_secure_flag:
                raise ValueError("COOKIE_SAMESITE='none' requires Secure cookies in production.")
            if self.ADMIN_BOOTSTRAP_SECRET and (
                len(self.ADMIN_BOOTSTRAP_SECRET) < 24
                or self.ADMIN_BOOTSTRAP_SECRET.startswith(_WEAK_SECRET_PREFIXES)
            ):
                raise ValueError(
                    "ADMIN_BOOTSTRAP_SECRET must be at least 24 characters and non-placeholder in production."
                )
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
