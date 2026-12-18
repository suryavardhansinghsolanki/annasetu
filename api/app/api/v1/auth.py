"""Authentication, signup, email verification, password reset, cookies/CSRF, and admin approvals."""

from __future__ import annotations

import hmac
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.auth import (
    ActorContext,
    db_session,
    enforce_rate_limit,
    generate_numeric_otp,
    generate_random_token,
    get_current_actor,
    get_verified_actor,
    hash_password,
    hash_secret_token,
    issue_access_token,
    require_roles,
    verify_csrf_double_submit,
    verify_password,
    verify_secret_token,
)
from app.core.config import Settings
from app.core.errors import AppError
from app.db.models import (
    AuditEvent,
    DonorProfile,
    Membership,
    Organisation,
    OTPChallenge,
    RefreshToken,
    TransportCapacity,
    User,
)
from app.services.otp import deliver_otp

router = APIRouter(tags=["Auth & Organisations"])

SELF_REGISTER_ROLES = {"donor", "receiver", "volunteer", "safety_reviewer"}
LOCAL_DEMO_ACCOUNTS: tuple[dict[str, str], ...] = (
    {
        "role": "admin",
        "email": "admin.demo@annasetu.invalid",
        "label": "Admin / Zone Coordinator [LOCAL DEMO]",
        "summary": "Full access to all portals, user/org approvals, matching, payouts, rules, and audit trail.",
    },
    {
        "role": "donor",
        "email": "donor.demo@annasetu.invalid",
        "label": "Donor (Hotel / Caterer) [LOCAL DEMO]",
        "summary": "Post surplus in <60s, schedule Event Mode, view own batch passports.",
    },
    {
        "role": "receiver",
        "email": "kitchena.demo@annasetu.invalid",
        "label": "Receiver / NGO / Shelter [LOCAL DEMO]",
        "summary": "Post meal demands, accept/decline allocations, confirm delivery QR & fridge stock.",
    },
    {
        "role": "volunteer",
        "email": "volunteer.demo@annasetu.invalid",
        "label": "Volunteer / Transport [LOCAL DEMO]",
        "summary": "Accept/cancel offers, optimise multi-pickup routes, verify pickup OTPs.",
    },
    {
        "role": "safety_reviewer",
        "email": "safety.demo@annasetu.invalid",
        "label": "Safety Reviewer [LOCAL DEMO]",
        "summary": "Approve/hold/reject flagged batches, inspect rules, trigger recalls.",
    },
)


class SignupBody(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=8, max_length=128)
    role: str = Field(min_length=3, max_length=40)
    phone: str | None = Field(default=None, max_length=32)
    organisation_name: str | None = Field(default=None, max_length=200)
    address: str | None = Field(default=None, max_length=400)
    license_ref: str | None = Field(default=None, max_length=120)
    storage_capabilities: list[str] = Field(default_factory=lambda: ["HOT_HELD"])
    vehicle_type: str | None = Field(default=None, max_length=64)
    service_area: str | None = Field(default=None, max_length=160)


