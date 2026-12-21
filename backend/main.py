from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from config.settings import get_settings
from core.rate_limit import RateLimiter
from middleware.capabilities import PermissionCacheMiddleware
from middleware.security_headers import SecurityHeadersMiddleware
from routes.admin_dashboard import router as admin_dashboard_router
from routes.admin_roles import router as admin_role_router
from routes.audit_logs import router as audit_log_router
from routes.referees import router as referee_router
from routes.capabilities import router as capability_router
from routes.auth import router as auth_router
from routes.team import router as team_router
from routes.organizations import router as organization_router
from routes.catalog import router as catalog_router
from routes.tournaments import router as tournament_router
from routes.registrations import router as registration_router
from routes.rosters import router as roster_router
from routes.stages import router as stage_router
from routes.brackets import router as bracket_router
from routes.match_results import games_router as match_games_router
from routes.match_results import router as match_result_router
from routes.matches import router as match_router
from routes.chat import router as chat_router

def create_app() -> FastAPI:
    settings = get_settings()
    if settings.PRODUCTION:
        secret = settings.JWT_SECRET.strip()
        if len(secret) < 32 or secret == "replace-with-a-long-random-secret" or "*" in settings.CORS_ORIGINS:
            raise RuntimeError("Production requires a configured JWT secret and explicit CORS origins")

    app = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.VERSION,
        docs_url=None if settings.PRODUCTION else "/docs",
        redoc_url=None if settings.PRODUCTION else "/redoc",
        openapi_url=None if settings.PRODUCTION else "/openapi.json",
    )
    app.state.login_limiter = RateLimiter()
    app.state.registration_limiter = RateLimiter()

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        # Browser clients read pagination totals and rate-limit wait times.
        expose_headers=["X-Total-Count", "Retry-After"],
    )

    app.add_middleware(PermissionCacheMiddleware)
    app.add_middleware(SecurityHeadersMiddleware)

    app.include_router(auth_router)
    app.include_router(team_router)
    app.include_router(organization_router)
    app.include_router(capability_router)
    app.include_router(catalog_router)
    app.include_router(tournament_router)
    app.include_router(registration_router)
    app.include_router(roster_router)
    app.include_router(stage_router)
    app.include_router(bracket_router)
    app.include_router(match_result_router)
    app.include_router(match_games_router)
    app.include_router(match_router)
    app.include_router(referee_router)
    app.include_router(admin_dashboard_router)
    app.include_router(admin_role_router)
    app.include_router(audit_log_router)
    app.include_router(chat_router)

    @app.get("/")
    def check_server():
        return {"status": "ok", "message": "Server backend dang chay ngon lanh!"}

    @app.get("/health")
    def health_check():
        return {"status": "up"}

    @app.get("/ready")
    def ready_check():
        return {"status": "ready"}

    return app

app = create_app()
