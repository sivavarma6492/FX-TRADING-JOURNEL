"""Builds the right provider. New cloud providers plug in here."""
from __future__ import annotations

from .base import ProviderError
from .cloud_provider import MetaApiProvider
from .credential_manager import K_METAAPI, get_secret
from .local_provider import LocalProvider

CLOUD_PROVIDERS = {"metaapi": "MetaApi"}


def local() -> LocalProvider:
    return LocalProvider()


def cloud(name: str = "metaapi", *, transport=None, sleep=None) -> MetaApiProvider:
    if name not in CLOUD_PROVIDERS:
        raise ProviderError("unknown_provider", f"Unknown cloud provider “{name}”.", "Supported: " + ", ".join(CLOUD_PROVIDERS.values()), status=400)
    token = get_secret(K_METAAPI)
    if not token:
        raise ProviderError("no_token", "No MetaApi token is set.", "Open Settings → Cloud connection and enter your MetaApi token (from app.metaapi.cloud/token).", status=409)
    kw = {"transport": transport}
    if sleep is not None:
        kw["sleep"] = sleep
    return MetaApiProvider(token, **kw)