class VerifyEmailBody(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    otp_code: str = Field(min_length=4, max_length=12)


class ResendVerifyEmailBody(BaseModel):
    email: str = Field(min_length=5, max_length=255)


class PasswordLoginBody(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordBody(BaseModel):
    email: str = Field(min_length=5, max_length=255)


class ResetPasswordBody(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    otp_code: str = Field(min_length=4, max_length=12)
    new_password: str = Field(min_length=8, max_length=128)


class OTPRequestBody(BaseModel):
    identifier: str = Field(min_length=3, max_length=255)
    full_name: str = Field(default="AnnaSetu User", min_length=1, max_length=160)


class OTPVerifyBody(BaseModel):
    identifier: str = Field(min_length=3, max_length=255)
    otp_code: str = Field(min_length=4, max_length=12)


class AdminBootstrapBody(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=8, max_length=128)
    bootstrap_secret: str = Field(min_length=8, max_length=256)


class CreateAdminBody(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    full_name: str = Field(min_length=2, max_length=160)
    password: str = Field(min_length=8, max_length=128)


class ApproveUserBody(BaseModel):
    approval_status: str = Field(pattern="^(APPROVED|SUSPENDED|REJECTED)$")
    note: str = Field(default="", max_length=300)


class DemoLoginBody(BaseModel):
    role: str = Field(pattern="^(admin|donor|receiver|volunteer|safety_reviewer)$")


class CreateOrganisationBody(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    role: str = Field(pattern="^(donor|receiver|volunteer)$")
    address: str = Field(min_length=3, max_length=400)
    license_ref: str | None = Field(default=None, max_length=120)
    contact_name: str = Field(min_length=2, max_length=120)
    lat: float = 26.9124
    lng: float = 75.7873
    storage_capabilities: list[str] = Field(default_factory=lambda: ["HOT_HELD"])
    dietary_supported: list[str] = Field(default_factory=lambda: ["VEG"])
    is_synthetic: bool = False


class VerifyOrganisationBody(BaseModel):
    status: str = Field(pattern="^(VERIFIED|SUSPENDED)$")


def _normalize_email(value: str) -> str:
    return value.strip().lower()


def _create_otp_challenge(session: Session, identifier: str, purpose: str, settings: Settings) -> str:
    code = generate_numeric_otp(6)
    session.add(
        OTPChallenge(
            identifier=identifier,
            purpose=purpose,
            otp_hash=hash_secret_token(code, settings.TOKEN_PEPPER),
            expires_at=datetime.now(UTC) + timedelta(minutes=5),
        )
    )
    return code


def _verify_otp_challenge(
    session: Session,
    *,
    identifier: str,
    purpose: str,
    otp_code: str,
    settings: Settings,
) -> None:
    now = datetime.now(UTC)
    challenge = session.execute(
        select(OTPChallenge)
        .where(
            OTPChallenge.identifier == identifier,
            OTPChallenge.purpose == purpose,
            OTPChallenge.used_at.is_(None),
        )
        .order_by(OTPChallenge.created_at.desc())
    ).scalar_one_or_none()

    if challenge is None:
        raise AppError(status_code=401, code="OTP_NOT_FOUND", message="Invalid or expired verification code.")

    exp = challenge.expires_at if challenge.expires_at.tzinfo else challenge.expires_at.replace(tzinfo=UTC)
    if exp < now:
        raise AppError(status_code=401, code="OTP_EXPIRED", message="Verification code has expired.")

    if challenge.attempts >= 5:
        raise AppError(
            status_code=429,
            code="OTP_ATTEMPTS_EXCEEDED",
            message="Too many invalid verification attempts. Please request a new code.",
        )

    if not verify_secret_token(otp_code.strip(), challenge.otp_hash, settings.TOKEN_PEPPER):
        challenge.attempts += 1
        session.commit()
        raise AppError(status_code=401, code="INVALID_OTP", message="Invalid or expired verification code.")

    challenge.used_at = now


def _resolve_user_org(session: Session, user: User) -> tuple[str, uuid.UUID | None, str | None]:
    mem = session.execute(select(Membership).where(Membership.user_id == user.id)).scalar_one_or_none()
    if mem is not None and user.role not in {"admin", "safety_reviewer"}:
        org = session.get(Organisation, mem.organisation_id)
        return mem.role, mem.organisation_id, (org.verification_status if org else None)
    return user.role, None, None


def _issue_session_cookies(
    *,
    response: Response,
    session: Session,
    user: User,
    settings: Settings,
    family_id: uuid.UUID | None = None,
) -> dict[str, object]:
    role, org_id, org_status = _resolve_user_org(session, user)
    access_token = issue_access_token(
        user_id=user.id,
        email=user.email,
        role=role,
        organisation_id=org_id,
        settings=settings,
    )

    raw_refresh = generate_random_token(32)
    refresh_family = family_id or uuid.uuid4()
    session.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_secret_token(raw_refresh, settings.TOKEN_PEPPER),
            family_id=refresh_family,
            expires_at=datetime.now(UTC) + timedelta(days=settings.JWT_REFRESH_TTL_DAYS),
        )
    )
    csrf_token = generate_random_token(24)

    response.set_cookie(
        key="annasetu_access",
        value=access_token,
        httponly=True,
        secure=settings.cookie_secure_flag,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.JWT_ACCESS_TTL_MINUTES * 60,
        path="/",
    )
    response.set_cookie(
        key="annasetu_refresh",
        value=raw_refresh,
        httponly=True,
        secure=settings.cookie_secure_flag,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.JWT_REFRESH_TTL_DAYS * 86400,
        path=f"{settings.API_V1_PREFIX}/auth",
    )
    response.set_cookie(
        key="annasetu_csrf",
        value=csrf_token,
        httponly=False,
        secure=settings.cookie_secure_flag,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.JWT_REFRESH_TTL_DAYS * 86400,
        path="/",
    )

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "csrf_token": csrf_token,
        "user": {
            "id": str(user.id),
            "email": user.email,
            "full_name": user.full_name,
            "role": role,
            "email_verified": user.email_verified,
            "approval_status": user.approval_status,
            "organisation_id": str(org_id) if org_id else None,
            "org_verification_status": org_status,
            "is_synthetic": user.is_synthetic,
        },
    }


def _clear_session_cookies(response: Response, settings: Settings) -> None:
    response.delete_cookie("annasetu_access", path="/")
    response.delete_cookie("annasetu_refresh", path=f"{settings.API_V1_PREFIX}/auth")
    response.delete_cookie("annasetu_csrf", path="/")


def ensure_bootstrap_admin(session: Session, settings: Settings) -> User | None:
    """Idempotently create the initial Admin account from secure environment variables."""
    email = _normalize_email(settings.ADMIN_BOOTSTRAP_EMAIL)
    password = settings.ADMIN_BOOTSTRAP_PASSWORD
    if not email or len(password) < 8:
        return None
    existing = session.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing is not None:
        return existing

    admin_user = User(
        email=email,
        full_name="AnnaSetu Primary Admin",
        role="admin",
        password_hash=hash_password(password),
        email_verified=True,
        approval_status="APPROVED",
        is_active=True,
        is_synthetic=False,
    )
    session.add(admin_user)
    session.flush()
    session.add(
        AuditEvent(
            actor_user_id=admin_user.id,
            actor_role="admin",
            action="ADMIN_BOOTSTRAPPED",
            entity_type="user",
            entity_id=str(admin_user.id),
            new_state="APPROVED",
            request_id="startup-bootstrap",
            detail="Initial administrator provisioned from environment secret.",
        )
    )
    session.commit()
    return admin_user


@router.post("/auth/signup", status_code=status.HTTP_201_CREATED, summary="Register role account and send email verification OTP")
async def signup(
    body: SignupBody,
    request: Request,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "auth_signup", limit_per_min=10)
    settings: Settings = request.app.state.settings
    role = body.role.strip().lower()
    if role == "admin":
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="ADMIN_SELF_SIGNUP_FORBIDDEN",
            message="Administrator accounts cannot be self-registered.",
        )
    if role not in SELF_REGISTER_ROLES:
        raise AppError(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            code="INVALID_SIGNUP_ROLE",
            message="Choose a valid role: donor, receiver, volunteer, or safety_reviewer.",
        )

    email = _normalize_email(body.email)
    if "@" not in email:
        raise AppError(status_code=422, code="INVALID_EMAIL", message="Please provide a valid email address.")

    if role in {"donor", "receiver"} and (not body.organisation_name or not body.address):
        raise AppError(
            status_code=422,
            code="ORG_DETAILS_REQUIRED",
            message="Organisation name and address are required for Donor and Receiver accounts.",
        )

    existing = session.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing is not None and existing.email_verified:
        session.add(
            AuditEvent(
                actor_user_id=None,
                actor_role="anonymous",
                action="SIGNUP_DUPLICATE_BLOCKED",
                entity_type="user",
                entity_id=email,
                request_id=getattr(request.state, "request_id", "unknown"),
                detail="Duplicate verified-email signup blocked without exposing account status.",
            )
        )
        session.commit()
        return {
            "requires_email_verification": True,
            "message": "If this email is eligible, a 6-digit verification code has been sent.",
            "expires_in_seconds": 300,
        }

    initial_approval = "APPROVED" if role == "donor" else "PENDING"
    if existing is None:
        user = User(
            email=email,
            phone=body.phone.strip() if body.phone else None,
            full_name=body.full_name.strip(),
            role=role,
            password_hash=hash_password(body.password),
            email_verified=False,
            approval_status=initial_approval,
            vehicle_type=body.vehicle_type.strip() if body.vehicle_type else None,
            service_area=body.service_area.strip() if body.service_area else None,
            license_ref=body.license_ref.strip() if body.license_ref else None,
            is_synthetic=False,
        )
        session.add(user)
        session.flush()

        if role in {"donor", "receiver"} and body.organisation_name and body.address:
            org = Organisation(
                name=body.organisation_name.strip(),
                role=role,
                verification_status="PENDING",
                address=body.address.strip(),
                license_ref=body.license_ref.strip() if body.license_ref else None,
                contact_name=body.full_name.strip(),
                contact_email=email,
                storage_capabilities=body.storage_capabilities or ["HOT_HELD"],
                dietary_supported=["VEG"],
                is_synthetic=False,
            )
            session.add(org)
            session.flush()
            session.add(Membership(user_id=user.id, organisation_id=org.id, role=role))
            if role == "donor":
                session.add(DonorProfile(organisation_id=org.id))
    else:
        # Refresh unverified draft signup safely.
        user = existing
        user.full_name = body.full_name.strip()
        user.password_hash = hash_password(body.password)
        user.role = role
        user.approval_status = initial_approval

    code = _create_otp_challenge(session, email, "VERIFY_EMAIL", settings)
    session.add(
        AuditEvent(
            actor_user_id=user.id,
            actor_role=role,
            action="USER_SIGNED_UP",
            entity_type="user",
            entity_id=str(user.id),
            new_state=initial_approval,
            request_id=getattr(request.state, "request_id", "unknown"),
            detail=f"Role={role} registered; awaiting email verification.",
        )
    )
    session.commit()

    delivery = await deliver_otp(email, code, settings)
    resp: dict[str, object] = {
        "requires_email_verification": True,
        "approval_status": initial_approval,
        "provider": delivery.provider,
        "message": "Verification code sent. Verify your email within 5 minutes.",
        "expires_in_seconds": 300,
    }
    if delivery.mock_otp_preview is not None:
        resp["mock_otp_preview"] = delivery.mock_otp_preview
        resp["mock_warning"] = "MOCK OTP ENABLED FOR LOCAL/DEMO ONLY"
    return resp


@router.post("/auth/verify-email", summary="Verify 6-digit email confirmation OTP and establish session")
async def verify_email(
    body: VerifyEmailBody,
    request: Request,
    response: Response,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "auth_verify_email", limit_per_min=15)
    settings: Settings = request.app.state.settings
    email = _normalize_email(body.email)

    _verify_otp_challenge(
        session, identifier=email, purpose="VERIFY_EMAIL", otp_code=body.otp_code, settings=settings
    )
    user = session.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        raise AppError(status_code=401, code="OTP_NOT_FOUND", message="Invalid or expired verification code.")

    user.email_verified = True
    payload = _issue_session_cookies(response=response, session=session, user=user, settings=settings)
    session.add(
        AuditEvent(
            actor_user_id=user.id,
            actor_role=user.role,
            action="EMAIL_VERIFIED",
            entity_type="user",
            entity_id=str(user.id),
            new_state=user.approval_status,
            request_id=getattr(request.state, "request_id", "unknown"),
            detail="Email ownership verified.",
        )
    )
    session.commit()
    return payload


@router.post("/auth/verify-email/resend", summary="Resend 6-digit email verification OTP")
async def resend_verify_email_otp(
    body: ResendVerifyEmailBody,
    request: Request,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "auth_verify_email_resend", limit_per_min=5)
    settings: Settings = request.app.state.settings
    email = _normalize_email(body.email)
    now = datetime.now(UTC)

    user = session.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None or user.email_verified:
        return {
            "delivered": True,
            "message": "If your account is awaiting verification, a fresh verification code has been sent.",
            "expires_in_seconds": 300,
        }

    session.execute(
        update(OTPChallenge)
        .where(
            OTPChallenge.identifier == email,
            OTPChallenge.purpose == "VERIFY_EMAIL",
            OTPChallenge.used_at.is_(None),
        )
        .values(used_at=now)
    )
    code = _create_otp_challenge(session, email, "VERIFY_EMAIL", settings)
    session.add(
        AuditEvent(
            actor_user_id=user.id,
            actor_role=user.role,
            action="EMAIL_VERIFICATION_RESENT",
            entity_type="user",
            entity_id=str(user.id),
            request_id=getattr(request.state, "request_id", "unknown"),
            detail="Verification OTP resent.",
        )
    )
    session.commit()

    delivery = await deliver_otp(email, code, settings)
    resp: dict[str, object] = {
        "delivered": delivery.delivered,
        "provider": delivery.provider,
        "message": (
            "Fresh verification code sent. Verify your email within 5 minutes."
            if delivery.delivered
            else "Could not deliver email right now. Check Resend domain/email settings."
        ),
        "expires_in_seconds": 300,
    }
    if delivery.mock_otp_preview is not None:
        resp["mock_otp_preview"] = delivery.mock_otp_preview
        resp["mock_warning"] = "MOCK OTP ENABLED FOR LOCAL/DEMO ONLY"
    return resp


@router.post("/auth/login", summary="Authenticate using email + password")
async def password_login(
    body: PasswordLoginBody,
    request: Request,
    response: Response,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "auth_login", limit_per_min=15)
    settings: Settings = request.app.state.settings
    email = _normalize_email(body.email)
    now = datetime.now(UTC)

    user = session.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        # Constant-work dummy hash check prevents email-existence timing leaks.
        verify_password(body.password, None)
        raise AppError(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_CREDENTIALS",
            message="Invalid email or password.",
        )

    if user.locked_until is not None:
        locked_until = user.locked_until if user.locked_until.tzinfo else user.locked_until.replace(tzinfo=UTC)
        if locked_until > now:
            raise AppError(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                code="ACCOUNT_LOCKED",
                message="Too many failed login attempts. Try again in 15 minutes or reset your password.",
            )

    if not user.is_active or not verify_password(body.password, user.password_hash):
        user.failed_login_attempts += 1
        session.add(
            AuditEvent(
                actor_user_id=user.id,
                actor_role=user.role,
                action="PASSWORD_LOGIN_FAILED",
                entity_type="user",
                entity_id=str(user.id),
                request_id=getattr(request.state, "request_id", "unknown"),
                detail=f"Failed password attempt #{user.failed_login_attempts}.",
            )
        )
        if user.failed_login_attempts >= 5:
            user.locked_until = now + timedelta(minutes=15)
            session.add(
                AuditEvent(
                    actor_user_id=user.id,
                    actor_role=user.role,
                    action="AUTH_LOCKOUT",
                    entity_type="user",
                    entity_id=str(user.id),
                    request_id=getattr(request.state, "request_id", "unknown"),
                    detail="Account locked for 15 minutes after 5 failed password attempts.",
                )
            )
        session.commit()
        raise AppError(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_CREDENTIALS",
            message="Invalid email or password.",
        )

    if not user.email_verified:
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="EMAIL_NOT_VERIFIED",
            message="Please verify your email address before signing in.",
        )

    user.failed_login_attempts = 0
    user.locked_until = None
    payload = _issue_session_cookies(response=response, session=session, user=user, settings=settings)
    session.add(
        AuditEvent(
            actor_user_id=user.id,
            actor_role=user.role,
            action="PASSWORD_LOGIN_VERIFIED",
            entity_type="user",
            entity_id=str(user.id),
            new_state="AUTHENTICATED",
            request_id=getattr(request.state, "request_id", "unknown"),
            detail="Email and password verified.",
        )
    )
    session.commit()
    return payload


