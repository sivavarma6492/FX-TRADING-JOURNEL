"""Cloud MT5 connection (MetaApi). READ-ONLY: nothing here can place, change or close a trade.

Secrets: the MetaApi token goes to the OS credential store (or an environment variable) and is NEVER returned by any
endpoint. The investor password is sent once to MetaApi and is not stored or logged by this app.
"""
import json
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models, snapshot_service
from ..account_service import serialize
from ..database import get_db
from ..providers import account_mapper, provider_factory
from ..providers.base import AccountIdentity, ProviderError
from ..providers.credential_manager import K_METAAPI, remove_secret, save_secret, secret_source
from ..providers.sync_manager import fail, sync_cloud_account

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api/mt5/cloud", tags=["mt5-cloud"])


class TokenIn(BaseModel):
    token: str = Field(min_length=20, max_length=4000)


class CloudAccountIn(BaseModel):
    display_name: str = Field(default="", max_length=80)
    login: int = Field(gt=0, le=2**53)
    broker: str = Field(default="", max_length=120)
    server: str = Field(min_length=2, max_length=120)
    investor_password: str = Field(min_length=1, max_length=200)
    platform: str = Field(default="mt5", pattern="^(mt4|mt5)$")


def _err(exc: ProviderError | account_mapper.MappingError) -> HTTPException:
    status = getattr(exc, "status", 409)
    return HTTPException(status_code=status, detail={"code": exc.code, "message": exc.message, "hint": getattr(exc, "hint", "")})


def _iso(dt: datetime | None) -> str | None:
    """SQLite gives back naive datetimes that are UTC. Say so explicitly, or browsers read them as local time."""
    if dt is None:
        return None
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).isoformat()


def _row(a: models.Account) -> dict:
    meta = json.loads(a.provider_meta or "{}")
    return {**serialize(a), "provider": a.provider, "connection_status": a.connection_status, "last_sync_at": _iso(a.last_sync_at),
            "sync_checkpoint": _iso(a.sync_checkpoint), "sync_error": a.sync_error, "sync_failures": a.sync_failures,
            "region": meta.get("region"), "cloud_state": meta.get("state")}


@router.get("/status")
def status(db: Session = Depends(get_db)) -> dict:
    accounts = db.scalars(select(models.Account).where(models.Account.provider == "cloud").order_by(models.Account.id)).all()
    return {"provider": "metaapi", "token_configured": secret_source(K_METAAPI) is not None, "token_source": secret_source(K_METAAPI),
            "accounts": [_row(a) for a in accounts],
            "background_note": "Cloud connection means MetaApi reads your account for you. Syncing while your computer is OFF additionally needs the hosted worker (see the README)."}


@router.put("/token")
def set_token(p: TokenIn) -> dict:
    try:
        save_secret(K_METAAPI, p.token.strip())
    except RuntimeError as exc:
        raise HTTPException(409, {"code": "no_secure_store", "message": str(exc), "hint": ""})
    return {"token_configured": True, "token_source": secret_source(K_METAAPI)}


@router.delete("/token")
def clear_token() -> dict:
    remove_secret(K_METAAPI)
    return {"token_configured": secret_source(K_METAAPI) is not None}


@router.post("/accounts", status_code=201)
def add_account(p: CloudAccountIn, db: Session = Depends(get_db)) -> dict:
    ident = AccountIdentity(p.platform, p.server.strip(), p.login)
    existing = account_mapper.find(db, ident)
    if existing is not None and existing.provider == "cloud" and existing.cloud_account_id:
        raise HTTPException(409, {"code": "duplicate_account", "message": f"This account is already connected as “{existing.name}”.", "hint": "Use Reconnect or Sync now on that account."})
    provider = None
    try:
        provider = provider_factory.cloud()
        created = provider.create_account(name=p.display_name or f"{p.broker or p.server} {p.login}", login=p.login, server=ident.server,
                                          investor_password=p.investor_password, platform=p.platform)
        try:
            provider.deploy()
        except ProviderError as exc:
            log.warning("Deploy after create failed (%s)", exc.code)  # the account exists; Reconnect can deploy it again
        account, _ = account_mapper.get_or_create(db, ident, broker=p.broker, display_name=p.display_name, provider="cloud", cloud_account_id=created["id"])
        account.provider_meta = json.dumps({"state": created.get("state"), "region": None})
        account.connection_status = "connecting"
        db.commit()
    except (ProviderError, account_mapper.MappingError) as exc:
        raise _err(exc)
    finally:
        if provider:
            provider.close()
    return _row(account)


