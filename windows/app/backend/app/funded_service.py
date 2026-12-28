"""Funded-account rule calculations. All firm rules are user-configured; no firm defaults are assumed."""
from datetime import datetime, time, timedelta, timezone
from sqlalchemy import select
from sqlalchemy.orm import Session
from . import models, snapshot_service

RULE_DEFAULTS = {
    "daily_loss_limit_amount": None,
    "daily_loss_limit_pct": None,
    "max_loss_amount": None,
    "max_loss_pct": None,
    "drawdown_type": "static",  # static | trailing
    "drawdown_basis": "balance",  # balance | equity
    "consistency_enabled": False,
    "consistency_method": "best_day_pct",  # best_day_pct | min_days
    "consistency_max_pct": None,
    "consistency_min_days": None,
    "profit_target_amount": None,
    "minimum_trading_days": None,
    "profit_split_pct": None,
    "daily_reset_time": "00:00",
    "utc_offset_minutes": 0,
}


def _num(value):
    return round(float(value), 2) if value is not None else None


def validate_rules(raw: dict) -> dict:
    """Reject unknown keys and malformed rule values before they reach calculations."""
    if not isinstance(raw, dict):
        raise ValueError("Rules must be an object.")
    unknown = set(raw) - set(RULE_DEFAULTS)
    if unknown:
        raise ValueError(f"Unknown rule field(s): {', '.join(sorted(unknown))}.")
    rules = {**RULE_DEFAULTS, **raw}
    for key in ("daily_loss_limit_amount", "max_loss_amount", "profit_target_amount"):
        value = rules[key]
        if value is not None and (not isinstance(value, (int, float)) or value <= 0):
            raise ValueError(f"{key} must be greater than zero or blank.")
    for key in ("daily_loss_limit_pct", "max_loss_pct", "consistency_max_pct", "profit_split_pct"):
        value = rules[key]
        if value is not None and (not isinstance(value, (int, float)) or not 0 < value <= 100):
            raise ValueError(f"{key} must be greater than zero and at most 100, or blank.")
    for key in ("consistency_min_days", "minimum_trading_days"):
        value = rules[key]
        if value is not None and (not isinstance(value, int) or isinstance(value, bool) or value < 1):
            raise ValueError(f"{key} must be a positive whole number or blank.")
    if rules["drawdown_type"] not in ("static", "trailing"):
        raise ValueError("drawdown_type must be static or trailing.")
    if rules["drawdown_basis"] not in ("balance", "equity"):
        raise ValueError("drawdown_basis must be balance or equity.")
    if rules["consistency_method"] not in ("best_day_pct", "min_days"):
        raise ValueError("consistency_method must be best_day_pct or min_days.")
    if not isinstance(rules["consistency_enabled"], bool):
        raise ValueError("consistency_enabled must be true or false.")
    reset = rules["daily_reset_time"]
    try:
        hh, mm = (int(x) for x in reset.split(":"))
        if not (0 <= hh <= 23 and 0 <= mm <= 59):
            raise ValueError
    except (ValueError, AttributeError):
        raise ValueError("daily_reset_time must use HH:MM (24-hour time).")
    offset = rules["utc_offset_minutes"]
    if not isinstance(offset, int) or isinstance(offset, bool) or not -840 <= offset <= 840:
        raise ValueError("utc_offset_minutes must be a whole number from -840 to 840.")
    return rules


def _trading_day(value: datetime, reset: str, offset_minutes: int):
    local_value = value.replace(tzinfo=None) + timedelta(minutes=offset_minutes)
    try:
        hh, mm = (int(x) for x in reset.split(":"))
        reset_time = time(hh, mm)
    except (ValueError, AttributeError):
        reset_time = time(0, 0)
    return (local_value.date() - timedelta(days=1) if local_value.time() < reset_time else local_value.date())


def _daily_start(now_utc: datetime, reset: str, offset_minutes: int) -> datetime:
    try:
        hh, mm = (int(x) for x in reset.split(":"))
        if not (0 <= hh <= 23 and 0 <= mm <= 59):
            raise ValueError
    except (ValueError, AttributeError):
        hh, mm = 0, 0
    local_now = now_utc + timedelta(minutes=offset_minutes)
    reset_today = datetime.combine(local_now.date(), time(hh, mm))
    if local_now < reset_today:
        reset_today -= timedelta(days=1)
    return reset_today - timedelta(minutes=offset_minutes)