@router.post("/auth/otp/request", summary="Request single-use 6-digit login OTP (no user enumeration)")
async def request_otp(
    body: OTPRequestBody,
    request: Request,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "otp_request", limit_per_min=10)
    settings: Settings = request.app.state.settings
    identifier = _normalize_email(body.identifier)

    existing_user = session.execute(select(User).where(User.email == identifier)).scalar_one_or_none()
    resp: dict[str, object] = {
        "identifier": identifier,
        "delivered": True,
        "expires_in_seconds": 300,
        "message": "If an account exists for this email, a 6-digit login code has been sent.",
    }
    if existing_user is not None and existing_user.is_active:
        otp_code = _create_otp_challenge(session, identifier, "LOGIN", settings)
        session.commit()
        delivery = await deliver_otp(identifier, otp_code, settings)
        resp["provider"] = delivery.provider
        if delivery.mock_otp_preview is not None:
            resp["mock_otp_preview"] = delivery.mock_otp_preview
            resp["mock_warning"] = "MOCK OTP ENABLED FOR LOCAL/DEMO ONLY"
    return resp


@router.post("/auth/otp/verify", summary="Verify single-use login OTP and issue session")
async def verify_otp(
    body: OTPVerifyBody,
    request: Request,
    response: Response,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "otp_verify", limit_per_min=15)
    settings: Settings = request.app.state.settings
    identifier = _normalize_email(body.identifier)

    _verify_otp_challenge(
        session, identifier=identifier, purpose="LOGIN", otp_code=body.otp_code, settings=settings
    )
    user = session.execute(select(User).where(User.email == identifier)).scalar_one_or_none()
    if user is None or not user.is_active:
        raise AppError(status_code=401, code="OTP_NOT_FOUND", message="Invalid or expired verification code.")

    user.email_verified = True
    payload = _issue_session_cookies(response=response, session=session, user=user, settings=settings)
    session.add(
        AuditEvent(
            actor_user_id=user.id,
            actor_role=user.role,
            action="OTP_LOGIN_VERIFIED",
            entity_type="user",
            entity_id=str(user.id),
            new_state="AUTHENTICATED",
            request_id=getattr(request.state, "request_id", "unknown"),
            detail="Email OTP verified and session issued.",
        )
    )
    session.commit()
    return payload


