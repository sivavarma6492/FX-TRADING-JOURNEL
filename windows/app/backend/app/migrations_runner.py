"""Runs Alembic migrations from code so the DB is always up to date at startup."""
import logging

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from sqlalchemy import create_engine

from .config import BACKEND_ROOT, db_path

log = logging.getLogger(__name__)


def _config() -> Config:
    cfg = Config(str(BACKEND_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_ROOT / "migrations"))
    cfg.set_main_option("sqlalchemy.url", f"sqlite:///{db_path().as_posix()}".replace("%", "%%"))
    return cfg


def run_migrations() -> None:
    log.info("Applying database migrations...")
    command.upgrade(_config(), "head")


def current_revision() -> str | None:
    eng = create_engine(f"sqlite:///{db_path().as_posix()}")
    try:
        with eng.connect() as conn:
            return MigrationContext.configure(conn).get_current_revision()
    finally:
        eng.dispose()
