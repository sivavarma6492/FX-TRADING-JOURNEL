"""Hosted cloud sync worker: keeps cloud-connected accounts up to date WITHOUT the desktop app or the user's computer.

Runs for real only where it is deployed (a server / VPS / always-on PC). It is the ONLY thing that provides background sync.

  python -m workers.cloud_sync_worker run                 # loop forever (also started by the server when FXJ_CLOUD_WORKER=1)
  python -m workers.cloud_sync_worker once                # one pass, then exit
  python -m workers.cloud_sync_worker add-account         # add a cloud account (asks for the INVESTOR password; never stored)

Settings (environment): METAAPI_TOKEN, FXJ_SYNC_INTERVAL_MINUTES (default 15, min 5), FXJ_MAX_BACKOFF_MINUTES (default 60).
"""
from __future__ import annotations

import getpass
import logging
import os
import sys
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import select

from app import database, models
from app.providers import provider_factory
from app.providers.base import ProviderError
from app.providers.account_mapper import MappingError
from app.providers.sync_manager import sync_cloud_account

log = logging.getLogger("fxj.worker")


def interval_minutes() -> int:
    try:
        return max(5, int(os.environ.get("FXJ_SYNC_INTERVAL_MINUTES", "15")))
    except ValueError:
        return 15


def backoff_minutes(failures: int, base: int, cap: int) -> int:
    """Exponential backoff after failures: base, 2x, 4x ... up to cap."""
    return min(cap, base * (2 ** max(0, failures)))


def due(account: models.Account, now: datetime, base: int, cap: int) -> bool:
    if account.last_sync_at is None and (account.sync_failures or 0) == 0:
        return True
    last = account.last_sync_at or now - timedelta(days=1)
    if last.tzinfo is None:
        last = last.replace(tzinfo=timezone.utc)
    wait = backoff_minutes(account.sync_failures or 0, base, cap) if account.sync_failures else base
    return now - last >= timedelta(minutes=wait)


def run_once(now: datetime | None = None, transport=None, sleep=time.sleep) -> dict:
    now = now or datetime.now(timezone.utc)
    base, cap = interval_minutes(), int(os.environ.get("FXJ_MAX_BACKOFF_MINUTES", "60"))
    out = {"synced": 0, "failed": 0, "skipped": 0}
    with database.SessionLocal() as db:
        accounts = db.scalars(select(models.Account).where(models.Account.provider == "cloud", models.Account.cloud_account_id.is_not(None))).all()
        for a in accounts:
            if not due(a, now, base, cap):
                out["skipped"] += 1
                continue
            provider = None
            try:
                provider = provider_factory.cloud(transport=transport, sleep=sleep)
                sync_cloud_account(db, a, provider, now=now)
                out["synced"] += 1
            except (ProviderError, MappingError) as exc:  # recorded on the account by the sync manager; never crash the loop
                out["failed"] += 1
                log.warning("Sync failed for account %s: %s", a.id, exc.code)
            except Exception:
                out["failed"] += 1
                log.exception("Unexpected error syncing account %s", a.id)
            finally:
                if provider:
                    provider.close()
    return out


def run_forever() -> None:
    log.info("Cloud sync worker running. Interval %s min.", interval_minutes())
    while True:
        try:
            r = run_once()
            if r["synced"] or r["failed"]:
                log.info("Worker pass: %s", r)
        except Exception:
            log.exception("Worker pass crashed; retrying")
        time.sleep(60)


def _add_account() -> None:
    from app.providers import account_mapper
    from app.providers.base import AccountIdentity
    print("Add a cloud account (read-only). Use the INVESTOR password.")
    name = input("Display name: ").strip()
    login = int(input("MT5 login: ").strip())
    broker = input("Broker name: ").strip()
    server = input("Broker server (exactly as in MT5): ").strip()
    password = getpass.getpass("Investor password (hidden): ")
    provider = provider_factory.cloud()
    try:
        created = provider.create_account(name=name or f"{broker} {login}", login=login, server=server, investor_password=password)
        try:
            provider.deploy()
        except ProviderError as exc:
            print("Created, but deploy failed:", exc.message)
        with database.SessionLocal() as db:
            acc, _ = account_mapper.get_or_create(db, AccountIdentity("mt5", server, login), broker=broker, display_name=name, provider="cloud", cloud_account_id=created["id"])
            print(f"Connected: {acc.name} (journal account {acc.id}). The worker will sync it automatically.")
    except (ProviderError, MappingError) as exc:
        print("Could not add the account:", exc.message, exc.hint)
        sys.exit(1)
    finally:
        provider.close()


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    from app.migrations_runner import run_migrations
    run_migrations()
    database.init_engine()
    cmd = sys.argv[1] if len(sys.argv) > 1 else "run"
    if cmd == "add-account":
        _add_account()
    elif cmd == "once":
        print(run_once())
    else:
        run_forever()
