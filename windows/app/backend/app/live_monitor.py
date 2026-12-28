"""Live MT5 heartbeat, called by the app every few seconds while it is open.

One call: reconnects if the terminal came back, reads account + open positions, syncs closed trades when
something closed (or at least once a minute), computes today's P/L, open risk and daily drawdown, and raises
notifications on connection changes and drawdown warnings. Everything here is READ-ONLY.
"""
import logging
import threading
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import account_service, models, risk_service
from .mt5_client import Mt5Error, get_gateway
from .mt5_import import broker_time_to_utc
from .mt5_settings import K_DD_NOTIFIED, last_sync_key, read_dd_warning, read_settings
from .mt5_sync import SyncError, run_sync
from .notification_service import notify, unread_count
from .settings_store import get_setting, set_setting

log = logging.getLogger(__name__)
RECONNECT_EVERY_S = 10
SYNC_AT_LEAST_EVERY_S = 60


class _State:
    def __init__(self) -> None:
        self.last_connected: bool | None = None
        self.user_disconnected = False
        self.last_reconnect_try = 0.0
        self.last_sync_try = 0.0
        self.prev_tickets: set[int] | None = None
        self.symbol_cache: dict[str, dict | None] = {}


state = _State()
_lock = threading.Lock()


def reset() -> None:
    global state
    state = _State()


def set_user_disconnected(flag: bool) -> None:
    state.user_disconnected = flag
    if flag:
        state.last_connected = False
        state.prev_tickets = None
        state.symbol_cache.clear()


def _symbol(gw, name: str) -> dict | None:
    if name not in state.symbol_cache:
        try:
            state.symbol_cache[name] = gw.symbol_info(name)
        except Mt5Error:
            state.symbol_cache[name] = None
    return state.symbol_cache[name]


def position_risk(gw, p: dict) -> float | None:
    """Money lost if the stop loss is hit, from the REAL contract specs of that symbol (tick size/value)."""
    if not p.get("sl"):
        return None
    spec = _symbol(gw, p["symbol"])
    if not spec or not spec.get("trade_tick_size") or not spec.get("trade_tick_value"):
        return None
    ticks = abs(p["price_open"] - p["sl"]) / spec["trade_tick_size"]
    return round(ticks * spec["trade_tick_value"] * p["volume"], 2)


def _today(db: Session, account: models.Account | None, tz_offset_minutes: int) -> dict:
    """Closed-trade results for the user's local 'today' (tz_offset_minutes follows JS getTimezoneOffset)."""
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    local_midnight = (now - timedelta(minutes=tz_offset_minutes)).replace(hour=0, minute=0, second=0, microsecond=0)
    start_utc = local_midnight + timedelta(minutes=tz_offset_minutes)
    out = {"date": local_midnight.strftime("%Y-%m-%d"), "realized": 0.0, "series": [], "trades": 0}
    if account is None:
        return out
    T = models.Trade
    rows = db.scalars(select(T).where(T.account_id == account.id, T.exit_time.is_not(None), T.net_pl.is_not(None),
                                      T.exit_time >= start_utc).order_by(T.exit_time, T.id)).all()
    run = 0.0
    for t in rows:
        run = round(run + t.net_pl, 2)
        out["series"].append(run)
    out.update(realized=round(run, 2), trades=len(rows))
    return out


def _journal_balance(db: Session, account: models.Account) -> float:
    T = models.Trade
    closed = db.scalars(select(T.net_pl).where(T.account_id == account.id, T.exit_time.is_not(None), T.net_pl.is_not(None))).all()
    return round(account.starting_balance + sum(closed), 2)


def heartbeat(db: Session, tz_offset_minutes: int = 0) -> dict:
    with _lock:
        return _heartbeat(db, tz_offset_minutes)


