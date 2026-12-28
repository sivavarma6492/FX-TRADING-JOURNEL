from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import backup
from ..database import get_db
from ..notification_service import notify

router = APIRouter(prefix="/api/backups", tags=["backups"])


@router.get("")
def list_backups() -> list[dict]:
    return backup.list_backups()


@router.post("", status_code=201)
def create_backup(db: Session = Depends(get_db)) -> dict:
    made = backup.create_backup("manual")
    notify(db, "backup_created", "Backup created", f"Manual backup {made['name']}.", "success", "backup")
    return made


@router.post("/{name}/restore")
def restore_backup(name: str, db: Session = Depends(get_db)) -> dict:
    try:
        result = backup.restore_backup(name)
    except backup.BackupError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    notify(db, "backup_restored", "Backup restored", f"Restored {name}. A safety copy was made first.", "warning", "backup")
    return result
