"""Maps an MT5 account to ONE journal account using platform + broker server + login (never the name).

Example: login 123456 on "Tradefy-Live" and login 123456 on "AtlasFunded-Server" are two different journal accounts.
Nothing here invents names or data: everything comes from the provider that reported the account.
"""
from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models
from ..account_service import _unique_name, detect_firm
from .base import AccountIdentity

log = logging.getLogger(__name__)


class MappingError(Exception):
    def __init__(self, code: str, message: str, hint: str = ""):
        super().__init__(message)
        self.code, self.message, self.hint = code, message, hint


def find(db: Session, ident: AccountIdentity) -> models.Account | None:
    row = db.scalar(select(models.Account).where(models.Account.identity_key == ident.key))
    if row is not None:
        return row
    # Older rows (before identity keys) may have a login but no server stored yet: adopt them only if the login is unique.
    legacy = db.scalars(select(models.Account).where(models.Account.mt5_login == ident.login, models.Account.identity_key.is_(None))).all()
    if len(legacy) == 1 and (not legacy[0].server or legacy[0].server.strip().lower() == ident.server.strip().lower()):
        return legacy[0]
    return None


def get_or_create(db: Session, ident: AccountIdentity, *, broker: str = "", display_name: str = "", currency: str = "USD",
                  leverage: int | None = None, provider: str = "local", cloud_account_id: str | None = None) -> tuple[models.Account, bool]:
    """Returns (account, created). Re-uses the account that already has this identity."""
    if not ident.server.strip():
        raise MappingError("server_missing", "The broker server is unknown, so the account cannot be identified safely.", "Enter the broker server exactly as MT5 shows it.")
    account = find(db, ident)
    firm = detect_firm(broker, ident.server)
    if account is None:
        base = display_name.strip() or f"{broker or ident.server} - {ident.login}"
        account = models.Account(
            name=_unique_name(db, base), broker=broker, server=ident.server, platform=ident.platform.upper(), mt5_login=ident.login,
            currency=currency or "USD", leverage=leverage, firm=firm[0] if firm else None, auto_created=True, starting_balance=0.0,
            provider=provider, cloud_account_id=cloud_account_id, identity_key=ident.key, connection_status="unknown",
        )
        db.add(account)
        db.commit()
        log.info("Created journal account for %s (provider %s)", ident.key, provider)
        return account, True
    account.identity_key = ident.key
    account.server = ident.server or account.server
    account.mt5_login = ident.login
    account.platform = ident.platform.upper()
    if broker and account.auto_created:
        account.broker = broker
    account.currency = currency or account.currency
    account.leverage = leverage or account.leverage
    account.firm = firm[0] if firm else account.firm
    if provider == "cloud":
        account.provider, account.cloud_account_id = "cloud", cloud_account_id or account.cloud_account_id
    elif account.provider == "manual":
        account.provider = provider
    db.commit()
    return account, False


def assert_trade_belongs(db: Session, account: models.Account, ident: AccountIdentity) -> None:
    """Guard used before importing: the data source must be exactly the account it is being imported into."""
    if account.identity_key and account.identity_key != ident.key:
        raise MappingError(
            "wrong_account",
            f"“{account.name}” is linked to {account.identity_key.split('|')[1]} / {account.identity_key.split('|')[2]}, "
            f"but this data comes from {ident.server} / {ident.login}.",
            "Nothing was imported. Reconnect the correct account, or remove and add this one again.",
        )
