from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from .. import deep_analytics
from ..database import get_db

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/deep")
def deep(account_id: int | None = None, days: int | None = Query(default=None, ge=1, le=3650),
         tz_offset_minutes: int = Query(default=0, ge=-840, le=840), db: Session = Depends(get_db)) -> dict:
    return deep_analytics.compute(db, account_id, days, -tz_offset_minutes)
