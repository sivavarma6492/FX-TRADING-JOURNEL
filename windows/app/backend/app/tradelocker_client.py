"""Read-only TradeLocker client.

SAFETY BY CONSTRUCTION: every request goes through `_call`, which only allows
  * POST /auth/jwt/token and /auth/jwt/refresh (sign-in only), and
  * a short list of GET paths (accounts, positions, order history, account state, instruments, config).
Anything else (placing, changing or closing orders) raises before a request is made. The app never trades.

Endpoints and field names follow TradeLocker's official public API / Python client (tradelocker-python).
Passwords are used only to sign in; this module never stores them.
"""
import re
import time
from typing import Any, Callable

import httpx

BASES = {"live": "https://live.tradelocker.com/backend-api", "demo": "https://demo.tradelocker.com/backend-api"}

_POST_ALLOWED = {"/auth/jwt/token", "/auth/jwt/refresh"}
_GET_ALLOWED = [
    re.compile(r"^/auth/jwt/all-accounts$"),
    re.compile(r"^/trade/config$"),
    re.compile(r"^/trade/accounts$"),
    re.compile(r"^/trade/accounts/\d+/(positions|ordersHistory|state|instruments)$"),
]

Transport = Callable[[str, str, dict, dict | None, Any], tuple[int, Any]]


class TradeLockerError(Exception):
    """A problem in plain English, safe to show to the user. kind: auth | network | rate | server | data | blocked."""

    def __init__(self, message: str, kind: str = "server", status: int | None = None):
        super().__init__(message)
        self.message, self.kind, self.status = message, kind, status


def _httpx_transport(method: str, url: str, headers: dict, params: dict | None, body: Any) -> tuple[int, Any]:
    try:
        r = httpx.request(method, url, headers=headers, params=params, json=body, timeout=20.0)
    except httpx.HTTPError as exc:
        raise TradeLockerError(f"Cannot reach TradeLocker ({url.split('/backend-api')[0]}). Check your internet connection. ({type(exc).__name__})", "network")
    try:
        data = r.json()
    except ValueError:
        data = r.text
    return r.status_code, data


def rows_to_dicts(rows: list, columns: list[str]) -> list[dict]:
    """TradeLocker sends rows as arrays; /trade/config says which column each position holds."""
    out = []
    for r in rows or []:
        out.append(r if isinstance(r, dict) else dict(zip(columns, r)))
    return out


