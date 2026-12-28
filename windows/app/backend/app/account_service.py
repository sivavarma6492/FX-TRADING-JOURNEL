"""AccountService (backend): decides which journal account is ACTIVE and keeps it in sync with MT5.

Rules, in order:
  1. If MT5 is connected and logged in, the active account is the journal account for that MT5 login.
     It is created automatically the first time that login is seen.
  2. Otherwise the last active account (remembered in settings) is used, so the journal keeps working offline.
  3. Otherwise, if there is exactly one account, that one. Otherwise there is no active account.
No account is ever hardcoded; names, brokers and servers come from the connected terminal.
"""
import logging

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models
from .settings_store import get_setting, set_setting

log = logging.getLogger(__name__)
K_ACTIVE = "account.active_id"

# Names of the profile older versions created on first run. Only used to clean up / relabel it.
_LEGACY_NAME, _LEGACY_BROKER = "Atlas Funded - Access Funded", "Atlas Funded"

# Prop firms / brokers we can label from the MT5 company or server name (labels only: no rules are implied).
FIRMS: list[tuple[str, str, tuple[str, ...]]] = [
    ("tradeify", "Tradeify", ("tradeify",)),
    ("atlas", "Atlas Funded", ("atlas",)),
    ("ftmo", "FTMO", ("ftmo",)),
    ("fundingpips", "FundingPips", ("fundingpips", "funding pips")),
    ("alpha", "Alpha Capital", ("alpha capital", "alphacapital")),
    ("fundednext", "FundedNext", ("fundednext", "funded next")),
    ("e8", "E8 Markets", ("e8 markets", "e8markets", "e8funding")),
    ("the5ers", "The5ers", ("the5ers", "5ers")),
    ("blueguardian", "Blue Guardian", ("blue guardian", "blueguardian")),
    ("icmarkets", "IC Markets", ("icmarkets", "ic markets")),
]


def detect_firm(company: str, server: str) -> tuple[str, str] | None:
    hay = f"{company} {server}".lower()
    for key, label, words in FIRMS:
        if any(w in hay for w in words):
            return key, label
    return None


def serialize(a: models.Account) -> dict:
    return {
        "id": a.id, "name": a.name, "broker": a.broker, "server": a.server, "login": a.mt5_login, "platform": a.platform,
        "currency": a.currency, "leverage": a.leverage, "firm": a.firm, "firm_label": next((l for k, l, _ in FIRMS if k == a.firm), None),
        "account_type": a.account_type, "starting_balance": a.starting_balance, "auto_created": a.auto_created,
    }


def _unique_name(db: Session, base: str) -> str:
    name, i = base, 2
    while db.scalar(select(models.Account.id).where(models.Account.name == name)):
        name, i = f"{base} ({i})", i + 1
    return name


def upsert_from_mt5(db: Session, info: dict) -> models.Account:
    """Find (or create) the journal account for the MT5 account that is logged in, refreshing its details."""
    company = (info.get("company") or "").strip()
    server = (info.get("server") or "").strip()
    login = int(info["login"])
    firm = detect_firm(company, server)
    from .providers import account_mapper  # identity = platform + server + login
    from .providers.base import AccountIdentity
    ident = AccountIdentity("MT5", server, login) if server else None
    account = account_mapper.find(db, ident) if ident else db.scalar(select(models.Account).where(models.Account.mt5_login == login, models.Account.identity_key.is_(None)))
    if account is None:
        account = models.Account(
            name=_unique_name(db, f"{company or 'MT5'} - {login}"), broker=company, server=server, account_type="",
            platform="MT5", mt5_login=login, currency=info.get("currency") or "USD", starting_balance=0.0,
            leverage=info.get("leverage"), firm=firm[0] if firm else None, auto_created=True,
            provider="local", identity_key=ident.key if ident else None,
        )
        db.add(account)
        log.info("Created journal account for MT5 login %s (%s)", login, server)
    else:
        legacy = account.name == _LEGACY_NAME and account.broker == _LEGACY_BROKER and not (firm and firm[0] == "atlas")
        if legacy:  # an old built-in label that does not match the connected account: show the real one
            account.name = _unique_name(db, f"{company or 'MT5'} - {login}")
            account.broker = company
        elif account.auto_created:
            account.broker = company or account.broker
        account.server = server or account.server
        if ident and not account.identity_key:
            account.identity_key = ident.key
        if account.provider == "manual":
            account.provider = "local"
        account.leverage = info.get("leverage") or account.leverage
        account.currency = info.get("currency") or account.currency
        account.firm = firm[0] if firm else account.firm
    db.commit()
    set_setting(db, K_ACTIVE, str(account.id))
    return account


def resolve_active(db: Session) -> models.Account | None:
    raw = get_setting(db, K_ACTIVE)
    if raw and raw.isdigit():
        found = db.get(models.Account, int(raw))
        if found is not None:
            return found
    only = db.scalars(select(models.Account).limit(2)).all()
    return only[0] if len(only) == 1 else None


def set_active(db: Session, account_id: int) -> models.Account | None:
    account = db.get(models.Account, account_id)
    if account is not None:
        set_setting(db, K_ACTIVE, str(account.id))
    return account


def remove_untouched_legacy_seed(db: Session) -> None:
    """Older versions seeded a placeholder account. Remove it only if it was never used."""
    a = db.scalar(select(models.Account).where(models.Account.name == _LEGACY_NAME, models.Account.broker == _LEGACY_BROKER))
    if a is None or a.mt5_login is not None:
        return
    if (db.scalar(select(func.count()).select_from(models.Trade).where(models.Trade.account_id == a.id)) or 0) == 0:
        db.delete(a)
        db.commit()
        log.info("Removed unused placeholder account")
