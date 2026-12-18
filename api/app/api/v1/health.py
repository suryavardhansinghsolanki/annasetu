"""Health endpoints for liveness, database connectivity, and PostGIS readiness."""

from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Request, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.core.config import SAFETY_DISCLAIMER, Settings
from app.db.session import check_db_health

router = APIRouter(tags=["Health"])


class DatabaseStatusPayload(BaseModel):
    connected: bool
    dialect: str
    postgis_enabled: bool
    postgis_version: str | None = None
    error: str | None = None


class HealthResponse(BaseModel):
    status: str
    service: str
    version: str
    environment: str
    server_time_utc: str
    database: DatabaseStatusPayload
    safety_disclaimer: str
    request_id: str


def build_health_payload(request: Request) -> tuple[int, HealthResponse]:
    settings: Settings = request.app.state.settings
    db_health = check_db_health(request.app.state.db_engine)
    is_healthy = db_health.connected and (db_health.dialect != "postgresql" or db_health.postgis_enabled)
    status_label = "ok" if is_healthy else "degraded"
    http_status = status.HTTP_200_OK if db_health.connected else status.HTTP_503_SERVICE_UNAVAILABLE

    payload = HealthResponse(
        status=status_label,
        service="annasetu-api",
        version=settings.APP_VERSION,
        environment=settings.APP_ENV,
        server_time_utc=datetime.now(UTC).isoformat().replace("+00:00", "Z"),
        database=DatabaseStatusPayload(
            connected=db_health.connected,
            dialect=db_health.dialect,
            postgis_enabled=db_health.postgis_enabled,
            postgis_version=db_health.postgis_version,
            error=db_health.error,
        ),
        safety_disclaimer=SAFETY_DISCLAIMER,
        request_id=getattr(request.state, "request_id", "unknown"),
    )
    return http_status, payload


@router.api_route("/health", methods=["GET", "HEAD"], response_model=HealthResponse, summary="Health check")
async def get_health(request: Request) -> Response:
    http_status, payload = build_health_payload(request)
    if request.method == "HEAD":
        return Response(status_code=http_status)
    return JSONResponse(status_code=http_status, content=payload.model_dump())
