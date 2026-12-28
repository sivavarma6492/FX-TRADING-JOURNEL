"""MT5 preferences stored in app_settings (shared by the router and the live monitor)."""
from sqlalchemy.orm import Session

from .settings_store import get_setting

K_PATH, K_OFFSET, K_AUTO, K_MINUTES = "mt5.terminal_path", "mt5.server_utc_offset_hours", "mt5.auto_sync", "mt5.auto_sync_minutes"
K_DD_WARN, K_DD_NOTIFIED = "alerts.daily_dd_warn_pct", "alerts.dd_notified_date"


def last_sync_key(account_id: int) -> str:
    return f"mt5.last_sync.{account_id}"


def read_settings(db: Session) -> dict:
    return {
        "terminal_path": get_setting(db, K_PATH) or None,
        "server_utc_offset_hours": float(get_setting(db, K_OFFSET, "0") or 0),
        "auto_sync": get_setting(db, K_AUTO, "1") == "1",  # live sync is on unless you switch it off
        "auto_sync_minutes": int(get_setting(db, K_MINUTES, "15") or 15),  # kept for older clients; live sync ignores it
    }


def read_dd_warning(db: Session) -> float | None:
    raw = get_setting(db, K_DD_WARN, "") or ""
    try:
        v = float(raw)
    except ValueError:
        return None
    return v if v > 0 else None
