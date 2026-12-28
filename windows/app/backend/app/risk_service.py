"""Risk Manager logic. Pure calculations plus limit tracking.

Nothing here is a built-in rule: every limit is YOURS (blank = off) and stored per account. Position sizes use
the REAL contract data of the symbol from MT5 (tick size, tick value, lot step, min/max lot), never an
assumption such as "1 lot = $10 per pip". Without MT5 you can type those numbers in by hand.
"""
import math
from datetime import datetime, timezone
from decimal import ROUND_DOWN, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models
from .notification_service import notify
from .settings_store import get_setting, set_setting

WARN_AT = 0.8  # a limit turns "warning" at 80% of its value

# key, label, unit, whole-number?
LIMITS = [
    ("max_risk_per_trade_pct", "Risk per trade", "%", False),
    ("daily_loss_limit_pct", "Daily loss", "%", False),
    ("max_drawdown_pct", "Drawdown from peak", "%", False),
    ("max_open_risk_pct", "Total open risk", "%", False),
    ("max_open_positions", "Open positions", "", True),
    ("max_consecutive_losses", "Consecutive losses", "", True),
    ("max_daily_closed_trades", "Closed trades today", "", True),
    ("max_lot_size", "Largest open position", " lots", False),
]
KEYS = [k for k, *_ in LIMITS]


class RiskCalcError(ValueError):
    """A problem with the inputs, in plain English."""


# ------------------------------------------------------------------ limits storage
def _key(account_id: int, name: str) -> str:
    return f"risk.{account_id}.{name}"


def get_limits(db: Session, account_id: int) -> dict[str, float | None]:
    out: dict[str, float | None] = {}
    for k in KEYS:
        raw = get_setting(db, _key(account_id, k), "") or ""
        try:
            v = float(raw)
        except ValueError:
            v = None
        out[k] = v if v is not None and v > 0 else None
    return out


def set_limits(db: Session, account_id: int, limits: dict[str, float | None]) -> dict[str, float | None]:
    for k in KEYS:
        v = limits.get(k)
        if k not in limits: continue
        set_setting(db, _key(account_id, k), "" if v is None else str(v))
    return get_limits(db, account_id)


# ------------------------------------------------------------------ position sizing
def _step_floor(value: float, step: float) -> float:
    d = (Decimal(str(value)) / Decimal(str(step))).to_integral_value(rounding=ROUND_DOWN) * Decimal(str(step))
    return float(d)


def position_size(spec: dict, risk_amount: float, entry: float, stop_loss: float, take_profit: float | None = None) -> dict:
    """spec needs: trade_tick_size, trade_tick_value, volume_min, volume_max, volume_step (all from MT5 or typed in)."""
    for name in ("trade_tick_size", "trade_tick_value", "volume_min", "volume_max", "volume_step"):
        if not spec.get(name) or spec[name] <= 0:
            raise RiskCalcError(f"Symbol data is missing “{name}”, so the lot size cannot be worked out safely.")
    if risk_amount <= 0:
        raise RiskCalcError("Risk must be more than zero.")
    distance = abs(entry - stop_loss)
    if distance == 0:
        raise RiskCalcError("Entry and stop loss are the same price.")

    # Whole number of ticks to the stop. Rounding removes float noise (1.1000 - 1.0950 is 0.00499999...) that would
    # otherwise push an exact answer such as 0.20 lots down to 0.19.
    ticks = round(distance / spec["trade_tick_size"], 6)
    risk_per_lot = ticks * spec["trade_tick_value"]  # money lost per 1.00 lot at the stop
    raw = round(risk_amount / risk_per_lot, 9)
    notes: list[str] = []
    lots = _step_floor(raw, spec["volume_step"])
    can_trade = True
    if lots < spec["volume_min"]:
        can_trade = False
        notes.append(f"Even the smallest lot ({spec['volume_min']}) risks more than you asked for: "
                     f"${spec['volume_min'] * risk_per_lot:,.2f}. Widen your risk amount or tighten the stop.")
        lots = 0.0
    elif lots > spec["volume_max"]:
        lots = _step_floor(spec["volume_max"], spec["volume_step"])
        notes.append(f"Capped at the broker's maximum lot size ({spec['volume_max']}).")
    elif not math.isclose(lots, raw, rel_tol=1e-9):
        notes.append(f"Rounded down from {raw:.4f} to the broker's lot step ({spec['volume_step']}), so you never risk more than planned.")

    actual = round(lots * risk_per_lot, 2)
    out = {
        "can_trade": can_trade,
        "lots": round(lots, 8),
        "unrounded_lots": round(raw, 6),
        "risk_per_lot": round(risk_per_lot, 2),
        "stop_distance": round(distance, 8),
        "ticks_to_stop": ticks,
        "actual_risk_amount": actual,
        "min_lot_risk_amount": round(spec["volume_min"] * risk_per_lot, 2),
        "reward_amount": None,
        "reward_risk": None,
        "notes": notes,
    }
    if take_profit is not None:
        reward = round(abs(take_profit - entry) / spec["trade_tick_size"], 6) * spec["trade_tick_value"] * lots
        out["reward_amount"] = round(reward, 2)
        out["reward_risk"] = round(abs(take_profit - entry) / distance, 2)
    return out


