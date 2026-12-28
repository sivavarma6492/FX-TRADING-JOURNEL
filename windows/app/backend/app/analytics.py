"""Dashboard statistics. Pure functions: they take plain trade rows and return numbers.

Rules (kept simple and explicit so every number can be checked by hand):
  * Only CLOSED trades (with an exit time and a net P/L) count. They are dated by EXIT time.
  * Win = net P/L > 0, loss = net P/L < 0, breakeven = exactly 0 (after rounding to cents).
  * Win rate = wins / all closed trades (breakeven trades count in the denominator).
  * Profit factor = gross profit / gross loss. It is None when there are no losing trades.
  * Max drawdown = the largest fall from a previous equity peak, measured on the equity curve.
"""
from dataclasses import dataclass
from datetime import datetime, timedelta


@dataclass
class Row:
    trade_id: int
    symbol: str
    exit_time: datetime  # naive UTC
    net_pl: float
    rr_ratio: float | None


def _r(v: float | None, digits: int = 2) -> float | None:
    return None if v is None else round(v, digits)


def local_date(exit_time: datetime, tz_offset_minutes: int) -> str:
    """tz_offset_minutes follows JavaScript's getTimezoneOffset(): UTC minus local (India = -330)."""
    return (exit_time - timedelta(minutes=tz_offset_minutes)).strftime("%Y-%m-%d")


def max_drawdown(start_equity: float, pls: list[float]) -> tuple[float, float | None]:
    """Largest peak-to-trough fall in dollars, and the largest fall as % of the peak (None if peak <= 0)."""
    equity = peak = start_equity
    worst_abs = 0.0
    worst_pct: float | None = 0.0
    for pl in pls:
        equity += pl
        peak = max(peak, equity)
        drop = peak - equity
        worst_abs = max(worst_abs, drop)
        if peak > 0 and worst_pct is not None:
            worst_pct = max(worst_pct, drop / peak * 100)
        elif peak <= 0:
            worst_pct = None
    return round(worst_abs, 2), _r(worst_pct)


def compute_dashboard(
    rows: list[Row],
    start_equity: float,
    balance: float,
    mode: str,
    tz_offset_minutes: int = 0,
) -> dict:
    """rows: closed trades inside the selected range, any order.
    start_equity: where the curve begins (starting balance + earlier P/L, or 0 in cumulative mode).
    balance: account balance shown on the card (computed by the caller)."""
    rows = sorted(rows, key=lambda r: (r.exit_time, r.trade_id))
    pls = [round(r.net_pl, 2) for r in rows]
    wins = [p for p in pls if p > 0]
    losses = [p for p in pls if p < 0]
    breakeven = len(pls) - len(wins) - len(losses)
    n = len(pls)
    gross_profit = round(sum(wins), 2)
    gross_loss = round(-sum(losses), 2)
    rrs = [r.rr_ratio for r in rows if r.rr_ratio is not None]
    dd_abs, dd_pct = max_drawdown(start_equity, pls)

    kpis = {
        "balance": _r(balance),
        "total_pl": round(sum(pls), 2),
        "total_trades": n,
        "winning_trades": len(wins),
        "losing_trades": len(losses),
        "breakeven_trades": breakeven,
        "win_rate": _r(len(wins) / n * 100) if n else None,
        "profit_factor": _r(gross_profit / gross_loss) if gross_loss > 0 else None,
        "gross_profit": gross_profit,
        "gross_loss": gross_loss,
        "avg_rr": _r(sum(rrs) / len(rrs)) if rrs else None,
        "rr_trades": len(rrs),
        "max_drawdown": dd_abs,
        "max_drawdown_pct": dd_pct if mode == "equity" else None,
        "avg_win": _r(sum(wins) / len(wins)) if wins else None,
        "avg_loss": _r(sum(losses) / len(losses)) if losses else None,
        "best_trade": max(pls) if pls else None,
        "worst_trade": min(pls) if pls else None,
    }

    equity_points = []
    eq = start_equity
    for r, pl in zip(rows, pls):
        eq = round(eq + pl, 2)
        equity_points.append(
            {"t": r.exit_time.isoformat() + "Z", "equity": eq, "pl": pl, "symbol": r.symbol, "trade_id": r.trade_id}
        )

    daily: dict[str, dict] = {}
    monthly: dict[str, dict] = {}
    for r, pl in zip(rows, pls):
        day = local_date(r.exit_time, tz_offset_minutes)
        d = daily.setdefault(day, {"date": day, "pl": 0.0, "trades": 0, "wins": 0})
        m = monthly.setdefault(day[:7], {"month": day[:7], "pl": 0.0, "trades": 0, "wins": 0})
        for bucket in (d, m):
            bucket["pl"] = round(bucket["pl"] + pl, 2)
            bucket["trades"] += 1
            bucket["wins"] += 1 if pl > 0 else 0

    return {
        "mode": mode,  # "equity" = starts at account balance, "cumulative" = starts at 0 (symbol filter)
        "start_equity": round(start_equity, 2),
        "kpis": kpis,
        "equity": equity_points,
        "daily": [daily[k] for k in sorted(daily)],
        "monthly": [monthly[k] for k in sorted(monthly)],
        "distribution": {"wins": len(wins), "losses": len(losses), "breakeven": breakeven},
    }
