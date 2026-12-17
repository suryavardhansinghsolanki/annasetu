"""Donation submission, private photo evidence, safety review, planning, and recall routes."""

from __future__ import annotations

import re
import secrets
import uuid
from datetime import UTC, datetime
from pathlib import Path

from fastapi import APIRouter, Depends, File, Header, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import (
    ActorContext,
    db_session,
    enforce_org_ownership,
    require_roles,
)
from app.core.config import SAFETY_DISCLAIMER, Settings
from app.core.errors import AppError
from app.db.models import (
    Allocation,
    AuditEvent,
    CheckpointRecord,
    Donation,
    DonorProfile,
    IdempotencyRecord,
    Organisation,
    PassportEvent,
    RecallRecord,
    SafetyReviewRecord,
    SafetyRuleConfigRecord,
    ScreeningResultRecord,
    TransportJob,
)
from app.services.matching import plan_and_reserve_batch
from app.services.screening import (
    DEFAULT_RULES_CONFIG,
    DEFAULT_WEIGHTS_CONFIG,
    evaluate_donation_screening,
)
from app.services.storage import store_private_evidence, verify_local_evidence_signature

router = APIRouter(tags=["Donations & Safety"])
_EVIDENCE_STORAGE_KEY_RE = re.compile(r"^[0-9a-f]{32}\.(jpg|png|webp)$")


class CreateDonationBody(BaseModel):
    food_name: str = Field(min_length=2, max_length=200)
    category: str = Field(pattern="^(COOKED_STAPLES|HIGH_RISK_COOKED|BAKERY_DRY|PACKAGED_SEALED)$")
    dietary: str = Field(pattern="^(VEG|NON_VEG)$")
    total_portions: int = Field(gt=0, le=5000)
    unit: str = Field(default="portions", max_length=32)
    prep_at: datetime
    declared_use_by: datetime
    pickup_window_end: datetime
    storage_class: str = Field(pattern="^(HOT_HELD|CHILLED|AMBIENT|FROZEN)$")
    handling_history: str = Field(default="", max_length=1000)
    already_served: bool = False
    allergens_declared: bool = True
    allergens_list: list[str] = Field(default_factory=list)
    temperature_celsius: float | None = None
    photo_storage_key: str | None = None
    photo_hash: str | None = None
    donor_declaration: bool = True
    lat: float | None = None
    lng: float | None = None


class ReviewBody(BaseModel):
    decision: str = Field(pattern="^(APPROVE|REJECT|HOLD)$")
    note: str = Field(default="", max_length=500)


