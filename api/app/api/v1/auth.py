"""Authentication, OTP verification, and organisation onboarding endpoints."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import (
    ActorContext,
    db_session,
    enforce_rate_limit,
    generate_numeric_otp,
    get_current_actor,
    hash_secret_token,
    issue_access_token,
    require_roles,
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
    User,
)
from app.services.otp import deliver_otp

router = APIRouter(tags=["Auth & Organisations"])


class OTPRequestBody(BaseModel):
    identifier: str = Field(min_length=3, max_length=255)
    full_name: str = Field(default="AnnaSetu User", min_length=1, max_length=160)


class OTPVerifyBody(BaseModel):
    identifier: str = Field(min_length=3, max_length=255)
    otp_code: str = Field(min_length=4, max_length=12)


class CreateOrganisationBody(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    role: str = Field(pattern="^(donor|receiver|volunteer|sponsor)$")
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


@router.post("/auth/otp/request", summary="Request single-use login OTP")
async def request_otp(
    body: OTPRequestBody,
    request: Request,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "otp_request", limit_per_min=15)
    settings: Settings = request.app.state.settings
    identifier = body.identifier.strip().lower()

    otp_code = generate_numeric_otp(6)
    challenge = OTPChallenge(
        identifier=identifier,
        otp_hash=hash_secret_token(otp_code, settings.TOKEN_PEPPER),
        expires_at=datetime.now(UTC) + timedelta(minutes=5),
    )
    session.add(challenge)

    existing_user = session.execute(select(User).where(User.email == identifier)).scalar_one_or_none()
    if existing_user is None:
        session.add(User(email=identifier, full_name=body.full_name.strip(), is_synthetic=False))
    session.commit()

    delivery = await deliver_otp(identifier, otp_code, settings)
    resp: dict[str, object] = {
        "identifier": identifier,
        "provider": delivery.provider,
        "delivered": delivery.delivered,
        "expires_in_seconds": 300,
    }
    if delivery.mock_otp_preview is not None:
        resp["mock_otp_preview"] = delivery.mock_otp_preview
        resp["mock_warning"] = "MOCK OTP ENABLED FOR LOCAL/DEMO ONLY"
    return resp


@router.post("/auth/otp/verify", summary="Verify single-use OTP and issue JWT")
async def verify_otp(
    body: OTPVerifyBody,
    request: Request,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "otp_verify", limit_per_min=20)
    settings: Settings = request.app.state.settings
    identifier = body.identifier.strip().lower()
    now = datetime.now(UTC)

    challenge = session.execute(
        select(OTPChallenge)
        .where(OTPChallenge.identifier == identifier, OTPChallenge.used_at.is_(None))
        .order_by(OTPChallenge.created_at.desc())
    ).scalar_one_or_none()

    if challenge is None:
        raise AppError(status_code=401, code="OTP_NOT_FOUND", message="No active OTP challenge found.")

    exp = challenge.expires_at if challenge.expires_at.tzinfo else challenge.expires_at.replace(tzinfo=UTC)
    if exp < now:
        raise AppError(status_code=401, code="OTP_EXPIRED", message="OTP has expired.")

    if challenge.attempts >= 5:
        raise AppError(
            status_code=429, code="OTP_ATTEMPTS_EXCEEDED", message="Too many invalid OTP attempts."
        )

    if not verify_secret_token(body.otp_code.strip(), challenge.otp_hash, settings.TOKEN_PEPPER):
        challenge.attempts += 1
        session.commit()
        raise AppError(status_code=401, code="INVALID_OTP", message="Invalid OTP code.")

    challenge.used_at = now
    user = session.execute(select(User).where(User.email == identifier)).scalar_one()
    membership = session.execute(select(Membership).where(Membership.user_id == user.id)).scalar_one_or_none()

    role = membership.role if membership else "donor"
    org_id = membership.organisation_id if membership else None
    token = issue_access_token(
        user_id=user.id,
        email=user.email,
        role=role,
        organisation_id=org_id,
        settings=settings,
    )
    session.add(
        AuditEvent(
            actor_user_id=user.id,
            actor_role=role,
            action="OTP_LOGIN_VERIFIED",
            entity_type="user",
            entity_id=str(user.id),
            new_state="AUTHENTICATED",
            request_id=getattr(request.state, "request_id", "unknown"),
            detail="Email OTP verified and access token issued.",
        )
    )
    session.commit()
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": str(user.id),
            "email": user.email,
            "role": role,
            "organisation_id": str(org_id) if org_id else None,
        },
    }


@router.get("/auth/me", summary="Current authenticated actor")
async def get_me(actor: ActorContext = Depends(get_current_actor)) -> dict[str, object]:
    return {
        "user_id": str(actor.user_id),
        "email": actor.email,
        "role": actor.role,
        "organisation_id": str(actor.organisation_id) if actor.organisation_id else None,
    }


@router.post(
    "/organisations", status_code=status.HTTP_201_CREATED, summary="Register organisation (enters PENDING)"
)
async def create_organisation(
    body: CreateOrganisationBody,
    request: Request,
    actor: ActorContext = Depends(get_current_actor),
    session: Session = Depends(db_session),
) -> dict[str, object]:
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


@router.get("/organisations", summary="List organisations (scoped for non-admins)")
async def list_organisations(
    actor: ActorContext = Depends(get_current_actor),
    session: Session = Depends(db_session),
) -> list[dict[str, object]]:
    if actor.role in {"admin", "safety_reviewer"}:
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
