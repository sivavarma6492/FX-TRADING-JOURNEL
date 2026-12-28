from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from datetime import datetime, timezone

from pydantic import BaseModel

from .. import account_service, backup, live_monitor, models, schemas, snapshot_service, tradelocker_service, mt5_sync
from ..database import get_db
from ..mt5_client import Mt5Error, get_gateway

router = APIRouter(prefix="/api/accounts", tags=["accounts"])


@router.get("", response_model=list[schemas.AccountOut])
def list_accounts(db: Session = Depends(get_db)):
    return db.scalars(select(models.Account).order_by(models.Account.id)).all()


@router.post("", response_model=schemas.AccountOut, status_code=201)
def create_account(payload: schemas.AccountCreate, db: Session = Depends(get_db)):
    account = models.Account(**payload.model_dump())
    db.add(account)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this name already exists")
    return account


class ActiveIn(BaseModel):
    account_id: int


@router.get("/snapshot")
def snapshot(account_id: int | None = None, tz_offset_minutes: int = 0, db: Session = Depends(get_db)) -> dict:
    """Dashboard numbers for one account (or all), from saved data plus the last live reading. Never needs MT5 to be open."""
    return snapshot_service.build(db, account_id, max(-840, min(840, tz_offset_minutes)))


@router.get("/active")
def get_active(db: Session = Depends(get_db)) -> dict:
    """The account every page works with (see account_service for the rules)."""
    a = account_service.resolve_active(db)
    return {"account": account_service.serialize(a) if a else None}


@router.put("/active")
def put_active(payload: ActiveIn, db: Session = Depends(get_db)) -> dict:
    """Switch the active account. While MT5 is connected the connected account is always the active one."""
    gw = get_gateway()
    try:
        info = gw.account_info() if gw.is_connected() else None
    except Mt5Error:
        info = None
    if info is not None:
        current = db.scalar(select(models.Account).where(models.Account.mt5_login == info["login"], func.lower(models.Account.server) == str(info.get("server","")).lower()))
        if current is not None and current.id != payload.account_id:
            raise HTTPException(status_code=409, detail=f"MT5 is connected to “{current.name}”, so that is the active account. Disconnect MT5 to look at another account.")
    a = account_service.set_active(db, payload.account_id)
    if a is None:
        raise HTTPException(status_code=404, detail="Account not found")
    return {"account": account_service.serialize(a)}


class DeleteAccountIn(BaseModel):
    name: str
    created_at: datetime


@router.delete("/{account_id}")
def delete_account(account_id: int, payload: DeleteAccountIn, db: Session = Depends(get_db)) -> dict:
    """Remove only a disconnected journal account; never call a broker or place an order."""
    # Same lock order as the MT5 heartbeat. Do not let an in-flight import recreate this row.
    if not live_monitor._lock.acquire(blocking=False):
        raise HTTPException(409, "MT5 is checking account status. Please retry in a few seconds.")
    try:
        if not mt5_sync._sync_lock.acquire(blocking=False):
            raise HTTPException(409, "A trade import is running. Wait for it to finish and retry.")
        try:
            from .. import matchtrader_service as match
            if not match.lock.acquire(blocking=False):
                raise HTTPException(409, "Match-Trader is syncing. Please retry.")
            try:
                return _delete_account(account_id, payload, db)
            finally:
                match.lock.release()
        finally:
            mt5_sync._sync_lock.release()
    finally:
        live_monitor._lock.release()


def _delete_account(account_id: int, payload: DeleteAccountIn, db: Session) -> dict:
    # Reserve the SQLite write lock before reading or backing up, so another writer
    # cannot change the account between the safety copy and the transaction.
    db.connection().exec_driver_sql("BEGIN IMMEDIATE")
    a = db.get(models.Account, account_id)
    if a is None:
        raise HTTPException(404, "This account no longer exists. Refresh the journal.")
    if a.name != payload.name or a.created_at.replace(tzinfo=timezone.utc) != (payload.created_at.replace(tzinfo=timezone.utc) if payload.created_at.tzinfo is None else payload.created_at.astimezone(timezone.utc)):
        raise HTTPException(409, "The account changed. Refresh and confirm its removal again.")
    if a.provider == "matchtrader" and a.connection_status != "disconnected":
        raise HTTPException(409, "Disconnect Match-Trader on its connection page before deleting.")
    if a.cloud_account_id or a.provider == "cloud":
        raise HTTPException(409, "Disconnect this account from Cloud MT5 first. Removing a journal record does not cancel a cloud subscription.")
    if tradelocker_service.rt.journal_id == a.id and tradelocker_service.rt.client is not None:
        raise HTTPException(409, "Disconnect this account on the TradeLocker page before removing it.")
    if a.mt5_login is not None:
        gw = get_gateway()
        try:
            if gw.is_connected():
                info = gw.account_info()
                if info is None:
                    raise HTTPException(409, "MT5 account status is unclear. Disconnect MT5 in the journal and retry.")
                if int(info["login"]) == a.mt5_login and (not a.server or not info.get("server") or a.server.casefold() == str(info["server"]).casefold()):
                    raise HTTPException(409, "This account is connected to MT5. Disconnect or switch to a different MT5 account before deleting it.")
        except Mt5Error:
            raise HTTPException(409, "Could not verify MT5 is disconnected. Disconnect it in the journal and retry.")
    try:
        safety = backup.create_backup("manual")
    except Exception:
        raise HTTPException(500, "A safety backup could not be created. No account data was removed. Check available disk space and retry.")

    removed_trades = db.scalar(select(func.count()).select_from(models.Trade).where(models.Trade.account_id == a.id)) or 0
    # Associated trades, screenshots metadata, trade reviews, funded profiles,
    # funded payouts, cash events and sync logs cascade via foreign keys.
    # Independent certificates/milestones are preserved (their profile link is cleared).
    db.execute(delete(models.SavedReport).where(models.SavedReport.account_id == a.id))
    ident = str(a.id)
    for row in db.scalars(select(models.AppSetting)).all():
        key = row.key
        if key == "ui.selected_scope" and row.value == ident:
            row.value = "all"
        elif key == account_service.K_ACTIVE and row.value == ident:
            db.delete(row)
        elif key in (f"snapshot.{ident}", f"mt5.last_sync.{ident}", f"tradelocker.last_sync.{ident}") or key.startswith((f"risk.{ident}.", f"risk.notified.{ident}.")) or (key.startswith("tradelocker.link.") and row.value == ident):
            db.delete(row)
    # Do not remove screenshot/certificate files: the safety backup can restore references.
    db.execute(delete(models.Account).where(models.Account.id == a.id))
    db.commit()
    if tradelocker_service.rt.journal_id == account_id:
        tradelocker_service.rt.journal_id = None
    return {"deleted_id": account_id, "removed_trades": removed_trades, "backup": safety["name"]}
