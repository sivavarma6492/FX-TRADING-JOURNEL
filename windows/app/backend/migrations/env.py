from alembic import context
from sqlalchemy import create_engine

from app import models  # noqa: F401  (registers tables on Base.metadata)
from app.config import db_path
from app.database import Base

config = context.config
target_metadata = Base.metadata


def _url() -> str:
    # Use the URL given by the app/runner; fall back to the real DB for CLI use.
    url = config.get_main_option("sqlalchemy.url")
    if not url or "../data" in url:
        return f"sqlite:///{db_path().as_posix()}"
    return url


def run_migrations_offline() -> None:
    context.configure(url=_url(), target_metadata=target_metadata, literal_binds=True, render_as_batch=True)
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    engine = create_engine(_url())
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata, render_as_batch=True)
        with context.begin_transaction():
            context.run_migrations()
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