class RecallBody(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class CheckpointBody(BaseModel):
    stage: str = Field(pattern="^(PICKUP|TRANSIT|DELIVERY)$")
    measured_celsius: float
    note: str = Field(default="", max_length=300)


def _get_active_rules_and_weights(session: Session) -> tuple[dict[str, object], dict[str, float]]:
    cfg = session.execute(
        select(SafetyRuleConfigRecord).where(SafetyRuleConfigRecord.is_active.is_(True))
    ).scalar_one_or_none()
    if cfg is None:
        return dict(DEFAULT_RULES_CONFIG), dict(DEFAULT_WEIGHTS_CONFIG)
    return cfg.rules_json, cfg.weights_json


@router.post(
    "/donations",
    status_code=status.HTTP_201_CREATED,
    summary="Create surplus donation and run safety screening",
)
async def create_donation(
    body: CreateDonationBody,
    request: Request,
    actor: ActorContext = Depends(require_roles("donor", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    if actor.organisation_id is None:
        raise AppError(status_code=403, code="ORG_REQUIRED", message="Donor must belong to an organisation.")

    donor_org = session.get(Organisation, actor.organisation_id)
    if donor_org is None:
        raise AppError(status_code=404, code="ORG_NOT_FOUND", message="Donor organisation not found.")
    if donor_org.verification_status != "VERIFIED" and actor.role != "admin":
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="DONOR_NOT_VERIFIED",
            message="Donor organisation must be verified by an admin before posting surplus.",
        )

    profile = session.execute(
        select(DonorProfile).where(DonorProfile.organisation_id == donor_org.id)
    ).scalar_one_or_none()
    rules, _ = _get_active_rules_and_weights(session)

    dup_hash = False
    if body.photo_hash:
        existing = session.execute(select(Donation.id).where(Donation.photo_hash == body.photo_hash)).first()
        dup_hash = existing is not None

    prep_at = body.prep_at if body.prep_at.tzinfo else body.prep_at.replace(tzinfo=UTC)
    use_by = body.declared_use_by if body.declared_use_by.tzinfo else body.declared_use_by.replace(tzinfo=UTC)
    pickup_end = (
        body.pickup_window_end
        if body.pickup_window_end.tzinfo
        else body.pickup_window_end.replace(tzinfo=UTC)
    )

    eval_res = evaluate_donation_screening(
        food_name=body.food_name,
        category=body.category,
        total_portions=body.total_portions,
        prep_at=prep_at,
        declared_use_by=use_by,
        storage_class=body.storage_class,
        handling_history=body.handling_history,
        already_served=body.already_served,
        allergens_declared=body.allergens_declared,
        temperature_celsius=body.temperature_celsius,
        photo_hash=body.photo_hash,
        donor_declaration=body.donor_declaration,
        donor_verified=donor_org.verification_status == "VERIFIED",
        donor_suspended=donor_org.verification_status == "SUSPENDED"
        or (profile.is_suspended if profile else False),
        donor_violations_count=profile.violations_count if profile else 0,
        donor_normal_max_portions=profile.normal_max_portions if profile else 500,
        duplicate_photo_hash_exists=dup_hash,
        rules=rules,
    )

    donation_status = (
        "REJECTED"
        if eval_res.decision == "REJECTED"
        else "REVIEW_REQUIRED"
        if eval_res.decision == "MANUAL_REVIEW"
        else "SUBMITTED"
    )

    code = f"AS-{1000 + secrets.randbelow(9000)}"
    donation = Donation(
        code=code,
        donor_org_id=donor_org.id,
        food_name=body.food_name.strip(),
        category=body.category,
        dietary=body.dietary,
        total_portions=body.total_portions,
        remaining_portions=body.total_portions,
        unit=body.unit,
        prep_at=prep_at,
        declared_use_by=use_by,
        pickup_window_end=pickup_end,
        storage_class=body.storage_class,
        handling_history=body.handling_history,
        already_served=body.already_served,
        allergens_declared=body.allergens_declared,
        allergens_list=body.allergens_list,
        temperature_celsius=body.temperature_celsius,
        photo_storage_key=body.photo_storage_key,
        photo_hash=body.photo_hash,
        donor_declaration=body.donor_declaration,
        lat=body.lat if body.lat is not None else donor_org.lat,
        lng=body.lng if body.lng is not None else donor_org.lng,
        status=donation_status,
        is_synthetic=donor_org.is_synthetic,
    )
    session.add(donation)
    session.flush()

    session.add(
        ScreeningResultRecord(
            donation_id=donation.id,
            rule_version=eval_res.rule_version,
            decision=eval_res.decision,
            reason_codes=eval_res.reason_codes,
            reason_summary=eval_res.reason_summary,
        )
    )
    session.add(
        PassportEvent(
            donation_id=donation.id,
            event_type="DONATION_SUBMITTED",
            actor=f"{actor.role}:{actor.email}",
            summary=f"{code} submitted -> screening={eval_res.decision} ({', '.join(eval_res.reason_codes)})",
        )
    )
    session.add(
        AuditEvent(
            actor_user_id=actor.user_id,
            actor_role=actor.role,
            action="DONATION_SUBMITTED",
            entity_type="donation",
            entity_id=str(donation.id),
            new_state=donation_status,
            request_id=getattr(request.state, "request_id", "unknown"),
            detail=eval_res.reason_summary,
        )
    )
    session.commit()

    return {
        "id": str(donation.id),
        "code": donation.code,
        "status": donation.status,
        "screening": {
            "decision": eval_res.decision,
            "rule_version": eval_res.rule_version,
            "reason_codes": eval_res.reason_codes,
            "reason_summary": eval_res.reason_summary,
        },
        "safety_disclaimer": SAFETY_DISCLAIMER,
    }


@router.post("/donations/evidence", summary="Upload private food photo evidence")
async def upload_evidence(
    request: Request,
    file: UploadFile = File(...),
    actor: ActorContext = Depends(require_roles("donor", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    if actor.role != "admin":
        if actor.organisation_id is None:
            raise AppError(status_code=403, code="ORG_REQUIRED", message="Donor must belong to an organisation.")
        donor_org = session.get(Organisation, actor.organisation_id)
        if donor_org is None or donor_org.verification_status != "VERIFIED":
            raise AppError(
                status_code=status.HTTP_403_FORBIDDEN,
                code="DONOR_NOT_VERIFIED",
                message="Donor organisation must be verified before uploading evidence.",
            )
    settings: Settings = request.app.state.settings
    raw = await file.read(settings.MAX_UPLOAD_BYTES + 1)
    if len(raw) > settings.MAX_UPLOAD_BYTES:
        raise AppError(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            code="FILE_TOO_LARGE",
            message=f"Evidence image exceeds maximum size of {settings.MAX_UPLOAD_BYTES} bytes.",
        )
    stored = store_private_evidence(
        raw_bytes=raw,
        content_type=file.content_type or "",
        settings=settings,
    )
    return {
        "storage_key": stored.storage_key,
        "sha256_hash": stored.sha256_hex,
        "content_type": stored.content_type,
        "size_bytes": stored.size_bytes,
        "signed_url": stored.signed_url,
    }


@router.get("/donations/evidence/{storage_key}", summary="Fetch private photo via short-lived signed URL")
async def get_signed_evidence(
    storage_key: str,
    request: Request,
    exp: int = Query(...),
    sig: str = Query(...),
) -> FileResponse:
    settings: Settings = request.app.state.settings
    if not _EVIDENCE_STORAGE_KEY_RE.fullmatch(storage_key):
        raise AppError(status_code=400, code="INVALID_KEY", message="Invalid storage key.")
    if not verify_local_evidence_signature(storage_key, exp, sig, settings):
        raise AppError(
            status_code=403, code="INVALID_OR_EXPIRED_URL", message="Signed URL expired or invalid."
        )
    base_dir = (Path("local_storage") / "evidence").resolve()
    file_path = (base_dir / storage_key).resolve()
    if not file_path.is_relative_to(base_dir) or not file_path.exists():
        raise AppError(status_code=404, code="EVIDENCE_NOT_FOUND", message="Evidence file not found.")
    return FileResponse(path=file_path)


@router.post("/donations/{donation_id}/review", summary="Safety reviewer approves, holds, or rejects batch")
async def review_donation(
    donation_id: uuid.UUID,
    body: ReviewBody,
    request: Request,
    actor: ActorContext = Depends(require_roles("safety_reviewer", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    donation = session.get(Donation, donation_id)
    if donation is None:
        raise AppError(status_code=404, code="DONATION_NOT_FOUND", message="Donation batch not found.")

    latest_screen = session.execute(
        select(ScreeningResultRecord)
        .where(ScreeningResultRecord.donation_id == donation.id)
        .order_by(ScreeningResultRecord.created_at.desc())
    ).scalar_one_or_none()

    if body.decision == "APPROVE" and (
        donation.already_served
        or donation.status == "REJECTED"
        or (latest_screen and latest_screen.decision == "REJECTED")
    ):
        raise AppError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="UNSAFE_BATCH_CANNOT_BE_APPROVED",
            message="Hard-rejected, served, or expired batches can never be approved for distribution.",
        )

    prev = donation.status
    donation.status = (
        "ELIGIBLE" if body.decision == "APPROVE" else "HOLD" if body.decision == "HOLD" else "REJECTED"
    )
    donation.version += 1

    rule_ver = latest_screen.rule_version if latest_screen else str(DEFAULT_RULES_CONFIG["version"])
    session.add(
        SafetyReviewRecord(
            donation_id=donation.id,
            reviewer_user_id=actor.user_id,
            decision=body.decision,
            note=body.note,
            rule_version=rule_ver,
        )
    )
    session.add(
        PassportEvent(
            donation_id=donation.id,
            event_type=f"SAFETY_REVIEW_{body.decision}",
            actor=f"{actor.role}:{actor.email}",
            summary=body.note or f"Safety reviewer set {donation.status}.",
        )
    )
    session.add(
        AuditEvent(
            actor_user_id=actor.user_id,
            actor_role=actor.role,
            action=f"SAFETY_REVIEW_{body.decision}",
            entity_type="donation",
            entity_id=str(donation.id),
            previous_state=prev,
            new_state=donation.status,
            request_id=getattr(request.state, "request_id", "unknown"),
            detail=body.note,
        )
    )
    session.commit()
    return {"id": str(donation.id), "status": donation.status, "rule_version": rule_ver}


@router.post(
    "/donations/{donation_id}/plan", summary="Atomically match, split, and reserve transport + funding"
)
async def plan_donation(
    donation_id: uuid.UUID,
    request: Request,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    actor: ActorContext = Depends(require_roles("admin", "safety_reviewer")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    if not idempotency_key or not idempotency_key.strip():
        raise AppError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="IDEMPOTENCY_KEY_REQUIRED",
            message="Idempotency-Key header is required on /plan.",
        )
    idem_key = f"plan:{donation_id}:{idempotency_key.strip()}"
    existing_idem = session.execute(
        select(IdempotencyRecord).where(IdempotencyRecord.key == idem_key)
    ).scalar_one_or_none()
    if existing_idem is not None:
        return existing_idem.response_json

    donation = session.get(Donation, donation_id)
    if donation is None:
        raise AppError(status_code=404, code="DONATION_NOT_FOUND", message="Donation batch not found.")
    if donation.status not in {"ELIGIBLE", "PLANNED"}:
        raise AppError(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="BATCH_NOT_REVIEWED_ELIGIBLE",
            message=f"Batch must be ELIGIBLE before planning (current status: {donation.status}).",
        )

    settings: Settings = request.app.state.settings
    rules, weights = _get_active_rules_and_weights(session)
    req_id = getattr(request.state, "request_id", "unknown")

    outcome = plan_and_reserve_batch(
        session=session,
        donation_id=donation.id,
        actor_user_id=actor.user_id,
        actor_role=actor.role,
        request_id=req_id,
        settings=settings,
        rules=rules,
        weights=weights,
    )
    if not outcome.feasible:
        session.rollback()
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code=outcome.error_code or "NO_FEASIBLE_FUNDED_ROUTE",
            message="No eligible funded route is currently available.",
            details={"batch_id": str(donation_id)},
        )

    response_payload: dict[str, object] = {
        "batch_id": str(donation.id),
        "total_allocated": outcome.total_allocated,
        "remaining_portions": donation.remaining_portions,
        "total_reserved_paise": outcome.total_reserved_paise,
        "allocations": [
            {
                "id": str(a.id),
                "receiver_org_id": str(a.receiver_org_id),
                "allocated_portions": a.allocated_portions,
                "score": a.score,
                "status": a.status,
            }
            for a in outcome.allocations
        ],
        "jobs": [
            {
                "id": str(j.id),
                "allocation_id": str(j.allocation_id),
                "estimated_cost_paise": j.estimated_cost_paise,
                "eta_minutes": j.eta_minutes,
                "status": j.status,
            }
            for j in outcome.jobs
        ],
        "issued_tokens_dev": outcome.issued_tokens if settings.ALLOW_MOCK_OTP else [],
    }
    session.add(
        IdempotencyRecord(
            key=idem_key,
            endpoint=f"/donations/{donation_id}/plan",
            status_code=200,
            response_json=response_payload,
        )
    )
    session.commit()
    return response_payload


@router.post(
    "/donations/{donation_id}/recall", summary="Safety lead triggers recall and holds uncollected allocations"
)
async def recall_donation(
    donation_id: uuid.UUID,
    body: RecallBody,
    request: Request,
    actor: ActorContext = Depends(require_roles("safety_reviewer", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    donation = session.get(Donation, donation_id)
    if donation is None:
        raise AppError(status_code=404, code="DONATION_NOT_FOUND", message="Donation batch not found.")

    prev = donation.status
    donation.status = "RECALLED"
    donation.version += 1

    allocs = list(session.execute(select(Allocation).where(Allocation.donation_id == donation.id)).scalars())
    held_allocs = 0
    for a in allocs:
        if a.status != "DELIVERED":
            a.status = "HELD"
            held_allocs += 1

    jobs = list(
        session.execute(select(TransportJob).where(TransportJob.donation_id == donation.id)).scalars()
    )
    for j in jobs:
        if j.status != "DELIVERED":
            j.status = "HELD"

    session.add(
        RecallRecord(
            donation_id=donation.id,
            triggered_by_user_id=actor.user_id,
            reason=body.reason,
        )
    )
    session.add(
        PassportEvent(
            donation_id=donation.id,
            event_type="BATCH_RECALLED",
            actor=f"{actor.role}:{actor.email}",
            summary=f"RECALL: {body.reason}. {held_allocs} uncollected allocation(s) frozen; receivers notified.",
        )
    )
    session.add(
        AuditEvent(
            actor_user_id=actor.user_id,
            actor_role=actor.role,
            action="DONATION_RECALLED",
            entity_type="donation",
            entity_id=str(donation.id),
            previous_state=prev,
            new_state="RECALLED",
            request_id=getattr(request.state, "request_id", "unknown"),
            detail=body.reason,
        )
    )
    session.commit()
    return {"batch_id": str(donation.id), "status": "RECALLED", "held_allocations": held_allocs}


@router.post("/donations/{donation_id}/checkpoints", summary="Record manual temperature checkpoint")
async def add_checkpoint(
    donation_id: uuid.UUID,
    body: CheckpointBody,
    actor: ActorContext = Depends(require_roles("donor", "volunteer", "safety_reviewer", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    donation = session.get(Donation, donation_id)
    if donation is None:
        raise AppError(status_code=404, code="DONATION_NOT_FOUND", message="Donation not found.")
    if actor.role == "donor":
        enforce_org_ownership(actor, donation.donor_org_id)
    elif actor.role == "volunteer":
        assigned = session.execute(
            select(TransportJob.id).where(
                TransportJob.donation_id == donation.id,
                TransportJob.driver_user_id == actor.user_id,
            )
        ).first()
        if assigned is None:
            raise AppError(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN",
                message="Volunteer is not assigned to any job for this donation batch.",
            )

    cp = CheckpointRecord(
        donation_id=donation.id,
        actor_user_id=actor.user_id,
        stage=body.stage,
        measured_celsius=body.measured_celsius,
        note=body.note,
    )
    session.add(cp)
    session.add(
        PassportEvent(
            donation_id=donation.id,
            event_type=f"TEMP_CHECKPOINT_{body.stage}",
            actor=f"{actor.role}:{actor.email}",
            summary=f"Manual reading {body.measured_celsius}°C at {body.stage}: {body.note}",
        )
    )
    session.commit()
    return {"id": str(cp.id), "measured_celsius": cp.measured_celsius}


@router.get("/donations", summary="List donations scoped by role/organisation")
async def list_donations(
    actor: ActorContext = Depends(require_roles("donor", "safety_reviewer", "admin")),
    session: Session = Depends(db_session),
) -> list[dict[str, object]]:
    if actor.role in {"admin", "safety_reviewer"}:
        rows = list(session.execute(select(Donation).order_by(Donation.created_at.desc())).scalars())
    elif actor.role == "donor" and actor.organisation_id is not None:
        rows = list(
            session.execute(
                select(Donation)
                .where(Donation.donor_org_id == actor.organisation_id)
                .order_by(Donation.created_at.desc())
            ).scalars()
        )
    else:
        rows = []

    org_names = {
        o.id: o.name
        for o in session.execute(select(Organisation)).scalars()
    }
    results: list[dict[str, object]] = []
    for d in rows:
        screen = session.execute(
            select(ScreeningResultRecord)
            .where(ScreeningResultRecord.donation_id == d.id)
            .order_by(ScreeningResultRecord.created_at.desc())
        ).scalar_one_or_none()
        results.append(
            {
                "id": str(d.id),
                "code": d.code,
                "donor_org_id": str(d.donor_org_id),
                "donor_name": org_names.get(d.donor_org_id, "Donor Organisation"),
                "food_name": d.food_name,
                "category": d.category,
                "dietary": d.dietary,
                "total_portions": d.total_portions,
                "remaining_portions": d.remaining_portions,
                "unit": d.unit,
                "prep_at": (d.prep_at if d.prep_at.tzinfo else d.prep_at.replace(tzinfo=UTC)).isoformat(),
                "declared_use_by": (
                    d.declared_use_by if d.declared_use_by.tzinfo else d.declared_use_by.replace(tzinfo=UTC)
                ).isoformat(),
                "pickup_window_end": (
                    d.pickup_window_end
                    if d.pickup_window_end.tzinfo
                    else d.pickup_window_end.replace(tzinfo=UTC)
                ).isoformat(),
                "storage_class": d.storage_class,
                "already_served": d.already_served,
                "status": d.status,
                "is_synthetic": d.is_synthetic,
                "screening": {
                    "decision": screen.decision if screen else "ELIGIBLE_FOR_FURTHER_CHECKS",
                    "reason_codes": screen.reason_codes if screen else [],
                    "reason_summary": screen.reason_summary if screen else "Pending screening.",
                    "rule_version": screen.rule_version if screen else str(DEFAULT_RULES_CONFIG["version"]),
                },
            }
        )
    return results


@router.get("/donor/impact", summary="Scoped Donor monthly handover impact statement (not a tax receipt)")
async def get_donor_impact(
    actor: ActorContext = Depends(require_roles("donor", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    if actor.role == "admin":
        donations = list(session.execute(select(Donation)).scalars())
    elif actor.organisation_id is not None:
        donations = list(
            session.execute(select(Donation).where(Donation.donor_org_id == actor.organisation_id)).scalars()
        )
    else:
        donations = []

    donation_ids = [d.id for d in donations]
    allocs = (
        list(session.execute(select(Allocation).where(Allocation.donation_id.in_(donation_ids))).scalars())
        if donation_ids
        else []
    )
    confirmed_meals = sum(a.delivered_portions for a in allocs if a.status == "DELIVERED")
    return {
        "organisation_id": str(actor.organisation_id) if actor.organisation_id else None,
        "total_batches": len(donations),
        "eligible_or_planned_batches": sum(
            1 for d in donations if d.status in {"ELIGIBLE", "PLANNED", "PARTIALLY_DELIVERED", "COMPLETED"}
        ),
        "rejected_batches": sum(1 for d in donations if d.status == "REJECTED"),
        "offered_portions": sum(d.total_portions for d in donations),
        "confirmed_meals_delivered": confirmed_meals,
        "estimated_kg_saved": round(confirmed_meals * 0.35, 1),
        "statement_notice": (
            "Operational handover summary backed strictly by receiver-confirmed deliveries. "
            "Not an 80G or tax-exemption certificate."
        ),
    }
