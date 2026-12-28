"""Notification center storage. Every important event (connect, import, backup, warnings) lands here."""
from datetime import datetime, timezone

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from . import models

KEEP_NEWEST = 500
LEVELS = ("info", "success", "warning", "error")


def notify(db: Session, kind: str, title: str, message: str = "", level: str = "info", category: str = "system") -> models.Notification:
    n = models.Notification(kind=kind, title=title[:160], message=message, level=level if level in LEVELS else "info", category=category)
    db.add(n)
    db.commit()
    cutoff = db.scalar(select(models.Notification.id).order_by(models.Notification.id.desc()).offset(KEEP_NEWEST).limit(1))
    if cutoff is not None:
        db.execute(delete(models.Notification).where(models.Notification.id <= cutoff))
        db.commit()
    return n


def unread_count(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(models.Notification).where(models.Notification.read_at.is_(None))) or 0


def serialize(n: models.Notification) -> dict:
    return {
        "id": n.id, "kind": n.kind, "category": n.category, "level": n.level, "title": n.title,
        "message": n.message, "created_at": n.created_at.replace(tzinfo=timezone.utc).isoformat(), "read": n.read_at is not None,
    }


def list_notifications(db: Session, limit: int = 50, category: str | None = None) -> list[dict]:
    q = select(models.Notification).order_by(models.Notification.id.desc()).limit(limit)
    if category:
        q = q.where(models.Notification.category == category)
    return [serialize(n) for n in db.scalars(q).all()]


def mark_read(db: Session, notification_id: int) -> bool:
    n = db.get(models.Notification, notification_id)
    if n is None:
        return False
    if n.read_at is None:
        n.read_at = datetime.now(timezone.utc)
        db.commit()
    return True


def mark_all_read(db: Session) -> None:
    db.execute(update(models.Notification).where(models.Notification.read_at.is_(None)).values(read_at=datetime.now(timezone.utc)))
    db.commit()


def clear_all(db: Session) -> None:
    db.execute(delete(models.Notification))
    db.commit()