@router.post("/auth/refresh", summary="Rotate refresh token cookie with reuse detection")
async def refresh_session(
    request: Request,
    response: Response,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "auth_refresh", limit_per_min=30)
    settings: Settings = request.app.state.settings
    raw_refresh = request.cookies.get("annasetu_refresh")
    if not raw_refresh:
        raise AppError(status_code=401, code="REFRESH_MISSING", message="No refresh session found.")
    verify_csrf_double_submit(request)

    token_hash = hash_secret_token(raw_refresh, settings.TOKEN_PEPPER)
    row = session.execute(select(RefreshToken).where(RefreshToken.token_hash == token_hash)).scalar_one_or_none()
    if row is None:
        _clear_session_cookies(response, settings)
        raise AppError(status_code=401, code="INVALID_REFRESH_TOKEN", message="Invalid refresh session.")

    now = datetime.now(UTC)
    if row.used_at is not None or row.revoked_at is not None:
        # Refresh token reuse detected -> revoke entire token family immediately!
        session.execute(
            update(RefreshToken)
            .where(RefreshToken.family_id == row.family_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        session.add(
            AuditEvent(
                actor_user_id=row.user_id,
                actor_role="system",
                action="REFRESH_TOKEN_REUSE_DETECTED",
                entity_type="refresh_family",
                entity_id=str(row.family_id),
                request_id=getattr(request.state, "request_id", "unknown"),
                detail="Revoked refresh token family after replay attempt.",
            )
        )
        session.commit()
        _clear_session_cookies(response, settings)
        raise AppError(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="TOKEN_REUSE_DETECTED",
            message="Session invalidated for security. Please sign in again.",
        )

    exp = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=UTC)
    if exp < now:
        _clear_session_cookies(response, settings)
        raise AppError(status_code=401, code="REFRESH_EXPIRED", message="Session expired. Please sign in again.")

    user = session.get(User, row.user_id)
    if user is None or not user.is_active:
        _clear_session_cookies(response, settings)
        raise AppError(status_code=401, code="USER_INACTIVE", message="User account inactive.")

    row.used_at = now
    payload = _issue_session_cookies(
        response=response, session=session, user=user, settings=settings, family_id=row.family_id
    )
    session.commit()
    return payload


@router.post("/auth/logout", summary="Revoke refresh family and clear auth cookies")
async def logout(
    request: Request,
    response: Response,
    session: Session = Depends(db_session),
) -> dict[str, bool]:
    settings: Settings = request.app.state.settings
    raw_refresh = request.cookies.get("annasetu_refresh")
    if raw_refresh or request.cookies.get("annasetu_access"):
        verify_csrf_double_submit(request)
    if raw_refresh:
        token_hash = hash_secret_token(raw_refresh, settings.TOKEN_PEPPER)
        row = session.execute(select(RefreshToken).where(RefreshToken.token_hash == token_hash)).scalar_one_or_none()
        if row is not None:
            now = datetime.now(UTC)
            session.execute(
                update(RefreshToken)
                .where(RefreshToken.family_id == row.family_id, RefreshToken.revoked_at.is_(None))
                .values(revoked_at=now)
            )
            session.add(
                AuditEvent(
                    actor_user_id=row.user_id,
                    actor_role="user",
                    action="USER_LOGOUT",
                    entity_type="refresh_family",
                    entity_id=str(row.family_id),
                    request_id=getattr(request.state, "request_id", "unknown"),
                    detail="Session logged out and refresh tokens revoked.",
                )
            )
            session.commit()
    _clear_session_cookies(response, settings)
    return {"logged_out": True}


@router.post("/auth/password/forgot", summary="Request password reset OTP (no user enumeration)")
async def forgot_password(
    body: ForgotPasswordBody,
    request: Request,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "auth_forgot_password", limit_per_min=8)
    settings: Settings = request.app.state.settings
    email = _normalize_email(body.email)
    user = session.execute(select(User).where(User.email == email)).scalar_one_or_none()
    resp: dict[str, object] = {
        "message": "If an account exists for this email, a password reset code has been sent.",
        "expires_in_seconds": 300,
    }
    if user is not None and user.is_active:
        code = _create_otp_challenge(session, email, "RESET_PASSWORD", settings)
        session.commit()
        delivery = await deliver_otp(email, code, settings)
        if delivery.mock_otp_preview is not None:
            resp["mock_otp_preview"] = delivery.mock_otp_preview
    return resp


@router.post("/auth/password/reset", summary="Reset password with 6-digit single-use OTP")
async def reset_password(
    body: ResetPasswordBody,
    request: Request,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "auth_reset_password", limit_per_min=10)
    settings: Settings = request.app.state.settings
    email = _normalize_email(body.email)

    _verify_otp_challenge(
        session, identifier=email, purpose="RESET_PASSWORD", otp_code=body.otp_code, settings=settings
    )
    user = session.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        raise AppError(status_code=401, code="OTP_NOT_FOUND", message="Invalid or expired reset code.")

    now = datetime.now(UTC)
    user.password_hash = hash_password(body.new_password)
    user.failed_login_attempts = 0
    user.locked_until = None
    session.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=now)
    )
    session.add(
        AuditEvent(
            actor_user_id=user.id,
            actor_role=user.role,
            action="PASSWORD_RESET",
            entity_type="user",
            entity_id=str(user.id),
            request_id=getattr(request.state, "request_id", "unknown"),
            detail="Password reset completed and active refresh sessions revoked.",
        )
    )
    session.commit()
    return {"reset": True, "message": "Password updated. You can now sign in."}


