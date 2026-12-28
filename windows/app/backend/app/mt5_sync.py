"""History sync: import closed MT5 positions into the journal. Shared by the Sync button and live auto-sync."""
import logging
import threading
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models
from .mt5_client import Mt5Error, get_gateway
from .mt5_import import import_history
from .mt5_settings import last_sync_key, read_settings
from .notification_service import notify
from .settings_store import set_setting
from .trade_schemas import to_utc

log = logging.getLogger(__name__)
_sync_lock = threading.Lock()  # only one sync at a time, so two windows can never import the same trade twice


class SyncError(Exception):
    def __init__(self, status: int, detail: dict | str):
        super().__init__(str(detail))
        self.status = status
        self.detail = detail


def _fail(exc: Mt5Error, status: int = 503) -> SyncError:
    return SyncError(status, {"code": exc.code, "message": exc.message, "hint": exc.hint})


def _calibrate_starting_balance(db: Session, account: models.Account, mt5_balance: float) -> None:
    """For accounts the app created itself the starting balance is unknown: derive it once from MT5 so the
    journal balance equals the broker balance (starting = balance now - net result of all journal trades)."""
    if not account.auto_created or account.balance_calibrated:
        return
    closed = db.scalar(select(func.coalesce(func.sum(models.Trade.net_pl), 0.0)).where(
        models.Trade.account_id == account.id, models.Trade.exit_time.is_not(None), models.Trade.net_pl.is_not(None))) or 0.0
    account.starting_balance = round(mt5_balance - closed, 2)
    account.balance_calibrated = True
    db.commit()


def run_sync(db: Session, account_id: int | None, date_from: datetime | None, trigger: str = "manual") -> dict | None:
    """Returns the result, or None when an automatic sync is skipped because another one is running."""
    if not _sync_lock.acquire(blocking=(trigger == "manual")):
        return None
    try:
        return _run(db, account_id, date_from, trigger)
    finally:
        _sync_lock.release()


def _run(db: Session, account_id: int | None, date_from: datetime | None, trigger: str) -> dict:
    gw = get_gateway()
    try:
        if not gw.is_connected():
            raise Mt5Error("not_connected", "Not connected to MetaTrader 5.", "Click Connect first.")
        info = gw.account_info()
        if info is None:
            raise Mt5Error("not_logged_in", "MetaTrader 5 is open but not logged in to an account.", "Log in inside the terminal, then retry.")
    except Mt5Error as exc:
        raise _fail(exc, 409)

    if account_id is not None:
        account = db.get(models.Account, account_id)
    else:
        account = db.scalar(select(models.Account).where(models.Account.mt5_login == info["login"]))
    if account is None:
        raise SyncError(409, {"code": "not_linked", "message": f"MT5 account {info['login']} is not linked to a journal account yet.", "hint": "Choose a journal account in the Link section first."})
    if account.mt5_login != info["login"]:
        raise SyncError(409, {"code": "wrong_account", "message": f"“{account.name}” is linked to MT5 account {account.mt5_login}, but the terminal is logged in to {info['login']}.", "hint": "Log in to the right MT5 account, or link this journal account again."})

    settings = read_settings(db)
    if date_from is None:
        newest = db.scalar(select(func.max(models.Trade.exit_time)).where(models.Trade.account_id == account.id, models.Trade.source == "mt5"))
        date_from = (to_utc(newest) - timedelta(days=7)) if newest else datetime.now(timezone.utc) - timedelta(days=365)
    else:
        date_from = to_utc(date_from)
    try:
        result = import_history(db, account, gw, date_from, settings["server_utc_offset_hours"])
    except Mt5Error as exc:
        raise _fail(exc)
    _calibrate_starting_balance(db, account, info["balance"])
    result["account"] = {"id": account.id, "name": account.name}
    result["finished_at"] = datetime.now(timezone.utc).isoformat()
    set_setting(db, last_sync_key(account.id), result["finished_at"])
    log.info("MT5 %s sync for %s: %s imported, %s duplicates", trigger, account.name, result["imported"], result["duplicates_skipped"])

    n, dup = result["imported"], result["duplicates_skipped"]
    who = "Auto-sync" if trigger == "auto" else "Sync"
    if n:
        extra = f", {dup} already in the journal skipped" if dup else ""
        notify(db, "trade_imported", f"Imported {n} trade{'s' if n != 1 else ''}", f"{who}: {', '.join(t['symbol'] for t in result['imported_trades'][:6])}{extra}.", "success", "mt5")
    elif trigger == "manual":  # manual syncs always report back; automatic ones stay quiet unless something is new
        notify(db, "duplicate_skipped", "No new trades" if not dup else f"{dup} duplicate{'s' if dup != 1 else ''} skipped",
               "Everything in MT5 history is already in the journal." if dup else "No closed trades found in that range.", "info", "mt5")
    return result