def calculate_profile(db: Session, profile: models.FundedAccountProfile, live_account: dict | None = None) -> dict:
    account = db.get(models.Account, profile.account_id)
    if account is None:
        raise ValueError("The linked trading account no longer exists.")
    rules = {**RULE_DEFAULTS, **(profile.rules or {})}
    trades = db.scalars(select(models.Trade).where(models.Trade.account_id == account.id)).all()
    closed = [t for t in trades if t.exit_time is not None and t.net_pl is not None]
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    day_start = _daily_start(now, str(rules["daily_reset_time"]), int(rules["utc_offset_minutes"] or 0))
    day_trades = [t for t in closed if t.exit_time and t.exit_time.replace(tzinfo=None) >= day_start]
    daily_pl = sum(float(t.net_pl or 0) for t in day_trades)
    total_pl = sum(float(t.net_pl or 0) for t in closed)
    journal_balance = float(account.starting_balance) + total_pl
    current_equity = None
    current_balance = journal_balance
    balance_source = "journal"
    balance_status = "journal"
    last_reading = None
    # Never join by login alone: two different broker servers may reuse it.
    live_matches = bool(live_account and account.platform.upper() == "MT5" and account.mt5_login
        and account.server and str(live_account.get("login")) == str(account.mt5_login)
        and str(live_account.get("server") or "").strip().casefold() == account.server.strip().casefold()
        and str(live_account.get("currency") or "").casefold() == account.currency.casefold())
    if live_matches:
        if live_account.get("balance") is not None:
            current_balance = float(live_account["balance"])
        if live_account.get("equity") is not None:
            current_equity = float(live_account["equity"])
        balance_source, balance_status = "mt5", "recent"
        last_reading = datetime.now(timezone.utc).isoformat()
    else:
        # Per-account persisted broker readings work for Match-Trader, TradeLocker and cloud MT5.
        snap = snapshot_service._read(db, account.id)
        if snap and snap.get("at") and snap.get("source") in ("mt5", "cloud", "tradelocker", "matchtrader"):
            try:
                at = datetime.fromisoformat(snap["at"])
                age = (datetime.now(timezone.utc) - at).total_seconds()
                balance_status = "recent" if 0 <= age <= snapshot_service.LIVE_FRESH_SECONDS else "saved"
                if snap.get("balance") is not None:
                    current_balance = float(snap["balance"])
                if snap.get("equity") is not None:
                    current_equity = float(snap["equity"])
                balance_source, last_reading = snap["source"], snap["at"]
            except (ValueError, TypeError, KeyError):
                pass
    # Saved equity is informative only, never used to confirm a current equity limit.
    risk_equity = current_equity if balance_status == "recent" else None

    # Group same-time closures, matching the existing peak definition in linear time after sorting.
    from itertools import groupby
    running = peak_balance = float(account.starting_balance)
    for _, group in groupby(sorted(closed, key=lambda t:t.exit_time.replace(tzinfo=None)), key=lambda t:t.exit_time.replace(tzinfo=None)):
        running += sum(float(t.net_pl or 0) for t in group)
        peak_balance = max(peak_balance, running)

    balance_at_day_start = float(account.starting_balance) + sum(
        float(t.net_pl or 0) for t in closed
        if t.exit_time and t.exit_time.replace(tzinfo=None) < day_start
    )
    daily_limit = rules.get("daily_loss_limit_amount")
    if daily_limit is None and rules.get("daily_loss_limit_pct") is not None:
        daily_limit = balance_at_day_start * float(rules["daily_loss_limit_pct"]) / 100
    daily_used = max(0.0, -daily_pl)
    daily_remaining = max(0.0, float(daily_limit) - daily_used) if daily_limit is not None else None

    max_limit = rules.get("max_loss_amount")
    if max_limit is None and rules.get("max_loss_pct") is not None:
        max_limit = float(account.starting_balance) * float(rules["max_loss_pct"]) / 100
    basis_value = risk_equity if rules.get("drawdown_basis") == "equity" else (current_balance if balance_status == "recent" else journal_balance)
    if rules.get("drawdown_type") == "trailing":
        if rules.get("drawdown_basis") == "equity":
            saved_equities = db.scalars(select(models.FundedAccountSnapshot.equity).where(
                models.FundedAccountSnapshot.profile_id == profile.id,
                models.FundedAccountSnapshot.equity.is_not(None),
            )).all()
            reference = max([float(account.starting_balance)] + [float(v) for v in saved_equities] + ([risk_equity] if risk_equity is not None else []))
        else:
            reference = max(peak_balance, float(account.starting_balance))
    else:
        reference = float(account.starting_balance)
    max_used = max(0.0, reference - float(basis_value)) if basis_value is not None else None
    max_remaining = max(0.0, float(max_limit) - max_used) if max_limit is not None and max_used is not None else None

    daily_breached = daily_limit is not None and daily_used >= float(daily_limit)
    max_breached = max_limit is not None and max_used is not None and max_used >= float(max_limit)
    offset_minutes = int(rules["utc_offset_minutes"] or 0)
    reset_time = str(rules["daily_reset_time"])
    trading_days = len({_trading_day(t.exit_time, reset_time, offset_minutes) for t in closed if t.exit_time})
    daily_groups = {}
    for trade in closed:
        trading_day = _trading_day(trade.exit_time, reset_time, offset_minutes).isoformat()
        daily_groups.setdefault(trading_day, 0.0)
        daily_groups[trading_day] += float(trade.net_pl or 0)
    positive_days = [v for v in daily_groups.values() if v > 0]
    best_day = max(positive_days, default=0.0)
    positive_total = sum(positive_days)
    best_day_pct = best_day / positive_total * 100 if positive_total > 0 else None
    consistency_remaining = None
    consistency_ok = None
    if rules.get("consistency_enabled"):
        method = rules.get("consistency_method", "best_day_pct")
        if method == "best_day_pct":
            limit_pct = rules.get("consistency_max_pct")
            consistency_ok = bool(best_day_pct is not None and limit_pct is not None and best_day_pct <= float(limit_pct))
            consistency_remaining = max(0.0, float(limit_pct) - best_day_pct) if limit_pct is not None and best_day_pct is not None else None
        else:
            min_days = rules.get("consistency_min_days")
            consistency_ok = bool(min_days is not None and trading_days >= int(min_days))
            consistency_remaining = max(0, int(min_days) - trading_days) if min_days is not None else None

    target = rules.get("profit_target_amount")
    payout_progress = min(100.0, max(0.0, total_pl / float(target) * 100)) if target not in (None, 0) else None
    min_days = rules.get("minimum_trading_days")
    days_ok = min_days is None or trading_days >= int(min_days)
    target_ok = target is None or total_pl >= float(target)
    payout_requirements_configured = target is not None or min_days is not None or bool(rules.get("consistency_enabled"))
    consistency_met = (consistency_ok is True) if rules.get("consistency_enabled") else True
    eligibility = bool(payout_requirements_configured and target_ok and days_ok and consistency_met and not daily_breached and not max_breached and not (max_limit is not None and max_used is None))
    split = float(rules["profit_split_pct"]) if rules.get("profit_split_pct") is not None else None
    estimated_payout = max(0.0, total_pl) * split / 100 if split is not None else None
    status = "breached" if daily_breached or max_breached else ("eligible_estimate" if eligibility else "in_progress")
    return {
        "profile_id": profile.id, "account_id": account.id, "account_name": account.name,
        "firm_name": profile.firm_name, "profile_name": profile.profile_name,
        "account_type": profile.account_type, "status": status,
        "currency": account.currency, "initial_balance": _num(account.starting_balance), "initial_balance_estimated": bool(account.auto_created),
        "current_balance": _num(current_balance), "journal_balance": _num(journal_balance),
        "current_equity": _num(current_equity), "equity_available": current_equity is not None,
        "balance_source": balance_source, "balance_status": balance_status, "last_reading": last_reading,
        "total_profit": _num(total_pl), "daily_profit": _num(daily_pl),
        "daily_loss_limit": _num(daily_limit), "daily_loss_used": _num(daily_used),
        "daily_drawdown_remaining": _num(daily_remaining), "daily_breached": daily_breached,
        "max_loss_limit": _num(max_limit), "max_loss_used": _num(max_used),
        "max_drawdown_remaining": _num(max_remaining), "max_breached": max_breached,
        "drawdown_type": rules.get("drawdown_type"), "drawdown_basis": rules.get("drawdown_basis"),
        "trading_days": trading_days, "best_day_profit": _num(best_day),
        "best_day_pct": round(best_day_pct, 2) if best_day_pct is not None else None,
        "consistency_remaining": round(consistency_remaining, 2) if isinstance(consistency_remaining, float) else consistency_remaining,
        "consistency_ok": consistency_ok, "consistency_enabled": bool(rules.get("consistency_enabled")),
        "profit_target": _num(target), "payout_progress_pct": round(payout_progress, 2) if payout_progress is not None else None,
        "minimum_trading_days": min_days, "minimum_days_met": days_ok,
        "payout_eligible_estimate": eligibility, "profit_split_pct": split,
        "estimated_payout": _num(estimated_payout), "rules": rules,
        "updated_at": now.isoformat() + "Z",
    }
