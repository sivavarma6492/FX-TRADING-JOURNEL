import re
from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    AliasPath,
    BaseModel,
    ConfigDict,
    Field,
    computed_field,
    field_validator,
    model_validator,
)

from .trade_rules import EMOTIONS, SESSIONS


def to_utc(value: datetime) -> datetime:
    """SQLite drops time zones, so everything is treated as UTC internally."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


UTCDateTime = Annotated[datetime, AfterValidator(to_utc)]
SYMBOL_RE = re.compile(r"^[A-Za-z0-9._#-]{1,30}$")


class TradeCreate(BaseModel):
    account_id: int
    symbol: str
    direction: Literal["BUY", "SELL"]
    entry_price: float = Field(gt=0)
    exit_price: float | None = Field(default=None, gt=0)
    stop_loss: float | None = Field(default=None, gt=0)
    take_profit: float | None = Field(default=None, gt=0)
    lot_size: float = Field(gt=0, le=10000)
    entry_time: UTCDateTime
    exit_time: UTCDateTime | None = None
    gross_pl: float | None = None
    commission: float = 0.0
    swap: float = 0.0
    risk_pct: float | None = Field(default=None, ge=0, le=100)
    rr_ratio: float | None = Field(default=None, ge=0)
    session: str | None = None
    strategy: str | None = Field(default=None, max_length=80)
    setup_quality: int | None = Field(default=None, ge=1, le=5)
    emotion_before: str | None = None
    emotion_during: str | None = None
    emotion_after: str | None = None
    notes: str | None = Field(default=None, max_length=5000)

    @field_validator("symbol")
    @classmethod
    def _symbol(cls, v: str) -> str:
        v = v.strip().upper()
        if not SYMBOL_RE.match(v):
            raise ValueError("Symbol may only contain letters, numbers and . _ # - (max 30 characters)")
        return v

    @field_validator("strategy", "notes", "session", "emotion_before", "emotion_during", "emotion_after")
    @classmethod
    def _blank_to_none(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None

    @field_validator("emotion_before", "emotion_during", "emotion_after")
    @classmethod
    def _emotion(cls, v: str | None) -> str | None:
        if v is not None and v not in EMOTIONS:
            raise ValueError(f"Emotion must be one of: {', '.join(EMOTIONS)}")
        return v

    @field_validator("session")
    @classmethod
    def _session(cls, v: str | None) -> str | None:
        if v is not None and v not in SESSIONS:
            raise ValueError(f"Session must be one of: {', '.join(SESSIONS)}")
        return v

    @model_validator(mode="after")
    def _cross_checks(self) -> "TradeCreate":
        closed_parts = [self.exit_time is not None, self.exit_price is not None, self.gross_pl is not None]
        if any(closed_parts) and not all(closed_parts):
            raise ValueError(
                "For a closed trade fill exit time, exit price and gross P/L together. "
                "Leave all three empty for a trade that is still open."
            )
        if self.exit_time is not None and self.exit_time < self.entry_time:
            raise ValueError("Exit time cannot be before entry time")
        if self.direction == "BUY":
            if self.stop_loss is not None and self.stop_loss >= self.entry_price:
                raise ValueError("For a BUY trade the stop loss must be below the entry price")
            if self.take_profit is not None and self.take_profit <= self.entry_price:
                raise ValueError("For a BUY trade the take profit must be above the entry price")
        else:
            if self.stop_loss is not None and self.stop_loss <= self.entry_price:
                raise ValueError("For a SELL trade the stop loss must be above the entry price")
            if self.take_profit is not None and self.take_profit >= self.entry_price:
                raise ValueError("For a SELL trade the take profit must be below the entry price")
        return self


class TradeUpdate(BaseModel):
    """Partial update: only the fields you send change. The merged result is fully re-validated."""

    model_config = ConfigDict(extra="forbid")

    account_id: int | None = None
    symbol: str | None = None
    direction: Literal["BUY", "SELL"] | None = None
    entry_price: float | None = None
    exit_price: float | None = None
    stop_loss: float | None = None
    take_profit: float | None = None
    lot_size: float | None = None
    entry_time: datetime | None = None
    exit_time: datetime | None = None
    gross_pl: float | None = None
    commission: float | None = None
    swap: float | None = None
    risk_pct: float | None = None
    rr_ratio: float | None = None
    session: str | None = None
    strategy: str | None = None
    setup_quality: int | None = None
    emotion_before: str | None = None
    emotion_during: str | None = None
    emotion_after: str | None = None
    notes: str | None = None


class ScreenshotOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    filename: str
    screenshot_type: str = "trade_chart"
    title: str | None = None
    description: str | None = None
    created_at: UTCDateTime


class TradeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    account_id: int
    account_name: str = Field(validation_alias=AliasPath("account", "name"))
    source: str
    external_id: str | None
    symbol: str
    direction: str
    entry_price: float
    exit_price: float | None
    stop_loss: float | None
    take_profit: float | None
    lot_size: float
    entry_time: UTCDateTime
    exit_time: UTCDateTime | None
    gross_pl: float | None
    commission: float
    swap: float
    net_pl: float | None
    risk_pct: float | None
    rr_ratio: float | None
    session: str | None
    strategy: str | None
    setup_quality: int | None
    emotion_before: str | None
    emotion_during: str | None
    emotion_after: str | None
    notes: str | None
    created_at: UTCDateTime
    updated_at: UTCDateTime
    screenshots: list[ScreenshotOut] = []

    @computed_field  # type: ignore[prop-decorator]
    @property
    def status(self) -> str:
        return "closed" if self.exit_time is not None else "open"


class TradeList(BaseModel):
    items: list[TradeOut]
    total: int
    net_pl_total: float
