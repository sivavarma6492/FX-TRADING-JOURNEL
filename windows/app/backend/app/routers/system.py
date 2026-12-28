from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models
from ..config import APP_VERSION, backup_dir, db_path
from ..database import get_db
from ..migrations_runner import current_revision

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
def health(db: Session = Depends(get_db)) -> dict:
    return {
        "status": "ok",
        "version": APP_VERSION,
        "database": {
            "path": str(db_path()),
            "backup_folder": str(backup_dir()),
            "schema_revision": current_revision(),
            "accounts": db.scalar(select(func.count()).select_from(models.Account)),
            "trades": db.scalar(select(func.count()).select_from(models.Trade)),
        },
    }
