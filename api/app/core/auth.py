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
_MAX_RATE_BUCKETS = 10_000


@dataclass(frozen=True)
class ActorContext:
    user_id: uuid.UUID
    email: str
    role: str
    organisation_id: uuid.UUID | None
    email_verified: bool = True
    approval_status: str = "APPROVED"
    full_name: str = ""
    is_synthetic: bool = False


def hash_password(password: str) -> str:
    """Hash password with memory-hard scrypt + random 16-byte CSPRNG salt."""
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=16384, r=8, p=1, dklen=32)
    return f"scrypt$16384$8$1${salt.hex()}${derived.hex()}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    """Verify password in constant time against a stored scrypt hash."""
    if not stored_hash:
        return False
    try:
        algo, n_str, r_str, p_str, salt_hex, expected_hex = stored_hash.split("$")
        if algo != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(expected_hex)
        derived = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n_str),
            r=int(r_str),
            p=int(p_str),
            dklen=len(expected),
        )
        return hmac.compare_digest(derived, expected)
    except (ValueError, TypeError):
        return False


def generate_random_token(n_bytes: int = 32) -> str:
    """Generate a high-entropy URL-safe secret token for refresh cookies or CSRF."""
    return secrets.token_urlsafe(n_bytes)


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
    if len(_RATE_BUCKETS) >= _MAX_RATE_BUCKETS:
        stale = [k for k, vals in _RATE_BUCKETS.items() if not vals or (now - vals[-1]) >= 60.0]
        for k in stale:
            _RATE_BUCKETS.pop(k, None)
    recent = [ts for ts in _RATE_BUCKETS[key] if now - ts < 60.0]
    if len(recent) >= max_calls:
        raise AppError(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            code="RATE_LIMITED",
            message="Too many requests. Please wait before retrying.",
        )
    recent.append(now)
    _RATE_BUCKETS[key] = recent


def verify_csrf_double_submit(request: Request) -> None:
    """Enforce double-submit X-CSRF-Token validation for cookie-authenticated mutations."""
    csrf_cookie = request.cookies.get("annasetu_csrf", "")
    csrf_header = request.headers.get("X-CSRF-Token", "")
    if not csrf_cookie or not csrf_header or not hmac.compare_digest(csrf_cookie, csrf_header):
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="CSRF_VALIDATION_FAILED",
            message="Invalid or missing CSRF verification token.",
        )


def get_current_actor(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    session: Session = Depends(db_session),
) -> ActorContext:
    token = creds.credentials if (creds is not None and creds.credentials) else None
    used_cookie = False
    if not token:
        cookie_token = request.cookies.get("annasetu_access")
        if cookie_token:
            token = cookie_token
            used_cookie = True

    if not token:
        raise AppError(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="UNAUTHENTICATED",
            message="Missing authentication credentials.",
        )

    if used_cookie and request.method.upper() in {"POST", "PUT", "PATCH", "DELETE"}:
        verify_csrf_double_submit(request)

    settings: Settings = request.app.state.settings
    try:
        decoded = jwt.decode(
            token,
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

    org_raw = decoded.get("org_id")
    org_id = uuid.UUID(str(org_raw)) if org_raw else None

    # Always resolve role authoritatively from database records (never trust stale/client role claims).
    role = user.role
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
    else:
        first_mem = session.execute(select(Membership).where(Membership.user_id == user_id)).scalar_one_or_none()
        if first_mem is not None and role not in {"admin", "safety_reviewer"}:
            org_id = first_mem.organisation_id
            role = first_mem.role

    return ActorContext(
        user_id=user.id,
        email=user.email,
        role=role,
        organisation_id=org_id,
        email_verified=user.email_verified,
        approval_status=user.approval_status,
        full_name=user.full_name,
        is_synthetic=user.is_synthetic,
    )


def get_verified_actor(actor: ActorContext = Depends(get_current_actor)) -> ActorContext:
    """Enforce email verification and admin-approval gates before operational access."""
    if not actor.email_verified:
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="EMAIL_NOT_VERIFIED",
            message="Please verify your email address before accessing this feature.",
        )
    if actor.approval_status in {"SUSPENDED", "REJECTED"}:
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="ACCOUNT_SUSPENDED",
            message="Your account has been suspended or rejected by an administrator.",
        )
    if actor.role in {"receiver", "volunteer", "safety_reviewer"} and actor.approval_status != "APPROVED":
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="ACCOUNT_PENDING_APPROVAL",
            message="Your account is awaiting administrator approval.",
        )
    return actor


def require_roles(*allowed_roles: str):  # type: ignore[no-untyped-def]
    def dependency(actor: ActorContext = Depends(get_verified_actor)) -> ActorContext:
        if actor.role not in allowed_roles:
            raise AppError(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN_ROLE",
                message=f"Role '{actor.role}' is not permitted for this action.",
            )
        return actor

    return dependency


def enforce_org_ownership(actor: ActorContext, target_org_id: uuid.UUID) -> None:
    """Enforce server-side organisation isolation unless actor is platform admin."""
    if actor.role == "admin":
        return
    if actor.organisation_id != target_org_id:
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="CROSS_ORG_ACCESS_DENIED",
            message="Access denied outside your verified organisation scope.",
        )
