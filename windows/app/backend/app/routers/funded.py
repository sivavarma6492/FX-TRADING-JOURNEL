"""Configurable prop-firm tracker. Values are estimates based on journal data and optional matching MT5 state."""
import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .. import account_service, models, funded_service, snapshot_service
from ..database import get_db
from ..settings_store import get_setting
from ..mt5_client import Mt5Error, get_gateway

router = APIRouter(prefix="/api/funded", tags=["funded accounts"])


@router.get("/mt5/discover")
def discover_mt5_accounts() -> dict:
    """Return the account currently logged into the attached MT5 terminal.

    The MetaTrader5 Python API exposes the active terminal login, not every saved
    login or every Android session. We intentionally report only that live account.
    """
    gw = get_gateway()
    try:
        if getattr(gw, "simulated", False):
            return {"connected":False,"items":[],"message":"Demo simulator is not a real broker account."}
        if not gw.is_connected():
            return {"connected": False, "items": [], "message": "Connect and log in to an MT5 desktop terminal first."}
        info = gw.account_info()
        terminal = gw.terminal_info()
    except Mt5Error as exc:
        raise HTTPException(status_code=503, detail={"code": exc.code, "message": exc.message, "hint": exc.hint})
    if not info:
        return {"connected": False, "items": [], "message": "The MT5 terminal is connected but no trading account is logged in."}
    from ..account_service import detect_firm
    detected = detect_firm(info.get("company", ""), info.get("server", ""))
    return {
        "connected": True,
        "items": [{
            "login": info["login"], "name": info.get("name") or "MT5 account",
            "broker": info.get("company") or "Unknown broker", "server": info.get("server") or "",
            "currency": info.get("currency") or "USD", "balance": info.get("balance", 0),
            "equity": info.get("equity", 0), "leverage": info.get("leverage"),
            "firm_name": detected[1] if detected else (info.get("company") or "MT5 account"),
            "terminal_name": terminal.get("name", "MetaTrader 5"),
            "simulated": bool(getattr(gw, "simulated", False)),
        }],
        "message": "Only the account currently logged into this MT5 terminal can be imported."
    }


class Mt5ImportIn(BaseModel):
    login: int
    server: str = Field(min_length=1, max_length=120)


@router.post("/mt5/import", status_code=201)
def import_mt5_account(payload: Mt5ImportIn, db: Session = Depends(get_db)) -> dict:
    """Create/link a journal account and funded profile for the selected live MT5 login."""
    gw = get_gateway()
    try:
        if not gw.is_connected():
            raise HTTPException(status_code=409, detail="Connect to MT5 before importing an account.")
        info = gw.account_info()
    except Mt5Error as exc:
        raise HTTPException(status_code=503, detail={"code": exc.code, "message": exc.message, "hint": exc.hint})
    if not info or int(info["login"]) != payload.login or str(info.get("server") or "").strip().casefold() != payload.server.strip().casefold():
        raise HTTPException(status_code=409, detail="The selected login and server are no longer active in MT5. Refresh the account list and try again.")

    if getattr(gw, "simulated", False):
        raise HTTPException(409, "Simulated MT5 accounts cannot be imported as broker accounts.")
    account = account_service.upsert_from_mt5(db, info)
    snapshot_service.save_live(db, account.id, info.get("balance"), info.get("equity"),
                               info.get("profit"), None, "mt5", available_margin=info.get("margin_free"))
    existing = db.scalar(select(models.FundedAccountProfile).where(models.FundedAccountProfile.account_id == account.id))
    if existing:
        return {"created": False, "account": account_service.serialize(account), "profile": _serialize(existing, db),
                "message": "This MT5 account is already imported. Existing profile and rules were preserved."}

    detected = account_service.detect_firm(info.get("company", ""), info.get("server", ""))
    firm_name = detected[1] if detected else (info.get("company") or "MT5 account")
    profile = models.FundedAccountProfile(
        account_id=account.id, firm_name=firm_name,
        profile_name=f"MT5 {payload.login}", account_type="Confirm account stage",
        rules_json=json.dumps(funded_service.RULE_DEFAULTS, separators=(",", ":")),
    )
    db.add(profile)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(select(models.FundedAccountProfile).where(models.FundedAccountProfile.account_id == account.id))
        if existing:
            return {"created": False, "account": account_service.serialize(account), "profile": _serialize(existing, db),
                    "message": "This MT5 account already has a funded profile."}
        raise HTTPException(status_code=409, detail="Could not create funded profile for this MT5 account.")
    db.refresh(profile)
    return {"created": True, "account": account_service.serialize(account), "profile": _serialize(profile, db),
            "message": "MT5 account imported. Confirm the account stage and configure the firm's actual rules."}