def _heartbeat(db: Session, tz: int) -> dict:
    gw = get_gateway()
    settings = read_settings(db)
    error: str | None = None
    connected = False
    try:
        connected = gw.is_connected()
    except Mt5Error as exc:
        error = exc.message

    # Reconnect by itself when the terminal is back. It never launches MT5 and never runs after you pressed Disconnect.
    if not connected and not state.user_disconnected and gw.package_available()[0]:
        now = time.monotonic()
        if now - state.last_reconnect_try >= RECONNECT_EVERY_S:
            state.last_reconnect_try = now
            try:
                if gw.is_terminal_running():
                    gw.connect(settings["terminal_path"])
                    connected = gw.is_connected()
            except Mt5Error as exc:
                error = exc.message

    info = terminal = None
    positions: list[dict] = []
    if connected:
        try:
            info = gw.account_info()
            terminal = gw.terminal_info()
            if info is not None:
                positions = gw.positions()
        except Mt5Error as exc:
            error = exc.message
            # A failed positions read is not evidence of zero positions.
            # Publish unavailable live risk until all required reads succeed.
            connected = False
            positions = []
    online = connected and info is not None

    # Connection change notifications (only on a change, never every beat).
    if online != state.last_connected:
        if online:
            notify(db, "mt5_connected", "MT5 connected", f"{info['company']} · login {info['login']} · {info['server']}", "success", "mt5")
        elif state.last_connected:
            notify(db, "mt5_disconnected", "MT5 disconnected",
                   error or "The terminal closed or lost its connection. The app will reconnect automatically.", "warning", "mt5")
        state.last_connected = online
        if not online:
            state.prev_tickets = None
            state.symbol_cache.clear()

    account = account_service.upsert_from_mt5(db, info) if online else account_service.resolve_active(db)

    # Sync closed trades when a position closed, right after connecting, and at least once a minute.
    synced = False
    if online and account is not None and settings["auto_sync"]:
        tickets = {p["ticket"] for p in positions}
        just_closed = state.prev_tickets is not None and bool(state.prev_tickets - tickets)
        first = state.prev_tickets is None
        state.prev_tickets = tickets
        if first or just_closed or time.monotonic() - state.last_sync_try >= SYNC_AT_LEAST_EVERY_S:
            state.last_sync_try = time.monotonic()
            try:
                synced = run_sync(db, account.id, None, "auto") is not None
            except SyncError as exc:
                error = exc.detail["message"] if isinstance(exc.detail, dict) else str(exc.detail)

    # Numbers for the cards.
    today = _today(db, account, tz)
    floating = round(info["profit"], 2) if online else 0.0
    if online:
        balance, equity = info["balance"], info["equity"]
    elif account is not None:
        balance = equity = _journal_balance(db, account)
    else:
        balance = equity = None
    start_of_day = round(balance - today["realized"], 2) if balance is not None else None
    today_pl = round(today["realized"] + floating, 2)
    dd_amount = round(max(0.0, -today_pl), 2)
    dd_pct = round(dd_amount / start_of_day * 100, 2) if start_of_day and start_of_day > 0 else None

    out_positions, risk_total, unprotected, risk_unknown = [], 0.0, 0, 0
    for p in positions:
        risk = position_risk(gw, p)
        if not p["sl"]:
            unprotected += 1
        elif risk is None:
            risk_unknown += 1
        else:
            risk_total += risk
        out_positions.append({**p, "risk_amount": risk,
                              "opened_at": broker_time_to_utc(p["time"], settings["server_utc_offset_hours"]).isoformat()})
    risk_pct = round(risk_total / balance * 100, 2) if balance and balance > 0 and positions else (0.0 if balance else None)

    warn = read_dd_warning(db)
    if warn is not None and dd_pct is not None and dd_pct >= warn and get_setting(db, K_DD_NOTIFIED) != today["date"]:
        set_setting(db, K_DD_NOTIFIED, today["date"])
        notify(db, "daily_dd_warning", "Daily drawdown warning",
               f"Today's result is -${dd_amount:,.2f} ({dd_pct}% of the start-of-day balance), above your {warn}% warning level.", "warning", "risk")

    metrics = {
        "balance": balance, "equity": equity, "floating_profit": floating,
        "today_realized": today["realized"], "today_pl": today_pl, "today_trades": today["trades"], "today_series": today["series"],
        "start_of_day_balance": start_of_day, "daily_dd_amount": dd_amount, "daily_dd_pct": dd_pct, "daily_dd_warn_pct": warn,
        "open_positions": len(positions), "open_risk_amount": round(risk_total, 2), "open_risk_pct": risk_pct,
        "positions_without_sl": unprotected, "positions_risk_unknown": risk_unknown,
    }
    if online and account is not None:
        from . import snapshot_service  # remember the latest live reading so the account still shows it when MT5 is closed
        snapshot_service.save_live(db, account.id, balance, equity, floating, len(positions), "mt5", risk_pct, unprotected, info.get("margin_free"))
    risk_rules = risk_service.evaluate(db, account, metrics, out_positions, online)
    if account is not None:
        risk_service.notify_changes(db, account, risk_rules, today["date"])

    return {
        "simulated": gw.simulated,
        "connected": online,
        "user_disconnected": state.user_disconnected,
        "error": error,
        "terminal": terminal,
        "account": info,
        "active_account": account_service.serialize(account) if account else None,
        "positions": out_positions,
        "metrics": metrics,
        "risk": risk_rules,
        "auto_sync": settings["auto_sync"],
        "synced_now": synced,
        "last_sync_at": get_setting(db, last_sync_key(account.id)) if account else None,
        "unread_notifications": unread_count(db),
        "server_time": datetime.now(timezone.utc).isoformat(),
    }
