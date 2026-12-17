"""Single-use OTP/QR handover verification, partial delivery, and append-only Food Passport."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from app.core.auth import verify_secret_token
from app.core.config import Settings
from app.core.errors import AppError
from app.db.models import (
    Allocation,
    AuditEvent,
    Donation,
    HandoffToken,
    PassportEvent,
    TransportJob,
)
from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session


def _consume_token(
    *,
    session: Session,
    job_id: uuid.UUID,
    purpose: str,
    raw_token: str,
    settings: Settings,
) -> None:
    now = datetime.now(UTC)
    stmt = select(HandoffToken).where(
        HandoffToken.job_id == job_id,
        HandoffToken.purpose == purpose,
    )
    if session.bind is not None and session.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    token_row = session.execute(stmt).scalar_one_or_none()
    if token_row is None:
        raise AppError(
            status_code=status.HTTP_404_NOT_FOUND,
            code="TOKEN_NOT_FOUND",
            message=f"No {purpose} token exists for this job.",
        )

    if token_row.used_at is not None:
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="TOKEN_ALREADY_USED",
            message=f"{purpose} token has already been consumed (replay denied).",
        )

    exp = token_row.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=UTC)
    if exp < now:
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="TOKEN_EXPIRED",
            message=f"{purpose} token has expired.",
        )

    if not verify_secret_token(raw_token.strip(), token_row.token_hash, settings.TOKEN_PEPPER):
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="INVALID_HANDOFF_TOKEN",
            message=f"{purpose} token is invalid or bound to a different job.",
        )

    token_row.used_at = now


def process_pickup_handover(
    *,
    session: Session,
    job: TransportJob,
    otp_code: str,
    actual_qty: int,
    actor_user_id: uuid.UUID,
    actor_role: str,
    request_id: str,
    settings: Settings,
) -> TransportJob:
    if job.status in {"CANCELLED", "HELD", "DELIVERED"}:
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="JOB_NOT_PICKUP_ELIGIBLE",
            message=f"Cannot verify pickup while job is {job.status}.",
        )
    donation = session.get(Donation, job.donation_id)
    if donation is None or donation.status in {"RECALLED", "HOLD", "EXPIRED", "REJECTED"}:
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="BATCH_BLOCKED",
            message="Parent donation batch is held, expired, or recalled.",
        )

    _consume_token(
        session=session,
        job_id=job.id,
        purpose="PICKUP_OTP",
        raw_token=otp_code,
        settings=settings,
    )

    alloc = session.get(Allocation, job.allocation_id)
    if alloc is None or actual_qty <= 0 or actual_qty > alloc.allocated_portions:
        raise AppError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="INVALID_PICKUP_QUANTITY",
            message="Actual pickup quantity must be between 1 and allocated portions.",
        )

    job.status = "PICKED_UP"
    job.version += 1
    alloc.status = "PICKED_UP"
    alloc.version += 1

    session.add(
        PassportEvent(
            donation_id=job.donation_id,
            event_type="PICKUP_OTP_VERIFIED",
            actor=f"{actor_role}:{actor_user_id}",
            summary=f"Single-use pickup OTP verified for {actual_qty} portions on job {job.id}.",
        )
    )
    session.add(
        AuditEvent(
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action="JOB_PICKED_UP",
            entity_type="job",
            entity_id=str(job.id),
            new_state="PICKED_UP",
            request_id=request_id,
            detail=f"Verified OTP pickup for {actual_qty} portions.",
        )
    )
    session.flush()
    return job


def process_delivery_handover(
    *,
    session: Session,
    job: TransportJob,
    qr_token: str,
    received_qty: int,
    residual_reason: str | None,
    actor_user_id: uuid.UUID,
    actor_role: str,
    request_id: str,
    settings: Settings,
) -> Allocation:
    if job.status in {"CANCELLED", "HELD"}:
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="JOB_BLOCKED",
            message=f"Cannot confirm delivery while job is {job.status}.",
        )

    _consume_token(
        session=session,
        job_id=job.id,
        purpose="DELIVERY_QR",
        raw_token=qr_token,
        settings=settings,
    )

    alloc = session.get(Allocation, job.allocation_id)
    if alloc is None:
        raise AppError(status_code=404, code="ALLOCATION_NOT_FOUND", message="Allocation missing.")
    if received_qty < 0 or received_qty > alloc.allocated_portions:
        raise AppError(
            status_code=status.HTTP_400_BAD_REQUEST,
            code="INVALID_DELIVERY_QUANTITY",
            message="Received quantity cannot exceed allocated portions or be negative.",
        )

    residual = alloc.allocated_portions - received_qty
    alloc.delivered_portions = received_qty
    alloc.residual_portions = residual
    alloc.residual_reason = residual_reason if residual > 0 else None
    alloc.status = "DELIVERED"
    alloc.acknowledged_at = datetime.now(UTC)
    alloc.version += 1

    job.status = "DELIVERED"
    job.version += 1

    donation = session.get(Donation, job.donation_id)
    if donation is not None:
        sibling_allocs = list(
            session.execute(
                select(Allocation).where(Allocation.donation_id == donation.id)
            ).scalars()
        )
        all_delivered = all(a.status == "DELIVERED" for a in sibling_allocs)
        any_partial = any(a.residual_portions > 0 for a in sibling_allocs)
        if all_delivered and not any_partial and donation.remaining_portions == 0:
            donation.status = "COMPLETED"
        else:
            donation.status = "PARTIALLY_DELIVERED"

    session.add(
        PassportEvent(
            donation_id=job.donation_id,
            event_type="DELIVERY_QR_CONFIRMED",
            actor=f"{actor_role}:{actor_user_id}",
            summary=(
                f"Delivery QR verified: {received_qty}/{alloc.allocated_portions} portions confirmed."
                + (f" Residual: {residual} ({residual_reason or 'partial'})." if residual > 0 else "")
            ),
        )
    )
    session.add(
        AuditEvent(
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action="JOB_DELIVERED",
            entity_type="allocation",
            entity_id=str(alloc.id),
            new_state="DELIVERED",
            request_id=request_id,
            detail=f"Confirmed {received_qty} delivered, {residual} residual.",
        )
    )
    session.flush()
    return alloc
