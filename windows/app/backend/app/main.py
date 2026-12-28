import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from . import account_service, backup, database, notification_service
from .config import ALLOWED_ORIGINS, APP_VERSION, HOST, PORT, db_path
from .logging_config import setup_logging
from .migrations_runner import run_migrations
from . import auth, phone_access
from .routers import accounts, backups, funded, mt5, notifications, risk, screenshots, stats, system, trades, portfolio, tradelocker, psychology, ai, analytics, preferences, cloud, remote_sync, matchtrader, professional, market

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    setup_logging()
    log.info("Starting FX-TRADING JOURNAL backend v%s, database: %s", APP_VERSION, db_path())
    import os
    # Backup is required before any schema change. Existing SQLite WAL pages are included.
    from .migrations_runner import current_revision
    import sqlite3, time
    file = db_path()
    if file.exists() and file.stat().st_size and current_revision() != "0010":
        from .config import backup_dir
        with sqlite3.connect(file) as old, sqlite3.connect(backup_dir() / f"before-hybrid-7-{time.time_ns()}.db") as dest:
            old.backup(dest)
            if dest.execute("PRAGMA quick_check").fetchone()[0] != "ok":
                raise RuntimeError("Pre-migration database backup failed verification")
        log.info("Pre-migration database backup saved")
    run_migrations()
    database.init_engine()
    from . import hosted
    hosted.prepare()  # hosted mode: refuses to start without a login; may start the background sync worker
    with database.SessionLocal() as db:
        if os.environ.get("SIVAAHO_DESKTOP")!="1": account_service.remove_untouched_legacy_seed(db)
        try:
            made = backup.auto_backup_if_due()
            if made:
                notification_service.notify(db, "backup_created", "Backup created", f"Automatic backup {made['name']}.", "success", "backup")
        except Exception:  # a failed backup must never stop the app starting
            log.exception("Automatic backup failed")
    from . import matchtrader_service
    matchtrader_service.start()
    try:
        yield
    finally:
        matchtrader_service.stop()
    if database.engine is not None:
        database.engine.dispose()


app = FastAPI(title="FX-TRADING JOURNAL API", version=APP_VERSION, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,  # the login cookie; origins are an explicit list, never "*"
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
)
app.add_middleware(auth.AuthGuard)
app.add_middleware(phone_access.PhoneGuard)
app.include_router(auth.router)
app.include_router(phone_access.router)
app.include_router(system.router)
app.include_router(accounts.router)
app.include_router(backups.router)
app.include_router(trades.router)
app.include_router(stats.router)
app.include_router(mt5.router)
app.include_router(notifications.router)
app.include_router(risk.router)
app.include_router(funded.router)
app.include_router(screenshots.router)
app.include_router(portfolio.router)
app.include_router(tradelocker.router)
app.include_router(matchtrader.router)
app.include_router(psychology.router)
app.include_router(ai.router)
app.include_router(analytics.router)
app.include_router(preferences.router)
app.include_router(cloud.router)
app.include_router(remote_sync.router)
app.include_router(professional.router)
app.include_router(market.router)


# In phone mode (or when asked) this server also hands out the built app, so the phone needs just one address.
from .config import LAN_MODE, PROJECT_ROOT  # noqa: E402
import os as _os  # noqa: E402

_dist = PROJECT_ROOT / "dist"
if (LAN_MODE or _os.environ.get("SIVAAHO_SERVE_UI") == "1") and _dist.exists():
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=_dist, html=True), name="ui")


@app.exception_handler(Exception)
async def unhandled(_request: Request, exc: Exception):
    log.exception("Unhandled error")
    return JSONResponse(status_code=500, content={"detail": "Internal server error. See backend.log."})


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=HOST, port=PORT)