@router.get("/auth/me", summary="Current authenticated actor (authoritative server profile)")
async def get_me(
    request: Request,
    actor: ActorContext = Depends(get_current_actor),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    settings: Settings = request.app.state.settings
    org_status: str | None = None
    if actor.organisation_id is not None:
        org = session.get(Organisation, actor.organisation_id)
        org_status = org.verification_status if org else None
    return {
        "user_id": str(actor.user_id),
        "email": actor.email,
        "full_name": actor.full_name,
        "role": actor.role,
        "email_verified": actor.email_verified,
        "approval_status": actor.approval_status,
        "organisation_id": str(actor.organisation_id) if actor.organisation_id else None,
        "org_verification_status": org_status,
        "is_synthetic": actor.is_synthetic,
        "demo_enabled": settings.APP_ENV != "production",
    }


@router.get("/auth/demo-accounts", summary="List local-only demo accounts (disabled in production)")
async def list_demo_accounts(request: Request) -> dict[str, object]:
    settings: Settings = request.app.state.settings
    if settings.APP_ENV == "production":
        return {"demo_enabled": False, "accounts": []}
    return {"demo_enabled": True, "accounts": list(LOCAL_DEMO_ACCOUNTS)}


@router.post("/auth/demo-login", summary="Sign in with a local-only demo role (disabled in production)")
async def demo_login(
    body: DemoLoginBody,
    request: Request,
    response: Response,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "auth_demo_login", limit_per_min=30)
    settings: Settings = request.app.state.settings
    if settings.APP_ENV == "production":
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="DEMO_DISABLED_IN_PRODUCTION",
            message="Demo accounts are disabled in production.",
        )

    account = next((a for a in LOCAL_DEMO_ACCOUNTS if a["role"] == body.role), None)
    if account is None:
        raise AppError(status_code=404, code="DEMO_NOT_FOUND", message="Demo account not found.")

    user = session.execute(select(User).where(User.email == account["email"])).scalar_one_or_none()
    if user is None:
        raise AppError(
            status_code=404,
            code="DEMO_NOT_SEEDED",
            message="Local demo accounts have not been seeded yet.",
        )

    payload = _issue_session_cookies(response=response, session=session, user=user, settings=settings)
    session.add(
        AuditEvent(
            actor_user_id=user.id,
            actor_role=user.role,
            action="LOCAL_DEMO_LOGIN",
            entity_type="user",
            entity_id=str(user.id),
            request_id=getattr(request.state, "request_id", "unknown"),
            detail=f"Local-only demo login for role={user.role}.",
        )
    )
    session.commit()
    return payload


