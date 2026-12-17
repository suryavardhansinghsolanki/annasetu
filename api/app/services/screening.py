"""Server-authoritative spoilage-window timer and 9-rule food safety screening engine."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

DEFAULT_RULES_CONFIG: dict[str, Any] = {
    "version": "pilot-v1.0-fssai-review-pending",
    "category_windows_minutes": {
        "COOKED_STAPLES": 240,
        "HIGH_RISK_COOKED": 120,
        "BAKERY_DRY": 720,
        "PACKAGED_SEALED": 1440,
    },
    "min_logistics_buffer_minutes": 25,
    "quantity_anomaly_multiplier": 2.0,
    "max_donor_violations_before_review": 1,
    "require_temperature_for_high_risk": True,
    "require_photo_evidence": True,
}

DEFAULT_WEIGHTS_CONFIG: dict[str, float] = {
    "deadline_slack": 0.30,
    "demand_fit": 0.25,
    "distance": 0.15,
    "volunteer_availability": 0.15,
    "receiver_reliability": 0.10,
    "fairness": 0.05,
}


@dataclass(frozen=True)
class SpoilageSnapshot:
    effective_expiry: datetime
    total_window_minutes: int
    remaining_minutes: int
    percent_left: int
    state: str  # GREEN | AMBER | RED | EXPIRED


@dataclass(frozen=True)
class ScreeningEvaluation:
    decision: str  # ELIGIBLE_FOR_FURTHER_CHECKS | MANUAL_REVIEW | REJECTED
    rule_version: str
    reason_codes: list[str]
    reason_summary: str


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def compute_spoilage_snapshot(
    *,
    prep_at: datetime,
    declared_use_by: datetime,
    category: str,
    rules: dict[str, Any] | None = None,
    now: datetime | None = None,
) -> SpoilageSnapshot:
    cfg = rules or DEFAULT_RULES_CONFIG
    current = _ensure_utc(now or datetime.now(UTC))
    prep_utc = _ensure_utc(prep_at)
    declared_utc = _ensure_utc(declared_use_by)
    windows = cfg.get("category_windows_minutes", DEFAULT_RULES_CONFIG["category_windows_minutes"])
    cat_mins = int(windows.get(category, 240))
    cat_expiry = prep_utc + timedelta(minutes=cat_mins)
    effective_expiry = min(cat_expiry, declared_utc)

    total_mins = max(1, round((effective_expiry - prep_utc).total_seconds() / 60))
    remaining_mins = round((effective_expiry - current).total_seconds() / 60)
    pct = max(0, min(100, round((remaining_mins / total_mins) * 100)))

    if remaining_mins <= 0:
        state = "EXPIRED"
    elif pct < 25:
        state = "RED"
    elif pct <= 50:
        state = "AMBER"
    else:
        state = "GREEN"

    return SpoilageSnapshot(
        effective_expiry=effective_expiry,
        total_window_minutes=total_mins,
        remaining_minutes=remaining_mins,
        percent_left=pct,
        state=state,
    )


def evaluate_donation_screening(
    *,
    food_name: str,
    category: str,
    total_portions: int,
    prep_at: datetime,
    declared_use_by: datetime,
    storage_class: str,
    handling_history: str,
    already_served: bool,
    allergens_declared: bool,
    temperature_celsius: float | None,
    photo_hash: str | None,
    donor_declaration: bool,
    donor_verified: bool,
    donor_suspended: bool,
    donor_violations_count: int,
    donor_normal_max_portions: int,
    duplicate_photo_hash_exists: bool,
    rules: dict[str, Any] | None = None,
    now: datetime | None = None,
) -> ScreeningEvaluation:
    cfg = rules or DEFAULT_RULES_CONFIG
    rule_version = str(cfg.get("version", DEFAULT_RULES_CONFIG["version"]))
    min_buffer = int(cfg.get("min_logistics_buffer_minutes", 25))
    anomaly_mult = float(cfg.get("quantity_anomaly_multiplier", 2.0))
    max_violations = int(cfg.get("max_donor_violations_before_review", 1))
    require_temp_hr = bool(cfg.get("require_temperature_for_high_risk", True))
    require_photo = bool(cfg.get("require_photo_evidence", True))

    if already_served:
        return ScreeningEvaluation(
            decision="REJECTED",
            rule_version=rule_version,
            reason_codes=["ALREADY_SERVED_OR_PLATED"],
            reason_summary="Blocked: food already served or plated to customers cannot be redistributed.",
        )

    snap = compute_spoilage_snapshot(
        prep_at=prep_at,
        declared_use_by=declared_use_by,
        category=category,
        rules=cfg,
        now=now,
    )
    if snap.remaining_minutes <= 0:
        return ScreeningEvaluation(
            decision="REJECTED",
            rule_version=rule_version,
            reason_codes=["SAFE_WINDOW_EXPIRED"],
            reason_summary="Blocked: safe-use window or declared consume-by time has already passed.",
        )

    if snap.remaining_minutes < min_buffer:
        return ScreeningEvaluation(
            decision="REJECTED",
            rule_version=rule_version,
            reason_codes=["INSUFFICIENT_LOGISTICS_TIME"],
            reason_summary=f"Blocked: only {snap.remaining_minutes}m left; needs at least {min_buffer}m for pickup/delivery.",
        )

    if category == "HIGH_RISK_COOKED" and storage_class == "AMBIENT":
        return ScreeningEvaluation(
            decision="REJECTED",
            rule_version=rule_version,
            reason_codes=["STORAGE_MISMATCH_HIGH_RISK_AMBIENT"],
            reason_summary="Blocked: high-risk cooked food cannot be held at ambient room temperature.",
        )

    if temperature_celsius is not None:
        if storage_class == "HOT_HELD" and temperature_celsius < 60.0:
            return ScreeningEvaluation(
                decision="REJECTED",
                rule_version=rule_version,
                reason_codes=["TEMPERATURE_BELOW_HOT_HOLD_SAFE_ZONE"],
                reason_summary=f"Blocked: {temperature_celsius}°C is inside the 5-60°C risk zone for hot-held food.",
            )
        if storage_class == "CHILLED" and temperature_celsius > 5.0:
            return ScreeningEvaluation(
                decision="REJECTED",
                rule_version=rule_version,
                reason_codes=["TEMPERATURE_ABOVE_CHILLED_SAFE_ZONE"],
                reason_summary=f"Blocked: {temperature_celsius}°C exceeds 5°C chilled safe limit.",
            )

    review_reasons: list[str] = []
    if not food_name.strip() or total_portions <= 0 or not handling_history.strip() or not donor_declaration:
        review_reasons.append("MANDATORY_FIELD_MISSING")
    if not allergens_declared:
        review_reasons.append("ALLERGENS_NOT_DECLARED")
    if require_temp_hr and category == "HIGH_RISK_COOKED" and temperature_celsius is None:
        review_reasons.append("HIGH_RISK_TEMPERATURE_MISSING")
    if require_photo and not photo_hash:
        review_reasons.append("PHOTO_EVIDENCE_MISSING")
    elif photo_hash and duplicate_photo_hash_exists:
        review_reasons.append("DUPLICATE_PHOTO_HASH_REUSED")
    if not donor_verified or donor_suspended:
        review_reasons.append("UNVERIFIED_OR_SUSPENDED_DONOR")
    else:
        if donor_violations_count > max_violations:
            review_reasons.append("DONOR_VIOLATIONS_ABOVE_THRESHOLD")
        if total_portions > donor_normal_max_portions * anomaly_mult:
            review_reasons.append("QUANTITY_ANOMALY_ABOVE_NORMAL_RANGE")

    if review_reasons:
        return ScreeningEvaluation(
            decision="MANUAL_REVIEW",
            rule_version=rule_version,
            reason_codes=review_reasons,
            reason_summary=f"Held for manual safety review: {', '.join(review_reasons)}.",
        )

    return ScreeningEvaluation(
        decision="ELIGIBLE_FOR_FURTHER_CHECKS",
        rule_version=rule_version,
        reason_codes=["CHECKS_PASSED_AWAITING_REVIEWER"],
        reason_summary="Automated checks passed. Requires Safety Reviewer approval before dispatch.",
    )
