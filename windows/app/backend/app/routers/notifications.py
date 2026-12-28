"""Notification center + the one alert you can configure now (daily drawdown warning)."""
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import notification_service as svc
from ..database import get_db
from ..mt5_settings import K_DD_NOTIFIED, K_DD_WARN, read_dd_warning
from ..settings_store import set_setting

router = APIRouter(prefix="/api", tags=["notifications"])


@router.get("/notifications")
def list_all(limit: int = Query(default=50, ge=1, le=200), db: Session = Depends(get_db)) -> dict:
    return {"items": svc.list_notifications(db, limit), "unread": svc.unread_count(db)}


@router.post("/notifications/read-all")
def read_all(db: Session = Depends(get_db)) -> dict:
    svc.mark_all_read(db)
    return {"unread": 0}


@router.post("/notifications/{notification_id}/read")
def read_one(notification_id: int, db: Session = Depends(get_db)) -> dict:
    if not svc.mark_read(db, notification_id):
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"unread": svc.unread_count(db)}


@router.delete("/notifications", status_code=204)
def clear(db: Session = Depends(get_db)) -> None:
    svc.clear_all(db)


class AlertsIn(BaseModel):
    daily_dd_warn_pct: float | None = Field(default=None, gt=0, le=100)


@router.get("/alerts/settings")
def get_alerts(db: Session = Depends(get_db)) -> dict:
    return {"daily_dd_warn_pct": read_dd_warning(db)}


@router.put("/alerts/settings")
def put_alerts(payload: AlertsIn, db: Session = Depends(get_db)) -> dict:
    set_setting(db, K_DD_WARN, "" if payload.daily_dd_warn_pct is None else str(payload.daily_dd_warn_pct))
    set_setting(db, K_DD_NOTIFIED, "")  # a changed threshold can warn again today
    return {"daily_dd_warn_pct": read_dd_warning(db)}