class BrokerLinkIn(BaseModel):
    account_id: int
    firm_name: str = Field(min_length=1, max_length=120)
    account_type: str = Field(min_length=1, max_length=80)
    profile_name: str = Field(min_length=1, max_length=120)

def _linked_provider(account: models.Account) -> str | None:
    platform = (account.platform or "").casefold()
    if account.provider == "cloud" and account.cloud_account_id and account.identity_key and account.mt5_login and account.server:
        return "cloud"
    if platform == "mt5" and account.mt5_login and account.server and account.provider in ("local", "cloud"):
        return "mt5"
    if platform == "match-trader" and account.provider == "matchtrader" and account.identity_key:
        return "matchtrader"
    # TradeLocker 6.x used a saved provider mapping rather than identity_key.
    if platform == "tradelocker" and account.auto_created and account.server:
        return "tradelocker"
    return None

def _provider_row(db: Session, account: models.Account, profile_id: int | None) -> dict:
    provider = _linked_provider(account)
    snapshot = snapshot_service.for_account(db, account)
    detected = account_service.detect_firm(account.broker or "", account.server or "")
    login = account.mt5_login
    if provider == "matchtrader":
        try: login = json.loads(account.provider_meta or "{}").get("login")
        except (ValueError, TypeError): pass
    if provider == "tradelocker":
        prefix = f"tradelocker.link.{account.server}|"
        keys = db.scalars(select(models.AppSetting.key).where(models.AppSetting.key.startswith(prefix, autoescape=True), models.AppSetting.value==str(account.id))).all()
        if len(keys)==1: login=keys[0][len(prefix):]
    return {**account_service.serialize(account), "login":login, "provider": provider,
            "firm_name": detected[1] if detected else (account.broker or account.server or account.platform),
            "profile_id": profile_id, "balance": snapshot["balance"], "equity": snapshot["equity"],
            "reading_status": snapshot["status"], "last_reading": snapshot["last_live_at"],
            "last_trade_sync": snapshot["last_trade_sync_at"] or (get_setting(db, f"tradelocker.last_sync.{account.id}") if provider=="tradelocker" else None) or (account.last_sync_at.isoformat() if account.last_sync_at else None),
            "connection_status": account.connection_status}

@router.get("/providers/accounts")
def broker_accounts(db: Session = Depends(get_db)) -> dict:
    """List real journal accounts created/mapped by supported broker connectors, not arbitrary prop firm names."""
    profiles = {p.account_id:p.id for p in db.scalars(select(models.FundedAccountProfile))}
    items = [_provider_row(db,a,profiles.get(a.id)) for a in db.scalars(select(models.Account).where(
        models.Account.archived == False).order_by(models.Account.name)) if _linked_provider(a)]
    return {"items": items}

@router.post("/providers/link", status_code=201)
def link_broker_account(payload: BrokerLinkIn, request: Request, db: Session = Depends(get_db)) -> dict:
    from ..phone_access import is_local_host
    if not is_local_host(request.client.host if request.client else None):
        raise HTTPException(403, "Link broker accounts from the Windows journal.")
    account = db.get(models.Account, payload.account_id)
    if not account or account.archived or not _linked_provider(account):
        raise HTTPException(409, "Choose an active journal account imported through a supported broker connector.")
    values = [payload.firm_name.strip(),payload.profile_name.strip(),payload.account_type.strip()]
    if not all(values):
        raise HTTPException(422, "Confirm the firm, profile name and account stage.")
    existing = db.scalar(select(models.FundedAccountProfile).where(models.FundedAccountProfile.account_id == account.id))
    if existing:
        return {"created":False,"profile":_serialize(existing,db),"message":"Already linked. Existing rules and payouts were preserved."}
    profile=models.FundedAccountProfile(account_id=account.id,firm_name=values[0],profile_name=values[1],account_type=values[2],
                                        rules_json=json.dumps(funded_service.RULE_DEFAULTS,separators=(",",":")))
    db.add(profile)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing=db.scalar(select(models.FundedAccountProfile).where(models.FundedAccountProfile.account_id==account.id))
        if existing:
            return {"created":False,"profile":_serialize(existing,db),"message":"Already linked. Existing rules and payouts were preserved."}
        raise HTTPException(409,"Unable to link this account.")
    db.refresh(profile)
    return {"created":True,"profile":_serialize(profile,db),"message":"Broker account linked. Confirm the original account size and configure the actual firm's rules."}

