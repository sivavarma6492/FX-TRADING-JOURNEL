"""A pretend MT5 terminal for tests and for trying the UI without MetaTrader 5.
Everything it returns is FAKE. The UI shows a bold 'SIMULATED' banner whenever it is active."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace as NS
from typing import Any

from .mt5_client import Mt5Error

BUY, SELL = 0, 1
IN, OUT, INOUT, OUT_BY = 0, 1, 2, 3
BALANCE = 2


def _ts(y, mo, d, h, mi=0) -> int:
    """MT5 style timestamp: seconds since epoch of the BROKER's wall-clock time shown as if it were UTC."""
    return int(datetime(y, mo, d, h, mi, tzinfo=timezone.utc).timestamp())


def deal(ticket, order, pos, t, typ, entry, vol, price, profit=0.0, commission=0.0, swap=0.0, symbol="XAUUSD", comment=""):
    return NS(ticket=ticket, order=order, position_id=pos, time=t, type=typ, entry=entry, volume=vol, price=price,
              profit=profit, commission=commission, swap=swap, fee=0.0, symbol=symbol, comment=comment, magic=0)


def order(ticket, pos, sl=0.0, tp=0.0, symbol="XAUUSD"):
    return NS(ticket=ticket, position_id=pos, sl=sl, tp=tp, symbol=symbol)


def sample_history() -> tuple[list[Any], list[Any]]:
    d = [
        deal(1, 900, 0, _ts(2026, 1, 2, 8), BALANCE, IN, 0, 0, profit=5000.0, symbol=""),  # deposit: must be ignored
        # position 101: simple BUY winner, XAUUSD 0.10 lots 2000 -> 2020
        deal(10, 1001, 101, _ts(2026, 1, 5, 10), BUY, IN, 0.10, 2000.0, commission=-0.35),
        deal(11, 1002, 101, _ts(2026, 1, 5, 15, 30), SELL, OUT, 0.10, 2020.0, profit=200.0, commission=-0.35, swap=-0.10, comment="[tp 2020.00]"),
        # position 102: SELL EURUSD closed in two parts
        deal(20, 1010, 102, _ts(2026, 1, 6, 9), SELL, IN, 0.20, 1.1000, symbol="EURUSD", commission=-0.70),
        deal(21, 1011, 102, _ts(2026, 1, 6, 12), BUY, OUT, 0.10, 1.0950, profit=50.0, symbol="EURUSD", commission=-0.35),
        deal(22, 1012, 102, _ts(2026, 1, 6, 14), BUY, OUT, 0.10, 1.1020, profit=-20.0, symbol="EURUSD", commission=-0.35),
        # position 103: scale-in BUY (two entries) closed once
        deal(30, 1020, 103, _ts(2026, 1, 7, 8), BUY, IN, 0.10, 2000.0, symbol="XAUUSD", commission=-0.35),
        deal(31, 1021, 103, _ts(2026, 1, 7, 9), BUY, IN, 0.30, 2010.0, symbol="XAUUSD", commission=-1.05),
        deal(32, 1022, 103, _ts(2026, 1, 7, 18), SELL, OUT, 0.40, 2005.0, profit=-100.0, symbol="XAUUSD", commission=-1.40, swap=-0.5),
        # position 104: still open (entry only)
        deal(40, 1030, 104, _ts(2026, 1, 8, 10), BUY, IN, 0.10, 2050.0, symbol="US30", commission=-0.35),
        # position 105: SL was moved above entry later (invalid for a BUY): imports without SL
        deal(50, 1040, 105, _ts(2026, 1, 9, 10), BUY, IN, 0.10, 2000.0, commission=-0.35),
        deal(51, 1041, 105, _ts(2026, 1, 9, 11), SELL, OUT, 0.10, 2010.0, profit=100.0, commission=-0.35),
        # position 106: reversal in one deal (IN/OUT): not supported, must be reported
        deal(60, 1050, 106, _ts(2026, 1, 10, 10), BUY, IN, 0.10, 2000.0, commission=-0.35),
        deal(61, 1051, 106, _ts(2026, 1, 10, 12), SELL, INOUT, 0.20, 2005.0, profit=50.0, commission=-0.70),
    ]
    o = [order(1001, 101, sl=1990.0, tp=2020.0), order(1010, 102, sl=1.1050, tp=1.0900, symbol="EURUSD"),
         order(1040, 105, sl=2020.0, tp=2030.0)]
    return d, o


