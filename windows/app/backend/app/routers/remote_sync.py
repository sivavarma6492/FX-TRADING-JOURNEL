"""Secure hand-over of cloud-synced data from a HOSTED server to the desktop app's local SQLite.

Server side  GET /api/sync/export   needs the header  Authorization: Bearer <FXJ_SYNC_TOKEN>  (set on the server only).
Desktop side PUT /api/sync/remote   saves the server address; the token goes to the Windows Credential Manager.
             POST /api/sync/pull    downloads new trades/accounts since the last pull and merges them (idempotent).
Read-only: the server only ever exports; nothing here can place or change a trade at a broker.
"""
import hmac
import json
import logging
import os
from datetime import datetime, timezone
from urllib.parse import urlparse

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db
from ..providers import account_mapper
from ..providers.base import AccountIdentity
from ..providers.credential_manager import K_SYNC, get_secret, remove_secret, save_secret, secret_source
from ..settings_store import get_setting, set_setting

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/sync", tags=["remote-sync"])
K_URL, K_LAST = "remote.url", "remote.last_pull"
PAGE = 2000
TRADE_FIELDS = ["symbol", "direction", "entry_price", "exit_price", "stop_loss", "take_profit", "lot_size", "entry_time", "exit_time", "gross_pl",
                "commission", "swap", "net_pl", "risk_pct", "rr_ratio", "session", "notes"]
DT_FIELDS = {"entry_time", "exit_time"}


def _dt(v: str | None) -> datetime | None:
    return datetime.fromisoformat(v.replace("Z", "+00:00")) if v else None


@router.get("/export")
def export(since: str | None = Query(default=None), authorization: str | None = Header(default=None), db: Session = Depends(get_db)) -> dict:
    expected = os.environ.get("FXJ_SYNC_TOKEN", "").strip()
    if len(expected) < 24:
        raise HTTPException(404, "Export is not enabled on this server.")
    given = (authorization or "").removeprefix("Bearer ").strip()
    if not hmac.compare_digest(given.encode(), expected.encode()):
        raise HTTPException(401, "Invalid sync token.")
    since_dt = _dt(since)
    accounts = db.scalars(select(models.Account).where(models.Account.provider == "cloud", models.Account.identity_key.is_not(None))).all()
    ids = {a.id: a for a in accounts}
    q = select(models.Trade).where(models.Trade.account_id.in_(ids), models.Trade.external_id.is_not(None))
    if since_dt:
        q = q.where(models.Trade.created_at >= since_dt)
    trades = db.scalars(q.order_by(models.Trade.created_at, models.Trade.id).limit(PAGE + 1)).all()
    more = len(trades) > PAGE
    trades = trades[:PAGE]
    cash = db.scalars(select(models.CashEvent).where(models.CashEvent.account_id.in_(ids))).all()
    return {
        "server_time": datetime.now(timezone.utc).isoformat(),
        "has_more": more,
        "next_since": trades[-1].created_at.isoformat() if trades else None,
        "accounts": [{"identity_key": a.identity_key, "platform": a.platform, "server": a.server, "login": a.mt5_login, "broker": a.broker, "name": a.name,
                      "currency": a.currency, "leverage": a.leverage, "starting_balance": a.starting_balance} for a in accounts],
        "trades": [{"identity_key": ids[t.account_id].identity_key, "external_id": t.external_id,
                    **{f: (getattr(t, f).isoformat() if f in DT_FIELDS and getattr(t, f) else getattr(t, f)) for f in TRADE_FIELDS}} for t in trades],
        "cash_events": [{"identity_key": ids[c.account_id].identity_key, "external_id": c.external_id, "time": c.time.isoformat(), "amount": c.amount, "kind": c.kind, "comment": c.comment} for c in cash],
    }


class RemoteIn(BaseModel):
    url: str = Field(max_length=300)
    token: str = Field(min_length=24, max_length=500)


def _check_url(url: str) -> str:
    u = urlparse(url.strip())
    local = u.hostname in ("localhost", "127.0.0.1")
    if u.scheme != "https" and not (u.scheme == "http" and local):
        raise HTTPException(400, {"code": "https_required", "message": "The server address must start with https:// (plain http is only allowed for localhost).", "hint": ""})
    if not u.hostname:
        raise HTTPException(400, {"code": "bad_url", "message": "That is not a valid address.", "hint": ""})
    return f"{u.scheme}://{u.netloc}"


@router.get("/remote")
def remote_status(db: Session = Depends(get_db)) -> dict:
    return {"configured": bool(get_setting(db, K_URL)) and secret_source(K_SYNC) is not None, "url": get_setting(db, K_URL) or None,
            "last_pull": get_setting(db, K_LAST) or None}


