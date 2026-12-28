from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import db_path


class Base(DeclarativeBase):
    pass


engine: Engine | None = None
SessionLocal = sessionmaker(autoflush=False, expire_on_commit=False)


def _on_connect(dbapi_conn, _record) -> None:
    cur = dbapi_conn.cursor()
    cur.execute("PRAGMA foreign_keys=ON")  # SQLite ignores foreign keys unless asked
    cur.close()


def init_engine() -> Engine:
    """Create the engine for the current data folder."""
    global engine
    if engine is not None:
        engine.dispose()
    engine = create_engine(
        f"sqlite:///{db_path().as_posix()}", connect_args={"check_same_thread": False}
    )
    event.listen(engine, "connect", _on_connect)
    SessionLocal.configure(bind=engine)
    return engine


def get_db():
    """FastAPI dependency: one database session per request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
