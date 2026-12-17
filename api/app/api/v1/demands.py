"""Receiver demand, community fridge stock, and recall acknowledgement routes."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import (
    ActorContext,
    db_session,
    enforce_org_ownership,
    get_current_actor,
    require_roles,
)
from app.core.errors import AppError
from app.db.models import Allocation, Demand, Organisation, PassportEvent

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
    actor: ActorContext = Depends(get_current_actor),
    session: Session = Depends(db_session),
) -> list[dict[str, object]]:
    if actor.role in {"admin", "safety_reviewer"}:
        rows = list(session.execute(select(Demand)).scalars())
    elif actor.role == "receiver" and actor.organisation_id is not None:
        rows = list(
            session.execute(select(Demand).where(Demand.receiver_org_id == actor.organisation_id)).scalars()
        )
    else:
        rows = []

    return [
        {
            "id": str(d.id),
            "receiver_org_id": str(d.receiver_org_id),
            "required_portions": d.required_portions,
            "remaining_portions": d.remaining_portions,
            "status": d.status,
        }
        for d in rows
    ]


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
