"""Deep performance statistics from closed journal trades. Every figure is a plain count or sum you can check by hand.

Sessions use the trade's ENTRY time in UTC and are approximate: Asia 00-07, London 07-12, New York 12-21, Late 21-24.
"""
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models
from .analytics import max_drawdown

MIN_SAMPLE = 10
SESSIONS = [("Asia (00-07 UTC)", 0, 7), ("London (07-12 UTC)", 7, 12), ("New York (12-21 UTC)", 12, 21), ("Late (21-24 UTC)", 21, 24)]
HOLD_BUCKETS = [("Under 5 min", 0, 5), ("5 to 30 min", 5, 30), ("30 min to 2 h", 30, 120), ("2 to 8 h", 120, 480), ("Over 8 h", 480, 10**9)]
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def _bucket(pls: list[float]) -> dict:
    n = len(pls)
    wins = [p for p in pls if p > 0]
    losses = [p for p in pls if p < 0]
    gl = -sum(losses)
    return {
        "trades": n, "net": round(sum(pls), 2), "avg": round(sum(pls) / n, 2) if n else None,
        "win_rate": round(len(wins) / n * 100, 1) if n else None,
        "profit_factor": round(sum(wins) / gl, 2) if gl else None,
        "small_sample": n < MIN_SAMPLE,
    }


def _streaks(pls: list[float]) -> tuple[int, int]:
    best_w = best_l = cw = cl = 0
    for p in pls:
        cw = cw + 1 if p > 0 else 0
        cl = cl + 1 if p < 0 else 0
        best_w, best_l = max(best_w, cw), max(best_l, cl)
    return best_w, best_l


def compute(db: Session, account_id: int | None, days: int | None, tz_offset_minutes: int = 0) -> dict:
    q = select(models.Trade).where(models.Trade.exit_time.is_not(None), models.Trade.net_pl.is_not(None))
    if account_id:
        q = q.where(models.Trade.account_id == account_id)
    if days:
        q = q.where(models.Trade.exit_time >= datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days))
    trades = db.scalars(q.order_by(models.Trade.exit_time)).all()
    pls = [t.net_pl for t in trades]
    n = len(pls)
    wins = [p for p in pls if p > 0]
    losses = [p for p in pls if p < 0]
    avg_win = sum(wins) / len(wins) if wins else None
    avg_loss = -sum(losses) / len(losses) if losses else None
    win_p = len(wins) / n if n else None
    expectancy = (sum(pls) / n) if n else None
    dd_abs, _ = max_drawdown(0.0, pls) if pls else (0.0, None)
    net = sum(pls)
    bw, bl = _streaks(pls)
    rr = [t.rr_ratio for t in trades if t.rr_ratio is not None]

    def key_group(fn) -> dict[str, list[float]]:
        g: dict[str, list[float]] = defaultdict(list)
        for t in trades:
            g[fn(t)].append(t.net_pl)
        return g

    def local_entry(t):  # weekday/hour in the user's own time zone
        return t.entry_time.replace(tzinfo=None) - timedelta(minutes=tz_offset_minutes)

    def session_of(t):
        h = t.entry_time.hour
        return next(name for name, a, b in SESSIONS if a <= h < b)

    def hold_of(t):
        m = (t.exit_time - t.entry_time).total_seconds() / 60
        return next(name for name, a, b in HOLD_BUCKETS if a <= m < b)

    by_dir = key_group(lambda t: "Long (BUY)" if t.direction == "BUY" else "Short (SELL)")
    by_sess = key_group(session_of)
    by_day = key_group(lambda t: WEEKDAYS[local_entry(t).weekday()])
    by_hour = key_group(lambda t: f"{local_entry(t).hour:02d}:00")
    by_sym = key_group(lambda t: t.symbol)
    by_hold = key_group(hold_of)
    holds_w = [(t.exit_time - t.entry_time).total_seconds() / 60 for t in trades if t.net_pl > 0]
    holds_l = [(t.exit_time - t.entry_time).total_seconds() / 60 for t in trades if t.net_pl < 0]

    def rows(g: dict[str, list[float]], order: list[str] | None = None) -> list[dict]:
        items = [{"label": k, **_bucket(v)} for k, v in g.items()]
        if order:
            items.sort(key=lambda d: order.index(d["label"]) if d["label"] in order else 99)
        else:
            items.sort(key=lambda d: -d["net"])
        return items

    return {
        "trades": n, "min_sample": MIN_SAMPLE,
        "summary": {
            "net": round(net, 2), "win_rate": round(win_p * 100, 1) if win_p is not None else None,
            "expectancy": round(expectancy, 2) if expectancy is not None else None,
            "avg_win": round(avg_win, 2) if avg_win is not None else None,
            "avg_loss": round(avg_loss, 2) if avg_loss is not None else None,
            "payoff_ratio": round(avg_win / avg_loss, 2) if avg_win and avg_loss else None,
            "profit_factor": round(sum(wins) / -sum(losses), 2) if losses else None,
            "max_drawdown": round(dd_abs, 2),
            "recovery_factor": round(net / dd_abs, 2) if dd_abs > 0 else None,
            "best_win_streak": bw, "worst_loss_streak": bl,
            "avg_rr_planned": round(sum(rr) / len(rr), 2) if rr else None, "trades_with_rr": len(rr),
            "avg_hold_win_min": round(sum(holds_w) / len(holds_w), 1) if holds_w else None,
            "avg_hold_loss_min": round(sum(holds_l) / len(holds_l), 1) if holds_l else None,
        },
        "direction": rows(by_dir), "session": rows(by_sess, [s[0] for s in SESSIONS]),
        "weekday": rows(by_day, WEEKDAYS), "hour": rows(by_hour, sorted(by_hour)),
        "symbol": rows(by_sym), "holding": rows(by_hold, [h[0] for h in HOLD_BUCKETS]),
        "notes": [
            "Expectancy = average net result per trade. Payoff ratio = average win / average loss. Recovery factor = net profit / max drawdown.",
            "Max drawdown is measured on closed trades only (peak to trough of cumulative P/L in this period).",
            "Planned R:R is the risk-reward you entered before the trade, not the result.",
            f"Groups under {MIN_SAMPLE} trades are marked small sample. Patterns are not proof of cause.",
        ],
    }
