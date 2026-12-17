"""Smart constraint-first matching, atomic DB reservations, and timeout/cancel replanning."""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import generate_numeric_otp, generate_signed_qr_token, hash_secret_token
from app.core.config import Settings
from app.db.models import (
    Allocation,
    AuditEvent,
    Demand,
    Donation,
    FundingReservation,
    FundPool,
    HandoffToken,
    LedgerEntry,
    Organisation,
    PassportEvent,
    TransportCapacity,
    TransportJob,
)
from app.services.routing import GeoCoord, get_cached_or_osrm_travel
from app.services.screening import (
    DEFAULT_RULES_CONFIG,
    DEFAULT_WEIGHTS_CONFIG,
    compute_spoilage_snapshot,
)


@dataclass(frozen=True)
class MatchPlanOutcome:
    feasible: bool
    error_code: str | None
    allocations: list[Allocation]
    jobs: list[TransportJob]
    total_allocated: int
    total_reserved_paise: int
    issued_tokens: list[dict[str, str]]  # Only returned at creation or demo inspection


def is_storage_compatible(batch_storage: str, receiver_caps: list[str]) -> bool:
    if batch_storage in receiver_caps:
        return True
    if batch_storage == "HOT_HELD":
        return "HOT_HELD" in receiver_caps or "CHILLED" in receiver_caps
    if batch_storage == "CHILLED":
        return "CHILLED" in receiver_caps or "FROZEN" in receiver_caps
    return False


def _lock_query(stmt: Any, session: Session) -> Any:
    if session.bind is not None and session.bind.dialect.name == "postgresql":
        return stmt.with_for_update()
    return stmt


