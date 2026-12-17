"""Database engine, session management, and health checks."""

from __future__ import annotations

from collections.abc import Generator
from dataclasses import dataclass
from typing import Any

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings


@dataclass(frozen=True)
class DatabaseHealth:
    """Structured snapshot of database connectivity and PostGIS availability."""

    connected: bool
    dialect: str
    postgis_enabled: bool
    postgis_version: str | None = None
    error: str | None = None


def create_db_engine(settings: Settings) -> Engine:
    """Create a configured SQLAlchemy Engine supporting Postgres and in-memory SQLite tests."""
    db_url = settings.sqlalchemy_database_url
    if db_url.startswith("sqlite"):
        connect_args: dict[str, Any] = {"check_same_thread": False}
        if ":memory:" in db_url:
            return create_engine(
                db_url,
                connect_args=connect_args,
                poolclass=StaticPool,
                future=True,
            )
        return create_engine(db_url, connect_args=connect_args, future=True)

    # prepare_threshold=None ensures compatibility with Supabase Transaction Pooler (PgBouncer :6543) & Session Pooler (:5432).
    pg_connect_args: dict[str, Any] = {"prepare_threshold": None} if "+psycopg" in db_url else {}
    return create_engine(
        db_url,
        connect_args=pg_connect_args,
        pool_size=settings.DB_POOL_SIZE,
        max_overflow=settings.DB_MAX_OVERFLOW,
        pool_pre_ping=True,
        pool_recycle=300,
        future=True,
    )


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    """Return a configured SQLAlchemy session factory."""
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db_session(session_factory: sessionmaker[Session]) -> Generator[Session, None, None]:
    """Yield a database session and close it safely."""
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


def check_db_health(engine: Engine) -> DatabaseHealth:
    """Verify database connectivity and inspect PostGIS availability on PostgreSQL."""
    dialect_name = engine.dialect.name
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            if dialect_name == "postgresql":
                version_row = conn.execute(
                    text(
                        "SELECT PostGIS_Version() WHERE EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'postgis')"
                    )
                ).scalar_one_or_none()
                return DatabaseHealth(
                    connected=True,
                    dialect=dialect_name,
                    postgis_enabled=version_row is not None,
                    postgis_version=str(version_row) if version_row is not None else None,
                )
            return DatabaseHealth(
                connected=True,
                dialect=dialect_name,
                postgis_enabled=False,
                postgis_version=None,
            )
    except SQLAlchemyError as exc:
        return DatabaseHealth(
            connected=False,
            dialect=dialect_name,
            postgis_enabled=False,
            error=exc.__class__.__name__,
        )
