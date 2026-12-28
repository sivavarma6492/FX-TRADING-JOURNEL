"""Incremental, idempotent cloud synchronisation with checkpoints, failure tracking and recovery.

How it stays correct:
  * A trade is identified by (journal account, MT5 position id). Importing it twice is impossible (database constraint).
  * Each account has a checkpoint = the end time of the last SUCCESSFUL sync. It only moves forward on success, so after
    downtime or an error the next run automatically re-reads everything since the old checkpoint (missed trades recovered).
  * Each run re-reads a safety overlap and any still-open position's opening time, so long-held positions import correctly.
  * Rate limits and outages are retried with exponential backoff inside the provider; other failures are recorded and shown.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import models, snapshot_service
from ..mt5_import import import_deals
from ..mt5_sync import _calibrate_starting_balance
from .account_mapper import MappingError, assert_trade_belongs
from .base import AccountIdentity, ProviderError
from .cloud_provider import MetaApiProvider

log = logging.getLogger(__name__)
FIRST_SYNC_DAYS = 365
OVERLAP_DAYS = 3


def _utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _log(db: Session, account: models.Account, started: datetime, ok: bool, imported: int = 0, dup: int = 0, code: str | None = None, msg: str | None = None) -> None:
    db.add(models.SyncLog(account_id=account.id, provider="cloud", started_at=started, ok=1 if ok else 0, imported=imported, duplicates=dup, error_code=code, message=(msg or "")[:300] or None))
    # keep the log small: newest 200 rows per account
    old = db.scalars(select(models.SyncLog.id).where(models.SyncLog.account_id == account.id).order_by(models.SyncLog.id.desc()).offset(200)).all()
    if old:
        db.query(models.SyncLog).filter(models.SyncLog.id.in_(old)).delete(synchronize_session=False)
    db.commit()


def _store_cash(db: Session, account: models.Account, events: list[dict]) -> int:
    known = set(db.scalars(select(models.CashEvent.external_id).where(models.CashEvent.account_id == account.id)).all())
    added = 0
    for e in events:
        if e["external_id"] in known:
            continue
        db.add(models.CashEvent(account_id=account.id, **e))
        try:
            db.commit()
            known.add(e["external_id"])
            added += 1
        except IntegrityError:
            db.rollback()
    return added


def fail(db: Session, account: models.Account, started: datetime, exc: ProviderError | MappingError) -> None:
    account.sync_failures = (account.sync_failures or 0) + 1
    account.sync_error = f"{exc.message} {getattr(exc, 'hint', '')}".strip()[:500]
    account.connection_status = "sync_error"
    db.commit()
    _log(db, account, started, False, code=exc.code, msg=exc.message)


def sync_cloud_account(db: Session, account: models.Account, provider: MetaApiProvider, now: datetime | None = None) -> dict:
    started = now or datetime.now(timezone.utc)
    if account.provider != "cloud" or not account.cloud_account_id:
        raise ProviderError("not_cloud", f"“{account.name}” is not a cloud-connected account.", "Add it in Cloud connection first.", status=409)
    provider.account_id = account.cloud_account_id
    meta = json.loads(account.provider_meta or "{}")
    provider.region = meta.get("region")
    try:
        ready, why = provider.readiness()
        meta["region"] = provider.region
        account.provider_meta = json.dumps(meta)
        if not ready:
            account.connection_status = "connecting"
            db.commit()
            _log(db, account, started, False, code="not_ready", msg=why)
            return {"ok": False, "status": "connecting", "message": why, "imported": 0, "duplicates_skipped": 0}

        state = provider.account_state()
        observed_at = datetime.now(timezone.utc)
        if state.login is None or not state.server:
            raise ProviderError("unverified", "Broker login and server could not be verified.", status=409)
        assert_trade_belongs(db, account, AccountIdentity(account.platform or "MT5", state.server, state.login))
        if state.currency.casefold() != account.currency.casefold():
            if account.balance_calibrated or db.scalar(select(models.Trade.id).where(models.Trade.account_id == account.id).limit(1)):
                raise ProviderError("currency_mismatch", "Broker currency differs from the existing journal account.", status=409)
            account.currency = state.currency

        checkpoint = _utc(account.sync_checkpoint) if account.sync_checkpoint else started - timedelta(days=FIRST_SYNC_DAYS)
        since = checkpoint - timedelta(days=OVERLAP_DAYS)
        for p in state.positions:  # a position still open may have been opened long ago: read from its opening time
            t = p.get("time")
            if t:
                try:
                    since = min(since, datetime.fromisoformat(str(t).replace("Z", "+00:00")) - timedelta(days=1))
                except ValueError:
                    pass
        batch = provider.history(since, started + timedelta(minutes=5))
        result = import_deals(db, account, batch.deals, batch.orders, since, 0.0, source="mt5")
        cash = _store_cash(db, account, batch.cash_events)
        _calibrate_starting_balance(db, account, state.balance)  # after the import, like the local sync
    except (ProviderError, MappingError) as exc:
        fail(db, account, started, exc)
        raise

    account.sync_checkpoint = started  # only on success: failures keep the old checkpoint so nothing is missed
    account.last_sync_at = datetime.now(timezone.utc)
    account.sync_error, account.sync_failures, account.connection_status = None, 0, "connected"
    db.commit()
    snapshot_service.save_live(db, account.id, state.balance, state.equity, state.equity-state.balance,
                               len(state.positions), "cloud", observed_at=observed_at)
    from ..mt5_settings import last_sync_key
    from ..settings_store import set_setting
    set_setting(db, last_sync_key(account.id), account.last_sync_at.isoformat())
    _log(db, account, started, True, result["imported"], result["duplicates_skipped"])
    result.update({"ok": True, "status": "connected", "cash_events_added": cash, "balance": state.balance, "equity": state.equity})
    return result