class TradeLockerClient:
    def __init__(self, environment: str = "live", base_url: str | None = None, transport: Transport | None = None):
        if base_url:
            if not base_url.startswith("https://"):
                raise TradeLockerError("The custom TradeLocker address must start with https://", "blocked")
            self.base = base_url.rstrip("/")
            if not self.base.endswith("/backend-api"):
                self.base += "/backend-api"
        else:
            if environment not in BASES:
                raise TradeLockerError("Environment must be live or demo.", "blocked")
            self.base = BASES[environment]
        self._transport = transport or _httpx_transport
        self.access = ""
        self.refresh_token = ""
        self.acc_num: int | None = None
        self.account_id: int | None = None
        self._config: dict | None = None

    # ------------------------------------------------------------ plumbing
    def _call(self, method: str, path: str, params: dict | None = None, body: Any = None, auth: bool = True, retry: bool = True) -> Any:
        if method == "POST":
            if path not in _POST_ALLOWED:
                raise TradeLockerError(f"Blocked: this app never sends POST {path}. It cannot place or change orders.", "blocked")
        elif method == "GET":
            if not any(p.match(path) for p in _GET_ALLOWED):
                raise TradeLockerError(f"Blocked: GET {path} is not on the read-only list.", "blocked")
        else:
            raise TradeLockerError(f"Blocked: {method} requests are never sent.", "blocked")

        headers = {"Content-Type": "application/json"}
        if auth:
            if not self.access:
                raise TradeLockerError("Not signed in to TradeLocker.", "auth")
            headers["Authorization"] = f"Bearer {self.access}"
            if path.startswith("/trade/") and self.acc_num is not None:
                headers["accNum"] = str(self.acc_num)
        status, data = self._transport(method, self.base + path, headers, params, body)
        if status == 401 and auth and retry and self.refresh_token:
            self.refresh()
            return self._call(method, path, params, body, auth, retry=False)
        if status in (401, 403):
            if path in _POST_ALLOWED:
                raise TradeLockerError("TradeLocker rejected the email, password or server name. Type all three exactly as on the TradeLocker login page.", "auth", status)
            raise TradeLockerError("TradeLocker session expired or was refused. Connect again.", "auth", status)
        if status == 429:
            raise TradeLockerError("TradeLocker is limiting requests. Wait a minute, then try again.", "rate", status)
        if status >= 500:
            raise TradeLockerError(f"TradeLocker had a server problem (HTTP {status}). Try again shortly.", "server", status)
        if status >= 400:
            detail = data.get("message") if isinstance(data, dict) else None
            raise TradeLockerError(f"TradeLocker refused the request (HTTP {status}){': ' + str(detail) if detail else ''}.", "server", status)
        return data

    # ------------------------------------------------------------ sign in
    def login(self, email: str, password: str, server: str) -> None:
        d = self._call("POST", "/auth/jwt/token", body={"email": email, "password": password, "server": server}, auth=False)
        if not isinstance(d, dict) or not d.get("accessToken"):
            raise TradeLockerError("TradeLocker answered but did not return a session. Check the server name.", "auth")
        self.access, self.refresh_token = d["accessToken"], d.get("refreshToken", "")

    def refresh(self) -> None:
        if not self.refresh_token:
            raise TradeLockerError("TradeLocker session expired. Connect again.", "auth")
        try:
            d = self._call("POST", "/auth/jwt/refresh", body={"refreshToken": self.refresh_token}, auth=False)
        except TradeLockerError:
            self.access = self.refresh_token = ""
            raise TradeLockerError("TradeLocker session expired. Connect again.", "auth")
        self.access, self.refresh_token = d["accessToken"], d.get("refreshToken", self.refresh_token)

    def sign_out(self) -> None:
        self.access = self.refresh_token = ""

    @property
    def signed_in(self) -> bool:
        return bool(self.access)

    # ------------------------------------------------------------ read-only data
    def accounts(self) -> list[dict]:
        d = self._call("GET", "/auth/jwt/all-accounts")
        return list((d or {}).get("accounts") or [])

    def select(self, account_id: int, acc_num: int) -> None:
        self.account_id, self.acc_num = int(account_id), int(acc_num)

    def config(self) -> dict:
        if self._config is None:
            self._config = (self._call("GET", "/trade/config") or {}).get("d") or {}
        return self._config

    def _columns(self, key: str) -> list[str]:
        return [c["id"] for c in (self.config().get(key) or {}).get("columns", [])]

    def _need_account(self) -> int:
        if self.account_id is None:
            raise TradeLockerError("Choose a TradeLocker account first.", "data")
        return self.account_id

    def state(self) -> dict:
        aid = self._need_account()
        d = (self._call("GET", f"/trade/accounts/{aid}/state") or {}).get("d") or {}
        vals = d.get("accountDetailsData") or []
        return dict(zip(self._columns("accountDetailsConfig"), vals)) if isinstance(vals, list) else dict(vals)

    def positions(self) -> list[dict]:
        aid = self._need_account()
        d = (self._call("GET", f"/trade/accounts/{aid}/positions") or {}).get("d") or {}
        return rows_to_dicts(d.get("positions"), self._columns("positionsConfig"))

    def orders_history(self, start_ms: int, end_ms: int) -> list[dict]:
        aid = self._need_account()
        d = (self._call("GET", f"/trade/accounts/{aid}/ordersHistory", params={"from": str(start_ms), "to": str(end_ms)}) or {}).get("d") or {}
        return rows_to_dicts(d.get("ordersHistory"), self._columns("ordersHistoryConfig"))

    def instruments(self) -> dict[int, str]:
        aid = self._need_account()
        d = (self._call("GET", f"/trade/accounts/{aid}/instruments") or {}).get("d") or {}
        return {int(i["tradableInstrumentId"]): str(i.get("name") or i.get("localizedName") or i["tradableInstrumentId"]) for i in d.get("instruments") or []}

    def history_row_limit(self) -> int | None:
        for l in self.config().get("limits") or []:
            lt = str(l.get("limitType", "")).lower() if isinstance(l, dict) else ""
            if "order" in lt and "history" in lt:
                try:
                    return int(l["limit"])
                except (KeyError, ValueError, TypeError):
                    return None
        return None
