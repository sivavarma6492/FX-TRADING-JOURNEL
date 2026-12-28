"""Phone access: view your journal from a phone on the same network (or a private VPN), safely.

Rules (all enforced here, in one place):
  * Off unless the backend was started in LAN mode (SIVAAHO_LAN=1). Otherwise it only listens on 127.0.0.1.
  * Requests from THIS computer (loopback) are never affected.
  * Any other device must enter a PIN once (6 digits, stored in the data folder). It then gets a signed cookie.
  * 5 wrong PINs from one address lock that address out for 5 minutes.
  * Other devices may only READ (GET/HEAD). Every write, import, sync, backup or restore is refused.
"""
import hashlib
import hmac
import json
import secrets
import time

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from . import config

COOKIE = "sivaaho_phone"
LOCAL_HOSTS = {"127.0.0.1", "::1", "localhost", "testclient"}
MAX_FAILS, LOCK_SECONDS = 5, 300
_fails: dict[str, list[float]] = {}


def is_local_host(host: str | None) -> bool:
    if config.HOSTED:
        return False  # a hosted server trusts nobody by address: a reverse proxy also looks "local"
    return (host or "") in LOCAL_HOSTS


def _file(name: str):
    return config.data_dir() / name


def pin() -> str:
    f = _file("phone_pin.txt")
    if not f.exists():
        f.write_text(f"{secrets.randbelow(10**6):06d}")
    return f.read_text().strip()


def rotate_pin() -> str:
    _file("phone_pin.txt").write_text(f"{secrets.randbelow(10**6):06d}")
    return pin()


def _secret() -> bytes:
    f = _file("phone_secret.txt")
    if not f.exists():
        f.write_text(secrets.token_hex(32))
    return f.read_text().strip().encode()


def make_token() -> str:
    return hmac.new(_secret(), ("pin:" + pin()).encode(), hashlib.sha256).hexdigest()


def valid_token(tok: str | None) -> bool:
    return bool(tok) and hmac.compare_digest(tok, make_token())


def locked(ip: str) -> int:
    now = time.time()
    recent = [t for t in _fails.get(ip, []) if now - t < LOCK_SECONDS]
    _fails[ip] = recent
    return int(LOCK_SECONDS - (now - recent[0])) if len(recent) >= MAX_FAILS else 0


class PhoneGuard(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        host = request.client.host if request.client else None
        if is_local_host(host):
            return await call_next(request)
        path = request.url.path
        if path == "/api/sync/export":
            return await call_next(request)  # protected by its own bearer token (see routers/remote_sync.py)
        if not (config.LAN_MODE or config.HOSTED):
            return JSONResponse({"detail": "Phone access is off. Start the app with START FX-TRADING JOURNAL PHONE.bat."}, status_code=403)
        if not path.startswith("/api/"):
            return await call_next(request)  # the app's own files (no data) are public on the home network
        from . import auth  # local import: auth imports this module
        if path in ("/api/phone/login", "/api/phone/session") or path.startswith("/api/auth/"):
            return await call_next(request)
        login_on = auth.enabled()
        if path.startswith("/api/phone/"):
            return JSONResponse({"detail": "This can only be done on the computer itself."}, status_code=403)
        if not login_on and not valid_token(request.cookies.get(COOKIE)):
            return JSONResponse({"detail": {"code": "pin_required", "message": "Enter the phone PIN."}}, status_code=401)
        if request.method not in ("GET", "HEAD", "OPTIONS") and not (request.method == "PUT" and path == "/api/preferences/scope"):  # choosing which account to view is not a data change
            return JSONResponse({"detail": "Phone view is read-only. Make changes on your computer."}, status_code=403)
        return await call_next(request)


router = APIRouter(prefix="/api/phone", tags=["phone"])


@router.get("/session")
def session(request: Request) -> dict:
    host = request.client.host if request.client else None
    local = is_local_host(host)
    return {"local": local, "lan_mode": config.LAN_MODE, "authenticated": local or valid_token(request.cookies.get(COOKIE))}


class LoginIn(BaseModel):
    pin: str = Field(max_length=12)


@router.post("/login")
def login(p: LoginIn, request: Request, response: Response) -> dict:
    ip = request.client.host if request.client else "?"
    wait = locked(ip)
    if wait:
        raise HTTPException(429, f"Too many wrong PINs. Try again in {wait // 60 + 1} minute(s).")
    if not hmac.compare_digest(p.pin.strip(), pin()):
        _fails.setdefault(ip, []).append(time.time())
        raise HTTPException(401, "Wrong PIN.")
    _fails.pop(ip, None)
    response.set_cookie(COOKIE, make_token(), max_age=60 * 60 * 24 * 90, httponly=True, samesite="lax", path="/")
    return {"ok": True}


@router.post("/logout")
def logout(response: Response) -> dict:
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


def _lan_ips() -> list[str]:
    import socket
    ips: set[str] = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ip = info[4][0]
            if not ip.startswith("127."):
                ips.add(ip)
    except OSError:
        pass
    try:  # the address used for the default route (no packet is sent)
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("10.255.255.255", 1))
        ips.add(s.getsockname()[0])
        s.close()
    except OSError:
        pass
    return sorted(i for i in ips if not i.startswith("127."))


@router.get("/info")
def info(request: Request) -> dict:
    """Shown on the computer only: the PIN and the addresses to open on the phone."""
    host = request.client.host if request.client else None
    if not is_local_host(host):
        raise HTTPException(403, "This can only be done on the computer itself.")
    return {"lan_mode": config.LAN_MODE, "pin": pin(), "urls": [f"http://{ip}:{config.PORT}" for ip in _lan_ips()]}


@router.post("/rotate")
def rotate(request: Request) -> dict:
    host = request.client.host if request.client else None
    if not is_local_host(host):
        raise HTTPException(403, "This can only be done on the computer itself.")
    return {"pin": rotate_pin(), "note": "All phones are signed out. Use the new PIN."}
