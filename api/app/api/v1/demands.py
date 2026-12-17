"""Receiver demand, community fridge stock, and recall acknowledgement routes."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import (
    ActorContext,
    db_session,
    enforce_org_ownership,
    require_roles,
)
from app.core.errors import AppError
from app.db.models import Allocation, AuditEvent, Demand, Donation, Organisation, PassportEvent, TransportJob
from app.services.funding import release_job_reservation

router = APIRouter(tags=["Demands & Receivers"])


class CreateDemandBody(BaseModel):
    is_community_fridge: bool = False
    accepted_dietary: list[str] = Field(default_factory=lambda: ["VEG"])
    excluded_allergens: list[str] = Field(default_factory=list)
    storage_capabilities: list[str] = Field(default_factory=lambda: ["HOT_HELD"])
    required_portions: int = Field(gt=0, le=5000)
    open_until: datetime
    urgency: float = Field(default=0.85, ge=0.0, le=1.0)


class FridgeStockBody(BaseModel):
    stock_note: str = Field(min_length=2, max_length=300)


@router.post("/demands", status_code=status.HTTP_201_CREATED, summary="Post receiver capacity demand")
async def create_demand(
    body: CreateDemandBody,
    actor: ActorContext = Depends(require_roles("receiver", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    if actor.organisation_id is None:
        raise AppError(
            status_code=403, code="ORG_REQUIRED", message="Receiver must belong to an organisation."
        )
    org = session.get(Organisation, actor.organisation_id)
    if org is None:
        raise AppError(status_code=404, code="ORG_NOT_FOUND", message="Receiver organisation not found.")
    if org.verification_status != "VERIFIED" and actor.role != "admin":
        raise AppError(
            status_code=403, code="RECEIVER_NOT_VERIFIED", message="Receiver must be verified first."
        )

    open_until = body.open_until if body.open_until.tzinfo else body.open_until.replace(tzinfo=UTC)
    demand = Demand(
        receiver_org_id=org.id,
        is_community_fridge=body.is_community_fridge,
        accepted_dietary=body.accepted_dietary,
        excluded_allergens=body.excluded_allergens,
        storage_capabilities=body.storage_capabilities,
        required_portions=body.required_portions,
        remaining_portions=body.required_portions,
        open_until=open_until,
        urgency=body.urgency,
        is_synthetic=org.is_synthetic,
    )
    session.add(demand)
    session.commit()
    return {
        "id": str(demand.id),
        "receiver_org_id": str(demand.receiver_org_id),
        "required_portions": demand.required_portions,
        "remaining_portions": demand.remaining_portions,
        "status": demand.status,
    }


@router.get("/demands", summary="List receiver demands (scoped)")
async def list_demands(
    actor: ActorContext = Depends(require_roles("receiver", "admin")),
    session: Session = Depends(db_session),
) -> list[dict[str, object]]:
    if actor.role == "admin":
        rows = list(session.execute(select(Demand).order_by(Demand.created_at.desc())).scalars())
    elif actor.organisation_id is not None:
        rows = list(
            session.execute(
                select(Demand)
                .where(Demand.receiver_org_id == actor.organisation_id)
                .order_by(Demand.created_at.desc())
            ).scalars()
        )
    else:
        rows = []

    org_names = {o.id: o.name for o in session.execute(select(Organisation)).scalars()}
    return [
        {
            "id": str(d.id),
            "receiver_org_id": str(d.receiver_org_id),
            "receiver_name": org_names.get(d.receiver_org_id, "Receiver Organisation"),
            "is_community_fridge": d.is_community_fridge,
            "accepted_dietary": d.accepted_dietary,
            "excluded_allergens": d.excluded_allergens,
            "storage_capabilities": d.storage_capabilities,
            "required_portions": d.required_portions,
            "remaining_portions": d.remaining_portions,
            "open_until": (d.open_until if d.open_until.tzinfo else d.open_until.replace(tzinfo=UTC)).isoformat(),
            "fridge_stock_note": d.fridge_stock_note,
            "status": d.status,
            "is_synthetic": d.is_synthetic,
        }
        for d in rows
    ]


@router.get("/allocations", summary="List scoped allocations for Receiver, Donor, or Admin")
async def list_allocations(
    actor: ActorContext = Depends(require_roles("receiver", "donor", "admin")),
    session: Session = Depends(db_session),
) -> list[dict[str, object]]:
    if actor.role == "admin":
        rows = list(session.execute(select(Allocation).order_by(Allocation.created_at.desc())).scalars())
    elif actor.role == "receiver" and actor.organisation_id is not None:
        rows = list(
            session.execute(
                select(Allocation)
                .where(Allocation.receiver_org_id == actor.organisation_id)
                .order_by(Allocation.created_at.desc())
            ).scalars()
        )
    elif actor.role == "donor" and actor.organisation_id is not None:
        donor_batch_ids = [
            d.id
            for d in session.execute(
                select(Donation).where(Donation.donor_org_id == actor.organisation_id)
            ).scalars()
        ]
        rows = (
            list(
                session.execute(
                    select(Allocation)
                    .where(Allocation.donation_id.in_(donor_batch_ids))
                    .order_by(Allocation.created_at.desc())
                ).scalars()
            )
            if donor_batch_ids
            else []
        )
    else:
        rows = []

    donations_by_id = {d.id: d for d in session.execute(select(Donation)).scalars()}
    org_names = {o.id: o.name for o in session.execute(select(Organisation)).scalars()}
    jobs_by_alloc = {j.allocation_id: j for j in session.execute(select(TransportJob)).scalars()}
    return [
        {
            "id": str(a.id),
            "donation_id": str(a.donation_id),
            "batch_code": donations_by_id[a.donation_id].code if a.donation_id in donations_by_id else "",
            "food_name": donations_by_id[a.donation_id].food_name if a.donation_id in donations_by_id else "",
            "dietary": donations_by_id[a.donation_id].dietary if a.donation_id in donations_by_id else "VEG",
            "demand_id": str(a.demand_id),
            "receiver_org_id": str(a.receiver_org_id),
            "receiver_name": org_names.get(a.receiver_org_id, "Receiver"),
            "allocated_portions": a.allocated_portions,
            "delivered_portions": a.delivered_portions,
            "residual_portions": a.residual_portions,
            "score": a.score,
            "status": a.status,
            "recall_acknowledged": a.recall_acknowledged,
            "job_id": str(jobs_by_alloc[a.id].id) if a.id in jobs_by_alloc else None,
            "is_synthetic": a.is_synthetic,
        }
        for a in rows
    ]


@router.post("/allocations/{allocation_id}/accept", summary="Receiver accepts incoming allocation")
async def accept_allocation_route(
    allocation_id: uuid.UUID,
    request: Request,
    actor: ActorContext = Depends(require_roles("receiver", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    alloc = session.get(Allocation, allocation_id)
    if alloc is None:
        raise AppError(status_code=404, code="ALLOCATION_NOT_FOUND", message="Allocation not found.")
    enforce_org_ownership(actor, alloc.receiver_org_id)
    if alloc.status not in {"RESERVED", "ASSIGNED", "ACCEPTED"}:
        raise AppError(
            status_code=409,
            code="INVALID_ALLOCATION_STATE",
            message=f"Cannot accept allocation in state {alloc.status}.",
        )
    prev = alloc.status
    alloc.status = "ACCEPTED"
    alloc.version += 1
    session.add(
        PassportEvent(
            donation_id=alloc.donation_id,
            event_type="ALLOCATION_ACCEPTED",
            actor=f"{actor.role}:{actor.email}",
            summary=f"Receiver confirmed acceptance for {alloc.allocated_portions} portions.",
        )
    )
    session.add(
        AuditEvent(
            actor_user_id=actor.user_id,
            actor_role=actor.role,
            action="ALLOCATION_ACCEPTED",
            entity_type="allocation",
            entity_id=str(alloc.id),
            previous_state=prev,
            new_state="ACCEPTED",
            request_id=getattr(request.state, "request_id", "unknown"),
            detail="Receiver accepted incoming allocation.",
        )
    )
    session.commit()
    return {"id": str(alloc.id), "status": alloc.status}


@router.post("/allocations/{allocation_id}/decline", summary="Receiver declines allocation & releases portions")
async def decline_allocation_route(
    allocation_id: uuid.UUID,
    request: Request,
    actor: ActorContext = Depends(require_roles("receiver", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    alloc = session.get(Allocation, allocation_id)
    if alloc is None:
        raise AppError(status_code=404, code="ALLOCATION_NOT_FOUND", message="Allocation not found.")
    enforce_org_ownership(actor, alloc.receiver_org_id)
    if alloc.status in {"DELIVERED", "CANCELLED", "DECLINED"}:
        raise AppError(
            status_code=409,
            code="INVALID_ALLOCATION_STATE",
            message=f"Cannot decline allocation in state {alloc.status}.",
        )

    prev = alloc.status
    alloc.status = "DECLINED"
    alloc.version += 1

    donation = session.get(Donation, alloc.donation_id)
    demand = session.get(Demand, alloc.demand_id)
    if donation is not None:
        donation.remaining_portions += alloc.allocated_portions
        if donation.status == "PLANNED":
            donation.status = "ELIGIBLE"
    if demand is not None:
        demand.remaining_portions += alloc.allocated_portions

    job = session.execute(
        select(TransportJob).where(TransportJob.allocation_id == alloc.id)
    ).scalar_one_or_none()
    if job is not None and job.status not in {"DELIVERED", "CANCELLED"}:
        job.status = "CANCELLED"
        job.cancellation_reason = "Declined by receiver"
        release_job_reservation(
            session=session,
            job_id=job.id,
            actor_user_id=actor.user_id,
            reason="Receiver declined allocation",
        )

    session.add(
        PassportEvent(
            donation_id=alloc.donation_id,
            event_type="ALLOCATION_DECLINED",
            actor=f"{actor.role}:{actor.email}",
            summary=f"Receiver declined allocation; released {alloc.allocated_portions} portions.",
        )
    )
    session.add(
        AuditEvent(
            actor_user_id=actor.user_id,
            actor_role=actor.role,
            action="ALLOCATION_DECLINED",
            entity_type="allocation",
            entity_id=str(alloc.id),
            previous_state=prev,
            new_state="DECLINED",
            request_id=getattr(request.state, "request_id", "unknown"),
            detail="Released allocation portions and transport reservation.",
        )
    )
    session.commit()
    return {"id": str(alloc.id), "status": alloc.status}


@router.patch("/demands/{demand_id}/fridge-stock", summary="Update community fridge stock note")
async def update_fridge_stock(
    demand_id: uuid.UUID,
    body: FridgeStockBody,
    actor: ActorContext = Depends(require_roles("receiver", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    demand = session.get(Demand, demand_id)
    if demand is None:
        raise AppError(status_code=404, code="DEMAND_NOT_FOUND", message="Demand not found.")
    enforce_org_ownership(actor, demand.receiver_org_id)
    demand.fridge_stock_note = body.stock_note.strip()
    session.commit()
    return {"id": str(demand.id), "fridge_stock_note": demand.fridge_stock_note}


@router.post("/allocations/{allocation_id}/recall-ack", summary="Receiver acknowledges batch recall")
async def acknowledge_recall(
    allocation_id: uuid.UUID,
    actor: ActorContext = Depends(require_roles("receiver", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    alloc = session.get(Allocation, allocation_id)
    if alloc is None:
        raise AppError(status_code=404, code="ALLOCATION_NOT_FOUND", message="Allocation not found.")
    enforce_org_ownership(actor, alloc.receiver_org_id)
    alloc.recall_acknowledged = True
    alloc.acknowledged_at = datetime.now(UTC)
    session.add(
        PassportEvent(
            donation_id=alloc.donation_id,
            event_type="RECALL_ACKNOWLEDGED",
            actor=f"{actor.role}:{actor.email}",
            summary=f"Receiver acknowledged recall for allocation {alloc.id}.",
        )
    )
    session.commit()
    return {"allocation_id": str(alloc.id), "recall_acknowledged": True}
