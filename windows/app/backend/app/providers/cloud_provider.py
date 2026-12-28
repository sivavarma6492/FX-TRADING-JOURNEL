"""MetaApi cloud provider (READ-ONLY). Talks to MetaApi's documented REST API over HTTPS with the user's OWN token.

Endpoints used (from MetaApi's official documentation):
  provisioning  POST   /users/current/accounts                       create account (investor password supported)
                GET    /users/current/accounts/{id}                  state, connectionStatus, region
                POST   /users/current/accounts/{id}/deploy
                DELETE /users/current/accounts/{id}
  client        GET    /users/current/accounts/{id}/account-information
                GET    /users/current/accounts/{id}/positions
                GET    /users/current/accounts/{id}/history-deals/time/{start}/{end}?offset=&limit=
Auth header: `auth-token`. Rate limits answer HTTP 429 ("TooManyRequests").
We use REST directly (not the async SDK) to keep the desktop build small and Python 3.13 compatible.
Nothing here can trade: no order endpoint is ever called.
"""
from __future__ import annotations

import logging
import time
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace
from typing import Any, Callable

import httpx

from .base import AccountState, HistoryBatch, ProviderError

log = logging.getLogger(__name__)

import os

# Defaults are MetaApi's documented hosts. They can be overridden (for a MetaApi regional/dedicated domain, or for local testing against a fake server).
PROVISIONING_URL = os.environ.get("METAAPI_PROVISIONING_URL", "https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai").rstrip("/")
CLIENT_URL_TEMPLATE = os.environ.get("METAAPI_CLIENT_URL", "https://mt-client-api-v1.{region}.agiliumtrade.ai")  # {region} comes from the account itself
DEFAULT_REGION = "new-york"
PAGE = 1000

DEAL_TYPES = {"DEAL_TYPE_BUY": 0, "DEAL_TYPE_SELL": 1}
ENTRY_TYPES = {"DEAL_ENTRY_IN": 0, "DEAL_ENTRY_OUT": 1, "DEAL_ENTRY_INOUT": 2, "DEAL_ENTRY_OUT_BY": 3}
BALANCE_TYPES = {"DEAL_TYPE_BALANCE", "DEAL_TYPE_CREDIT", "DEAL_TYPE_CHARGE", "DEAL_TYPE_CORRECTION", "DEAL_TYPE_BONUS"}


def _iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def _parse_time(text: str) -> float:
    return datetime.fromisoformat(text.replace("Z", "+00:00")).timestamp()


def _body_text(resp: httpx.Response) -> str:
    try:
        data = resp.json()
        return f"{data.get('error', '')} {data.get('message', '')} {data.get('details', '')}"
    except Exception:
        return resp.text[:300]


def translate_http_error(resp: httpx.Response) -> ProviderError:
    """Turns a MetaApi HTTP error into something a trader can act on. Never includes the token."""
    text, code = _body_text(resp), resp.status_code
    low = text.lower()
    if code == 401:
        return ProviderError("invalid_token", "MetaApi rejected your API token.", "Open Settings → Cloud connection and enter a valid MetaApi token (from app.metaapi.cloud/token).", status=401)
    if code == 403:
        return ProviderError("forbidden_or_subscription", "MetaApi refused the request. Your subscription may have expired or the token lacks permission.",
                             "Check your MetaApi plan and the token's permissions in your MetaApi dashboard.", status=403)
    if code == 404:
        return ProviderError("not_found", "MetaApi does not know this account (it may have been deleted or is not deployed yet).", "Press Reconnect, or add the account again.", status=404)
    if code == 429:
        return ProviderError("rate_limited", "MetaApi is rate-limiting requests. The app will retry automatically.", "Wait a minute; if it keeps happening, use a longer sync interval.", retryable=True, status=429)
    if code == 400:
        if "e_auth" in low or "authentic" in low or "invalid account" in low or "password" in low:
            return ProviderError("invalid_credentials", "The broker rejected this login or investor password.", "Check the MT5 login and the INVESTOR (read-only) password. The master password is not needed.", status=400)
        if "e_server_timezone" in low or "unsupported" in low:
            return ProviderError("unsupported_broker", "MetaApi could not detect the settings of this broker server (it may be unsupported).", "Ask MetaApi support whether this broker is supported.", status=400)
        if "e_srv_not_found" in low or "server not found" in low or "server file" in low:
            return ProviderError("server_not_found", "MetaApi could not find this broker server.", "Copy the server name exactly as shown in MT5 (File → Login to Trade Account), for example “BrokerName-Live”.", status=400)
        return ProviderError("validation_failed", f"MetaApi rejected the account details: {text.strip()[:200] or 'validation failed'}", "Check login, server and password.", status=400)
    if code >= 500:
        return ProviderError("provider_outage", "MetaApi is temporarily unavailable.", "Try again in a few minutes. Your local journal keeps working.", retryable=True, status=503)
    return ProviderError("provider_error", f"MetaApi returned an unexpected error ({code}).", "", status=502)