class ProfileCreate(BaseModel):
    account_id: int
    firm_name: str = Field(min_length=1, max_length=120)
    profile_name: str = Field(min_length=1, max_length=120)
    account_type: str = Field(default="Funded", max_length=80)
    rules: dict = Field(default_factory=dict)

    @field_validator("firm_name", "profile_name", "account_type")
    @classmethod
    def clean_text(cls, value: str) -> str:
        return value.strip()


class ProfileUpdate(BaseModel):
    firm_name: str | None = Field(default=None, min_length=1, max_length=120)
    profile_name: str | None = Field(default=None, min_length=1, max_length=120)
    account_type: str | None = Field(default=None, max_length=80)
    rules: dict | None = None


class PayoutCreate(BaseModel):
    amount: float = Field(gt=0)
    currency: str = Field(default="USD", min_length=3, max_length=10)
    status: str = Field(default="requested", pattern="^(requested|approved|paid|rejected|cancelled)$")
    reference: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=2000)


class PayoutUpdate(BaseModel):
    status: str = Field(pattern="^(requested|approved|paid|rejected|cancelled)$")
    reference: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=2000)


def _live_account():
    gw = get_gateway()
    try:
        return gw.account_info() if gw.is_connected() and not getattr(gw, "simulated", False) else None
    except Mt5Error:
        return None


def _profile(db: Session, profile_id: int) -> models.FundedAccountProfile:
    profile = db.get(models.FundedAccountProfile, profile_id)
    if profile is None:
        raise HTTPException(status_code=404, detail="Funded account profile not found")
    return profile


def _serialize(profile: models.FundedAccountProfile, db: Session) -> dict:
    live = _live_account()
    result = funded_service.calculate_profile(db, profile, live)
    return result


@router.get("")
def list_profiles(db: Session = Depends(get_db)) -> dict:
    profiles = db.scalars(select(models.FundedAccountProfile).order_by(models.FundedAccountProfile.id)).all()
    return {"items": [_serialize(p, db) for p in profiles], "defaults": funded_service.RULE_DEFAULTS}


@router.post("", status_code=201)
def create_profile(payload: ProfileCreate, db: Session = Depends(get_db)) -> dict:
    account = db.get(models.Account, payload.account_id)
    if account is None:
        raise HTTPException(status_code=404, detail="Trading account not found")
    try:
        rules = funded_service.validate_rules(payload.rules)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    profile = models.FundedAccountProfile(
        account_id=account.id, firm_name=payload.firm_name, profile_name=payload.profile_name,
        account_type=payload.account_type, rules_json=json.dumps(rules, separators=(",", ":")),
    )
    db.add(profile)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="A funded profile already exists for this trading account. Edit that profile instead.")
    db.refresh(profile)
    return _serialize(profile, db)


@router.get("/{profile_id}")
def get_profile(profile_id: int, db: Session = Depends(get_db)) -> dict:
    return _serialize(_profile(db, profile_id), db)


@router.put("/{profile_id}")
def update_profile(profile_id: int, payload: ProfileUpdate, db: Session = Depends(get_db)) -> dict:
    profile = _profile(db, profile_id)
    data = payload.model_dump(exclude_unset=True)
    if "rules" in data:
        if data["rules"] is None:
            raise HTTPException(status_code=422, detail="Rules must be an object")
        try:
            validated = funded_service.validate_rules(data.pop("rules"))
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc))
        profile.rules_json = json.dumps(validated, separators=(",", ":"))
    for key, value in data.items():
        if value is not None:
            setattr(profile, key, value.strip() if isinstance(value, str) else value)
    profile.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(profile)
    return _serialize(profile, db)


