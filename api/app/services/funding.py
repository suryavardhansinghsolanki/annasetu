"""Simulated funding ledger, reservation release, and single-settlement payout approval."""

from __future__ import annotations

import uuid

from fastapi import status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.db.models import (
    AuditEvent,
    FundingReservation,
    FundPool,
    LedgerEntry,
    PayoutRecord,
    TransportJob,
)


def release_job_reservation(
    *,
    session: Session,
    job_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    reason: str,
) -> int:
    res = session.execute(
        select(FundingReservation).where(
            FundingReservation.job_id == job_id,
            FundingReservation.status == "RESERVED",
        )
    ).scalar_one_or_none()
    if res is None:
        return 0

    pool = session.get(FundPool, res.fund_id)
    if pool is not None:
        pool.reserved_paise = max(0, pool.reserved_paise - res.amount_paise)
        pool.available_paise += res.amount_paise

    res.status = "RELEASED"
    session.add(
        LedgerEntry(
            fund_id=res.fund_id,
            job_id=job_id,
            state="RELEASED",
            amount_paise=res.amount_paise,
            idempotency_key=f"release-{job_id}",
            note=f"Released reservation ({reason})",
            actor_user_id=actor_user_id,
        )
    )
    session.flush()
    return res.amount_paise


def approve_and_settle_job_payout(
    *,
    session: Session,
    job: TransportJob,
    approver_user_id: uuid.UUID,
    approver_role: str,
    payment_ref: str,
    request_id: str,
) -> PayoutRecord:
    if approver_role in {"volunteer", "driver"} or approver_user_id == job.driver_user_id:
        raise AppError(
            status_code=status.HTTP_403_FORBIDDEN,
            code="SELF_PAYOUT_FORBIDDEN",
            message="Drivers and volunteers cannot approve their own payouts.",
        )
    if job.status != "DELIVERED":
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="DELIVERY_NOT_VERIFIED",
            message="Payout can only be approved after verified QR delivery.",
        )

    existing_payout = session.execute(
        select(PayoutRecord).where(PayoutRecord.job_id == job.id)
    ).scalar_one_or_none()
    if existing_payout is not None:
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="DUPLICATE_SETTLEMENT_BLOCKED",
            message="Payout for this job has already been settled once.",
        )

    res = session.execute(
        select(FundingReservation).where(FundingReservation.job_id == job.id)
    ).scalar_one_or_none()
    if res is None or res.status != "RESERVED":
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="NO_ACTIVE_RESERVATION",
            message="No active funding reservation found for this job.",
        )

    pool = session.get(FundPool, res.fund_id)
    if pool is None or pool.reserved_paise < res.amount_paise:
        raise AppError(
            status_code=status.HTTP_409_CONFLICT,
            code="INSUFFICIENT_RESERVED_FUNDS",
            message="Reserved balance insufficient for settlement.",
        )

    pool.reserved_paise -= res.amount_paise
    pool.settled_paise += res.amount_paise
    res.status = "SETTLED"

    payout = PayoutRecord(
        job_id=job.id,
        reservation_id=res.id,
        approved_by_user_id=approver_user_id,
        amount_paise=res.amount_paise,
        payment_ref=payment_ref,
        status="SETTLED",
    )
    session.add(payout)
    session.add(
        LedgerEntry(
            fund_id=res.fund_id,
            job_id=job.id,
            state="SETTLED",
            amount_paise=res.amount_paise,
            idempotency_key=f"settle-{job.id}",
            note=f"Simulated settlement approved (ref={payment_ref}; no real money moves)",
            actor_user_id=approver_user_id,
        )
    )
    session.add(
        AuditEvent(
            actor_user_id=approver_user_id,
            actor_role=approver_role,
            action="PAYOUT_SETTLED",
            entity_type="payout",
            entity_id=str(job.id),
            new_state="SETTLED",
            request_id=request_id,
            detail=f"Settled {res.amount_paise} paise (simulated).",
        )
    )
    session.flush()
    return payout