@router.post(
    "/auth/admin/bootstrap",
    status_code=status.HTTP_201_CREATED,
    summary="One-time initial Admin setup protected by ADMIN_BOOTSTRAP_SECRET",
)
async def bootstrap_first_admin(
    body: AdminBootstrapBody,
    request: Request,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "auth_admin_bootstrap", limit_per_min=5)
    settings: Settings = request.app.state.settings
    if not settings.ADMIN_BOOTSTRAP_SECRET:
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="BOOTSTRAP_DISABLED",
            message="Admin bootstrap secret is not configured.",
        )
    if not hmac.compare_digest(body.bootstrap_secret, settings.ADMIN_BOOTSTRAP_SECRET):
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="INVALID_BOOTSTRAP_SECRET",
            message="Invalid bootstrap secret.",
        )

    existing_admin = session.execute(
        select(User.id).where(User.role == "admin", User.is_synthetic.is_(False))
    ).first()
    if existing_admin is not None:
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="ADMIN_ALREADY_EXISTS",
            message="Primary administrator already exists. Additional admins must be invited by an Admin.",
        )

    email = _normalize_email(body.email)
    user = User(
        email=email,
        full_name=body.full_name.strip(),
        role="admin",
        password_hash=hash_password(body.password),
        email_verified=True,
        approval_status="APPROVED",
        is_active=True,
        is_synthetic=False,
    )
    session.add(user)
    session.flush()
    session.add(
        AuditEvent(
            actor_user_id=user.id,
            actor_role="admin",
            action="ADMIN_BOOTSTRAPPED",
            entity_type="user",
            entity_id=str(user.id),
            new_state="APPROVED",
            request_id=getattr(request.state, "request_id", "unknown"),
            detail=f"Initial real admin {email} created via one-time secret.",
        )
    )
    session.commit()
    return {"id": str(user.id), "email": user.email, "role": "admin", "approval_status": "APPROVED"}


