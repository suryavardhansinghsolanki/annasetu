"""Transport job lifecycle, OTP/QR handover, payout approval, and multi-pickup routing."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import (
    ActorContext,
    db_session,
    enforce_org_ownership,
    get_current_actor,
    require_roles,
)
from app.core.config import Settings
from app.core.errors import AppError
from app.db.models import Allocation, AuditEvent, Demand, Donation, PassportEvent, TransportJob
from app.services.funding import approve_and_settle_job_payout, release_job_reservation
from app.services.handover import process_delivery_handover, process_pickup_handover
from app.services.matching import plan_and_reserve_batch
from app.services.routing import GeoCoord, PickupDropTask, solve_multi_pickup_route

router = APIRouter(tags=["Transport, Handover & Routing"])


class CancelJobBody(BaseModel):
    reason: str = Field(min_length=2, max_length=240)


class PickupHandoverBody(BaseModel):
    otp_code: str = Field(min_length=4, max_length=12)
    actual_qty: int = Field(gt=0)


class DeliverHandoverBody(BaseModel):
    qr_token: str = Field(min_length=4, max_length=200)
    received_qty: int = Field(ge=0)
    residual_reason: str | None = Field(default=None, max_length=240)


class PayoutApproveBody(BaseModel):
    payment_ref: str = Field(min_length=3, max_length=120)


class RouteTaskInput(BaseModel):
    task_id: str
    dietary: str = Field(pattern="^(VEG|NON_VEG)$")
    portions: int = Field(gt=0)
    pickup_lat: float
    pickup_lng: float
    pickup_label: str
    drop_lat: float
    drop_lng: float
    drop_label: str
    expiry_minutes_from_now: int = Field(gt=0)


class OptimiseRouteBody(BaseModel):
    start_lat: float = 26.9124
    start_lng: float = 75.7873
    vehicle_capacity: int = Field(gt=0, default=200)
    tasks: list[RouteTaskInput]


@router.post("/jobs/{job_id}/accept", summary="Driver accepts transport job offer")
async def accept_job(
    job_id: uuid.UUID,
    actor: ActorContext = Depends(require_roles("volunteer", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    job = session.get(TransportJob, job_id)
    if job is None:
        raise AppError(status_code=404, code="JOB_NOT_FOUND", message="Job not found.")
    if actor.role == "volunteer" and job.driver_user_id != actor.user_id:
        raise AppError(status_code=403, code="FORBIDDEN", message="Job is assigned to another driver.")
    if job.status != "OFFERED":
        raise AppError(
            status_code=409, code="INVALID_JOB_STATE", message=f"Cannot accept job in state {job.status}."
        )

    job.status = "ACCEPTED"
    job.version += 1
    alloc = session.get(Allocation, job.allocation_id)
    if alloc is not None:
        alloc.status = "ASSIGNED"

    session.add(
        PassportEvent(
            donation_id=job.donation_id,
            event_type="JOB_ACCEPTED",
            actor=f"{actor.role}:{actor.email}",
            summary=f"Driver accepted job {job.id}.",
        )
    )
    session.commit()
    return {"id": str(job.id), "status": job.status}


@router.post("/jobs/{job_id}/cancel", summary="Driver/admin cancels job, releases reservation, and replans")
async def cancel_job(
    job_id: uuid.UUID,
    body: CancelJobBody,
    request: Request,
    actor: ActorContext = Depends(require_roles("volunteer", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    job = session.get(TransportJob, job_id)
    if job is None:
        raise AppError(status_code=404, code="JOB_NOT_FOUND", message="Job not found.")
    if actor.role == "volunteer" and job.driver_user_id != actor.user_id:
        raise AppError(status_code=403, code="FORBIDDEN", message="Cannot cancel another driver's job.")
    if job.status in {"DELIVERED", "CANCELLED"}:
        raise AppError(
            status_code=409, code="INVALID_JOB_STATE", message=f"Cannot cancel job in state {job.status}."
        )

    job.status = "CANCELLED"
    job.cancellation_reason = body.reason
    job.version += 1

    released_paise = release_job_reservation(
        session=session,
        job_id=job.id,
        actor_user_id=actor.user_id,
        reason=body.reason,
    )

    alloc = session.get(Allocation, job.allocation_id)
    if alloc is not None and alloc.status not in {"DELIVERED"}:
        alloc.status = "CANCELLED"
        donation = session.get(Donation, alloc.donation_id)
        demand = session.get(Demand, alloc.demand_id)
        if donation is not None:
            donation.remaining_portions += alloc.allocated_portions
            if donation.status == "PLANNED":
                donation.status = "ELIGIBLE"
        if demand is not None:
            demand.remaining_portions += alloc.allocated_portions

    req_id = getattr(request.state, "request_id", "unknown")
    settings: Settings = request.app.state.settings
    outcome = plan_and_reserve_batch(
        session=session,
        donation_id=job.donation_id,
        actor_user_id=actor.user_id,
        actor_role=actor.role,
        request_id=req_id,
        settings=settings,
        excluded_driver_ids={job.transport_capacity_id},
    )

    session.add(
        AuditEvent(
            actor_user_id=actor.user_id,
            actor_role=actor.role,
            action="JOB_CANCELLED_REPLAN",
            entity_type="job",
            entity_id=str(job.id),
            new_state="CANCELLED",
            request_id=req_id,
            detail=f"Released {released_paise} paise; replanned={outcome.feasible}",
        )
    )
    session.commit()
    return {
        "cancelled_job_id": str(job.id),
        "released_paise": released_paise,
        "replanned": outcome.feasible,
        "new_jobs": [str(j.id) for j in outcome.jobs],
        "issued_tokens_dev": outcome.issued_tokens if settings.ALLOW_MOCK_OTP else [],
    }


@router.post("/jobs/{job_id}/pickup", summary="Verify single-use pickup OTP")
async def pickup_job(
    job_id: uuid.UUID,
    body: PickupHandoverBody,
    request: Request,
    actor: ActorContext = Depends(require_roles("volunteer", "donor", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    job = session.get(TransportJob, job_id)
    if job is None:
        raise AppError(status_code=404, code="JOB_NOT_FOUND", message="Job not found.")
    if actor.role == "volunteer" and job.driver_user_id != actor.user_id:
        raise AppError(status_code=403, code="FORBIDDEN", message="Job is assigned to another driver.")
    if actor.role == "donor":
        donation = session.get(Donation, job.donation_id)
        if donation is None:
            raise AppError(status_code=404, code="DONATION_NOT_FOUND", message="Donation not found.")
        enforce_org_ownership(actor, donation.donor_org_id)
    settings: Settings = request.app.state.settings
    updated = process_pickup_handover(
        session=session,
        job=job,
        otp_code=body.otp_code,
        actual_qty=body.actual_qty,
        actor_user_id=actor.user_id,
        actor_role=actor.role,
        request_id=getattr(request.state, "request_id", "unknown"),
        settings=settings,
    )
    session.commit()
    return {"id": str(updated.id), "status": updated.status}


@router.post("/jobs/{job_id}/deliver", summary="Verify single-use delivery QR and actual received quantity")
async def deliver_job(
    job_id: uuid.UUID,
    body: DeliverHandoverBody,
    request: Request,
    actor: ActorContext = Depends(require_roles("receiver", "admin")),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    job = session.get(TransportJob, job_id)
    if job is None:
        raise AppError(status_code=404, code="JOB_NOT_FOUND", message="Job not found.")
    alloc_check = session.get(Allocation, job.allocation_id)
    if alloc_check is not None:
        enforce_org_ownership(actor, alloc_check.receiver_org_id)

    settings: Settings = request.app.state.settings
    alloc = process_delivery_handover(
        session=session,
        job=job,
        qr_token=body.qr_token,
        received_qty=body.received_qty,
        residual_reason=body.residual_reason,
        actor_user_id=actor.user_id,
        actor_role=actor.role,
        request_id=getattr(request.state, "request_id", "unknown"),
        settings=settings,
    )
    session.commit()
    return {
        "allocation_id": str(alloc.id),
        "status": alloc.status,
        "delivered_portions": alloc.delivered_portions,
        "residual_portions": alloc.residual_portions,
    }


@router.post(
    "/jobs/{job_id}/payout/approve", summary="Admin settles verified job payout once (drivers blocked)"
)
async def approve_payout(
    job_id: uuid.UUID,
    body: PayoutApproveBody,
    request: Request,
    actor: ActorContext = Depends(get_current_actor),
    session: Session = Depends(db_session),
) -> dict[str, object]:
    job = session.get(TransportJob, job_id)
    if job is None:
        raise AppError(status_code=404, code="JOB_NOT_FOUND", message="Job not found.")
    if actor.role != "admin":
        raise AppError(
            status_code=403, code="FORBIDDEN_ROLE", message="Only finance/zone admin can approve payouts."
        )

    payout = approve_and_settle_job_payout(
        session=session,
        job=job,
        approver_user_id=actor.user_id,
        approver_role=actor.role,
        payment_ref=body.payment_ref.strip(),
        request_id=getattr(request.state, "request_id", "unknown"),
    )
    session.commit()
    return {
        "payout_id": str(payout.id),
        "amount_paise": payout.amount_paise,
        "status": payout.status,
        "simulation_notice": "Simulation: no real money moves.",
    }


@router.post("/routes/optimise", summary="Optimise multi-pickup multi-drop route with OR-Tools")
async def optimise_route(
    body: OptimiseRouteBody,
    actor: ActorContext = Depends(require_roles("volunteer", "admin")),
) -> dict[str, object]:
    tasks = [
        PickupDropTask(
            task_id=t.task_id,
            dietary=t.dietary,
            portions=t.portions,
            pickup=GeoCoord(t.pickup_lat, t.pickup_lng, t.pickup_label),
            drop=GeoCoord(t.drop_lat, t.drop_lng, t.drop_label),
            expiry_minutes_from_now=t.expiry_minutes_from_now,
        )
        for t in body.tasks
    ]
    res = solve_multi_pickup_route(
        start=GeoCoord(body.start_lat, body.start_lng, "Start"),
        tasks=tasks,
        vehicle_capacity=body.vehicle_capacity,
    )
    return {
        "feasible": res.feasible,
        "solver": res.solver,
        "total_eta_minutes": res.total_eta_minutes,
        "total_distance_km": res.total_distance_km,
        "eta_source": res.eta_source,
        "unassigned_task_ids": res.unassigned_task_ids,
        "stops": [
            {
                "step_order": s.step_order,
                "action": s.action,
                "task_id": s.task_id,
                "label": s.label,
                "eta_from_start_minutes": s.eta_from_start_minutes,
            }
            for s in res.stops
        ],
    }
