"""MetaTrader 5 connection. READ-ONLY: nothing here can place, change or close a trade."""
import logging
import re
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import live_monitor, models
from ..database import get_db
from ..mt5_client import Mt5Error, get_gateway
from ..mt5_settings import K_AUTO, K_MINUTES, K_OFFSET, K_PATH, last_sync_key, read_settings
from ..mt5_sync import SyncError, run_sync
from ..notification_service import list_notifications
from ..settings_store import get_setting, set_setting

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/mt5", tags=["mt5"])

TERMINAL_PATH_RE = re.compile(r"^[A-Za-z]:[\\/].{1,240}(terminal64|terminal)\.exe$", re.IGNORECASE)
class SettingsIn(BaseModel):
    terminal_path: str | None = Field(default=None, max_length=260)
    server_utc_offset_hours: float = Field(default=0, ge=-14, le=14)
    auto_sync: bool = True
    auto_sync_minutes: int = Field(default=15, ge=5, le=240)

    @field_validator("terminal_path")
    @classmethod
    def _path(cls, v: str | None) -> str | None:
        v = (v or "").strip().strip('"')
        if not v:
            return None
        if not TERMINAL_PATH_RE.match(v):
            raise ValueError("Terminal path must look like C:\\Program Files\\MetaTrader 5\\terminal64.exe")
        return v


def _fail(exc: Mt5Error, status: int = 503) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": exc.code, "message": exc.message, "hint": exc.hint})


def _state_and_hint(gw, connected: bool, account: dict | None) -> tuple[str, str]:
    ok, msg = gw.package_available()
    if not ok:
        if "only works on Windows" in msg:
            return "unsupported_platform", "The MT5 package needs Windows. Your manual journal keeps working."
        return "package_missing", "Install the MetaTrader5 package: run  npm run backend:setup  and restart the backend."
    if connected and account is None:
        return "connected_no_account", "MT5 is open but not logged in to an account. Log in inside the terminal, then press Refresh."
    if connected:
        return "connected", ""
    if not gw.detect_terminals() and not gw.is_terminal_running():
        return "no_terminal", "No MetaTrader 5 terminal found. Install MT5 (from your broker) or enter its terminal64.exe path below."
    return "disconnected", "Open MetaTrader 5 and log in to your account, then click Connect."


@router.get("/status")
def status(db: Session = Depends(get_db)) -> dict:
    gw = get_gateway()
    connected, account, terminal, error = False, None, None, None
    try:
        connected = gw.is_connected()
        if connected:
            account = gw.account_info()
            terminal = gw.terminal_info()
    except Mt5Error as exc:
        connected, error = False, exc.message
    state, hint = _state_and_hint(gw, connected, account)
    linked = None
    if account:
        row = db.scalar(select(models.Account).where(models.Account.mt5_login == account["login"]))
        linked = {"id": row.id, "name": row.name} if row else None
    last = {}
    for a in db.scalars(select(models.Account).where(models.Account.mt5_login.is_not(None))).all():
        raw = get_setting(db, last_sync_key(a.id))
        if raw:
            last[str(a.id)] = raw
    return {
        "simulated": gw.simulated,
        "state": state,
        "hint": hint,
        "error": error,
        "connected": connected and account is not None,
        "terminals_found": gw.detect_terminals(),
        "terminal": terminal,
        "account": account,
        "linked_account": linked,
        "last_sync": last,
        "settings": read_settings(db),
        "read_only": True,
    }


class ConnectIn(BaseModel):
    path: str | None = Field(default=None, max_length=260)

    @field_validator("path")
    @classmethod
    def _path(cls, v: str | None) -> str | None:
        return SettingsIn._path(v)  # type: ignore[arg-type]


