"""Database backup and restore using SQLite's online backup API (safe while the app runs)."""
import logging
import re
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

from . import database
from .config import auto_backup_interval_hours, backup_dir, db_path, max_backups
from .migrations_runner import run_migrations

log = logging.getLogger(__name__)

# Only files matching this exact pattern can be listed or restored (restricts file access).
NAME_RE = re.compile(r"^sivaaho_\d{8}_\d{6}_\d{3}_(auto|manual|pre-restore)\.db$")


class BackupError(Exception):
    pass


def _info(path: Path) -> dict:
    stat = path.stat()
    return {
        "name": path.name,
        "kind": path.name.rsplit("_", 1)[1].removesuffix(".db"),
        "size_bytes": stat.st_size,
        "created_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
    }


def list_backups() -> list[dict]:
    files = [p for p in backup_dir().iterdir() if p.is_file() and NAME_RE.match(p.name)]
    files.sort(key=lambda p: p.name, reverse=True)  # names start with a timestamp
    return [_info(p) for p in files]


def _prune() -> None:
    for old in list_backups()[max_backups():]:
        (backup_dir() / old["name"]).unlink(missing_ok=True)
        log.info("Pruned old backup %s", old["name"])


def create_backup(kind: str = "manual") -> dict:
    if kind not in ("auto", "manual", "pre-restore"):
        raise BackupError("Unknown backup kind")
    now = datetime.now(timezone.utc)
    stamp = now.strftime("%Y%m%d_%H%M%S_") + f"{now.microsecond // 1000:03d}"
    target = backup_dir() / f"sivaaho_{stamp}_{kind}.db"
    with closing(sqlite3.connect(db_path())) as src, closing(sqlite3.connect(target)) as dst:
        src.backup(dst)
    log.info("Created %s backup %s", kind, target.name)
    _prune()
    return _info(target)


def auto_backup_if_due() -> dict | None:
    """Create an automatic backup if the newest backup is older than the configured interval."""
    existing = list_backups()
    if existing:
        newest = datetime.fromisoformat(existing[0]["created_at"])
        age_h = (datetime.now(timezone.utc) - newest).total_seconds() / 3600
        if age_h < auto_backup_interval_hours():
            return None
    return create_backup("auto")


def restore_backup(name: str) -> dict:
    if not NAME_RE.match(name):
        raise BackupError("Invalid backup name")
    source = backup_dir() / name
    if not source.is_file():
        raise BackupError("Backup not found")

    # Refuse to restore a damaged file.
    with closing(sqlite3.connect(source)) as check:
        if check.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise BackupError("Backup failed the integrity check; nothing was changed")

    safety = create_backup("pre-restore")  # lets you undo the restore
    database.init_engine()  # drops pooled connections to the live DB
    if database.engine is not None:
        database.engine.dispose()
    with closing(sqlite3.connect(source)) as src, closing(sqlite3.connect(db_path())) as dst:
        src.backup(dst)
    run_migrations()  # bring an older backup up to the current schema
    database.init_engine()
    log.info("Restored backup %s (safety copy: %s)", name, safety["name"])
    return {"restored": name, "safety_backup": safety["name"]}
