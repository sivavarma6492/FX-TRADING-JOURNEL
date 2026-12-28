"""Per-account dashboard numbers that never depend on MetaTrader being open.

For every account we keep the LAST live reading (balance, equity, floating P/L, open positions) the moment it is seen,
and everything else comes from the saved journal. So a disconnected account shows its saved data, clearly labelled:

  live     the account was read from the broker within the last 30 seconds
  saved    the last live reading is older (shown with its age) - may be out of date
  journal  never read live: balance is starting balance + closed trades, equity is unavailable
"""
import json
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models
from .mt5_settings import last_sync_key
from .settings_store import get_setting, set_setting

LIVE_FRESH_SECONDS = 30
_last_saved: dict[int, tuple[float, tuple]] = {}


def _key(account_id: int) -> str:
    return f"snapshot.{account_id}"


def save_live(db: Session, account_id: int, balance: float | None, equity: float | None, floating: float | None,
              open_positions: int | None, source: str = "mt5", risk_pct: float | None = None, without_sl: int | None = None, available_margin: float | None = None, observed_at: datetime | None = None) -> None:
    """Remember the latest live reading. Called by the live heartbeats; writes at most every 20 s unless the numbers changed."""
    sig = (balance, equity, floating, open_positions, risk_pct, without_sl, available_margin, source)
    prev = _last_saved.get(account_id)
    now = time.monotonic()
    if prev and prev[1] == sig and now - prev[0] < 20:
        return
    _last_saved[account_id] = (now, sig)
    set_setting(db, _key(account_id), json.dumps({
        "balance": balance, "equity": equity, "floating": floating, "open_positions": open_positions, "source": source,
        "risk_pct": risk_pct, "without_sl": without_sl, "available_margin":available_margin, "at": (observed_at or datetime.now(timezone.utc)).isoformat(),
    }))


def _read(db: Session, account_id: int) -> dict | None:
    raw = get_setting(db, _key(account_id))
    try:
        return json.loads(raw) if raw else None
    except ValueError:
        return None


