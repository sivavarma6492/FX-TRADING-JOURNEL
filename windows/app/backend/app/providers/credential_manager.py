"""Secrets for providers. Nothing secret ever goes into SQLite, logs or API responses.

Desktop: Windows Credential Manager (python "keyring").
Hosted worker (Docker): environment variables / Docker secrets, because a server has no desktop keyring.
Investor passwords are NOT kept at all: they are sent once to the provider when an account is created.
"""
from __future__ import annotations

import os

SERVICE = "FX-TRADING-JOURNAL"
K_METAAPI = "metaapi-token"
K_SYNC = "hosted-sync-token"
ENV = {K_METAAPI: "METAAPI_TOKEN", K_SYNC: "FXJ_REMOTE_SYNC_TOKEN"}


class KeyringStore:
    def available(self) -> bool:
        try:
            import keyring
            from keyring.backends.fail import Keyring as FailKeyring
            return not isinstance(keyring.get_keyring(), FailKeyring)
        except Exception:
            return False

    def get(self, name: str) -> str | None:
        import keyring
        return keyring.get_password(SERVICE, name)

    def set(self, name: str, value: str) -> None:
        import keyring
        keyring.set_password(SERVICE, name, value)

    def delete(self, name: str) -> None:
        import keyring
        try:
            keyring.delete_password(SERVICE, name)
        except Exception:
            pass


store = KeyringStore()


def set_store(s) -> None:  # tests use an in-memory store
    global store
    store = s


def get_secret(name: str) -> str | None:
    """Environment variable first (hosted worker), then the desktop credential store."""
    env = os.environ.get(ENV.get(name, ""), "").strip()
    if env:
        return env
    try:
        return store.get(name) if store.available() else None
    except Exception:
        return None


def save_secret(name: str, value: str) -> None:
    if not store.available():
        raise RuntimeError("No secure credential store is available on this computer (Windows Credential Manager / python keyring). "
                           "Run npm run backend:setup, or set the token in the METAAPI_TOKEN environment variable.")
    store.set(name, value)


def remove_secret(name: str) -> None:
    try:
        store.delete(name)
    except Exception:
        pass


def secret_source(name: str) -> str | None:
    """Where the secret comes from, without revealing it: "environment" | "credential store" | None."""
    if os.environ.get(ENV.get(name, ""), "").strip():
        return "environment"
    return "credential store" if get_secret(name) else None