@router.post("/connect")
def connect(payload: ConnectIn, db: Session = Depends(get_db)) -> dict:
    gw = get_gateway()
    path = payload.path or read_settings(db)["terminal_path"]
    try:
        gw.connect(path)
    except Mt5Error as exc:
        raise _fail(exc)
    live_monitor.set_user_disconnected(False)
    if payload.path:
        set_setting(db, K_PATH, payload.path)
    return status(db)


@router.post("/disconnect")
def disconnect(db: Session = Depends(get_db)) -> dict:
    get_gateway().disconnect()
    live_monitor.set_user_disconnected(True)  # stay disconnected until you press Connect again
    return status(db)


@router.get("/settings")
def get_settings(db: Session = Depends(get_db)) -> dict:
    return read_settings(db)


@router.put("/settings")
def put_settings(payload: SettingsIn, db: Session = Depends(get_db)) -> dict:
    set_setting(db, K_PATH, payload.terminal_path or "")
    set_setting(db, K_OFFSET, str(payload.server_utc_offset_hours))
    set_setting(db, K_AUTO, "1" if payload.auto_sync else "0")
    set_setting(db, K_MINUTES, str(payload.auto_sync_minutes))
    return read_settings(db)


class LinkIn(BaseModel):
    account_id: int


@router.post("/link")
def link(payload: LinkIn, db: Session = Depends(get_db)) -> dict:
    """Tie a journal account to the MT5 account that is currently logged in."""
    gw = get_gateway()
    try:
        info = gw.account_info() if gw.is_connected() else None
    except Mt5Error as exc:
        raise _fail(exc)
    if info is None:
        raise HTTPException(status_code=409, detail={"code": "not_connected", "message": "Connect to MT5 (and log in) before linking an account.", "hint": ""})
    account = db.get(models.Account, payload.account_id)
    if account is None:
        raise HTTPException(status_code=404, detail="Account not found")
    other = db.scalar(select(models.Account).where(models.Account.mt5_login == info["login"], models.Account.id != account.id))
    if other and other.auto_created and not db.scalar(select(func.count()).select_from(models.Trade).where(models.Trade.account_id == other.id)):
        db.delete(other)  # an empty account the app created by itself: hand its login over to the one you chose
        db.flush()
        other = None
    if other:
        raise HTTPException(status_code=409, detail=f"MT5 account {info['login']} is already linked to “{other.name}”. Unlink it first.")
    account.mt5_login = info["login"]
    db.commit()
    return status(db)


@router.post("/unlink")
def unlink(payload: LinkIn, db: Session = Depends(get_db)) -> dict:
    account = db.get(models.Account, payload.account_id)
    if account is None:
        raise HTTPException(status_code=404, detail="Account not found")
    account.mt5_login = None
    db.commit()
    return status(db)


class SyncIn(BaseModel):
    account_id: int | None = None
    date_from: datetime | None = None


def _sync_http(account_id: int | None, date_from: datetime | None, db: Session) -> dict:
    try:
        result = run_sync(db, account_id, date_from, "manual")
    except SyncError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.detail)
    assert result is not None  # manual syncs wait for their turn
    return result


@router.post("/sync")
def sync(payload: SyncIn, db: Session = Depends(get_db)) -> dict:
    return _sync_http(payload.account_id, payload.date_from, db)


@router.get("/live")
def live(tz_offset_minutes: int = Query(default=0, ge=-840, le=840), db: Session = Depends(get_db)) -> dict:
    """The heartbeat the app calls every 5 seconds: connection, account, open positions, today's numbers."""
    return live_monitor.heartbeat(db, tz_offset_minutes)


@router.get("/timeline")
def timeline(limit: int = Query(default=30, ge=1, le=200), db: Session = Depends(get_db)) -> list[dict]:
    """Recent MT5 activity (connects, imports, duplicates) for the activity timeline."""
    return list_notifications(db, limit, "mt5")


@router.get("/diagnostics")
def diagnostics() -> dict:
    """Technical details to paste into a bug report. Contains no passwords (none are ever handled)."""
    return get_gateway().diagnostics()