@router.put("/remote")
def remote_save(p: RemoteIn, db: Session = Depends(get_db)) -> dict:
    url = _check_url(p.url)
    try:
        save_secret(K_SYNC, p.token.strip())
    except RuntimeError as exc:
        raise HTTPException(409, {"code": "no_secure_store", "message": str(exc), "hint": ""})
    set_setting(db, K_URL, url)
    return remote_status(db)


@router.delete("/remote")
def remote_clear(db: Session = Depends(get_db)) -> dict:
    remove_secret(K_SYNC)
    set_setting(db, K_URL, "")
    set_setting(db, K_LAST, "")
    return remote_status(db)


def merge(db: Session, payload: dict) -> dict:
    """Idempotent merge of an export into the local database."""
    new_trades = dup = new_cash = 0
    by_key: dict[str, models.Account] = {}
    for a in payload.get("accounts", []):
        ident = AccountIdentity(a["platform"], a["server"], int(a["login"]))
        acc, _ = account_mapper.get_or_create(db, ident, broker=a.get("broker") or "", display_name=a.get("name") or "", currency=a.get("currency") or "USD",
                                              leverage=a.get("leverage"), provider="hosted")
        if acc.provider == "hosted" and not acc.balance_calibrated:
            acc.starting_balance = a.get("starting_balance") or 0.0
            acc.balance_calibrated = True
            db.commit()
        by_key[ident.key] = acc
    for t in payload.get("trades", []):
        acc = by_key.get(t["identity_key"])
        if acc is None:
            continue
        if acc.provider not in ("hosted",):  # never write hosted data into a manual/local/cloud account that merely shares an identity
            continue
        fields = {f: t.get(f) for f in TRADE_FIELDS}
        for f in DT_FIELDS:
            fields[f] = _dt(fields[f])
        try:
            db.add(models.Trade(account_id=acc.id, source="mt5", external_id=str(t["external_id"]), **fields))
            db.commit()
            new_trades += 1
        except IntegrityError:
            db.rollback()
            dup += 1
    for c in payload.get("cash_events", []):
        acc = by_key.get(c["identity_key"])
        if acc is None or acc.provider != "hosted":
            continue
        try:
            db.add(models.CashEvent(account_id=acc.id, external_id=str(c["external_id"]), time=_dt(c["time"]), amount=c["amount"], kind=c.get("kind", "balance"), comment=c.get("comment")))
            db.commit()
            new_cash += 1
        except IntegrityError:
            db.rollback()
    return {"new_trades": new_trades, "duplicates_skipped": dup, "new_cash_events": new_cash, "accounts": len(by_key)}


@router.post("/pull")
def pull(db: Session = Depends(get_db)) -> dict:
    url, token = get_setting(db, K_URL), get_secret(K_SYNC)
    if not url or not token:
        raise HTTPException(409, {"code": "not_configured", "message": "No hosted server is set up.", "hint": "Enter the server address and sync token first."})
    since = get_setting(db, K_LAST) or None
    totals = {"new_trades": 0, "duplicates_skipped": 0, "new_cash_events": 0, "accounts": 0}
    started = datetime.now(timezone.utc).isoformat()
    try:
        with httpx.Client(timeout=30.0, trust_env=False, transport=_TRANSPORT) as client:
            for _ in range(50):
                r = client.get(f"{url}/api/sync/export", params={"since": since} if since else None, headers={"Authorization": f"Bearer {token}"})
                if r.status_code == 401:
                    raise HTTPException(401, {"code": "invalid_sync_token", "message": "The hosted server rejected the sync token.", "hint": "Check the token on the server (FXJ_SYNC_TOKEN)."})
                if r.status_code == 404:
                    raise HTTPException(404, {"code": "export_disabled", "message": "The server does not have sync export enabled.", "hint": "Set FXJ_SYNC_TOKEN on the server."})
                r.raise_for_status()
                data = r.json()
                part = merge(db, data)
                for k in totals:
                    totals[k] += part[k] if k != "accounts" else max(totals[k], part[k])
                if not data.get("has_more") or not data.get("next_since"):
                    break
                since = data["next_since"]
    except (httpx.ConnectError, httpx.ConnectTimeout, httpx.ReadTimeout):
        raise HTTPException(503, {"code": "offline", "message": "Cannot reach the hosted server.", "hint": "Check your internet connection and the server address. Your local journal keeps working."})
    except httpx.HTTPStatusError as exc:
        raise HTTPException(502, {"code": "server_error", "message": f"The hosted server answered with an error ({exc.response.status_code}).", "hint": ""})
    set_setting(db, K_LAST, started)  # only after a complete, successful pull
    return {**totals, "pulled_at": started}


_TRANSPORT: httpx.BaseTransport | None = None  # tests inject a transport here
