import csv
import io
import shutil
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from fastapi.responses import StreamingResponse
from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session, selectinload

from .. import models
from ..config import screenshots_dir
from ..database import get_db
from ..notification_service import notify
from ..trade_rules import EMOTIONS, SESSIONS, prepare
from ..trade_schemas import TradeCreate, TradeList, TradeOut, TradeUpdate, to_utc

router = APIRouter(prefix="/api/trades", tags=["trades"])

EDITABLE = list(TradeCreate.model_fields.keys())
SORTABLE = {
    "entry_time": models.Trade.entry_time,
    "net_pl": models.Trade.net_pl,
    "symbol": models.Trade.symbol,
    "lot_size": models.Trade.lot_size,
}


class Filters:
    """Query-string filters shared by the list and CSV export endpoints."""

    def __init__(
        self,
        account_id: int | None = None,
        symbol: str | None = None,
        direction: Literal["BUY", "SELL"] | None = None,
        status: Literal["open", "closed"] | None = None,
        strategy: str | None = None,
        date_from: datetime | None = None,
        date_to: datetime | None = None,
        q: str | None = Query(default=None, max_length=100),
    ):
        self.clauses = []
        T = models.Trade
        if account_id is not None:
            self.clauses.append(T.account_id == account_id)
        if symbol:
            self.clauses.append(T.symbol == symbol.strip().upper())
        if direction:
            self.clauses.append(T.direction == direction)
        if status == "open":
            self.clauses.append(T.exit_time.is_(None))
        if status == "closed":
            self.clauses.append(T.exit_time.is_not(None))
        if strategy:
            self.clauses.append(T.strategy == strategy)
        if date_from:
            self.clauses.append(T.entry_time >= to_utc(date_from).replace(tzinfo=None))
        if date_to:
            self.clauses.append(T.entry_time <= to_utc(date_to).replace(tzinfo=None))
        if q and q.strip():
            term = q.strip()
            self.clauses.append(
                or_(
                    T.symbol.icontains(term, autoescape=True),
                    T.strategy.icontains(term, autoescape=True),
                    T.notes.icontains(term, autoescape=True),
                )
            )


_prepare = prepare  # shared with the MT5 importer


def _load(db: Session, trade_id: int) -> models.Trade:
    trade = db.scalar(
        select(models.Trade)
        .where(models.Trade.id == trade_id)
        .options(selectinload(models.Trade.screenshots), selectinload(models.Trade.account))
    )
    if trade is None:
        raise HTTPException(status_code=404, detail="Trade not found")
    return trade


def _check_account(db: Session, account_id: int) -> None:
    if db.get(models.Account, account_id) is None:
        raise HTTPException(status_code=422, detail="Selected account does not exist")


@router.get("", response_model=TradeList)
def list_trades(
    f: Filters = Depends(),
    sort: Literal["entry_time", "net_pl", "symbol", "lot_size"] = "entry_time",
    order: Literal["asc", "desc"] = "desc",
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    T = models.Trade
    total = db.scalar(select(func.count()).select_from(T).where(*f.clauses)) or 0
    pl_total = db.scalar(select(func.coalesce(func.sum(T.net_pl), 0.0)).where(*f.clauses)) or 0.0
    direction = asc if order == "asc" else desc
    rows = db.scalars(
        select(T)
        .where(*f.clauses)
        .order_by(direction(SORTABLE[sort]).nulls_last(), desc(T.id))  # open trades (no P/L yet) always last
        .limit(limit)
        .offset(offset)
        .options(selectinload(T.screenshots), selectinload(T.account))
    ).all()
    return TradeList(items=rows, total=total, net_pl_total=round(pl_total, 2))


@router.get("/facets")
def facets(db: Session = Depends(get_db)) -> dict:
    """Values used for filter dropdowns and form suggestions."""
    T = models.Trade
    symbols = db.scalars(select(T.symbol).distinct().order_by(T.symbol)).all()
    strategies = db.scalars(select(T.strategy).where(T.strategy.is_not(None)).distinct().order_by(T.strategy)).all()
    return {"symbols": symbols, "strategies": strategies, "emotions": EMOTIONS, "sessions": SESSIONS}


CSV_COLUMNS = [
    "id", "account", "symbol", "direction", "status", "entry_time", "exit_time", "entry_price", "exit_price",
    "stop_loss", "take_profit", "lot_size", "gross_pl", "commission", "swap", "net_pl", "risk_pct", "rr_ratio",
    "session", "strategy", "setup_quality", "emotion_before", "emotion_during", "emotion_after", "notes", "source",
]


def _csv_safe(value) -> str:
    """Stop spreadsheet apps from running text such as =CMD() as a formula."""
    text = "" if value is None else (value.isoformat() if isinstance(value, datetime) else str(value))
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        # plain negative numbers are fine; only quote text that is not a number
        try:
            float(text)
        except ValueError:
            return "'" + text
    return text


@router.get("/export.csv")
def export_csv(f: Filters = Depends(), db: Session = Depends(get_db)):
    T = models.Trade
    rows = db.scalars(
        select(T).where(*f.clauses).order_by(T.entry_time).options(selectinload(T.account))
    ).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(CSV_COLUMNS)
    for t in rows:
        out = TradeOut.model_validate(t)
        values = {**out.model_dump(), "account": out.account_name}
        writer.writerow([_csv_safe(values.get(c)) for c in CSV_COLUMNS])
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="fx_trading_journal_trades.csv"'},
    )


@router.get("/{trade_id}", response_model=TradeOut)
def get_trade(trade_id: int, db: Session = Depends(get_db)):
    return _load(db, trade_id)


@router.post("", response_model=TradeOut, status_code=201)
def create_trade(payload: TradeCreate, db: Session = Depends(get_db)):
    _check_account(db, payload.account_id)
    trade = models.Trade(source="manual", **_prepare(payload.model_dump()))
    db.add(trade)
    db.commit()
    notify(db, "database_saved", "Database saved", f"Trade added: {trade.symbol} {trade.direction}.", "success", "database")
    return _load(db, trade.id)


@router.patch("/{trade_id}", response_model=TradeOut)
def update_trade(trade_id: int, payload: TradeUpdate, db: Session = Depends(get_db)):
    trade = _load(db, trade_id)
    current = {name: getattr(trade, name) for name in EDITABLE}
    current.update(payload.model_dump(exclude_unset=True))
    try:
        merged = TradeCreate.model_validate(current)  # same rules as creating
    except ValidationError as exc:
        raise RequestValidationError(exc.errors(include_url=False, include_context=False, include_input=False))
    _check_account(db, merged.account_id)
    for key, value in _prepare(merged.model_dump()).items():
        setattr(trade, key, value)
    db.commit()
    notify(db, "database_saved", "Database saved", f"Trade updated: {trade.symbol} {trade.direction}.", "success", "database")
    return _load(db, trade_id)


@router.delete("/{trade_id}", status_code=204)
def delete_trade(trade_id: int, db: Session = Depends(get_db)):
    trade = _load(db, trade_id)
    label = f"{trade.symbol} {trade.direction}"
    db.delete(trade)
    db.commit()
    notify(db, "database_saved", "Database saved", f"Trade deleted: {label}.", "success", "database")
    shutil.rmtree(screenshots_dir() / str(trade_id), ignore_errors=True)
