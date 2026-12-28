"""Optional app login (username + password), for the computer AND the phone.

* Off until you create a login in Settings (existing installs keep working unchanged).
* The password is never stored: only a salted scrypt hash, in your local database.
* Signing in sets an HttpOnly cookie signed with a secret kept in your data folder. Changing the password signs everyone out.
* 5 wrong attempts from one address lock it for 5 minutes.
* Forgot it? On the computer run `npm run auth:reset` (needs access to your files, so only you).
When login is ON it replaces the phone PIN: phones sign in with the same username and password (still read-only).
"""
import base64
import hashlib
import hmac
import secrets
import time

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

from . import database, phone_access, settings_store

COOKIE = "sivaaho_session"
K_USER, K_HASH = "auth.username", "auth.hash"
MAX_FAILS, LOCK_SECONDS = 5, 300
DAY = 86400
_fails: dict[str, list[float]] = {}


# ---------------------------------------------------------------- password hashing
def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    h = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(h).decode()


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt_b, h_b = stored.split("$")
        salt, want = base64.b64decode(salt_b), base64.b64decode(h_b)
        got = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)
        return hmac.compare_digest(got, want)
    except (ValueError, TypeError):
        return False


def check_password_strength(pw: str) -> str | None:
    if len(pw) < 8:
        return "Use at least 8 characters."
    if pw.lower() in {"password", "12345678", "qwertyui", "sivaaho1"} or len(set(pw)) < 4:
        return "That password is too easy to guess. Mix letters, numbers and symbols."
    return None


# ---------------------------------------------------------------- stored login
def _read() -> tuple[str, str] | None:
    db = database.SessionLocal()
    try:
        u, h = settings_store.get_setting(db, K_USER), settings_store.get_setting(db, K_HASH)
        return (u, h) if u and h else None
    except Exception:  # database not ready yet: behave as "no login"
        return None
    finally:
        db.close()


def enabled() -> bool:
    return _read() is not None


def _secret() -> bytes:
    f = phone_access._file("auth_secret.txt")
    if not f.exists():
        f.write_text(secrets.token_hex(32))
    return f.read_text().strip().encode()


def make_session(user: str, stored_hash: str, days: int | None) -> str:
    exp = int(time.time()) + (days or 1) * DAY
    body = f"{user}|{exp}|{'p' if days else 's'}"
    sig = hmac.new(_secret(), (body + "|" + stored_hash[-24:]).encode(), hashlib.sha256).hexdigest()
    return base64.urlsafe_b64encode(body.encode()).decode() + "." + sig


def session_user(token: str | None) -> str | None:
    cur = _read()
    if not token or cur is None or "." not in token:
        return None
    try:
        b64, sig = token.split(".", 1)
        body = base64.urlsafe_b64decode(b64.encode()).decode()
        user, exp, _ = body.split("|")
        want = hmac.new(_secret(), (body + "|" + cur[1][-24:]).encode(), hashlib.sha256).hexdigest()
        if hmac.compare_digest(sig, want) and user == cur[0] and int(exp) > time.time():
            return user
    except (ValueError, TypeError):
        return None
    return None


def locked(ip: str) -> int:
    now = time.time()
    recent = [t for t in _fails.get(ip, []) if now - t < LOCK_SECONDS]
    _fails[ip] = recent
    return int(LOCK_SECONDS - (now - recent[0])) if len(recent) >= MAX_FAILS else 0


# ---------------------------------------------------------------- middleware
OPEN_PATHS = {"/api/auth/state", "/api/auth/login", "/api/phone/session", "/api/sync/export"}  # export has its own bearer token


class AuthGuard(BaseHTTPMiddleware):
    """When login is ON, every data request needs a valid session cookie (computer and phone alike)."""

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if not path.startswith("/api/") or path in OPEN_PATHS or request.method == "OPTIONS":
            return await call_next(request)
        if not enabled():
            return await call_next(request)
        if session_user(request.cookies.get(COOKIE)):
            return await call_next(request)
        return JSONResponse({"detail": {"code": "login_required", "message": "Please sign in."}}, status_code=401)


router = APIRouter(prefix="/api/auth", tags=["auth"])