def _bounds(tz_offset_minutes: int) -> tuple[datetime, datetime, datetime]:
    """UTC start of the user's local today, this week (Monday) and this month."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    local = now - timedelta(minutes=tz_offset_minutes)
    day = local.replace(hour=0, minute=0, second=0, microsecond=0)
    week = day - timedelta(days=day.weekday())
    month = day.replace(day=1)
    off = timedelta(minutes=tz_offset_minutes)
    return day + off, week + off, month + off


def for_account(db: Session, a: models.Account, tz_offset_minutes: int = 0) -> dict:
    T = models.Trade
    closed = db.scalars(select(T).where(T.account_id == a.id, T.exit_time.is_not(None), T.net_pl.is_not(None)).order_by(T.exit_time, T.id)).all()
    open_n = db.scalar(select(__import__("sqlalchemy").func.count()).select_from(T).where(T.account_id == a.id, T.exit_time.is_(None))) or 0
    day0, week0, month0 = _bounds(tz_offset_minutes)

    def since(t0: datetime) -> tuple[float, int]:
        xs = [t.net_pl for t in closed if t.exit_time.replace(tzinfo=None) >= t0]
        return round(sum(xs), 2), len(xs)

    today_pl, today_n = since(day0)
    week_pl, _ = since(week0)
    month_pl, _ = since(month0)
    pls = [t.net_pl for t in closed]
    wins = [p for p in pls if p > 0]
    losses = [p for p in pls if p < 0]
    journal_balance = round(a.starting_balance + sum(pls), 2)

    equity = peak = a.starting_balance
    max_dd = 0.0
    for p in pls:
        equity += p
        peak = max(peak, equity)
        max_dd = max(max_dd, peak - equity)

    snap = _read(db, a.id)
    age_s = None
    status = "journal"
    if snap and snap.get("at"):
        try:
            age_s = max(0, int((datetime.now(timezone.utc) - datetime.fromisoformat(snap["at"])).total_seconds()))
            status = "live" if age_s <= LIVE_FRESH_SECONDS else "saved"
        except ValueError:
            snap = None
    live = status == "live"
    balance = snap["balance"] if snap and snap.get("balance") is not None else journal_balance
    floating = (snap or {}).get("floating") if snap else None
    eq = (snap or {}).get("equity") if snap else None
    start_of_day = round(balance - sum(t.net_pl for t in closed if t.exit_time.replace(tzinfo=None) >= day0), 2)
    shown_today = round(today_pl + (floating or 0.0), 2) if live else today_pl
    dd_amt = round(max(0.0, -shown_today), 2)
    return {
        "account": {"id": a.id, "name": a.name, "broker": a.broker, "server": a.server, "platform": a.platform, "currency": a.currency,
                    "firm": a.firm, "account_type": a.account_type, "starting_balance": a.starting_balance},
        "status": status, "live": live, "age_seconds": age_s,
        "last_live_at": snap.get("at") if snap else None,
        "last_trade_sync_at": get_setting(db, last_sync_key(a.id)),
        "balance": balance,
        "balance_source": "live" if live else ("last_synced" if snap else "journal"),
        "equity": eq, "equity_available": eq is not None,
        "floating_profit": floating if snap else None,
        "available_margin": (snap or {}).get("available_margin"),
        "journal_balance": journal_balance,
        "open_positions": (snap or {}).get("open_positions") if snap and snap.get("open_positions") is not None else open_n,
        "open_positions_source": "broker" if snap and snap.get("open_positions") is not None else "journal",
        "open_risk_pct": (snap or {}).get("risk_pct") if live and snap else None,
        "positions_without_sl": (snap or {}).get("without_sl") if live and snap else None,
        "today_pl": shown_today, "today_closed_pl": today_pl, "today_trades": today_n, "week_pl": week_pl, "month_pl": month_pl,
        "net_pl": round(sum(pls), 2), "gross_profit": round(sum(wins), 2), "gross_loss": round(sum(losses), 2),
        "closed_trades": len(pls), "wins": len(wins), "losses": len(losses),
        "win_rate": round(len(wins) / len(pls) * 100, 1) if pls else None,
        "profit_factor": round(sum(wins) / -sum(losses), 2) if losses else None,
        "max_drawdown": round(max_dd, 2), "current_drawdown": round(max(0.0, peak - equity), 2),
        "start_of_day_balance": start_of_day, "daily_dd_amount": dd_amt,
        "daily_dd_pct": round(dd_amt / start_of_day * 100, 2) if start_of_day > 0 else None,
    }


def build(db: Session, account_id: int | None, tz_offset_minutes: int = 0) -> dict:
    """One account (account_id) or every account (None). Accounts are NEVER mixed unless you ask for all of them."""
    q = select(models.Account).order_by(models.Account.id)
    if account_id:
        q = q.where(models.Account.id == account_id)
    rows = [for_account(db, a, tz_offset_minutes) for a in db.scalars(q)]
    if account_id and not rows:
        return {"found": False, "accounts": [], "totals": None}
    if len(rows) == 1 and account_id:
        return {"found": True, "accounts": rows, "totals": rows[0]}
    cur = {r["account"]["currency"] for r in rows}
    tot = {k: round(sum(r[k] for r in rows), 2) for k in ("balance", "today_pl", "week_pl", "month_pl", "net_pl", "gross_profit", "gross_loss", "max_drawdown", "current_drawdown")}
    tot.update(open_positions=sum(r["open_positions"] for r in rows), closed_trades=sum(r["closed_trades"] for r in rows), today_trades=sum(r["today_trades"] for r in rows),
               wins=sum(r["wins"] for r in rows), losses=sum(r["losses"] for r in rows),
               mixed_currencies=len(cur) > 1, live_accounts=sum(1 for r in rows if r["live"]), accounts=len(rows),
               equity=round(sum(r["equity"] for r in rows), 2) if rows and all(r["equity_available"] for r in rows) else None,
               equity_available=bool(rows and all(r["equity_available"] for r in rows)),
               floating_profit=round(sum(r["floating_profit"] for r in rows),2) if rows and all(r["floating_profit"] is not None for r in rows) else None)
    return {"found": True, "accounts": rows, "totals": tot}
