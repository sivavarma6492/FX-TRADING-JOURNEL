"""Local MT5 provider: the free option. Reads the MetaTrader 5 terminal running on THIS computer (read-only)."""
from __future__ import annotations

from datetime import datetime, timedelta

from ..mt5_client import Mt5Error, Mt5Gateway, get_gateway
from ..mt5_import import ENTRY_IN  # noqa: F401  (documented shape shared with the cloud provider)
from .base import AccountIdentity, AccountState, HistoryBatch, ProviderError


class LocalProvider:
    name = "local"

    def __init__(self, gateway: Mt5Gateway | None = None):
        self.gw = gateway or get_gateway()

    def account_state(self) -> AccountState:
        try:
            if not self.gw.is_connected():
                raise ProviderError("terminal_closed", "The MetaTrader 5 terminal is not connected.", "Open MT5, log in, then press Connect.", status=409)
            info = self.gw.account_info()
            if info is None:
                raise ProviderError("not_logged_in", "MT5 is open but not logged in to an account.", "Log in inside the terminal.", status=409)
            return AccountState(balance=info["balance"], equity=info["equity"], currency=info.get("currency") or "USD", leverage=info.get("leverage"),
                                broker=info.get("company", ""), server=info.get("server", ""), login=int(info["login"]), name=info.get("name", ""),
                                positions=self.gw.positions())
        except Mt5Error as exc:
            raise ProviderError(exc.code, exc.message, exc.hint, status=503)

    def identity(self) -> AccountIdentity | None:
        s = self.account_state()
        return AccountIdentity("MT5", s.server, s.login) if s.login is not None and s.server else None

    def history(self, since: datetime, until: datetime) -> HistoryBatch:
        try:
            return HistoryBatch(self.gw.history_deals(since - timedelta(days=2), until), self.gw.history_orders(since - timedelta(days=2), until))
        except Mt5Error as exc:
            raise ProviderError(exc.code, exc.message, exc.hint, status=503)
