"""Pytest fixtures for AnnaSetu API unit & full-flow integration tests."""

from __future__ import annotations

import os
import sys
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[2]
API_DIR = ROOT_DIR / "api"
for p in (ROOT_DIR, API_DIR):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

os.environ.setdefault("APP_ENV", "test")
os.environ.setdefault("DATABASE_URL", "sqlite+pysqlite:///:memory:")
os.environ.setdefault("ALLOW_MOCK_OTP", "true")

from db.seed.jaipur_seed import seed_synthetic_jaipur_data  # noqa: E402
from sqlalchemy import select  # noqa: E402

from app.core.auth import issue_access_token  # noqa: E402
from app.db import models as _models  # noqa: E402, F401
from app.db.base import Base  # noqa: E402
from app.db.models import Membership, Organisation, User  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture()
def app():  # type: ignore[no-untyped-def]
    application = create_app()
    Base.metadata.create_all(bind=application.state.db_engine)
    with application.state.session_factory() as session:
        seed_synthetic_jaipur_data(session)
    return application


@pytest.fixture()
def client(app) -> Generator[TestClient, None, None]:  # type: ignore[no-untyped-def]
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def auth_headers(app) -> dict[str, dict[str, str]]:  # type: ignore[no-untyped-def]
    settings = app.state.settings
    with app.state.session_factory() as session:

        def token_for(email: str, role_override: str | None = None) -> dict[str, str]:
            user = session.execute(select(User).where(User.email == email)).scalar_one()
            mem = session.execute(
                select(Membership).where(Membership.user_id == user.id)
            ).scalar_one_or_none()
            role = role_override or (mem.role if mem else "donor")
            org_id = mem.organisation_id if mem else None
            jwt_tok = issue_access_token(
                user_id=user.id,
                email=user.email,
                role=role,
                organisation_id=org_id,
                settings=settings,
            )
            return {"Authorization": f"Bearer {jwt_tok}"}

        other_org = Organisation(
            name="Unrelated Hotel [SYNTHETIC DEMO]",
            role="donor",
            verification_status="VERIFIED",
            address="Jaipur",
            contact_name="Other",
            contact_email="other@annasetu.invalid",
            storage_capabilities=["HOT_HELD"],
            is_synthetic=True,
        )
        other_user = User(
            email="other@annasetu.invalid",
            full_name="Other User",
            role="donor",
            email_verified=True,
            approval_status="APPROVED",
            is_synthetic=True,
        )
        session.add_all([other_org, other_user])
        session.flush()
        session.add(Membership(user_id=other_user.id, organisation_id=other_org.id, role="donor"))
        session.commit()

        return {
            "admin": token_for("admin.demo@annasetu.invalid", "admin"),
            "safety": token_for("safety.demo@annasetu.invalid", "safety_reviewer"),
            "donor": token_for("donor.demo@annasetu.invalid", "donor"),
            "receiver_a": token_for("kitchena.demo@annasetu.invalid", "receiver"),
            "receiver_b": token_for("shelterb.demo@annasetu.invalid", "receiver"),
            "receiver_c": token_for("ngoc.demo@annasetu.invalid", "receiver"),
            "volunteer": token_for("volunteer.demo@annasetu.invalid", "volunteer"),
            "paid_driver": token_for("fleet.demo@annasetu.invalid", "volunteer"),
            "sponsor": token_for("sponsor.demo@annasetu.invalid", "sponsor"),
            "unrelated_donor": token_for("other@annasetu.invalid", "donor"),
        }