def _account(db: Session, account_id: int) -> models.Account:
    a = db.get(models.Account, account_id)
    if a is None or a.provider != "cloud":
        raise HTTPException(404, {"code": "not_cloud", "message": "That account is not a cloud-connected account.", "hint": ""})
    return a


@router.post("/accounts/{account_id}/sync")
def sync_now(account_id: int, db: Session = Depends(get_db)) -> dict:
    a = _account(db, account_id)
    provider = None
    try:
        provider = provider_factory.cloud()
        return sync_cloud_account(db, a, provider)
    except (ProviderError, account_mapper.MappingError) as exc:
        raise _err(exc)
    finally:
        if provider:
            provider.close()


@router.post("/accounts/{account_id}/reconnect")
def reconnect(account_id: int, db: Session = Depends(get_db)) -> dict:
    a = _account(db, account_id)
    provider = None
    try:
        provider = provider_factory.cloud()
        provider.account_id = a.cloud_account_id
        provider.deploy()
        a.connection_status, a.sync_error = "connecting", None
        db.commit()
    except ProviderError as exc:
        fail(db, a, datetime.now(timezone.utc), exc)
        raise _err(exc)
    finally:
        if provider:
            provider.close()
    return _row(a)


@router.get("/accounts/{account_id}/state")
def live_state(account_id: int, db: Session = Depends(get_db)) -> dict:
    """Asks MetaApi right now (read-only): is it deployed/connected, and the live balance and open positions."""
    a = _account(db, account_id)
    provider = None
    try:
        provider = provider_factory.cloud()
        provider.account_id = a.cloud_account_id
        provider.region = json.loads(a.provider_meta or "{}").get("region")
        ready, why = provider.readiness()
        meta = json.loads(a.provider_meta or "{}")
        meta["region"] = provider.region
        a.provider_meta = json.dumps(meta)
        a.connection_status = "connected" if ready else "connecting"
        db.commit()
        out = {"ready": ready, "message": why, "account": _row(a)}
        if ready:
            s = provider.account_state()
            if s.login != a.mt5_login or s.server.strip().casefold() != (a.server or "").strip().casefold():
                raise HTTPException(409,"Cloud account does not match the saved MT5 login and server.")
            if s.currency.casefold() == a.currency.casefold():
                snapshot_service.save_live(db, a.id, s.balance, s.equity, s.equity-s.balance, len(s.positions), "cloud")
            out["live"] = {"balance": s.balance, "equity": s.equity, "currency": s.currency, "open_positions": len(s.positions), "positions": s.positions}
        return out
    except ProviderError as exc:
        raise _err(exc)
    finally:
        if provider:
            provider.close()


@router.delete("/accounts/{account_id}")
def disconnect(account_id: int, remove_cloud: bool = True, db: Session = Depends(get_db)) -> dict:
    """Disconnects: deletes the account at MetaApi (so the broker credentials leave their system) and keeps ALL journal data."""
    a = _account(db, account_id)
    cloud_removed = False
    if remove_cloud:
        provider = None
        try:
            provider = provider_factory.cloud()
            provider.account_id = a.cloud_account_id
            provider.delete_account()
            cloud_removed = True
        except ProviderError as exc:
            raise _err(exc)  # do not pretend the credentials were removed
        finally:
            if provider:
                provider.close()
    a.provider, a.cloud_account_id, a.connection_status, a.sync_error = "manual", None, "disconnected", None
    db.commit()
    return {"disconnected": True, "cloud_account_removed": cloud_removed, "journal_data_kept": True}


@router.get("/accounts/{account_id}/log")
def sync_log(account_id: int, db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(models.SyncLog).where(models.SyncLog.account_id == account_id).order_by(models.SyncLog.id.desc()).limit(30)).all()
    return [{"at": _iso(r.started_at), "ok": bool(r.ok), "imported": r.imported, "duplicates": r.duplicates, "code": r.error_code, "message": r.message} for r in rows]
