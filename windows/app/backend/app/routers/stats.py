from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import account_service, models
from ..analytics import Row, compute_dashboard
from ..database import get_db
from ..trade_schemas import to_utc

router = APIRouter(prefix="/api/stats", tags=["stats"])


def _naive(dt: datetime | None) -> datetime | None:
    return None if dt is None else to_utc(dt).replace(tzinfo=None)


@router.get("/dashboard")
def dashboard(
    account_id: int | None = None,
    symbol: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    tz_offset_minutes: int = Query(default=0, ge=-840, le=840),
    db: Session = Depends(get_db),
) -> dict:
    """All dashboard numbers, computed from closed trades in the journal (dated by exit time).

    Account balance = starting balance + all closed-trade P/L up to the end of the range.
    It reflects the JOURNAL only (deposits, withdrawals and trades not in the journal are not included)."""
    T = models.Trade
    start, end = _naive(date_from), _naive(date_to)
    symbol = symbol.strip().upper() if symbol else None

    acct_q = select(func.coalesce(func.sum(models.Account.starting_balance), 0.0))
    if account_id is not None:
        acct_q = acct_q.where(models.Account.id == account_id)
    else:
        acct_q = acct_q.where(models.Account.is_active.is_(True))
    starting_balance = db.scalar(acct_q) or 0.0

    def closed(*extra):
        q = select(T).where(T.exit_time.is_not(None), T.net_pl.is_not(None), *extra)
        if account_id is not None:
            q = q.where(T.account_id == account_id)
        return q

    def total_pl(*extra) -> float:
        q = select(func.coalesce(func.sum(T.net_pl), 0.0)).where(T.exit_time.is_not(None), T.net_pl.is_not(None), *extra)
        if account_id is not None:
            q = q.where(T.account_id == account_id)
        return db.scalar(q) or 0.0

    # Balance ignores the symbol filter: it is the account's balance at the end of the range.
    upto_end = [T.exit_time <= end] if end else []
    balance = starting_balance + total_pl(*upto_end)

    in_range = list(upto_end) + ([T.exit_time >= start] if start else [])
    if symbol:
        in_range.append(T.symbol == symbol)
        mode, start_equity = "cumulative", 0.0
        if start:  # cumulative P/L of this symbol before the range
            start_equity = total_pl(T.exit_time < start, T.symbol == symbol)
    else:
        mode = "equity"
        start_equity = starting_balance + (total_pl(T.exit_time < start) if start else 0.0)

    trades = db.scalars(closed(*in_range)).all()
    rows = [Row(t.id, t.symbol, t.exit_time, t.net_pl, t.rr_ratio) for t in trades]
    result = compute_dashboard(rows, start_equity, balance, mode, tz_offset_minutes)

    open_q = select(func.count()).select_from(T).where(T.exit_time.is_(None))
    if account_id is not None:
        open_q = open_q.where(T.account_id == account_id)
    if symbol:
        open_q = open_q.where(T.symbol == symbol)
    result["kpis"]["open_trades"] = db.scalar(open_q) or 0
    result["starting_balance"] = round(starting_balance, 2)
    return result


@router.get("/accounts")
def accounts_overview(db: Session = Depends(get_db)) -> list[dict]:
    """One row per account so every account's journey is visible in one place. Journal figures only."""
    T = models.Trade
    active = account_service.resolve_active(db)
    out = []
    for a in db.scalars(select(models.Account).order_by(models.Account.id)).all():
        trades = db.scalars(select(T).where(T.account_id == a.id)).all()
        closed = [t for t in trades if t.exit_time is not None and t.net_pl is not None]
        pls = [round(t.net_pl, 2) for t in closed]
        wins, losses = [p for p in pls if p > 0], [p for p in pls if p < 0]
        last = max((t.exit_time or t.entry_time for t in trades), default=None)
        out.append({
            **account_service.serialize(a),
            "is_active": bool(active and active.id == a.id),
            "balance": round(a.starting_balance + sum(pls), 2),
            "total_pl": round(sum(pls), 2),
            "closed_trades": len(closed),
            "open_trades": len(trades) - len(closed),
            "win_rate": round(len(wins) / len(pls) * 100, 2) if pls else None,
            "profit_factor": round(sum(wins) / -sum(losses), 2) if losses else None,
            "last_trade_at": last.replace(tzinfo=None).isoformat() + "Z" if last else None,
        })
    return out