@router.delete("/{profile_id}", status_code=204)
def delete_profile(profile_id: int, db: Session = Depends(get_db)) -> None:
    profile = _profile(db, profile_id)
    db.delete(profile)
    db.commit()


@router.get("/{profile_id}/snapshots")
def list_snapshots(profile_id: int, db: Session = Depends(get_db)) -> dict:
    _profile(db, profile_id)
    rows = db.scalars(select(models.FundedAccountSnapshot).where(models.FundedAccountSnapshot.profile_id == profile_id).order_by(models.FundedAccountSnapshot.captured_at.desc()).limit(100)).all()
    return {"items": [{"id": r.id, "balance": r.balance, "equity": r.equity, "daily_profit": r.daily_profit, "total_profit": r.total_profit, "status": r.status, "captured_at": r.captured_at.isoformat()} for r in rows]}


@router.post("/{profile_id}/snapshots", status_code=201)
def capture_snapshot(profile_id: int, db: Session = Depends(get_db)) -> dict:
    profile = _profile(db, profile_id)
    result = _serialize(profile, db)
    row = models.FundedAccountSnapshot(
        profile_id=profile_id, balance=result["current_balance"], equity=result["current_equity"] if result.get("balance_status")=="recent" else None,
        daily_profit=result["daily_profit"], total_profit=result["total_profit"], status=result["status"],
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "balance": row.balance, "equity": row.equity, "daily_profit": row.daily_profit, "total_profit": row.total_profit, "status": row.status, "captured_at": row.captured_at.isoformat()}


@router.get("/{profile_id}/payouts")
def list_payouts(profile_id: int, db: Session = Depends(get_db)) -> dict:
    _profile(db, profile_id)
    rows = db.scalars(select(models.FundedPayoutRecord).where(models.FundedPayoutRecord.profile_id == profile_id).order_by(models.FundedPayoutRecord.requested_at.desc())).all()
    return {"items": [{"id": r.id, "amount": r.amount, "currency": r.currency, "status": r.status, "requested_at": r.requested_at.isoformat(), "paid_at": r.paid_at.isoformat() if r.paid_at else None, "reference": r.reference, "notes": r.notes} for r in rows]}


@router.post("/{profile_id}/payouts", status_code=201)
def create_payout(profile_id: int, payload: PayoutCreate, db: Session = Depends(get_db)) -> dict:
    _profile(db, profile_id)
    row = models.FundedPayoutRecord(profile_id=profile_id, **payload.model_dump())
    if row.status == "paid":
        row.paid_at = datetime.now(timezone.utc)
    db.add(row)
    db.commit()
    db.refresh(row)
    return {"id": row.id, "amount": row.amount, "currency": row.currency, "status": row.status, "requested_at": row.requested_at.isoformat(), "paid_at": row.paid_at.isoformat() if row.paid_at else None, "reference": row.reference, "notes": row.notes}


@router.patch("/{profile_id}/payouts/{payout_id}")
def update_payout(profile_id: int, payout_id: int, payload: PayoutUpdate, db: Session = Depends(get_db)) -> dict:
    _profile(db, profile_id)
    row = db.scalar(select(models.FundedPayoutRecord).where(models.FundedPayoutRecord.id == payout_id, models.FundedPayoutRecord.profile_id == profile_id))
    if row is None:
        raise HTTPException(status_code=404, detail="Payout record not found")
    row.status = payload.status
    row.reference = payload.reference
    row.notes = payload.notes
    row.paid_at = datetime.now(timezone.utc) if row.status == "paid" else None
    db.commit()
    db.refresh(row)
    return {"id": row.id, "amount": row.amount, "currency": row.currency, "status": row.status, "requested_at": row.requested_at.isoformat(), "paid_at": row.paid_at.isoformat() if row.paid_at else None, "reference": row.reference, "notes": row.notes}