def with_retries(call: Callable[[], Any], *, attempts: int = 4, base_delay: float = 1.0, sleep: Callable[[float], None] = time.sleep) -> Any:
    """Exponential backoff (1s, 2s, 4s...) for rate limits and outages. Other errors are raised immediately."""
    last: ProviderError | None = None
    for i in range(attempts):
        try:
            return call()
        except ProviderError as exc:
            if not exc.retryable:
                raise
            last = exc
            if i < attempts - 1:
                sleep(base_delay * (2 ** i))
    assert last is not None
    raise last


class MetaApiProvider:
    """One instance = one MetaApi token (and optionally one cloud account)."""

    name = "cloud"

    def __init__(self, token: str, account_id: str | None = None, region: str | None = None,
                 transport: httpx.BaseTransport | None = None, sleep: Callable[[float], None] = time.sleep):
        if not token:
            raise ProviderError("no_token", "No MetaApi token is set.", "Open Settings → Cloud connection and enter your MetaApi token.", status=409)
        self._token, self.account_id, self.region = token, account_id, region
        self._sleep = sleep
        self._http = httpx.Client(timeout=30.0, transport=transport, trust_env=False, headers={"auth-token": token, "Accept": "application/json"})

    def close(self) -> None:
        self._http.close()

    # ---- low level -----------------------------------------------------------------------------------------------------
    def _request(self, method: str, url: str, **kw: Any) -> httpx.Response:
        def go() -> httpx.Response:
            try:
                resp = self._http.request(method, url, **kw)
            except (httpx.ConnectError, httpx.ConnectTimeout, httpx.NetworkError):
                raise ProviderError("offline", "Cannot reach MetaApi. Check your internet connection.", "The journal keeps working; cloud sync resumes when you are online.", retryable=True, status=503)
            except httpx.TimeoutException:
                raise ProviderError("timeout", "MetaApi did not answer in time.", "Try again shortly.", retryable=True, status=504)
            if resp.status_code >= 400:
                raise translate_http_error(resp)
            return resp
        return with_retries(go, sleep=self._sleep)

    def _client_url(self) -> str:
        return CLIENT_URL_TEMPLATE.format(region=self.region or DEFAULT_REGION)

    # ---- provisioning --------------------------------------------------------------------------------------------------
    def create_account(self, *, name: str, login: int, server: str, investor_password: str, platform: str = "mt5") -> dict:
        """Creates the cloud account. The password is sent to MetaApi once, over HTTPS, and is not stored by this app."""
        body = {"name": name[:64], "login": str(int(login)), "password": investor_password, "server": server, "platform": platform.lower(),
                "magic": 0, "type": "cloud-g2", "reliability": "high", "manualTrades": False}
        txn = uuid.uuid4().hex  # 32 random characters; reused when MetaApi answers 202 (still processing)
        for _ in range(12):
            resp = self._request("POST", f"{PROVISIONING_URL}/users/current/accounts", json=body, headers={"transaction-id": txn})
            if resp.status_code == 202:
                self._sleep(min(float(resp.headers.get("Retry-After", "5")), 30))
                continue
            data = resp.json()
            self.account_id = data["id"]
            return {"id": data["id"], "state": data.get("state", "")}
        raise ProviderError("timeout", "MetaApi is still setting up the account. Try Reconnect in a minute.", retryable=True, status=504)

    def get_account(self) -> dict:
        self._need_account()
        data = self._request("GET", f"{PROVISIONING_URL}/users/current/accounts/{self.account_id}").json()
        self.region = data.get("region") or self.region
        return {"state": data.get("state", ""), "connection_status": data.get("connectionStatus", ""), "region": data.get("region"),
                "login": data.get("login"), "server": data.get("server")}

    def deploy(self) -> None:
        self._need_account()
        self._request("POST", f"{PROVISIONING_URL}/users/current/accounts/{self.account_id}/deploy")

    def delete_account(self) -> None:
        self._need_account()
        try:
            self._request("DELETE", f"{PROVISIONING_URL}/users/current/accounts/{self.account_id}")
        except ProviderError as exc:
            if exc.code != "not_found":  # already gone is fine
                raise

    def _need_account(self) -> None:
        if not self.account_id:
            raise ProviderError("no_cloud_account", "This journal account is not linked to a cloud account.", "Add the account in Cloud connection first.", status=409)

    # ---- read-only data ------------------------------------------------------------------------------------------------
    def readiness(self) -> tuple[bool, str]:
        """(ready to read data?, plain-words status). Uses provisioning state, not a guess."""
        info = self.get_account()
        state, conn = info["state"], info["connection_status"]
        if state != "DEPLOYED":
            return False, f"Cloud account is {state.lower() or 'not deployed'}."
        if conn != "CONNECTED":
            return False, "Cloud account is deployed but not yet connected to your broker."
        return True, "connected"

    def account_state(self) -> AccountState:
        self._need_account()
        base = f"{self._client_url()}/users/current/accounts/{self.account_id}"
        info = self._request("GET", f"{base}/account-information").json()
        if info.get("investorMode") is not True or not info.get("login") or not info.get("server"):
            raise ProviderError("unverified", "Cannot verify investor access, login and server.", "Use an MT5 G2 account with the investor password.",status=409)
        positions = self._request("GET", f"{base}/positions").json()
        return AccountState(
            balance=float(info["balance"]), equity=float(info["equity"]), currency=info.get("currency") or "USD",
            leverage=info.get("leverage"), broker=info.get("broker", ""), server=info.get("server", ""),
            login=int(info["login"]) if info.get("login") is not None else None, name=info.get("name", ""),
            positions=[{"id": str(p.get("id")), "symbol": p.get("symbol"), "type": p.get("type"), "volume": p.get("volume"),
                        "open_price": p.get("openPrice"), "stop_loss": p.get("stopLoss"), "profit": p.get("profit"),
                        "swap": p.get("swap"), "time": p.get("time")} for p in positions],
        )

    def history(self, since: datetime, until: datetime) -> HistoryBatch:
        """Closed deals between since and until (UTC). MetaApi times are real UTC, so no broker-offset guessing is needed."""
        self._need_account()
        url = f"{self._client_url()}/users/current/accounts/{self.account_id}/history-deals/time/{_iso(since)}/{_iso(until)}"
        raw: list[dict] = []
        offset = 0
        while True:
            page = self._request("GET", url, params={"offset": offset, "limit": PAGE}).json()
            raw.extend(page)
            if len(page) < PAGE:
                break
            offset += PAGE
        return deals_to_batch(raw)


