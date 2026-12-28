"""Hosted mode (Docker / VPS). Safe defaults: login is mandatory, everything is read-only over the network."""
import logging
import os
import threading

from . import auth, config, database, settings_store

log = logging.getLogger(__name__)


def prepare() -> None:
    if config.HOSTED and not auth.enabled():
        user, pw = os.environ.get("FXJ_ADMIN_USER", "").strip(), os.environ.get("FXJ_ADMIN_PASSWORD", "")
        weak = auth.check_password_strength(pw) if pw else "missing"
        if not user or weak:
            raise RuntimeError("Hosted mode needs a login. Set FXJ_ADMIN_USER and a strong FXJ_ADMIN_PASSWORD (at least 10 characters) "
                               "for the first start. The server will not run without a login.")
        with database.SessionLocal() as db:
            settings_store.set_setting(db, auth.K_USER, user)
            settings_store.set_setting(db, auth.K_HASH, auth.hash_password(pw))
        log.info("Hosted login created for user %s. Remove FXJ_ADMIN_PASSWORD from the environment now.", user)
    if os.environ.get("FXJ_CLOUD_WORKER") == "1":
        from workers.cloud_sync_worker import run_forever
        threading.Thread(target=run_forever, name="cloud-sync-worker", daemon=True).start()
        log.info("Cloud sync worker started")
