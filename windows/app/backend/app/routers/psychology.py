import json
import re
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, psychology_service as svc
from ..database import get_db
from ..trade_rules import EMOTIONS

router = APIRouter(prefix="/api/psychology", tags=["psychology"])
DAY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


@router.get("/options")
def options() -> dict:
    return {"emotions": EMOTIONS, "mistakes": svc.MISTAKES, "biases": svc.BIASES, "ready_checks": svc.READY_CHECKS}


class ReviewIn(BaseModel):
    followed_plan: bool | None = None
    discipline: int | None = Field(default=None, ge=1, le=5)
    mistakes: list[str] = Field(default_factory=list, max_length=20)
    lesson: str | None = Field(default=None, max_length=4000)
    thought: str | None = Field(default=None, max_length=2000)
    reframe: str | None = Field(default=None, max_length=2000)
    biases: list[str] = Field(default_factory=list, max_length=12)

    @field_validator("biases")
    @classmethod
    def known_bias(cls, v: list[str]) -> list[str]:
        bad = [m for m in v if m not in svc.BIASES]
        if bad:
            raise ValueError(f"Unknown thinking trap: {bad[0]}")
        return list(dict.fromkeys(v))

    @field_validator("mistakes")
    @classmethod
    def known(cls, v: list[str]) -> list[str]:
        bad = [m for m in v if m not in svc.MISTAKES]
        if bad:
            raise ValueError(f"Unknown mistake tag: {bad[0]}")
        return list(dict.fromkeys(v))


@router.get("/trades/{trade_id}/review")
def get_review(trade_id: int, db: Session = Depends(get_db)) -> dict:
    if db.get(models.Trade, trade_id) is None:
        raise HTTPException(404, "Trade not found.")
    r = db.scalar(select(models.TradeReview).where(models.TradeReview.trade_id == trade_id))
    return {"review": svc.serialize_review(r) if r else None}


@router.put("/trades/{trade_id}/review")
def put_review(trade_id: int, payload: ReviewIn, db: Session = Depends(get_db)) -> dict:
    if db.get(models.Trade, trade_id) is None:
        raise HTTPException(404, "Trade not found.")
    r = db.scalar(select(models.TradeReview).where(models.TradeReview.trade_id == trade_id))
    if r is None:
        r = models.TradeReview(trade_id=trade_id)
        db.add(r)
    r.followed_plan = None if payload.followed_plan is None else int(payload.followed_plan)
    r.discipline = payload.discipline
    r.mistakes = json.dumps(payload.mistakes)
    r.lesson = (payload.lesson or "").strip() or None
    r.thought = (payload.thought or "").strip() or None
    r.reframe = (payload.reframe or "").strip() or None
    r.biases = json.dumps(payload.biases)
    db.commit()
    db.refresh(r)
    return {"review": svc.serialize_review(r)}


@router.get("/to-review")
def to_review(account_id: int | None = None, limit: int = 15, db: Session = Depends(get_db)) -> dict:
    """Most recent closed trades that have no review yet."""
    reviewed = select(models.TradeReview.trade_id)
    q = select(models.Trade).where(models.Trade.exit_time.is_not(None), models.Trade.id.not_in(reviewed))
    if account_id:
        q = q.where(models.Trade.account_id == account_id)
    rows = db.scalars(q.order_by(models.Trade.exit_time.desc()).limit(max(1, min(limit, 50)))).all()
    return {"trades": [{"id": t.id, "symbol": t.symbol, "direction": t.direction, "net_pl": t.net_pl,
                        "exit_time": t.exit_time.isoformat(), "emotion_before": t.emotion_before} for t in rows]}


class CheckinIn(BaseModel):
    day: str
    mood: int | None = Field(default=None, ge=1, le=5)
    focus: int | None = Field(default=None, ge=1, le=5)
    stress: int | None = Field(default=None, ge=1, le=5)
    sleep_hours: float | None = Field(default=None, ge=0, le=24)
    plan: str | None = Field(default=None, max_length=4000)
    reflection: str | None = Field(default=None, max_length=4000)
    ready_checks: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("ready_checks")
    @classmethod
    def known_checks(cls, v: list[str]) -> list[str]:
        bad = [m for m in v if m not in svc.READY_CHECKS]
        if bad:
            raise ValueError("Unknown check item.")
        return list(dict.fromkeys(v))

    @field_validator("day")
    @classmethod
    def valid_day(cls, v: str) -> str:
        if not DAY_RE.match(v):
            raise ValueError("Day must look like 2026-12-15.")
        datetime.strptime(v, "%Y-%m-%d")
        return v


@router.get("/checkins")
def checkins(limit: int = 30, db: Session = Depends(get_db)) -> dict:
    rows = db.scalars(select(models.DailyCheckin).order_by(models.DailyCheckin.day.desc()).limit(max(1, min(limit, 366)))).all()
    return {"checkins": [svc.serialize_checkin(c) for c in rows]}


@router.put("/checkins")
def put_checkin(payload: CheckinIn, db: Session = Depends(get_db)) -> dict:
    c = db.scalar(select(models.DailyCheckin).where(models.DailyCheckin.day == payload.day))
    if c is None:
        c = models.DailyCheckin(day=payload.day)
        db.add(c)
    for k in ("mood", "focus", "stress", "sleep_hours"):
        setattr(c, k, getattr(payload, k))
    c.ready_checks = json.dumps(payload.ready_checks)
    c.plan = (payload.plan or "").strip() or None
    c.reflection = (payload.reflection or "").strip() or None
    db.commit()
    db.refresh(c)
    return {"checkin": svc.serialize_checkin(c)}


@router.delete("/checkins/{day}")
def delete_checkin(day: str, db: Session = Depends(get_db)) -> dict:
    c = db.scalar(select(models.DailyCheckin).where(models.DailyCheckin.day == day))
    if c is None:
        raise HTTPException(404, "No check-in for that day.")
    db.delete(c)
    db.commit()
    return {"ok": True}


@router.get("/insights")
def insights(account_id: int | None = None, date_from: datetime | None = None, date_to: datetime | None = None, db: Session = Depends(get_db)) -> dict:
    return svc.insights(db, account_id, date_from, date_to)


@router.get("/tilt")
def tilt(account_id: int | None = None, tz_offset_minutes: int = 0, db: Session = Depends(get_db)) -> dict:
    return svc.tilt(db, account_id, max(-840, min(840, tz_offset_minutes)))


@router.get("/readiness")
def readiness(day: str, db: Session = Depends(get_db)) -> dict:
    if not DAY_RE.match(day):
        raise HTTPException(422, "Day must look like 2026-12-15.")
    return svc.readiness(db, day)


@router.get("/weekly")
def weekly(account_id: int | None = None, db: Session = Depends(get_db)) -> dict:
    return svc.weekly(db, account_id)
