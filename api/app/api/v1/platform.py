"""Events, WhatsApp webhook, simulated sponsor ledger, Digital Food Passport, Dashboard & Admin."""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, Header, Query, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import (
    ActorContext,
    db_session,
    enforce_rate_limit,
    get_current_actor,
    require_roles,
)
from app.core.config import SAFETY_DISCLAIMER, Settings
from app.core.errors import AppError
from app.db.models import (
    Allocation,
    AuditEvent,
    Donation,
    FundPool,
    LedgerEntry,
    Organisation,
    PassportEvent,
    SafetyRuleConfigRecord,
    TransportJob,
    WeddingEvent,
    WhatsAppSession,
)
from app.services.screening import (
    DEFAULT_RULES_CONFIG,
    DEFAULT_WEIGHTS_CONFIG,
    compute_spoilage_snapshot,
)
from app.services.whatsapp import extract_with_optional_gemini, verify_meta_webhook_signature

router = APIRouter(tags=["Events, WhatsApp, Funding, Passport & Impact"])


class CreateEventBody(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    venue_label: str = Field(min_length=3, max_length=240)
    lat: float = 26.8691
    lng: float = 75.7963
    food_ready_at: datetime
    guest_count: int = Field(gt=0)
    est_surplus_min: int = Field(ge=0)
    est_surplus_max: int = Field(ge=0)


class PledgeBody(BaseModel):
    fund_id: uuid.UUID
    amount_paise: int = Field(gt=0, le=100_000_000)
    note: str = Field(default="Simulated pledge", max_length=240)


class UpdateRulesBody(BaseModel):
    version: str = Field(min_length=3, max_length=80)
    rules_json: dict[str, Any]
    weights_json: dict[str, float]


@router.post("/events", status_code=status.HTTP_201_CREATED, summary="Schedule Wedding/Event surplus alert")
async def create_event(
    body: CreateEventBody,
    actor: ActorContext = Depends(require_roles("donor", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    if actor.organisation_id is None:
        raise AppError(status_code=403, code="ORG_REQUIRED", message="Host organisation required.")
    org = session.get(Organisation, actor.organisation_id)
    if org is None or (org.verification_status != "VERIFIED" and actor.role != "admin"):
        raise AppError(
            status_code=403, code="DONOR_NOT_VERIFIED", message="Host organisation must be verified first."
        )
    ready = body.food_ready_at if body.food_ready_at.tzinfo else body.food_ready_at.replace(tzinfo=UTC)
    evt = WeddingEvent(
        host_org_id=actor.organisation_id,
        title=body.title.strip(),
        venue_label=body.venue_label.strip(),
        lat=body.lat,
        lng=body.lng,
        food_ready_at=ready,
        guest_count=body.guest_count,
        est_surplus_min=body.est_surplus_min,
        est_surplus_max=body.est_surplus_max,
        status="SCHEDULED",
    )
    session.add(evt)
    session.commit()
    return {"id": str(evt.id), "status": evt.status}


@router.get("/whatsapp/webhook", summary="Meta WhatsApp webhook verification challenge")
async def verify_whatsapp_webhook(
    request: Request,
    hub_mode: str = Query(default="", alias="hub.mode"),
    hub_verify_token: str = Query(default="", alias="hub.verify_token"),
    hub_challenge: str = Query(default="", alias="hub.challenge"),
) -> Response:
    settings: Settings = request.app.state.settings
    if (
        hub_mode == "subscribe"
        and settings.META_WA_VERIFY_TOKEN
        and hub_verify_token == settings.META_WA_VERIFY_TOKEN
    ):
        return Response(content=hub_challenge, media_type="text/plain")
    raise AppError(
        status_code=403, code="WEBHOOK_VERIFY_FAILED", message="Invalid Meta webhook verify token."
    )


@router.post("/whatsapp/webhook", summary="Receive WhatsApp food rescue message")
async def whatsapp_webhook(
    request: Request,
    x_hub_signature_256: str | None = Header(default=None, alias="X-Hub-Signature-256"),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "whatsapp_webhook", limit_per_min=30)
    settings: Settings = request.app.state.settings
    if settings.APP_ENV == "production" and not settings.META_APP_SECRET:
        raise AppError(
            status_code=403,
            code="WEBHOOK_SECRET_UNCONFIGURED",
            message="Meta webhook secret must be configured in production.",
        )
    raw_bytes = await request.body()
    if len(raw_bytes) > 65_536:
        raise AppError(status_code=413, code="PAYLOAD_TOO_LARGE", message="Webhook payload exceeds 64 KiB.")
    if not verify_meta_webhook_signature(raw_bytes, x_hub_signature_256, settings.META_APP_SECRET):
        raise AppError(
            status_code=403, code="INVALID_WEBHOOK_SIGNATURE", message="Webhook HMAC verification failed."
        )

    try:
        payload = json.loads(raw_bytes.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise AppError(status_code=400, code="INVALID_JSON", message="Malformed JSON webhook payload.") from exc
    if not isinstance(payload, dict):
        raise AppError(status_code=400, code="INVALID_JSON", message="Webhook payload must be a JSON object.")
    sender_phone = str(payload.get("sender_phone", "unknown-sender"))[:40]
    message_text = str(payload.get("text", "")).strip()[:2000]
    if not message_text:
        raise AppError(status_code=400, code="EMPTY_MESSAGE", message="Message text is required.")

    wa_session = session.execute(
        select(WhatsAppSession).where(WhatsAppSession.sender_phone == sender_phone)
    ).scalar_one_or_none()
    prev_draft = wa_session.draft_json if wa_session else {}

    extracted = await extract_with_optional_gemini(message_text, prev_draft, settings)
    if wa_session is None:
        wa_session = WhatsAppSession(sender_phone=sender_phone, draft_json=extracted.to_dict())
        session.add(wa_session)
    else:
        wa_session.draft_json = extracted.to_dict()
        wa_session.updated_at = datetime.now(UTC)

    session.commit()
    return {
        "sender_phone": sender_phone,
        "extracted": extracted.to_dict(),
        "reply_text": extracted.follow_up_question
        or "All required fields extracted. Please confirm listing creation.",
    }


@router.get("/funds", summary="List simulated sponsor funds (Admin only)")
async def list_funds(
    actor: ActorContext = Depends(require_roles("admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    pools = list(session.execute(select(FundPool)).scalars())
    return {
        "simulation_notice": "Simulation: no real money moves.",
        "funds": [
            {
                "id": str(f.id),
                "channel": f.channel,
                "restriction": f.restriction,
                "available_paise": f.available_paise,
                "reserved_paise": f.reserved_paise,
                "settled_paise": f.settled_paise,
                "is_synthetic": f.is_synthetic,
            }
            for f in pools
        ],
    }


@router.post("/funds/pledge", summary="Add simulated sponsor pledge")
async def add_pledge(
    body: PledgeBody,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    actor: ActorContext = Depends(require_roles("sponsor", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    idem_key = f"pledge:{idempotency_key.strip()}" if idempotency_key and idempotency_key.strip() else f"pledge-{uuid.uuid4()}"
    existing_entry = session.execute(
        select(LedgerEntry).where(LedgerEntry.idempotency_key == idem_key)
    ).scalar_one_or_none()
    pool = session.get(FundPool, body.fund_id)
    if pool is None:
        raise AppError(status_code=404, code="FUND_NOT_FOUND", message="Fund pool not found.")
    if existing_entry is not None:
        return {
            "fund_id": str(pool.id),
            "available_paise": pool.available_paise,
            "simulation_notice": "Simulation: no real money moves.",
        }
    pool.available_paise += body.amount_paise
    session.add(
        LedgerEntry(
            fund_id=pool.id,
            state="AVAILABLE",
            amount_paise=body.amount_paise,
            idempotency_key=idem_key,
            note=f"{body.note} (Simulation: no real money moves.)",
            actor_user_id=actor.user_id,
        )
    )
    session.commit()
    return {
        "fund_id": str(pool.id),
        "available_paise": pool.available_paise,
        "simulation_notice": "Simulation: no real money moves.",
    }


@router.get("/passport/{donation_id}", summary="Get scoped Digital Food Passport")
async def get_passport(
    donation_id: uuid.UUID,
    actor: ActorContext = Depends(get_current_actor),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    donation = session.get(Donation, donation_id)
    if donation is None:
        raise AppError(status_code=404, code="DONATION_NOT_FOUND", message="Batch not found.")

    allocs = list(session.execute(select(Allocation).where(Allocation.donation_id == donation.id)).scalars())
    jobs = list(
        session.execute(select(TransportJob).where(TransportJob.donation_id == donation.id)).scalars()
    )

    authorised = (
        actor.role in {"admin", "safety_reviewer"}
        or (actor.organisation_id == donation.donor_org_id)
        or any(a.receiver_org_id == actor.organisation_id for a in allocs)
        or any(j.driver_user_id == actor.user_id for j in jobs)
    )
    if not authorised:
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="PASSPORT_SCOPE_DENIED",
            message="You are not authorised to view this Digital Food Passport.",
        )

    events = list(
        session.execute(
            select(PassportEvent)
            .where(PassportEvent.donation_id == donation.id)
            .order_by(PassportEvent.created_at.asc())
        ).scalars()
    )
    return {
        "batch": {
            "id": str(donation.id),
            "code": donation.code,
            "food_name": donation.food_name,
            "status": donation.status,
            "total_portions": donation.total_portions,
            "remaining_portions": donation.remaining_portions,
            "is_synthetic": donation.is_synthetic,
        },
        "allocations": [
            {
                "id": str(a.id),
                "allocated_portions": a.allocated_portions,
                "delivered_portions": a.delivered_portions,
                "residual_portions": a.residual_portions,
                "status": a.status,
                "recall_acknowledged": a.recall_acknowledged,
            }
            for a in allocs
        ],
        "timeline": [
            {
                "event_type": e.event_type,
                "actor": e.actor,
                "summary": e.summary,
                "created_at": e.created_at.isoformat(),
            }
            for e in events
        ],
        "safety_disclaimer": SAFETY_DISCLAIMER,
    }


@router.get("/dashboard", summary="Admin/Coordinator operational dashboard (Admin only)")
async def get_dashboard(
    actor: ActorContext = Depends(require_roles("admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    donations = list(session.execute(select(Donation)).scalars())
    allocs = list(session.execute(select(Allocation)).scalars())
    orgs = list(session.execute(select(Organisation)).scalars())
    return {
        "batches_total": len(donations),
        "batches_eligible": sum(1 for d in donations if d.status == "ELIGIBLE"),
        "batches_rejected": sum(1 for d in donations if d.status == "REJECTED"),
        "batches_recalled": sum(1 for d in donations if d.status == "RECALLED"),
        "confirmed_meals_delivered": sum(a.delivered_portions for a in allocs if a.status == "DELIVERED"),
        "pending_org_verifications": sum(1 for o in orgs if o.verification_status == "PENDING"),
    }


@router.get("/impact/public", summary="Public aggregate impact metrics (PII redacted)")
async def get_public_impact(
    request: Request,
    session: Session = Depends(db_session),
) -> dict[str, object]:
    enforce_rate_limit(request, "public_impact", limit_per_min=60)
    donations = list(session.execute(select(Donation)).scalars())
    allocs = list(session.execute(select(Allocation)).scalars())
    confirmed_meals = sum(a.delivered_portions for a in allocs if a.status == "DELIVERED")
    kg_per_meal = 0.35
    co2e_per_kg = 2.5
    kg_saved = round(confirmed_meals * kg_per_meal, 1)
    return {
        "offered_portions": sum(d.total_portions for d in donations),
        "allocated_portions": sum(a.allocated_portions for a in allocs),
        "confirmed_meals_saved": confirmed_meals,
        "food_waste_prevented_kg": kg_saved,
        "co2e_avoided_kg": round(kg_saved * co2e_per_kg, 1),
        "rejected_batches": sum(1 for d in donations if d.status == "REJECTED"),
        "assumptions": {"kg_per_meal": kg_per_meal, "co2e_per_kg": co2e_per_kg},
        "privacy_note": "Aggregate counts only. Beneficiary addresses and personal details are redacted.",
    }


@router.get("/admin/rules", summary="Get active pilot safety rules & matching weights")
async def get_admin_rules(
    actor: ActorContext = Depends(require_roles("admin", "safety_reviewer")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    cfg = session.execute(
        select(SafetyRuleConfigRecord).where(SafetyRuleConfigRecord.is_active.is_(True))
    ).scalar_one_or_none()
    return {
        "notice": "Pilot/demo defaults — review against FSSAI 2019 regulations and a food-safety professional.",
        "version": cfg.version if cfg else DEFAULT_RULES_CONFIG["version"],
        "rules": cfg.rules_json if cfg else DEFAULT_RULES_CONFIG,
        "weights": cfg.weights_json if cfg else DEFAULT_WEIGHTS_CONFIG,
    }


@router.put("/admin/rules", summary="Update safety rules & matching weights (admin only)")
async def update_admin_rules(
    body: UpdateRulesBody,
    actor: ActorContext = Depends(require_roles("admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    for row in session.execute(
        select(SafetyRuleConfigRecord).where(SafetyRuleConfigRecord.is_active.is_(True))
    ).scalars():
        row.is_active = False
    rec = SafetyRuleConfigRecord(
        version=body.version,
        rules_json=body.rules_json,
        weights_json=body.weights_json,
        is_active=True,
    )
    session.add(rec)
    session.commit()
    return {"version": rec.version, "is_active": True}


@router.get("/admin/audit", summary="View append-only audit log")
async def get_audit_log(
    actor: ActorContext = Depends(require_roles("admin")),
    session: Session = Depends(db_session),
) -> list[dict[str, object]]:
    rows = list(
        session.execute(select(AuditEvent).order_by(AuditEvent.created_at.desc()).limit(100)).scalars()
    )
    return [
        {
            "id": str(r.id),
            "actor_role": r.actor_role,
            "action": r.action,
            "entity_type": r.entity_type,
            "entity_id": r.entity_id,
            "new_state": r.new_state,
            "detail": r.detail,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/jobs/run-expiry-sweep", summary="Expire overdue batches and job offers idempotently")
async def run_expiry_sweep(
    actor: ActorContext = Depends(require_roles("admin")),
    session: Session = Depends(db_session),
) -> dict[str, int]:
    now = datetime.now(UTC)
    expired_batches = 0
    for d in session.execute(
        select(Donation).where(Donation.status.in_(["SUBMITTED", "REVIEW_REQUIRED", "ELIGIBLE", "PLANNED"]))
    ).scalars():
        prep = d.prep_at if d.prep_at.tzinfo else d.prep_at.replace(tzinfo=UTC)
        use_by = d.declared_use_by if d.declared_use_by.tzinfo else d.declared_use_by.replace(tzinfo=UTC)
        snap = compute_spoilage_snapshot(prep_at=prep, declared_use_by=use_by, category=d.category, now=now)
        if snap.state == "EXPIRED":
            d.status = "EXPIRED"
            expired_batches += 1

    expired_jobs = 0
    for j in session.execute(select(TransportJob).where(TransportJob.status == "OFFERED")).scalars():
        exp = j.offer_expires_at if j.offer_expires_at.tzinfo else j.offer_expires_at.replace(tzinfo=UTC)
        if exp < now - timedelta(seconds=1):
            j.status = "CANCELLED"
            j.cancellation_reason = "Offer timed out"
            expired_jobs += 1

    session.commit()
    return {"expired_batches": expired_batches, "expired_jobs": expired_jobs}