def plan_and_reserve_batch(
    *,
    session: Session,
    donation_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    actor_role: str,
    request_id: str,
    settings: Settings,
    rules: dict[str, Any] | None = None,
    weights: dict[str, float] | None = None,
    excluded_driver_ids: set[uuid.UUID] | None = None,
) -> MatchPlanOutcome:
    cfg = rules or DEFAULT_RULES_CONFIG
    w = weights or DEFAULT_WEIGHTS_CONFIG
    now = datetime.now(UTC)
    excluded_drivers = excluded_driver_ids or set()

    donation = session.execute(
        _lock_query(select(Donation).where(Donation.id == donation_id), session)
    ).scalar_one_or_none()

    if donation is None or donation.status not in {"ELIGIBLE", "PLANNED"} or donation.remaining_portions <= 0:
        return MatchPlanOutcome(
            feasible=False,
            error_code="BATCH_NOT_ELIGIBLE",
            allocations=[],
            jobs=[],
            total_allocated=0,
            total_reserved_paise=0,
            issued_tokens=[],
        )

    spoilage = compute_spoilage_snapshot(
        prep_at=donation.prep_at,
        declared_use_by=donation.declared_use_by,
        category=donation.category,
        rules=cfg,
        now=now,
    )
    if spoilage.remaining_minutes <= 0:
        donation.status = "EXPIRED"
        return MatchPlanOutcome(
            feasible=False,
            error_code="BATCH_EXPIRED",
            allocations=[],
            jobs=[],
            total_allocated=0,
            total_reserved_paise=0,
            issued_tokens=[],
        )

    min_buffer = int(cfg.get("min_logistics_buffer_minutes", 25))
    demands = list(
        session.execute(
            _lock_query(
                select(Demand).where(Demand.status == "OPEN", Demand.remaining_portions > 0),
                session,
            )
        ).scalars()
    )
    transports = list(
        session.execute(
            select(TransportCapacity).where(
                TransportCapacity.available.is_(True),
                TransportCapacity.shift_active.is_(True),
                TransportCapacity.max_portions > 0,
            )
        ).scalars()
    )
    funds = list(
        session.execute(_lock_query(select(FundPool).where(FundPool.available_paise > 0), session)).scalars()
    )

    eligible_transports = [
        t
        for t in transports
        if t.id not in excluded_drivers
        and (
            donation.category != "HIGH_RISK_COOKED"
            or (donation.storage_class == "CHILLED" and t.supports_chilled)
            or (donation.storage_class == "HOT_HELD" and t.supports_hot)
        )
    ]

    scored: list[tuple[float, Demand, float, int]] = []
    batch_coord = GeoCoord(donation.lat, donation.lng, donation.food_name)

    for demand in demands:
        org = session.get(Organisation, demand.receiver_org_id)
        if org is None or org.verification_status != "VERIFIED" or not org.is_open:
            continue
        if donation.dietary not in demand.accepted_dietary:
            continue
        if any(a.lower() in [x.lower() for x in demand.excluded_allergens] for a in donation.allergens_list):
            continue
        if not is_storage_compatible(donation.storage_class, demand.storage_capabilities):
            continue
        open_until = demand.open_until
        if open_until.tzinfo is None:
            open_until = open_until.replace(tzinfo=UTC)
        if open_until <= now:
            continue

        rec_coord = GeoCoord(org.lat, org.lng, org.name)
        est = get_cached_or_osrm_travel(a=batch_coord, b=rec_coord, session=session, settings=settings)
        if est.eta_minutes + min_buffer > spoilage.remaining_minutes:
            continue
        if not eligible_transports:
            continue

        slack_term = max(0.0, min(1.0, (spoilage.remaining_minutes - est.eta_minutes - min_buffer) / 180.0))
        demand_fit = min(
            1.0,
            min(donation.remaining_portions, demand.remaining_portions) / max(1, demand.remaining_portions),
        )
        dist_term = max(0.0, min(1.0, 1.0 - est.eta_minutes / 60.0))
        vol_term = min(1.0, len(eligible_transports) / 3.0)
        rel_term = max(0.0, min(1.0, demand.reliability))
        fair_term = 0.05 if demand.is_community_fridge else max(0.0, min(1.0, demand.fairness_boost))

        raw_score = (
            w["deadline_slack"] * slack_term
            + w["demand_fit"] * demand_fit
            + w["distance"] * dist_term
            + w["volunteer_availability"] * vol_term
            + w["receiver_reliability"] * rel_term
            + w["fairness"] * fair_term
        )
        final_score = round(raw_score * 0.6 if demand.is_community_fridge else raw_score, 4)
        scored.append((final_score, demand, est.distance_km, est.eta_minutes))

    scored.sort(key=lambda item: item[0], reverse=True)

    created_allocs: list[Allocation] = []
    created_jobs: list[TransportJob] = []
    issued_tokens: list[dict[str, str]] = []
    total_allocated = 0
    total_reserved_paise = 0
    unfunded_blocked = False

    for score_val, demand, dist_km, eta_mins in scored:
        if donation.remaining_portions <= 0:
            break

        total_avail_funds = sum(f.available_paise for f in funds)
        desired_amount = min(donation.remaining_portions, demand.remaining_portions)
        affordable_transports = sorted(
            [t for t in eligible_transports if t.estimated_rate_paise <= total_avail_funds],
            key=lambda t: (
                0 if t.max_portions >= desired_amount else 1,
                t.estimated_rate_paise,
                -t.max_portions,
            ),
        )
        if not affordable_transports:
            unfunded_blocked = True
            continue

        chosen_transport = affordable_transports[0]
        amount = min(desired_amount, chosen_transport.max_portions)
        if amount <= 0:
            continue

        # Atomic reservation of portions, demand capacity, and funding
        donation.remaining_portions -= amount
        donation.version += 1
        demand.remaining_portions -= amount
        demand.version += 1
        total_allocated += amount

        alloc = Allocation(
            donation_id=donation.id,
            demand_id=demand.id,
            receiver_org_id=demand.receiver_org_id,
            allocated_portions=amount,
            delivered_portions=0,
            residual_portions=amount,
            score=score_val,
            status="RESERVED",
            is_synthetic=donation.is_synthetic or demand.is_synthetic,
        )
        session.add(alloc)
        session.flush()

        job = TransportJob(
            allocation_id=alloc.id,
            donation_id=donation.id,
            transport_capacity_id=chosen_transport.id,
            driver_user_id=chosen_transport.driver_user_id,
            distance_km=dist_km,
            eta_minutes=eta_mins,
            estimated_cost_paise=chosen_transport.estimated_rate_paise,
            status="OFFERED",
            offer_expires_at=now + timedelta(minutes=5),
            is_synthetic=donation.is_synthetic or chosen_transport.is_synthetic,
        )
        session.add(job)
        session.flush()

        if chosen_transport.estimated_rate_paise > 0:
            needed = chosen_transport.estimated_rate_paise
            for pool in funds:
                if needed <= 0:
                    break
                if pool.available_paise >= needed:
                    pool.available_paise -= needed
                    pool.reserved_paise += needed
                    session.add(
                        FundingReservation(
                            fund_id=pool.id,
                            job_id=job.id,
                            amount_paise=needed,
                            status="RESERVED",
                        )
                    )
                    session.add(
                        LedgerEntry(
                            fund_id=pool.id,
                            job_id=job.id,
                            state="RESERVED",
                            amount_paise=needed,
                            idempotency_key=f"reserve-{job.id}",
                            note=f"Reserved transport cost for donation {donation.code}",
                            actor_user_id=actor_user_id,
                        )
                    )
                    total_reserved_paise += needed
                    needed = 0

        raw_otp = generate_numeric_otp(6)
        raw_qr = generate_signed_qr_token(job.id)
        session.add(
            HandoffToken(
                job_id=job.id,
                purpose="PICKUP_OTP",
                token_hash=hash_secret_token(raw_otp, settings.TOKEN_PEPPER),
                expires_at=now + timedelta(hours=6),
            )
        )
        session.add(
            HandoffToken(
                job_id=job.id,
                purpose="DELIVERY_QR",
                token_hash=hash_secret_token(raw_qr, settings.TOKEN_PEPPER),
                expires_at=now + timedelta(hours=8),
            )
        )

        created_allocs.append(alloc)
        created_jobs.append(job)
        issued_tokens.append(
            {
                "job_id": str(job.id),
                "allocation_id": str(alloc.id),
                "pickup_otp": raw_otp,
                "delivery_qr": raw_qr,
            }
        )

    if total_allocated == 0:
        return MatchPlanOutcome(
            feasible=False,
            error_code="NO_FEASIBLE_FUNDED_ROUTE" if unfunded_blocked else "NO_ELIGIBLE_RECEIVER",
            allocations=[],
            jobs=[],
            total_allocated=0,
            total_reserved_paise=0,
            issued_tokens=[],
        )

    donation.status = "PLANNED"
    session.add(
        PassportEvent(
            donation_id=donation.id,
            event_type="MATCHING_PLANNED",
            actor=f"{actor_role}:{actor_user_id}",
            summary=f"Allocated {total_allocated} portions across {len(created_allocs)} receiver(s).",
        )
    )
    session.add(
        AuditEvent(
            actor_user_id=actor_user_id,
            actor_role=actor_role,
            action="DONATION_PLANNED",
            entity_type="donation",
            entity_id=str(donation.id),
            previous_state="ELIGIBLE",
            new_state="PLANNED",
            request_id=request_id,
            detail=f"Allocated {total_allocated} portions; reserved {total_reserved_paise} paise.",
        )
    )
    session.flush()

    return MatchPlanOutcome(
        feasible=True,
        error_code=None,
        allocations=created_allocs,
        jobs=created_jobs,
        total_allocated=total_allocated,
        total_reserved_paise=total_reserved_paise,
        issued_tokens=issued_tokens,
    )
