"""TradeLocker API (read-only). Sign in, see account + open positions, import closed trades. Never places orders."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import tradelocker_service as svc
from ..database import get_db
from ..tradelocker_client import TradeLockerError

router = APIRouter(prefix="/api/tradelocker", tags=["tradelocker"])

_HTTP = {"auth": 401, "network": 502, "rate": 429, "server": 502, "data": 400, "blocked": 400}


def _fail(exc: TradeLockerError) -> HTTPException:
    return HTTPException(status_code=_HTTP.get(exc.kind, 502), detail=exc.message)


class TradeLockerConnectIn(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=1, max_length=200, repr=False)
    server: str = Field(min_length=1, max_length=120)
    environment: str = Field(default="live", pattern="^(live|demo)$")
    remember: bool = False
    base_url: str | None = Field(default=None, max_length=200)


@router.get("/status")
def status(db: Session = Depends(get_db)) -> dict:
    svc.ensure_connected(db)
    return svc.status(db)


@router.post("/connect")
def connect(payload: TradeLockerConnectIn, db: Session = Depends(get_db)) -> dict:
    try:
        return svc.connect(db, payload.email, payload.password, payload.server, payload.environment, payload.remember, payload.base_url or None)
    except TradeLockerError as exc:
        svc.rt.error = exc.message
        raise _fail(exc)


class SelectIn(BaseModel):
    account_id: int


@router.post("/select")
def select(payload: SelectIn, db: Session = Depends(get_db)) -> dict:
    try:
        return svc.select_account(db, payload.account_id)
    except TradeLockerError as exc:
        raise _fail(exc)


class DisconnectIn(BaseModel):
    forget: bool = False


@router.post("/disconnect")
def disconnect(payload: DisconnectIn, db: Session = Depends(get_db)) -> dict:
    return svc.disconnect(db, payload.forget)


@router.get("/live")
def live(db: Session = Depends(get_db)) -> dict:
    out = svc.live(db)
    if out.get("connected") and svc.rt.journal_id:
        from .. import snapshot_service  # keep the last live reading for when TradeLocker is not connected
        snapshot_service.save_live(db, svc.rt.journal_id, out.get("balance"), out.get("equity"), out.get("floating_pl"),
                                   len(out.get("positions") or []), "tradelocker")
    return out


class SyncIn(BaseModel):
    days: int = Field(default=90, ge=1, le=730)


@router.post("/sync")
def sync(payload: SyncIn, db: Session = Depends(get_db)) -> dict:
    try:
        return svc.run_sync(db, payload.days)
    except TradeLockerError as exc:
        raise _fail(exc)


class ContractsIn(BaseModel):
    values: dict[str, float | None]


def _journal_id() -> int:
    if not svc.rt.journal_id:
        raise HTTPException(status_code=400, detail="Connect to TradeLocker and choose an account first.")
    return svc.rt.journal_id


@router.get("/contracts")
def contracts(db: Session = Depends(get_db)) -> dict:
    jid = _journal_id()
    return {"journal_account_id": jid, "symbols": svc.symbols_overview(db, jid)}


@router.put("/contracts")
def put_contracts(payload: ContractsIn, db: Session = Depends(get_db)) -> dict:
    jid = _journal_id()
    try:
        svc.set_multipliers(db, jid, {k.upper(): v for k, v in payload.values.items()})
    except TradeLockerError as exc:
        raise _fail(exc)
    filled = svc.recalc_missing_profit(db, jid)
    return {"journal_account_id": jid, "symbols": svc.symbols_overview(db, jid), "profit_filled_in": filled}


class StartingBalanceIn(BaseModel):
    value: float


@router.put("/starting-balance")
def put_starting_balance(payload: StartingBalanceIn, db: Session = Depends(get_db)) -> dict:
    jid = _journal_id()
    try:
        return {"journal_account_id": jid, "starting_balance": svc.set_starting_balance(db, jid, payload.value)}
    except TradeLockerError as exc:
        raise _fail(exc)