# ------------------------------------------------------------------ live status of the limits
def _journal_facts(db: Session, account: models.Account) -> dict:
    T = models.Trade
    rows = db.scalars(select(T).where(T.account_id == account.id, T.exit_time.is_not(None), T.net_pl.is_not(None))
                      .order_by(T.exit_time, T.id)).all()
    bal = peak = account.starting_balance
    for t in rows:
        bal += t.net_pl
        peak = max(peak, bal)
    streak = 0
    for t in reversed(rows):
        if round(t.net_pl, 2) < 0:
            streak += 1
        else:
            break
    return {"journal_balance": round(bal, 2), "peak": round(peak, 2), "streak": streak}


# Reaching these limits already means "stop" (loss limits). For the others, being exactly AT the limit is allowed;
# only going above it is a breach.
BREACH_AT_LIMIT = {"daily_loss_limit_pct", "max_drawdown_pct", "max_consecutive_losses", "max_daily_closed_trades"}


def _state(current: float | None, limit: float | None, at_limit_breaches: bool = True) -> str:
    if limit is None:
        return "off"
    if current is None:
        return "unknown"
    if current > limit or (at_limit_breaches and current >= limit):
        return "breached"
    return "warning" if current >= limit * WARN_AT else "ok"


def evaluate(db: Session, account: models.Account | None, metrics: dict, positions: list[dict], connected: bool) -> list[dict]:
    """One row per rule: limit, current value, state (off / unknown / ok / warning / breached)."""
    if account is None:
        return []
    limits = get_limits(db, account.id)
    facts = _journal_facts(db, account)
    balance = metrics.get("balance")
    equity = metrics.get("equity") if connected else facts["journal_balance"]
    peak = max(facts["peak"], equity or 0)
    dd = round((peak - equity) / peak * 100, 2) if equity is not None and peak > 0 else None
    worst = None
    complete_risk=connected and not any(p.get("risk_amount") is None for p in positions)
    if complete_risk and balance and balance > 0:
        risks = [p["risk_amount"] / balance * 100 for p in positions if p.get("risk_amount") is not None]
        worst = round(max(risks), 2) if risks else 0.0

    current = {
        "max_risk_per_trade_pct": worst,
        "daily_loss_limit_pct": metrics.get("daily_dd_pct"),
        "max_drawdown_pct": dd,
        "max_open_risk_pct": metrics.get("open_risk_pct") if complete_risk else None,
        "max_open_positions": len(positions) if connected else None,
        "max_consecutive_losses": facts["streak"],
        "max_daily_closed_trades": metrics.get("today_trades"),
        "max_lot_size": max((p.get("volume",0) for p in positions),default=0) if connected else None,
    }
    details = {
        "max_risk_per_trade_pct": "the biggest single open position, if its stop loss is hit",
        "daily_loss_limit_pct": "today's closed + floating result vs start-of-day balance",
        "max_drawdown_pct": f"fall from the highest balance/equity seen ({peak:,.2f}); a simple peak measure, funded-account rules come in Phase 7",
        "max_open_risk_pct": "all open stop losses together, as % of balance",
        "max_open_positions": "positions open in MT5 right now",
        "max_consecutive_losses": "losing trades in a row, newest first, from the journal",
        "max_daily_closed_trades": "closed trade records today (not entries or partial executions)",
        "max_lot_size": "largest currently open position volume; unknown offline",
    }
    rows = []
    for key, label, unit, _whole in LIMITS:
        cur, lim = current[key], limits[key]
        rows.append({"key": key, "label": label, "unit": unit, "limit": lim, "current": cur,
                     "state": _state(cur, lim, key in BREACH_AT_LIMIT), "detail": details[key]})
    return rows


def notify_changes(db: Session, account: models.Account, rules: list[dict], today: str) -> None:
    """Notify once per day per rule when it reaches warning or breached (and again if it gets worse)."""
    for r in rules:
        if r["state"] not in ("warning", "breached"):
            continue
        k = f"risk.notified.{account.id}.{r['key']}"
        marker = f"{today}:{r['state']}"
        seen = get_setting(db, k, "") or ""
        if seen == marker or (r["state"] == "warning" and seen == f"{today}:breached"):
            continue
        set_setting(db, k, marker)
        unit = r["unit"]
        title = f"Risk limit {'BREACHED' if r['state'] == 'breached' else 'warning'}: {r['label']}"
        notify(db, "risk_limit", title, f"{r['label']} is {r['current']}{unit} against your limit of {r['limit']}{unit}.",
               "error" if r["state"] == "breached" else "warning", "risk")


def today_key() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


PRESET_PCTS = (0.25, 0.5, 1.0, 2.0)


def presets(spec: dict, balance: float, entry: float, stop_loss: float) -> list[dict]:
    """The same trade at a few common risk levels, side by side."""
    out = []
    for pct in PRESET_PCTS:
        amount = balance * pct / 100
        try:
            r = position_size(spec, amount, entry, stop_loss)
            out.append({"pct": pct, "risk_amount": round(amount, 2), "lots": r["lots"], "actual_risk_amount": r["actual_risk_amount"], "can_trade": r["can_trade"]})
        except RiskCalcError:
            out.append({"pct": pct, "risk_amount": round(amount, 2), "lots": 0.0, "actual_risk_amount": 0.0, "can_trade": False})
    return out


def ladder(direction: str, entry: float, distance: float, risk_amount: float, digits: int | None) -> list[dict]:
    """Take-profit levels at 1R, 2R, 3R (R = money risked) with the money each would earn."""
    sign = 1 if direction == "BUY" else -1
    places = digits if digits is not None else 8
    return [{"r": r, "price": round(entry + sign * r * distance, places), "reward_amount": round(risk_amount * r, 2)} for r in (1, 2, 3)]
