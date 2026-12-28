"""Common interface for every MT5 data provider, so more cloud providers can be added later.

READ-ONLY by design: there is no method here that can place, modify or close a trade.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Protocol


class ProviderError(Exception):
    """A problem with a provider, written so a trader can act on it."""

    def __init__(self, code: str, message: str, hint: str = "", retryable: bool = False, status: int = 502):
        super().__init__(message)
        self.code, self.message, self.hint, self.retryable, self.status = code, message, hint, retryable, status

    def detail(self) -> dict:
        return {"code": self.code, "message": self.message, "hint": self.hint}


@dataclass(frozen=True)
class AccountIdentity:
    """Who an account really is: platform + broker server + login. Names are never used to identify accounts."""
    platform: str
    server: str
    login: int

    @property
    def key(self) -> str:
        return f"{self.platform.strip().lower()}|{self.server.strip().lower()}|{int(self.login)}"


@dataclass
class AccountState:
    balance: float
    equity: float
    currency: str = "USD"
    leverage: int | None = None
    broker: str = ""
    server: str = ""
    login: int | None = None
    name: str = ""
    positions: list[dict[str, Any]] = field(default_factory=list)


@dataclass
class HistoryBatch:
    """Closed-trade history in the shape the importer understands (see mt5_import.build_candidates)."""
    deals: list[Any]
    orders: list[Any]
    cash_events: list[dict[str, Any]] = field(default_factory=list)


class Mt5Provider(Protocol):
    name: str  # "local" | "cloud"

    def account_state(self) -> AccountState: ...
    def history(self, since: datetime, until: datetime) -> HistoryBatch: ...
