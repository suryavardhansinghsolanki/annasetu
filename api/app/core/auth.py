"""JWT authentication, cryptographic token hashing, RBAC, and org-scope dependencies."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import time
import uuid
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

import jwt
from fastapi import Depends, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import AppError
from app.db.models import Membership, User
from app.db.session import get_db_session

_bearer_scheme = HTTPBearer(auto_error=False)
_RATE_BUCKETS: dict[str, list[float]] = defaultdict(list)


@dataclass(frozen=True)
class ActorContext:
    user_id: uuid.UUID
    email: str
    role: str
    organisation_id: uuid.UUID | None


def hash_secret_token(raw_token: str, pepper: str) -> str:
    """Compute keyed HMAC-SHA256 hash so OTPs and QR tokens are never stored in plaintext."""
    return hmac.new(pepper.encode("utf-8"), raw_token.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_secret_token(raw_token: str, expected_hash: str, pepper: str) -> bool:
    """Constant-time verification of hashed OTP or QR token."""
    candidate = hash_secret_token(raw_token, pepper)
    return hmac.compare_digest(candidate, expected_hash)


def generate_numeric_otp(length: int = 6) -> str:
    """Generate a cryptographically random numeric OTP."""
    upper = 10**length
    value = secrets.randbelow(upper)
    return f"{value:0{length}d}"


def generate_signed_qr_token(job_id: uuid.UUID) -> str:
    """Generate a high-entropy single-use QR payload bound to a job."""
    nonce = secrets.token_urlsafe(18)
    return f"ASQR.{job_id}.{nonce}"


def issue_access_token(
    *,
    user_id: uuid.UUID,
    email: str,
    role: str,
    organisation_id: uuid.UUID | None,
    settings: Settings,
) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "email": email,
        "role": role,
        "org_id": str(organisation_id) if organisation_id else None,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.JWT_ACCESS_TTL_MINUTES)).timestamp()),
    }
    return str(jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM))


def get_session(request: Request) -> Session:
    yield_gen = get_db_session(request.app.state.session_factory)
    return next(yield_gen)


def db_session(request: Request):  # type: ignore[no-untyped-def]
    yield from get_db_session(request.app.state.session_factory)


def enforce_rate_limit(request: Request, bucket_prefix: str, limit_per_min: int | None = None) -> None:
    settings: Settings = request.app.state.settings
    max_calls = limit_per_min or settings.RATE_LIMIT_PER_MINUTE
    client_ip = request.client.host if request.client else "unknown"
    key = f"{bucket_prefix}:{client_ip}"
    now = time.monotonic()
    recent = [ts for ts in _RATE_BUCKETS[key] if now - ts < 60.0]
    if len(recent) >= max_calls:
        raise AppError(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            code="RATE_LIMITED",
            message="Too many requests. Please wait before retrying.",
        )
    recent.append(now)
    _RATE_BUCKETS[key] = recent


def get_current_actor(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    session: Session = Depends(db_session),
) -> ActorContext:
    if creds is None or not creds.credentials:
        raise AppError(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="UNAUTHENTICATED",
            message="Missing bearer authentication token.",
        )
    settings: Settings = request.app.state.settings
    try:
        decoded = jwt.decode(
            creds.credentials,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
    except jwt.PyJWTError as exc:
        raise AppError(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_TOKEN",
            message="Authentication token is invalid or expired.",
        ) from exc

    try:
        user_id = uuid.UUID(str(decoded["sub"]))
    except (KeyError, ValueError) as exc:
        raise AppError(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_TOKEN",
            message="Malformed subject claim.",
        ) from exc

    user = session.get(User, user_id)
    if user is None or not user.is_active:
        raise AppError(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="USER_INACTIVE",
            message="User account not found or inactive.",
        )

    role = str(decoded.get("role", ""))
    org_raw = decoded.get("org_id")
    org_id = uuid.UUID(str(org_raw)) if org_raw else None

    if org_id is not None:
        membership = session.execute(
            select(Membership).where(
                Membership.user_id == user_id,
                Membership.organisation_id == org_id,
            )
        ).scalar_one_or_none()
        if membership is None:
            raise AppError(
                status_code=status.HTTP_403_FORBIDDEN,
                code="ORG_SCOPE_DENIED",
                message="User does not hold active membership in this organisation.",
            )
        role = membership.role

    return ActorContext(user_id=user.id, email=user.email, role=role, organisation_id=org_id)


def require_roles(*allowed_roles: str):  # type: ignore[no-untyped-def]
    def dependency(actor: ActorContext = Depends(get_current_actor)) -> ActorContext:
        if actor.role not in allowed_roles:
            raise AppError(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN_ROLE",
                message=f"Role '{actor.role}' is not permitted for this action.",
            )
        return actor

    return dependency


def enforce_org_ownership(actor: ActorContext, target_org_id: uuid.UUID) -> None:
    """Enforce server-side organisation isolation unless actor is platform admin/safety lead."""
    if actor.role in {"admin", "safety_reviewer"}:
        return
    if actor.organisation_id != target_org_id:
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="CROSS_ORG_ACCESS_DENIED",
            message="Access denied outside your verified organisation scope.",
        )
