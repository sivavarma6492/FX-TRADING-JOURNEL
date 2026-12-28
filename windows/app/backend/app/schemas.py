from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    broker: str = Field(default="", max_length=120)
    account_type: str = Field(default="", max_length=60)
    platform: str = Field(default="MT5", max_length=30)
    currency: str = Field(default="USD", max_length=10)
    starting_balance: float = Field(ge=0)


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    broker: str
    account_type: str
    platform: str
    currency: str
    starting_balance: float
    is_active: bool
    created_at: datetime
    server: str = ""
    mt5_login: int | None = None
    leverage: int | None = None
    firm: str | None = None
    auto_created: bool = False
    provider: str = "manual"
