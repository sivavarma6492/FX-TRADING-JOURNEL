"""Read-only gateway to the MetaTrader 5 terminal.

SAFETY: this app NEVER places, modifies or closes orders. The wrapper below can only call the
functions listed in READ_ONLY_CALLS; asking for anything else raises an error. No MT5 password is
ever requested or stored: the app attaches to the terminal that is already running and logged in.
"""
import glob
import logging
import os
import subprocess
import sys
import threading
from datetime import datetime
from types import SimpleNamespace
from typing import Any, Protocol

log = logging.getLogger(__name__)

# The ONLY MetaTrader5 functions this app may call (all of them read data or manage the connection).
READ_ONLY_CALLS = frozenset(
    {
        "initialize", "shutdown", "last_error", "version", "terminal_info", "account_info",
        "history_deals_get", "history_orders_get", "symbol_info", "symbol_info_tick", "positions_get", "copy_rates_from_pos",
    }
)

TRADE_MODES = {0: "Demo", 1: "Contest", 2: "Real"}


class Mt5Error(Exception):
    """An error with a plain-English message that can be shown to the user."""

    def __init__(self, code: str, message: str, hint: str = ""):
        super().__init__(message)
        self.code = code
        self.message = message
        self.hint = hint


class Mt5Gateway(Protocol):
    simulated: bool

    def package_available(self) -> tuple[bool, str]: ...
    def detect_terminals(self) -> list[str]: ...
    def is_terminal_running(self) -> bool: ...
    def connect(self, path: str | None) -> None: ...
    def disconnect(self) -> None: ...
    def is_connected(self) -> bool: ...
    def terminal_info(self) -> dict[str, Any]: ...
    def account_info(self) -> dict[str, Any] | None: ...
    def positions(self) -> list[dict[str, Any]]: ...
    def history_deals(self, date_from: datetime, date_to: datetime) -> list[Any]: ...
    def history_orders(self, date_from: datetime, date_to: datetime) -> list[Any]: ...
    def symbol_info(self, symbol: str) -> dict[str, Any] | None: ...
    def tick(self, symbol: str) -> dict[str, Any] | None: ...
    def market_history(self, symbol: str, timeframe: str, higher: str, login: int, server: str) -> dict[str, Any] | None: ...
    def diagnostics(self) -> dict[str, Any]: ...


# ---------------------------------------------------------------- terminal discovery (Windows)
def detect_terminals() -> list[str]:
    """Find installed MT5 terminals: common install folders plus MetaQuotes data folders (origin.txt)."""
    if sys.platform != "win32":
        return []
    found: list[str] = []
    try:
        for env in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
            base = os.environ.get(env)
            if base:
                for pattern in ("*MetaTrader 5*", "*MT5*"):
                    found += glob.glob(os.path.join(base, pattern, "terminal64.exe"))
        appdata = os.environ.get("APPDATA")
        if appdata:
            for origin in glob.glob(os.path.join(appdata, "MetaQuotes", "Terminal", "*", "origin.txt")):
                try:
                    folder = open(origin, encoding="utf-16").read().strip()
                    exe = os.path.join(folder, "terminal64.exe")
                    if os.path.isfile(exe):
                        found.append(exe)
                except (OSError, UnicodeError):
                    continue
    except Exception:  # discovery is best-effort only
        log.exception("Terminal discovery failed")
    seen, unique = set(), []
    for p in found:
        key = os.path.normcase(os.path.abspath(p))
        if key not in seen:
            seen.add(key)
            unique.append(p)
    return unique


def terminal_process_running() -> bool:
    if sys.platform != "win32":
        return False
    try:
        out = subprocess.run(
            ["tasklist", "/FI", "IMAGENAME eq terminal64.exe", "/NH"],
            capture_output=True, text=True, errors="replace", timeout=10, creationflags=subprocess.CREATE_NO_WINDOW,
        ).stdout
        return "terminal64.exe" in out.lower()
    except Exception:
        return False


def explain_initialize_error(code: int, message: str) -> Mt5Error:
    if code in (-10003, -10004, -10005):
        return Mt5Error(
            "terminal_not_responding",
            "The MetaTrader 5 terminal is not running or is not responding.",
            "Open MetaTrader 5, wait until it finishes loading and shows your account, then click Connect again.",
        )
    if code == -6:
        return Mt5Error("auth_failed", "MetaTrader 5 reported an authorization failure.",
                        "Log in to your account inside the MT5 terminal first, then retry.")
    if code == -2:
        return Mt5Error("bad_path", "MetaTrader 5 did not accept that terminal path.",
                        "Check the path points to terminal64.exe of an installed terminal.")
    return Mt5Error("init_failed", f"MetaTrader 5 refused the connection (error {code}: {message}).",
                    "Make sure MT5 is open and logged in, and that it is not running as administrator while this app is not.")