def deals_to_batch(raw: list[dict]) -> HistoryBatch:
    """Converts MetaApi deals to the same shape our MT5 importer uses (so partial closes, hedging etc. behave identically)."""
    deals, cash = [], []
    for d in raw:
        dtype = d.get("type", "")
        if dtype in BALANCE_TYPES:
            cash.append({"external_id": str(d["id"]), "time": datetime.fromtimestamp(_parse_time(d["time"]), tz=timezone.utc),
                         "amount": float(d.get("profit", 0.0)), "kind": dtype.replace("DEAL_TYPE_", "").lower(), "comment": (d.get("comment") or "")[:200] or None})
            continue
        if dtype not in DEAL_TYPES or not d.get("positionId"):
            continue
        deals.append(SimpleNamespace(
            ticket=int(d["id"]), order=int(d.get("orderId") or 0), position_id=int(d["positionId"]), type=DEAL_TYPES[dtype],
            entry=ENTRY_TYPES.get(d.get("entryType", ""), 0), symbol=d.get("symbol", ""), volume=float(d.get("volume", 0.0)),
            price=float(d.get("price", 0.0)), profit=float(d.get("profit", 0.0)), commission=float(d.get("commission", 0.0)),
            swap=float(d.get("swap", 0.0)), fee=0.0, comment=d.get("comment") or "", time=int(_parse_time(d["time"])),
        ))
    # MetaApi deals carry no stop loss / take profit; trades imported from the cloud leave SL/TP blank (edit them in the journal).
    return HistoryBatch(deals=deals, orders=[], cash_events=cash)
