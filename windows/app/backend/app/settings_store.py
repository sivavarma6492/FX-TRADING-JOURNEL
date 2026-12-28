from sqlalchemy.orm import Session

from . import models


def get_setting(db: Session, key: str, default: str | None = None) -> str | None:
    row = db.get(models.AppSetting, key)
    return row.value if row is not None else default


def set_setting(db: Session, key: str, value: str) -> None:
    row = db.get(models.AppSetting, key)
    if row is None:
        db.add(models.AppSetting(key=key, value=value))
    else:
        row.value = value
    db.commit()


def delete_setting(db: Session, key: str) -> None:
    row = db.get(models.AppSetting, key)
    if row is not None:
        db.delete(row)
        db.commit()