# ---------------------------------------------------------------- the real thing
class RealMt5Gateway:
    simulated = False

    def __init__(self) -> None:
        self._mt5: Any = None
        self._connected = False
        self._lock = threading.RLock()  # the MT5 library is not safe to call from several threads at once

    def _load(self) -> Any:
        if sys.platform != "win32":
            raise Mt5Error("unsupported_platform", "The MetaTrader 5 Python package only works on Windows.",
                           "Run the app on your Windows PC. The manual journal keeps working everywhere.")
        if self._mt5 is None:
            try:
                import MetaTrader5 as mt5  # type: ignore[import-not-found]
            except ImportError:
                raise Mt5Error("package_missing", "The MetaTrader5 Python package is not installed.",
                               "In the project folder run: npm run backend:setup  (or: backend\\.venv\\Scripts\\pip install MetaTrader5)")
            self._mt5 = mt5
        return self._mt5

    def _call(self, name: str, *args: Any, **kwargs: Any) -> Any:
        if name not in READ_ONLY_CALLS:
            raise Mt5Error("blocked", f"Blocked: '{name}' is not a read-only MT5 call. This app never places or changes orders.")
        mt5 = self._load()
        with self._lock:
            return getattr(mt5, name)(*args, **kwargs)

    def package_available(self) -> tuple[bool, str]:
        try:
            self._load()
            return True, ""
        except Mt5Error as e:
            return False, e.message

    def detect_terminals(self) -> list[str]:
        return detect_terminals()

    def is_terminal_running(self) -> bool:
        return terminal_process_running()

    def connect(self, path: str | None) -> None:
        self._load()
        if path and not os.path.isfile(path):
            raise Mt5Error("no_terminal", "That terminal file does not exist.", "Pick the terminal64.exe of your MetaTrader 5 install.")
        ok = self._call("initialize", path) if path else self._call("initialize")
        if not ok:
            code, message = self._call("last_error")
            raise explain_initialize_error(int(code), str(message))
        self._connected = True

    def disconnect(self) -> None:
        if self._mt5 is not None and self._connected:
            self._call("shutdown")
        self._connected = False

    def is_connected(self) -> bool:
        if not self._connected:
            return False
        info = self._call("terminal_info")
        return bool(info and info.connected)

    def terminal_info(self) -> dict[str, Any]:
        info = self._call("terminal_info")
        if info is None:
            raise Mt5Error("terminal_not_responding", "No answer from the MetaTrader 5 terminal.", "Make sure MT5 is open, then reconnect.")
        ping = getattr(info, "ping_last", None)  # microseconds; -1 / 0 when unknown
        return {"connected_to_broker": bool(info.connected), "name": info.name, "company": info.company,
                "build": info.build, "path": info.path, "data_path": info.data_path,
                "ping_ms": round(ping / 1000, 1) if ping and ping > 0 else None}

    def account_info(self) -> dict[str, Any] | None:
        a = self._call("account_info")
        if a is None:
            return None
        return {
            "login": int(a.login), "server": a.server, "name": a.name, "company": a.company,
            "currency": a.currency, "leverage": int(a.leverage), "mode": TRADE_MODES.get(int(a.trade_mode), "Unknown"),
            "balance": float(a.balance), "equity": float(a.equity), "margin": float(a.margin),
            "margin_free": float(a.margin_free), "margin_level": float(a.margin_level), "profit": float(a.profit),
        }

    def positions(self) -> list[dict[str, Any]]:
        """Currently open positions (read-only). Times are in broker server time (seconds)."""
        rows = self._call("positions_get")
        if rows is None:
            code, message = self._call("last_error")
            if int(code) == 1:  # "success": some builds return None when there are no positions
                return []
            raise Mt5Error("positions_failed", f"MetaTrader 5 could not return open positions (error {code}: {message}).",
                           "Check that the terminal is connected to the broker.")
        return [
            {"ticket": int(p.ticket), "symbol": p.symbol, "direction": "BUY" if int(p.type) == 0 else "SELL",
             "volume": float(p.volume), "price_open": float(p.price_open), "price_current": float(p.price_current),
             "sl": float(p.sl) or None, "tp": float(p.tp) or None, "profit": float(p.profit), "swap": float(p.swap),
             "time": int(p.time), "comment": p.comment}
            for p in rows
        ]

    def _history(self, fn: str, date_from: datetime, date_to: datetime) -> list[Any]:
        rows = self._call(fn, date_from, date_to)
        if rows is None:
            code, message = self._call("last_error")
            raise Mt5Error("history_failed", f"MetaTrader 5 could not return trade history (error {code}: {message}).",
                           "Make sure the terminal is connected to the broker (bottom-right corner of MT5 shows connection bars).")
        return [SimpleNamespace(**r._asdict()) for r in rows]

    def history_deals(self, date_from: datetime, date_to: datetime) -> list[Any]:
        return self._history("history_deals_get", date_from, date_to)

    def history_orders(self, date_from: datetime, date_to: datetime) -> list[Any]:
        return self._history("history_orders_get", date_from, date_to)

    def symbol_info(self, symbol: str) -> dict[str, Any] | None:
        s = self._call("symbol_info", symbol)
        if s is None:
            return None
        return {"name": s.name, "digits": int(s.digits), "point": s.point, "trade_contract_size": s.trade_contract_size,
                "volume_min": s.volume_min, "volume_max": s.volume_max, "volume_step": s.volume_step,
                "trade_tick_size": s.trade_tick_size, "trade_tick_value": s.trade_tick_value,
                "currency_profit": s.currency_profit, "currency_base": s.currency_base}

    def tick(self, symbol: str) -> dict[str, Any] | None:
        """Latest bid/ask (read-only). None when the symbol is unknown or has no quotes yet."""
        t = self._call("symbol_info_tick", symbol)
        if t is None:
            return None
        return {"bid": float(t.bid), "ask": float(t.ask), "last": float(t.last), "time": int(t.time)}

    def market_history(self, symbol: str, timeframe: str, higher: str, login: int, server: str) -> dict[str, Any] | None:
        """Collect one broker-scoped snapshot, without symbol selection, orders or writes."""
        names={"5":"TIMEFRAME_M5","15":"TIMEFRAME_M15","60":"TIMEFRAME_H1","240":"TIMEFRAME_H4","D":"TIMEFRAME_D1","W":"TIMEFRAME_W1"}
        with self._lock:
            def matches(info):
                return bool(info and info["login"]==login and str(info["server"]).casefold()==server.casefold())
            if not self.is_connected() or not matches(self.account_info()):
                raise Mt5Error("account_mismatch","The selected journal account does not match the currently connected MT5 login/server.")
            mt5=self._load()
            spec=self.symbol_info(symbol)
            tick=self.tick(symbol)
            if not spec or not tick:return None
            def read(frame):
                data=self._call("copy_rates_from_pos",symbol,getattr(mt5,names[frame]),1,160)
                return [] if data is None else [{k:float(row[k]) for k in ("time","open","high","low","close")} for row in data]
            rows,higher_rows=read(timeframe),read(higher)
            if not self.is_connected() or not matches(self.account_info()):
                raise Mt5Error("account_mismatch","MT5 account changed during market analysis. Retry after reconnecting.")
            return {"tick":tick,"spec":spec,"rows":rows,"higher_rows":higher_rows}

    def diagnostics(self) -> dict[str, Any]:
        info: dict[str, Any] = {"platform": sys.platform, "python": sys.version.split()[0]}
        ok, msg = self.package_available()
        info["package_installed"], info["package_message"] = ok, msg
        if ok:
            info["package_version"] = getattr(self._mt5, "__version__", "?")
            try:
                info["mt5_library_version"] = self._call("version")
                info["last_error"] = self._call("last_error")
            except Exception as e:  # diagnostics must never crash
                info["error"] = str(e)
        info["terminals_found"] = self.detect_terminals()
        info["terminal_running"] = self.is_terminal_running()
        return info


# ---------------------------------------------------------------- global access (swappable for tests)
_gateway: Mt5Gateway | None = None


def get_gateway() -> Mt5Gateway:
    global _gateway
    if _gateway is None:
        if os.environ.get("SIVAAHO_MT5_SIMULATOR") == "1":
            from .mt5_simulator import SimulatedMt5Gateway

            _gateway = SimulatedMt5Gateway()
        else:
            _gateway = RealMt5Gateway()
    return _gateway


def set_gateway(gateway: Mt5Gateway | None) -> None:
    global _gateway
    _gateway = gateway
