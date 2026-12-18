"""FastAPI application entrypoint and factory."""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.auth import router as auth_v1_router
from app.api.v1.demands import router as demands_v1_router
from app.api.v1.donations import router as donations_v1_router
from app.api.v1.health import build_health_payload
from app.api.v1.health import router as health_v1_router
from app.api.v1.jobs import router as jobs_v1_router
from app.api.v1.platform import router as platform_v1_router
from app.core.config import SAFETY_DISCLAIMER, Settings, get_settings
from app.core.errors import register_exception_handlers
from app.core.security import RequestIDMiddleware, SecurityHeadersMiddleware
from app.db.session import create_db_engine, create_session_factory


def create_app(custom_settings: Settings | None = None) -> FastAPI:
    """Construct and configure the AnnaSetu FastAPI application."""
    settings = custom_settings or get_settings()

    if settings.SENTRY_DSN:
        import sentry_sdk

        sentry_sdk.init(
            dsn=settings.SENTRY_DSN,
            environment=settings.APP_ENV,
            traces_sample_rate=0.1,
            send_default_pii=False,
        )

    is_prod = settings.APP_ENV == "production"
    app = FastAPI(
        title="AnnaSetu API",
        version=settings.APP_VERSION,
        description=("Hyperlocal surplus food rescue & coordination API. " + SAFETY_DISCLAIMER),
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
    )

    engine = create_db_engine(settings)
    app.state.settings = settings
    app.state.db_engine = engine
    app.state.session_factory = create_session_factory(engine)

    # Order matters: outermost middleware runs first on request and last on response.
    allow_headers = ["Authorization", "Content-Type", "Idempotency-Key", "X-Request-ID", "X-CSRF-Token"]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=allow_headers,
        expose_headers=["X-Request-ID"],
    )
    app.add_middleware(SecurityHeadersMiddleware, is_production=is_prod)
    app.add_middleware(RequestIDMiddleware)

    register_exception_handlers(app)

    @app.get("/", tags=["Root"], summary="API service banner")
    async def root(request: Request) -> dict[str, str]:
        return {
            "service": "annasetu-api",
            "version": settings.APP_VERSION,
            "api_v1": settings.API_V1_PREFIX,
            "safety_disclaimer": SAFETY_DISCLAIMER,
            "request_id": getattr(request.state, "request_id", "unknown"),
        }

    @app.api_route("/health", methods=["GET", "HEAD"], tags=["Health"], summary="Root liveness & DB check")
    async def root_health(request: Request) -> Response:
        http_status, payload = build_health_payload(request)
        if request.method == "HEAD":
            return Response(status_code=http_status)
        return JSONResponse(status_code=http_status, content=payload.model_dump())

    for v1_router in (
        health_v1_router,
        auth_v1_router,
        donations_v1_router,
        demands_v1_router,
        jobs_v1_router,
        platform_v1_router,
    ):
        app.include_router(v1_router, prefix=settings.API_V1_PREFIX)

    # Idempotent first-admin bootstrap when ADMIN_BOOTSTRAP_EMAIL & ADMIN_BOOTSTRAP_PASSWORD are set.
    if settings.ADMIN_BOOTSTRAP_EMAIL and settings.ADMIN_BOOTSTRAP_PASSWORD:
        from app.api.v1.auth import ensure_bootstrap_admin

        try:
            with app.state.session_factory() as session:
                ensure_bootstrap_admin(session, settings)
        except Exception as exc:
            logging.getLogger("annasetu.startup").debug(
                "Skipped admin bootstrap before migrations: %s", exc
            )

    return app


app = create_app()
