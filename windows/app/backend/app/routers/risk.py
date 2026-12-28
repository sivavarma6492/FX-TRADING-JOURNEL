"""Risk Manager API: position-size calculator and your own risk limits. Read-only: never places orders."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy.orm import Session

from .. import account_service, models, risk_service
from ..database import get_db
from ..mt5_client import Mt5Error, get_gateway

router = APIRouter(prefix="/api/risk", tags=["risk"])


def _account(db: Session, account_id: int | None) -> models.Account:
    a = db.get(models.Account, account_id) if account_id is not None else account_service.resolve_active(db)
    if a is None:
        raise HTTPException(status_code=404, detail="No account selected. Open MT5 and log in, or create an account in Settings.")
    return a


class LimitsIn(BaseModel):
    account_id: int | None = None
    max_risk_per_trade_pct: float | None = Field(default=None, gt=0, le=100)
    daily_loss_limit_pct: float | None = Field(default=None, gt=0, le=100)
    max_drawdown_pct: float | None = Field(default=None, gt=0, le=100)
    max_open_risk_pct: float | None = Field(default=None, gt=0, le=100)
    max_open_positions: int | None = Field(default=None, ge=1, le=500)
    max_consecutive_losses: int | None = Field(default=None, ge=1, le=500)
    max_daily_closed_trades: int | None = Field(default=None, ge=1, le=10000)
    max_lot_size: float | None = Field(default=None, gt=0, le=100000)


@router.get("/limits")
def get_limits(account_id: int | None = None, db: Session = Depends(get_db)) -> dict:
    a = _account(db, account_id)
    return {"account": {"id": a.id, "name": a.name}, "limits": risk_service.get_limits(db, a.id)}


@router.put("/limits")
def put_limits(payload: LimitsIn, db: Session = Depends(get_db)) -> dict:
    a = _account(db, payload.account_id)
    data = payload.model_dump(exclude={"account_id"})
    return {"account": {"id": a.id, "name": a.name}, "limits": risk_service.set_limits(db, a.id, data)}


class ManualSpec(BaseModel):
    trade_tick_size: float = Field(gt=0)
    trade_tick_value: float = Field(gt=0)
    volume_min: float = Field(gt=0)
    volume_max: float = Field(gt=0)
    volume_step: float = Field(gt=0)


class CalcIn(BaseModel):
    account_id: int | None = None
    symbol: str = Field(min_length=1, max_length=30)
    entry: float = Field(gt=0)
    stop_loss: float = Field(gt=0)
    take_profit: float | None = Field(default=None, gt=0)
    direction: str | None = Field(default=None, pattern="^(BUY|SELL)$")
    risk_mode: str = Field(pattern="^(percent|amount)$")
    risk_value: float = Field(gt=0)
    balance: float | None = Field(default=None, gt=0)  # optional override; default = your real balance
    spec: ManualSpec | None = None  # only used when MT5 cannot supply the symbol data

    @field_validator("symbol")
    @classmethod
    def _sym(cls, v: str) -> str:
        return v.strip()

    @model_validator(mode="after")
    def _levels(self):
        if self.direction == "BUY" and self.stop_loss >= self.entry:
            raise ValueError("For a BUY the stop loss must be below the entry price.")
        if self.direction == "SELL" and self.stop_loss <= self.entry:
            raise ValueError("For a SELL the stop loss must be above the entry price.")
        if self.take_profit is not None and (self.take_profit - self.entry) * (self.entry - self.stop_loss) < 0:
            raise ValueError("Stop loss and take profit must be on opposite sides of the entry price.")
        return self


@router.post("/calc")
def calc(payload: CalcIn, db: Session = Depends(get_db)) -> dict:
    account = _account(db, payload.account_id)
    gw = get_gateway()
    spec, source = None, "manual"
    try:
        info = gw.account_info() if gw.is_connected() else None
        if info and info["login"] == account.mt5_login and str(info.get("server","")).casefold()==account.server.casefold():
            spec = gw.symbol_info(payload.symbol)
            if spec is None and payload.spec is None:
                raise HTTPException(status_code=404, detail=f"MT5 does not know a symbol called “{payload.symbol}”. Use the exact name from your broker's Market Watch (for example XAUUSD or EURUSD.r).")
            source = "mt5" if spec is not None else "manual"
    except Mt5Error as exc:
        raise HTTPException(status_code=503, detail={"code": exc.code, "message": exc.message, "hint": exc.hint})
    if spec is None:
        if payload.spec is None:
            raise HTTPException(status_code=422, detail="MT5 is not connected, so the contract data for this symbol is unknown. Connect MT5, or type the tick size, tick value and lot limits from your broker's symbol specification.")
        spec = payload.spec.model_dump()

    account = _account(db, payload.account_id)
    balance = payload.balance
    balance_source = "typed"
    if balance is None:
        info = gw.account_info() if gw.is_connected() else None
        if info is not None and info["login"] == account.mt5_login and str(info.get("server","")).casefold()==account.server.casefold():
            balance, balance_source = info["balance"], "mt5"
        else:
            facts = risk_service._journal_facts(db, account)
            balance, balance_source = facts["journal_balance"], "journal"
        if not balance or balance <= 0:
            raise HTTPException(status_code=422, detail="Your balance is unknown or zero. Type your balance into the calculator.")
    risk_amount = balance * payload.risk_value / 100 if payload.risk_mode == "percent" else payload.risk_value
    try:
        result = risk_service.position_size(spec, risk_amount, payload.entry, payload.stop_loss, payload.take_profit)
    except risk_service.RiskCalcError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    direction = payload.direction or ("BUY" if payload.stop_loss < payload.entry else "SELL")
    if payload.take_profit is not None and ((direction == "BUY") != (payload.take_profit > payload.entry)):
        raise HTTPException(status_code=422, detail=f"For a {direction} the take profit must be {'above' if direction == 'BUY' else 'below'} the entry price.")
    point, digits, contract = spec.get("point"), spec.get("digits"), spec.get("trade_contract_size")
    limit = risk_service.get_limits(db, account.id)["max_risk_per_trade_pct"]
    actual_pct = round(result["actual_risk_amount"] / balance * 100, 2)
    if limit is not None and actual_pct > limit:
        result["notes"].append(f"This trade risks {actual_pct}% which is above your per-trade limit of {limit}%.")
    result.update(
        symbol=payload.symbol, spec=spec, spec_source=source, balance=round(balance, 2), balance_source=balance_source,
        requested_risk_amount=round(risk_amount, 2), actual_risk_pct=actual_pct, per_trade_limit_pct=limit,
        within_limit=(limit is None or actual_pct <= limit),
        direction=direction, digits=digits, point=point, contract_size=contract,
        stop_points=round(result["stop_distance"] / point, 2) if point else None,
        notional_value=round(result["lots"] * contract * payload.entry, 2) if contract else None,
        ladder=risk_service.ladder(direction, payload.entry, result["stop_distance"], result["actual_risk_amount"], digits),
        presets=risk_service.presets(spec, balance, payload.entry, payload.stop_loss),
    )
    return result


@router.get("/symbol")
def symbol_data(symbol: str, account_id: int | None = None, db: Session = Depends(get_db)) -> dict:
    """Real contract data and the latest price of a symbol, straight from the connected MT5 terminal."""
    gw = get_gateway()
    symbol = symbol.strip()
    if not symbol:
        raise HTTPException(status_code=422, detail="Enter a symbol.")
    try:
        if not gw.is_connected():
            raise HTTPException(status_code=409, detail="MT5 is not connected, so live symbol data is not available.")
        if account_id is not None:
            account = _account(db, account_id)
            info = gw.account_info()
            if not info or info["login"] != account.mt5_login or str(info.get("server","")).casefold() != account.server.casefold():
                raise HTTPException(status_code=409, detail="The selected account does not match the connected MT5 account.")
        spec, tick = gw.symbol_info(symbol), gw.tick(symbol)
    except Mt5Error as exc:
        raise HTTPException(status_code=503, detail={"code": exc.code, "message": exc.message, "hint": exc.hint})
    if spec is None:
        raise HTTPException(status_code=404, detail=f"MT5 does not know a symbol called “{symbol}”. Use the exact name from your broker's Market Watch (for example XAUUSD or EURUSD.r).")
    return {"symbol": symbol, "spec": spec, "tick": tick}
