"""Phase 2 Auth, RBAC, email verification, approvals, and refresh token rotation schema.

Revision ID: 20261218_0003
Revises: 20261218_0002
Create Date: 2026-12-18 03:55:00+00:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "20261218_0003"
down_revision: str | Sequence[str] | None = "20261218_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("role", sa.String(length=40), nullable=False, server_default="donor"))
    op.add_column("users", sa.Column("password_hash", sa.String(length=256), nullable=True))
    op.add_column(
        "users", sa.Column("email_verified", sa.Boolean(), nullable=False, server_default=sa.text("false"))
    )
    op.add_column(
        "users",
        sa.Column("approval_status", sa.String(length=32), nullable=False, server_default="PENDING"),
    )
    op.add_column(
        "users", sa.Column("failed_login_attempts", sa.Integer(), nullable=False, server_default="0")
    )
    op.add_column("users", sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("vehicle_type", sa.String(length=64), nullable=True))
    op.add_column("users", sa.Column("service_area", sa.String(length=160), nullable=True))
    op.add_column("users", sa.Column("license_ref", sa.String(length=120), nullable=True))

    op.add_column(
        "otp_challenges",
        sa.Column("purpose", sa.String(length=32), nullable=False, server_default="LOGIN"),
    )

    op.create_table(
        "refresh_tokens",
        sa.Column("id", sa.Uuid(as_uuid=True), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("token_hash", sa.String(length=128), nullable=False, unique=True),
        sa.Column("family_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_refresh_tokens_user_id", "refresh_tokens", ["user_id"])
    op.create_index("ix_refresh_tokens_family_id", "refresh_tokens", ["family_id"])


def downgrade() -> None:
    op.drop_index("ix_refresh_tokens_family_id", table_name="refresh_tokens")
    op.drop_index("ix_refresh_tokens_user_id", table_name="refresh_tokens")
    op.drop_table("refresh_tokens")
    op.drop_column("otp_challenges", "purpose")
    for col in (
        "license_ref",
        "service_area",
        "vehicle_type",
        "locked_until",
        "failed_login_attempts",
        "approval_status",
        "email_verified",
        "password_hash",
        "role",
    ):
        op.drop_column("users", col)
