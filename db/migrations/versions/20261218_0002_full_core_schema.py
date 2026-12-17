"""Full AnnaSetu core schema migration.

Revision ID: 20261218_0002
Revises: 20261217_0001
Create Date: 2026-12-18 00:45:00+00:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261218_0002"
down_revision: str | Sequence[str] | None = "20261217_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("email", sa.String(length=255), nullable=False, unique=True),
        sa.Column("phone", sa.String(length=32), nullable=True),
        sa.Column("full_name", sa.String(length=160), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "organisations",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(length=200), nullable=False),
        sa.Column("role", sa.String(length=40), nullable=False),
        sa.Column("verification_status", sa.String(length=32), nullable=False),
        sa.Column("address", sa.String(length=400), nullable=False),
        sa.Column("license_ref", sa.String(length=120), nullable=True),
        sa.Column("contact_name", sa.String(length=120), nullable=False),
        sa.Column("contact_email", sa.String(length=255), nullable=False),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("storage_capabilities", sa.JSON(), nullable=False),
        sa.Column("dietary_supported", sa.JSON(), nullable=False),
        sa.Column("is_open", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "memberships",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "organisation_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("organisations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("role", sa.String(length=40), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "organisation_id", name="uq_user_org"),
    )
    op.create_table(
        "otp_challenges",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("identifier", sa.String(length=255), nullable=False),
        sa.Column("otp_hash", sa.String(length=128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "donor_profiles",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "organisation_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("organisations.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("reliability_score", sa.Float(), nullable=False),
        sa.Column("violations_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("normal_max_portions", sa.Integer(), nullable=False, server_default="500"),
        sa.Column("is_suspended", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "safety_rule_configs",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("version", sa.String(length=80), nullable=False, unique=True),
        sa.Column("rules_json", sa.JSON(), nullable=False),
        sa.Column("weights_json", sa.JSON(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "donations",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("code", sa.String(length=32), nullable=False, unique=True),
        sa.Column("donor_org_id", sa.Uuid(as_uuid=True), sa.ForeignKey("organisations.id"), nullable=False),
        sa.Column("food_name", sa.String(length=200), nullable=False),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("dietary", sa.String(length=16), nullable=False),
        sa.Column("total_portions", sa.Integer(), nullable=False),
        sa.Column("remaining_portions", sa.Integer(), nullable=False),
        sa.Column("unit", sa.String(length=32), nullable=False),
        sa.Column("prep_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("declared_use_by", sa.DateTime(timezone=True), nullable=False),
        sa.Column("pickup_window_end", sa.DateTime(timezone=True), nullable=False),
        sa.Column("storage_class", sa.String(length=32), nullable=False),
        sa.Column("handling_history", sa.Text(), nullable=False),
        sa.Column("already_served", sa.Boolean(), nullable=False),
        sa.Column("allergens_declared", sa.Boolean(), nullable=False),
        sa.Column("allergens_list", sa.JSON(), nullable=False),
        sa.Column("temperature_celsius", sa.Float(), nullable=True),
        sa.Column("photo_storage_key", sa.String(length=300), nullable=True),
        sa.Column("photo_hash", sa.String(length=128), nullable=True),
        sa.Column("donor_declaration", sa.Boolean(), nullable=False),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("total_portions > 0", name="ck_donations_total_pos"),
        sa.CheckConstraint("remaining_portions >= 0", name="ck_donations_remaining_nonneg"),
    )
    op.create_table(
        "screening_results",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "donation_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("donations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("rule_version", sa.String(length=80), nullable=False),
        sa.Column("decision", sa.String(length=48), nullable=False),
        sa.Column("reason_codes", sa.JSON(), nullable=False),
        sa.Column("reason_summary", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "safety_reviews",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "donation_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("donations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("reviewer_user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("decision", sa.String(length=32), nullable=False),
        sa.Column("note", sa.Text(), nullable=False),
        sa.Column("rule_version", sa.String(length=80), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "checkpoints",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "donation_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("donations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("actor_user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("stage", sa.String(length=24), nullable=False),
        sa.Column("measured_celsius", sa.Float(), nullable=False),
        sa.Column("note", sa.String(length=300), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "demands",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "receiver_org_id", sa.Uuid(as_uuid=True), sa.ForeignKey("organisations.id"), nullable=False
        ),
        sa.Column("is_community_fridge", sa.Boolean(), nullable=False),
        sa.Column("accepted_dietary", sa.JSON(), nullable=False),
        sa.Column("excluded_allergens", sa.JSON(), nullable=False),
        sa.Column("storage_capabilities", sa.JSON(), nullable=False),
        sa.Column("required_portions", sa.Integer(), nullable=False),
        sa.Column("remaining_portions", sa.Integer(), nullable=False),
        sa.Column("open_until", sa.DateTime(timezone=True), nullable=False),
        sa.Column("urgency", sa.Float(), nullable=False),
        sa.Column("reliability", sa.Float(), nullable=False),
        sa.Column("fairness_boost", sa.Float(), nullable=False),
        sa.Column("fridge_stock_note", sa.String(length=300), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("required_portions > 0", name="ck_demands_req_pos"),
        sa.CheckConstraint("remaining_portions >= 0", name="ck_demands_rem_nonneg"),
    )
    op.create_table(
        "transport_capacity",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("partner_org_id", sa.Uuid(as_uuid=True), sa.ForeignKey("organisations.id"), nullable=False),
        sa.Column("driver_user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("mode", sa.String(length=32), nullable=False),
        sa.Column("vehicle_type", sa.String(length=120), nullable=False),
        sa.Column("max_portions", sa.Integer(), nullable=False),
        sa.Column("supports_hot", sa.Boolean(), nullable=False),
        sa.Column("supports_chilled", sa.Boolean(), nullable=False),
        sa.Column("available", sa.Boolean(), nullable=False),
        sa.Column("shift_active", sa.Boolean(), nullable=False),
        sa.Column("training_completed", sa.Boolean(), nullable=False),
        sa.Column("estimated_rate_paise", sa.Integer(), nullable=False),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "allocations",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("donation_id", sa.Uuid(as_uuid=True), sa.ForeignKey("donations.id"), nullable=False),
        sa.Column("demand_id", sa.Uuid(as_uuid=True), sa.ForeignKey("demands.id"), nullable=False),
        sa.Column(
            "receiver_org_id", sa.Uuid(as_uuid=True), sa.ForeignKey("organisations.id"), nullable=False
        ),
        sa.Column("allocated_portions", sa.Integer(), nullable=False),
        sa.Column("delivered_portions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("residual_portions", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("residual_reason", sa.String(length=240), nullable=True),
        sa.Column("score", sa.Float(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("recall_acknowledged", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "jobs",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("allocation_id", sa.Uuid(as_uuid=True), sa.ForeignKey("allocations.id"), nullable=False),
        sa.Column("donation_id", sa.Uuid(as_uuid=True), sa.ForeignKey("donations.id"), nullable=False),
        sa.Column(
            "transport_capacity_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("transport_capacity.id"),
            nullable=False,
        ),
        sa.Column("driver_user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("distance_km", sa.Float(), nullable=False),
        sa.Column("eta_minutes", sa.Integer(), nullable=False),
        sa.Column("estimated_cost_paise", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("offer_expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("cancellation_reason", sa.String(length=240), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "handoff_tokens",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "job_id", sa.Uuid(as_uuid=True), sa.ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("purpose", sa.String(length=24), nullable=False),
        sa.Column("token_hash", sa.String(length=128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("job_id", "purpose", name="uq_job_purpose_token"),
    )
    op.create_table(
        "passport_events",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("donation_id", sa.Uuid(as_uuid=True), sa.ForeignKey("donations.id"), nullable=False),
        sa.Column("event_type", sa.String(length=64), nullable=False),
        sa.Column("actor", sa.String(length=160), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("metadata_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "funds",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("sponsor_org_id", sa.Uuid(as_uuid=True), sa.ForeignKey("organisations.id"), nullable=False),
        sa.Column("channel", sa.String(length=32), nullable=False),
        sa.Column("restriction", sa.String(length=240), nullable=False),
        sa.Column("available_paise", sa.Integer(), nullable=False),
        sa.Column("reserved_paise", sa.Integer(), nullable=False),
        sa.Column("settled_paise", sa.Integer(), nullable=False),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "reservations",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("fund_id", sa.Uuid(as_uuid=True), sa.ForeignKey("funds.id"), nullable=False),
        sa.Column("job_id", sa.Uuid(as_uuid=True), sa.ForeignKey("jobs.id"), nullable=False, unique=True),
        sa.Column("amount_paise", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "ledger_entries",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("fund_id", sa.Uuid(as_uuid=True), sa.ForeignKey("funds.id"), nullable=False),
        sa.Column("job_id", sa.Uuid(as_uuid=True), sa.ForeignKey("jobs.id"), nullable=True),
        sa.Column("state", sa.String(length=24), nullable=False),
        sa.Column("amount_paise", sa.Integer(), nullable=False),
        sa.Column("idempotency_key", sa.String(length=120), nullable=False, unique=True),
        sa.Column("note", sa.Text(), nullable=False),
        sa.Column("actor_user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "payouts",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("job_id", sa.Uuid(as_uuid=True), sa.ForeignKey("jobs.id"), nullable=False, unique=True),
        sa.Column("reservation_id", sa.Uuid(as_uuid=True), sa.ForeignKey("reservations.id"), nullable=False),
        sa.Column("approved_by_user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("amount_paise", sa.Integer(), nullable=False),
        sa.Column("payment_ref", sa.String(length=120), nullable=False, unique=True),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "events",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("host_org_id", sa.Uuid(as_uuid=True), sa.ForeignKey("organisations.id"), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("venue_label", sa.String(length=240), nullable=False),
        sa.Column("lat", sa.Float(), nullable=False),
        sa.Column("lng", sa.Float(), nullable=False),
        sa.Column("food_ready_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("guest_count", sa.Integer(), nullable=False),
        sa.Column("est_surplus_min", sa.Integer(), nullable=False),
        sa.Column("est_surplus_max", sa.Integer(), nullable=False),
        sa.Column("pre_committed_receiver_ids", sa.JSON(), nullable=False),
        sa.Column("pre_positioned_driver_ids", sa.JSON(), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("triggered_donation_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("is_synthetic", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "recalls",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("donation_id", sa.Uuid(as_uuid=True), sa.ForeignKey("donations.id"), nullable=False),
        sa.Column("triggered_by_user_id", sa.Uuid(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "audit_events",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("actor_user_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column("actor_role", sa.String(length=40), nullable=False),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("entity_type", sa.String(length=48), nullable=False),
        sa.Column("entity_id", sa.String(length=64), nullable=False),
        sa.Column("previous_state", sa.String(length=48), nullable=True),
        sa.Column("new_state", sa.String(length=48), nullable=True),
        sa.Column("request_id", sa.String(length=64), nullable=False),
        sa.Column("detail", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "idempotency_records",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("key", sa.String(length=160), nullable=False, unique=True),
        sa.Column("endpoint", sa.String(length=120), nullable=False),
        sa.Column("status_code", sa.Integer(), nullable=False),
        sa.Column("response_json", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "route_cache",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("cache_key", sa.String(length=120), nullable=False, unique=True),
        sa.Column("distance_km", sa.Float(), nullable=False),
        sa.Column("eta_minutes", sa.Integer(), nullable=False),
        sa.Column("source", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "whatsapp_sessions",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column("sender_phone", sa.String(length=40), nullable=False, unique=True),
        sa.Column("draft_json", sa.JSON(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    for tbl in [
        "whatsapp_sessions",
        "route_cache",
        "idempotency_records",
        "audit_events",
        "recalls",
        "events",
        "payouts",
        "ledger_entries",
        "reservations",
        "funds",
        "passport_events",
        "handoff_tokens",
        "jobs",
        "allocations",
        "transport_capacity",
        "demands",
        "checkpoints",
        "safety_reviews",
        "screening_results",
        "donations",
        "safety_rule_configs",
        "donor_profiles",
        "otp_challenges",
        "memberships",
        "organisations",
        "users",
    ]:
        op.drop_table(tbl)