@router.post("/admin/admins", status_code=status.HTTP_201_CREATED, summary="Admin creates another Admin")
async def create_admin_user(
    body: CreateAdminBody,
    request: Request,
    actor: ActorContext = Depends(require_roles("admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    email = _normalize_email(body.email)
    existing = session.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing is not None:
        raise AppError(status_code=409, code="USER_EXISTS", message="A user with this email already exists.")

    new_admin = User(
        email=email,
        full_name=body.full_name.strip(),
        role="admin",
        password_hash=hash_password(body.password),
        email_verified=True,
        approval_status="APPROVED",
        is_active=True,
        is_synthetic=False,
    )
    session.add(new_admin)
    session.flush()
    session.add(
        AuditEvent(
            actor_user_id=actor.user_id,
            actor_role=actor.role,
            action="ADMIN_CREATED",
            entity_type="user",
            entity_id=str(new_admin.id),
            new_state="APPROVED",
            request_id=getattr(request.state, "request_id", "unknown"),
            detail=f"Admin {actor.email} provisioned admin {email}.",
        )
    )
    session.commit()
    return {"id": str(new_admin.id), "email": new_admin.email, "role": new_admin.role}


@router.get("/admin/users", summary="Admin lists all user accounts and approval statuses")
async def list_users_for_admin(
    actor: ActorContext = Depends(require_roles("admin")),
    session: Session = Depends(db_session),
) -> list[dict[str, object]]:
    users = list(session.execute(select(User).order_by(User.created_at.desc())).scalars())
    results: list[dict[str, object]] = []
    for u in users:
        mem = session.execute(select(Membership).where(Membership.user_id == u.id)).scalar_one_or_none()
        org = session.get(Organisation, mem.organisation_id) if mem else None
        results.append(
            {
                "id": str(u.id),
                "email": u.email,
                "full_name": u.full_name,
                "role": u.role,
                "email_verified": u.email_verified,
                "approval_status": u.approval_status,
                "is_active": u.is_active,
                "is_synthetic": u.is_synthetic,
                "organisation_id": str(org.id) if org else None,
                "organisation_name": org.name if org else None,
                "org_verification_status": org.verification_status if org else None,
            }
        )
    return results


@router.post("/admin/users/{user_id}/approve", summary="Admin approves, rejects, or suspends a user")
async def update_user_approval(
    user_id: uuid.UUID,
    body: ApproveUserBody,
    request: Request,
    actor: ActorContext = Depends(require_roles("admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    target = session.get(User, user_id)
    if target is None:
        raise AppError(status_code=404, code="USER_NOT_FOUND", message="User not found.")
    if target.id == actor.user_id and body.approval_status != "APPROVED":
        raise AppError(
            status_code=400, code="CANNOT_SUSPEND_SELF", message="Administrators cannot suspend themselves."
        )

    prev = target.approval_status
    target.approval_status = body.approval_status

    mem = session.execute(select(Membership).where(Membership.user_id == target.id)).scalar_one_or_none()
    if mem is not None:
        org = session.get(Organisation, mem.organisation_id)
        if org is not None:
            org.verification_status = "VERIFIED" if body.approval_status == "APPROVED" else "SUSPENDED"
    elif target.role == "volunteer" and body.approval_status == "APPROVED":
        vol_org = Organisation(
            name=f"{target.full_name} Transport",
            role="volunteer",
            verification_status="VERIFIED",
            address=target.service_area or "Jaipur",
            license_ref=target.license_ref,
            contact_name=target.full_name,
            contact_email=target.email,
            storage_capabilities=["HOT_HELD"],
            dietary_supported=["VEG", "NON_VEG"],
            is_synthetic=False,
        )
        session.add(vol_org)
        session.flush()
        session.add(Membership(user_id=target.id, organisation_id=vol_org.id, role="volunteer"))
        session.add(
            TransportCapacity(
                partner_org_id=vol_org.id,
                driver_user_id=target.id,
                mode="VOLUNTEER",
                vehicle_type=target.vehicle_type or "Two-Wheeler / EV",
                max_portions=120,
                supports_hot=True,
                supports_chilled=False,
                available=True,
                shift_active=True,
                training_completed=True,
                estimated_rate_paise=0,
                is_synthetic=False,
            )
        )

    session.add(
        AuditEvent(
            actor_user_id=actor.user_id,
            actor_role=actor.role,
            action=f"USER_{body.approval_status}",
            entity_type="user",
            entity_id=str(target.id),
            previous_state=prev,
            new_state=body.approval_status,
            request_id=getattr(request.state, "request_id", "unknown"),
            detail=body.note or f"Admin set {target.email} approval_status={body.approval_status}",
        )
    )
    session.commit()
    return {
        "id": str(target.id),
        "email": target.email,
        "role": target.role,
        "approval_status": target.approval_status,
    }


@router.post(
    "/organisations", status_code=status.HTTP_201_CREATED, summary="Register organisation (enters PENDING)"
)
async def create_organisation(
    body: CreateOrganisationBody,
    request: Request,
    actor: ActorContext = Depends(get_verified_actor),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    if actor.role != "admin" and body.role != actor.role:
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="ROLE_MISMATCH",
            message="Organisation role must match your verified account role.",
        )
    settings: Settings = request.app.state.settings
    org = Organisation(
        name=body.name.strip(),
        role=body.role,
        verification_status="PENDING",
        address=body.address.strip(),
        license_ref=body.license_ref,
        contact_name=body.contact_name.strip(),
        contact_email=actor.email,
        lat=body.lat,
        lng=body.lng,
        storage_capabilities=body.storage_capabilities,
        dietary_supported=body.dietary_supported,
        is_synthetic=body.is_synthetic,
    )
    session.add(org)
    session.flush()

    session.add(Membership(user_id=actor.user_id, organisation_id=org.id, role=body.role))
    if body.role == "donor":
        session.add(DonorProfile(organisation_id=org.id))
    session.add(
        AuditEvent(
            actor_user_id=actor.user_id,
            actor_role=actor.role,
            action="ORG_REGISTERED",
            entity_type="organisation",
            entity_id=str(org.id),
            new_state="PENDING",
            request_id=getattr(request.state, "request_id", "unknown"),
            detail=f"Registered {org.name}",
        )
    )
    new_token = issue_access_token(
        user_id=actor.user_id,
        email=actor.email,
        role=body.role,
        organisation_id=org.id,
        settings=settings,
    )
    session.commit()
    return {
        "organisation": {
            "id": str(org.id),
            "name": org.name,
            "role": org.role,
            "verification_status": org.verification_status,
            "is_synthetic": org.is_synthetic,
        },
        "access_token": new_token,
    }


@router.post("/organisations/{org_id}/verify", summary="Admin verifies or suspends an organisation")
async def verify_organisation(
    org_id: uuid.UUID,
    body: VerifyOrganisationBody,
    request: Request,
    actor: ActorContext = Depends(require_roles("admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    org = session.get(Organisation, org_id)
    if org is None:
        raise AppError(status_code=404, code="ORG_NOT_FOUND", message="Organisation not found.")
    prev = org.verification_status
    org.verification_status = body.status

    profile = session.execute(
        select(DonorProfile).where(DonorProfile.organisation_id == org.id)
    ).scalar_one_or_none()
    if profile is not None:
        profile.is_suspended = body.status == "SUSPENDED"

    session.add(
        AuditEvent(
            actor_user_id=actor.user_id,
            actor_role=actor.role,
            action=f"ORG_{body.status}",
            entity_type="organisation",
            entity_id=str(org.id),
            previous_state=prev,
            new_state=body.status,
            request_id=getattr(request.state, "request_id", "unknown"),
            detail=f"Admin set {org.name} to {body.status}",
        )
    )
    session.commit()
    return {"id": str(org.id), "verification_status": org.verification_status}


@router.get("/organisations", summary="List organisations (Admin sees all; verified partner sees own org)")
async def list_organisations(
    actor: ActorContext = Depends(require_roles("admin", "donor", "receiver", "volunteer")),
    session: Session = Depends(db_session),
) -> list[dict[str, object]]:
    if actor.role == "admin":
        orgs = list(session.execute(select(Organisation)).scalars())
    elif actor.organisation_id is not None:
        org = session.get(Organisation, actor.organisation_id)
        orgs = [org] if org is not None else []
    else:
        orgs = []

    return [
        {
            "id": str(o.id),
            "name": o.name,
            "role": o.role,
            "verification_status": o.verification_status,
            "is_synthetic": o.is_synthetic,
        }
        for o in orgs
    ]