def _ip(request: Request) -> str:
    return request.client.host if request.client else "?"


@router.get("/state")
def state(request: Request) -> dict:
    cur = _read()
    user = session_user(request.cookies.get(COOKIE)) if cur else None
    return {"enabled": cur is not None, "authenticated": cur is None or user is not None, "username": user,
            "local": phone_access.is_local_host(_ip(request))}


class LoginIn(BaseModel):
    username: str = Field(max_length=60)
    password: str = Field(max_length=200)
    keep: bool = True


@router.post("/login")
def login(p: LoginIn, request: Request, response: Response) -> dict:
    cur = _read()
    if cur is None:
        raise HTTPException(400, "Login is not turned on. Create a login in Settings first.")
    ip = _ip(request)
    wait = locked(ip)
    if wait:
        raise HTTPException(429, f"Too many wrong attempts. Try again in {wait // 60 + 1} minute(s).")
    ok_user = hmac.compare_digest(p.username.strip().lower(), cur[0].lower())
    ok_pw = verify_password(p.password, cur[1])  # always hashed, so timing does not reveal the username
    if not (ok_user and ok_pw):
        _fails.setdefault(ip, []).append(time.time())
        raise HTTPException(401, "Wrong username or password.")
    _fails.pop(ip, None)
    tok = make_session(cur[0], cur[1], 30 if p.keep else None)
    response.set_cookie(COOKIE, tok, max_age=30 * DAY if p.keep else None, httponly=True, samesite="lax", path="/")
    return {"ok": True, "username": cur[0]}


@router.post("/logout")
def logout(response: Response) -> dict:
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


class SetupIn(BaseModel):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9._@-]+$")
    password: str = Field(max_length=200)


def _computer_only(request: Request) -> None:
    if not phone_access.is_local_host(_ip(request)):
        raise HTTPException(403, "This can only be done on the computer itself.")


@router.post("/setup")
def setup(p: SetupIn, request: Request, response: Response) -> dict:
    """Turn login on. Only on the computer, and only when no login exists yet."""
    _computer_only(request)
    if enabled():
        raise HTTPException(409, "A login already exists. Change the password instead.")
    weak = check_password_strength(p.password)
    if weak:
        raise HTTPException(400, weak)
    db = database.SessionLocal()
    try:
        settings_store.set_setting(db, K_USER, p.username.strip())
        settings_store.set_setting(db, K_HASH, hash_password(p.password))
    finally:
        db.close()
    cur = _read()
    response.set_cookie(COOKIE, make_session(cur[0], cur[1], 30), max_age=30 * DAY, httponly=True, samesite="lax", path="/")
    return {"ok": True, "username": cur[0]}


class ChangeIn(BaseModel):
    current: str = Field(max_length=200)
    new: str = Field(max_length=200)


@router.post("/change-password")
def change_password(p: ChangeIn, request: Request, response: Response) -> dict:
    _computer_only(request)
    cur = _read()
    if cur is None:
        raise HTTPException(400, "Login is not turned on.")
    if not verify_password(p.current, cur[1]):
        raise HTTPException(401, "Your current password is wrong.")
    weak = check_password_strength(p.new)
    if weak:
        raise HTTPException(400, weak)
    db = database.SessionLocal()
    try:
        settings_store.set_setting(db, K_HASH, hash_password(p.new))
    finally:
        db.close()
    cur = _read()
    response.set_cookie(COOKIE, make_session(cur[0], cur[1], 30), max_age=30 * DAY, httponly=True, samesite="lax", path="/")
    return {"ok": True, "note": "Every other device was signed out."}


class DisableIn(BaseModel):
    password: str = Field(max_length=200)


@router.post("/disable")
def disable(p: DisableIn, request: Request, response: Response) -> dict:
    _computer_only(request)
    cur = _read()
    if cur is None:
        return {"ok": True}
    if not verify_password(p.password, cur[1]):
        raise HTTPException(401, "Wrong password.")
    db = database.SessionLocal()
    try:
        settings_store.delete_setting(db, K_USER)
        settings_store.delete_setting(db, K_HASH)
    finally:
        db.close()
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}