class SimulatedMt5Gateway:
    simulated = True

    def __init__(self, login: int = 12345678, history: tuple[list[Any], list[Any]] | None = None) -> None:
        self.login = login
        self._deals, self._orders = history if history is not None else sample_history()
        self._connected = False
        self.fail_with: Mt5Error | None = None  # tests can set this to simulate problems
        self.package_ok = True
        self.logged_in = True
        self.calls: list[str] = []
        self.terminal_running = True  # tests flip this to pretend the user closed MT5
        self.ping_ms: float | None = 42.0
        self.balance = 5000.0
        self.unknown_symbols: set[str] = set()
        self.ticks: dict[str, dict] = {}
        self.specs: dict[str, dict] = {}  # per-symbol overrides, so tests can use different contract sizes
        self.floating = 12.5  # floating profit of the open positions
        self.open_positions: list[dict[str, Any]] = [
            {"ticket": 104, "symbol": "US30", "direction": "BUY", "volume": 0.10, "price_open": 2050.0,
             "price_current": 2050.5, "sl": 2040.0, "tp": 2070.0, "profit": 12.5, "swap": 0.0,
             "time": _ts(2026, 1, 8, 10), "comment": ""},
        ]

    def package_available(self):
        return (True, "") if self.package_ok else (False, "The MetaTrader5 Python package is not installed.")

    def detect_terminals(self):
        return ["C:\\Program Files\\Simulated MetaTrader 5\\terminal64.exe"]

    def is_terminal_running(self):
        return self.terminal_running

    def connect(self, path):
        self.calls.append("connect")
        if self.fail_with:
            raise self.fail_with
        if not self.package_ok:
            raise Mt5Error("package_missing", "The MetaTrader5 Python package is not installed.", "Run npm run backend:setup")
        if not self.terminal_running:
            raise Mt5Error("terminal_not_responding", "The MetaTrader 5 terminal is not running or is not responding.",
                           "Open MetaTrader 5, wait until it finishes loading, then connect again.")
        self._connected = True

    def disconnect(self):
        self._connected = False

    def is_connected(self):
        return self._connected and self.terminal_running

    def positions(self):
        return [dict(p) for p in self.open_positions]

    def terminal_info(self):
        return {"connected_to_broker": True, "name": "MetaTrader 5 (simulated)", "company": "Simulated Broker Ltd",
                "build": 9999, "path": "C:\\Simulated", "data_path": "C:\\Simulated\\data", "ping_ms": self.ping_ms}

    def account_info(self):
        if not self.logged_in:
            return None
        return {"login": self.login, "server": "Simulated-Demo", "name": "Demo Trader", "company": "Simulated Broker Ltd",
                "currency": "USD", "leverage": 100, "mode": "Demo", "balance": self.balance,
                "equity": round(self.balance + self.floating, 2), "margin": 120.0,
                "margin_free": round(self.balance + self.floating - 120.0, 2), "margin_level": 4177.1, "profit": self.floating}

    def history_deals(self, date_from, date_to):
        self.calls.append("history_deals")
        if self.fail_with:
            raise self.fail_with
        return [d for d in self._deals if date_from <= datetime.fromtimestamp(d.time, tz=timezone.utc).replace(tzinfo=None) <= date_to]

    def history_orders(self, date_from, date_to):
        return list(self._orders)

    def symbol_info(self, symbol):
        if symbol in self.unknown_symbols:
            return None
        if symbol in self.specs:
            return {"name": symbol, **self.specs[symbol]}
        return {"name": symbol, "digits": 2, "point": 0.01, "trade_contract_size": 100.0, "volume_min": 0.01,
                "volume_max": 100.0, "volume_step": 0.01, "trade_tick_size": 0.01, "trade_tick_value": 1.0,
                "currency_profit": "USD", "currency_base": "XAU"}

    def tick(self, symbol):
        if symbol in self.unknown_symbols:
            return None
        return dict(self.ticks.get(symbol, {"bid": 2050.0, "ask": 2050.5, "last": 0.0, "time": _ts(2026, 1, 12, 10)}))

    def diagnostics(self):
        return {"simulated": True, "platform": "simulator"}


__all__ = ["SimulatedMt5Gateway", "sample_history", "timedelta"]
