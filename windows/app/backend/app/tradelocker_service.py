"""TradeLocker connection, live snapshot and closed-trade import for the journal.

Honest limits (shown in the UI too):
  * TradeLocker's history is a list of ORDERS. We rebuild one journal trade per fully closed position.
  * It has no profit per trade and no contract size. Profit is only filled in when YOU typed the contract value of
    that symbol (money per 1.00 price move per 1 lot). Otherwise the trade is imported without profit and flagged.
  * Commission and swap are not in the order history, so they are 0 (edit a trade to add them).
Passwords are never written to the database: they go to the Windows Credential Manager (keyring) only when you tick
"Remember", otherwise they are used once to sign in and forgotten. Session tokens live in memory only.
"""
import json
import logging
import re
import time
from datetime import datetime, timedelta, timezone

from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import account_service, models
from .notification_service import notify
from .settings_store import get_setting, set_setting
from .tradelocker_client import TradeLockerClient, TradeLockerError
from .trade_rules import prepare, session_for
from .trade_schemas import TradeCreate

log = logging.getLogger(__name__)
K_PROFILE = "tradelocker.profile"
SERVICE = "SIVAAHO-TradeLocker"
EPS = 1e-6
WINDOW_DAYS = 7
SLEEP = 0.3  # seconds between history requests (tests set 0)


# ------------------------------------------------------------------ password storage (never the database)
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


secret_store = KeyringStore()


def set_secret_store(s) -> None:  # tests use an in-memory store
    global secret_store
    secret_store = s


# ------------------------------------------------------------------ runtime state (one user, one session)
class _Runtime:
    def __init__(self) -> None:
        self.client: TradeLockerClient | None = None
        self.accounts: list[dict] = []
        self.selected: dict | None = None
        self.journal_id: int | None = None
        self.error: str | None = None
        self.user_disconnected = False
        self.last_auto_try = 0.0
        self.live_cache: tuple[float, dict] | None = None


rt = _Runtime()
client_factory = TradeLockerClient  # tests replace this to inject a fake transport


def reset() -> None:
    global rt
    rt = _Runtime()


def read_profile(db: Session) -> dict | None:
    raw = get_setting(db, K_PROFILE, "") or ""
    try:
        return json.loads(raw) if raw else None
    except ValueError:
        return None


def _secret_name(p: dict) -> str:
    return f"{p['email']}|{p['server']}|{p['environment']}"


# ------------------------------------------------------------------ connect
def connect(db: Session, email: str, password: str, server: str, environment: str, remember: bool, base_url: str | None = None) -> dict:
    email, server = email.strip(), server.strip()
    if not email or not password or not server:
        raise TradeLockerError("Enter your TradeLocker email, password and server name.", "auth")
    client = client_factory(environment, base_url) if base_url else client_factory(environment)
    client.login(email, password, server)
    accounts = client.accounts()
    if not accounts:
        raise TradeLockerError("Signed in, but TradeLocker lists no trading accounts for this login.", "data")
    profile = {"email": email, "server": server, "environment": environment, "base_url": base_url or "", "remember": False}
    if remember:
        if not secret_store.available():
            raise TradeLockerError("Remembering the password needs the Windows Credential Manager (python package “keyring”). "
                                   "Run npm run backend:setup, or untick Remember and type the password each time.", "blocked")
        secret_store.set(_secret_name(profile), password)
        profile["remember"] = True
    else:
        secret_store.delete(_secret_name(profile))
    set_setting(db, K_PROFILE, json.dumps(profile))
    rt.client, rt.accounts, rt.error, rt.user_disconnected, rt.live_cache = client, accounts, None, False, None
    prior = (profile.get("selected") or {})
    chosen = accounts[0] if len(accounts) == 1 else next((a for a in accounts if str(a["id"]) == str(prior.get("id"))), None)
    if chosen is not None:
        select_account(db, int(chosen["id"]))
    else:
        rt.selected = None
    return status(db)


def select_account(db: Session, account_id: int) -> dict:
    if rt.client is None or not rt.client.signed_in:
        raise TradeLockerError("Not signed in to TradeLocker.", "auth")
    acc = next((a for a in rt.accounts if int(a["id"]) == int(account_id)), None)
    if acc is None:
        raise TradeLockerError("That account is not in your TradeLocker login.", "data")
    rt.client.select(int(acc["id"]), int(acc["accNum"]))
    rt.selected, rt.live_cache = acc, None
    profile = read_profile(db) or {}
    rt.journal_id = upsert_account(db, profile.get("server", ""), acc).id
    notify(db, "tradelocker_connected", "TradeLocker connected", f"{profile.get('server','')} · account {acc['id']} ({acc.get('currency','')})", "success", "tradelocker")
    return status(db)


def disconnect(db: Session, forget: bool = False) -> dict:
    p = read_profile(db)
    if rt.client:
        rt.client.sign_out()
    rt.client, rt.selected, rt.accounts, rt.live_cache = None, None, [], None
    rt.user_disconnected = True
    if p and forget:
        secret_store.delete(_secret_name(p))
        set_setting(db, K_PROFILE, "")
    return status(db)


def ensure_connected(db: Session) -> None:
    """Silently sign in again with a remembered password (never after you pressed Disconnect)."""
    if rt.client and rt.client.signed_in or rt.user_disconnected:
        return
    p = read_profile(db)
    if not p or not p.get("remember") or time.monotonic() - rt.last_auto_try < 30:
        return
    rt.last_auto_try = time.monotonic()
    try:
        pw = secret_store.get(_secret_name(p))
        if not pw:
            return
        connect(db, p["email"], pw, p["server"], p["environment"], True, p.get("base_url") or None)
    except TradeLockerError as exc:
        rt.error = exc.message
    except Exception:  # a broken keyring must never break the app
        log.exception("TradeLocker auto-connect failed")


def status(db: Session) -> dict:
    p = read_profile(db)
    return {
        "keyring_available": secret_store.available(),
        "connected": bool(rt.client and rt.client.signed_in and rt.selected),
        "signed_in": bool(rt.client and rt.client.signed_in),
        "profile": {k: p[k] for k in ("email", "server", "environment", "remember")} if p else None,
        "accounts": [{"id": a["id"], "acc_num": a.get("accNum"), "name": a.get("name"), "currency": a.get("currency"), "balance": a.get("accountBalance")} for a in rt.accounts],
        "selected": ({"id": rt.selected["id"], "acc_num": rt.selected.get("accNum"), "currency": rt.selected.get("currency")} if rt.selected else None),
        "journal_account_id": rt.journal_id,
        "error": rt.error,
    }


# ------------------------------------------------------------------ journal account
def upsert_account(db: Session, server: str, acc: dict) -> models.Account:
    key = f"tradelocker.link.{server}|{acc['id']}"
    linked = get_setting(db, key, "")
    account = db.get(models.Account, int(linked)) if linked and linked.isdigit() else None
    firm = account_service.detect_firm("", f"{server} {acc.get('name','')}")
    if account is None:
        account = models.Account(
            name=account_service._unique_name(db, f"{server or 'TradeLocker'} - {acc['id']}"), broker=server, server=server,
            account_type="", platform="TradeLocker", mt5_login=None, currency=acc.get("currency") or "USD",
            starting_balance=0.0, firm=firm[0] if firm else None, auto_created=True,
        )
        db.add(account)
        db.commit()
        set_setting(db, key, str(account.id))
    return account


# ------------------------------------------------------------------ live snapshot (read-only)
def live(db: Session) -> dict:
    ensure_connected(db)
    base = {"connected": False, "error": rt.error}
    if not (rt.client and rt.client.signed_in and rt.selected):
        return base
    if rt.live_cache and time.monotonic() - rt.live_cache[0] < 4:
        return rt.live_cache[1]
    try:
        state = rt.client.state()
        positions = rt.client.positions()
        names = rt.client.instruments()
    except TradeLockerError as exc:
        rt.error = exc.message
        if exc.kind == "auth":
            rt.client.sign_out()
        return {"connected": False, "error": exc.message}
    rt.error = None
    pos = [{
        "id": p.get("id"), "symbol": names.get(int(p.get("tradableInstrumentId") or 0), str(p.get("tradableInstrumentId"))),
        "side": str(p.get("side", "")).upper(), "qty": p.get("qty"), "avg_price": p.get("avgPrice"),
        "unrealized_pl": p.get("unrealizedPl"), "opened_at": _ms_iso(p.get("openDate")),
    } for p in positions]
    balance = state.get("balance", rt.selected.get("accountBalance"))
    equity = state.get("projectedBalance")
    out = {
        "connected": True, "error": None, "currency": rt.selected.get("currency"),
        "balance": balance, "equity": equity, "available_funds": state.get("availableFunds"),
        "today_gross": state.get("todayGross"), "today_net": state.get("todayNet"), "today_fees": state.get("todayFees"),
        "today_trades": state.get("todayTradesCount"),
        "floating_pl": round(sum((p["unrealized_pl"] or 0) for p in pos), 2), "positions": pos,
        "server_time": datetime.now(timezone.utc).isoformat(),
    }
    rt.live_cache = (time.monotonic(), out)
    return out


def _ms_iso(ms) -> str | None:
    try:
        return datetime.fromtimestamp(int(ms) / 1000, tz=timezone.utc).isoformat()
    except (TypeError, ValueError, OSError):
        return None


# ------------------------------------------------------------------ contract values (typed by you)
def _mult_key(journal_id: int, symbol: str) -> str:
    return f"tradelocker.mult.{journal_id}.{symbol.upper()}"


def get_multipliers(db: Session, journal_id: int) -> dict[str, float]:
    prefix = f"tradelocker.mult.{journal_id}."
    out = {}
    for row in db.scalars(select(models.AppSetting).where(models.AppSetting.key.like(prefix + "%"))).all():
        try:
            v = float(row.value)
        except ValueError:
            continue
        if v > 0:
            out[row.key[len(prefix):]] = v
    return out


def set_multipliers(db: Session, journal_id: int, values: dict[str, float | None]) -> dict[str, float]:
    for sym, v in values.items():
        if v is not None and not (isinstance(v, (int, float)) and v > 0):
            raise TradeLockerError(f"{sym}: the contract value must be a number above 0, or empty to remove it.", "data")
        set_setting(db, _mult_key(journal_id, sym), "" if v is None else str(v))
    return get_multipliers(db, journal_id)


def gross_from(direction: str, entry: float, exit_: float, qty: float, mult: float | None) -> float | None:
    if mult is None:
        return None
    return round((exit_ - entry) * (1 if direction == "BUY" else -1) * qty * mult, 2)


# ------------------------------------------------------------------ orders -> closed trades
def _f(v) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def _vwap(rows: list[dict]) -> float:
    q = sum(_f(r["filledQty"]) for r in rows)
    return sum(_f(r["avgPrice"]) * _f(r["filledQty"]) for r in rows) / q


def _clean_symbol(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9._#-]", "", name)[:30] or "UNKNOWN"


def build_trades(orders: list[dict], names: dict[int, str]) -> tuple[list[dict], list[dict]]:
    """Group filled orders by position. Returns (closed trades, skipped with reasons)."""
    by_pos: dict[int, list[dict]] = {}
    skipped: list[dict] = []
    for o in orders:
        if _f(o.get("filledQty")) <= 0:
            continue
        pid = int(_f(o.get("positionId")))
        if not pid:
            skipped.append({"order_id": o.get("id"), "reason": "Filled order has no position id, so it cannot be matched to a trade."})
            continue
        by_pos.setdefault(pid, []).append(o)

    out: list[dict] = []
    for pid, group in sorted(by_pos.items()):
        group.sort(key=lambda o: (_f(o.get("lastModified")) or _f(o.get("createdDate")), _f(o.get("id"))))
        side = str(group[0].get("side", "")).lower()
        symbol = _clean_symbol(names.get(int(_f(group[0].get("tradableInstrumentId"))), f"INSTR{int(_f(group[0].get('tradableInstrumentId')))}"))
        opens = [o for o in group if str(o.get("side", "")).lower() == side]
        closes = [o for o in group if str(o.get("side", "")).lower() != side]
        q_open, q_close = sum(_f(o["filledQty"]) for o in opens), sum(_f(o["filledQty"]) for o in closes)
        if not closes or q_close < q_open - EPS:
            skipped.append({"position_id": pid, "symbol": symbol, "status": "open", "reason": "Still open or only partly closed; it imports once fully closed."})
            continue
        if q_close > q_open + EPS:
            skipped.append({"position_id": pid, "symbol": symbol, "reason": "Position was reversed or its opening order is outside the date range. Sync from an earlier date."})
            continue

        def level(o, key, typ):
            v = _f(o.get(key))
            t = str(o.get(typ) or "absolute").lower()
            return v if v > 0 and t in ("absolute", "") else None

        first = opens[0]
        entry_ms = _f(first.get("createdDate")) or _f(first.get("lastModified"))
        exit_ms = max((_f(o.get("lastModified")) or _f(o.get("createdDate"))) for o in closes)
        entry_time = datetime.fromtimestamp(entry_ms / 1000, tz=timezone.utc)
        out.append({
            "position_id": pid, "symbol": symbol,
            "data": {
                "symbol": symbol, "direction": "BUY" if side == "buy" else "SELL",
                "entry_price": round(_vwap(opens), 8), "exit_price": round(_vwap(closes), 8),
                "stop_loss": level(first, "stopLoss", "stopLossType"), "take_profit": level(first, "takeProfit", "takeProfitType"),
                "lot_size": round(q_open, 8), "entry_time": entry_time,
                "exit_time": datetime.fromtimestamp(exit_ms / 1000, tz=timezone.utc),
                "commission": 0.0, "swap": 0.0, "session": session_for(entry_time.hour),
                "notes": f"Imported from TradeLocker (position #{pid}). Commission/swap are not in TradeLocker order history and were left at 0.",
            },
        })
    return out, skipped


# ------------------------------------------------------------------ sync
def run_sync(db: Session, days: int = 90) -> dict:
    ensure_connected(db)
    if not (rt.client and rt.client.signed_in and rt.selected and rt.journal_id):
        raise TradeLockerError("Connect to TradeLocker and choose an account first.", "auth")
    account = db.get(models.Account, rt.journal_id)
    client = rt.client
    now = datetime.now(timezone.utc)
    start = now - timedelta(days=max(1, min(int(days), 730)))
    names = client.instruments()
    limit = client.history_row_limit()
    orders: dict[int, dict] = {}
    warnings: list[str] = []
    cursor = start
    first = True
    while cursor < now:
        end = min(cursor + timedelta(days=WINDOW_DAYS), now)
        if not first:
            time.sleep(SLEEP)  # stay well inside TradeLocker's per-route rate limit
        first = False
        rows = client.orders_history(int(cursor.timestamp() * 1000), int(end.timestamp() * 1000))
        if limit and len(rows) >= limit:
            warnings.append(f"{cursor:%Y-%m-%d} to {end:%Y-%m-%d} returned {len(rows)} orders, TradeLocker's maximum per request, so some may be missing. Sync a shorter period.")
        for r in rows:
            orders[int(_f(r.get("id")))] = r
        cursor = end

    cands, skipped = build_trades(list(orders.values()), names)
    mults = get_multipliers(db, account.id)
    existing = {t.external_id: t for t in db.scalars(select(models.Trade).where(models.Trade.account_id == account.id, models.Trade.external_id.is_not(None))).all()}
    imported, dups, invalid, need = 0, 0, [], set()
    for c in cands:
        ext = f"tl:{c['position_id']}"
        data = dict(c["data"])
        if data["exit_time"] < start:
            continue
        if ext in existing:
            dups += 1
            continue
        data["gross_pl"] = gross_from(data["direction"], data["entry_price"], data["exit_price"], data["lot_size"], mults.get(data["symbol"].upper()))
        unknown_profit = data["gross_pl"] is None
        if unknown_profit:
            need.add(data["symbol"])
            data["notes"] += " Profit not filled in: set the contract value for this symbol on the TradeLocker page."
        trade_in = None
        for attempt in ("as-is", "no-sl-tp"):
            # The journal requires a profit on closed trades. For validation only, use 0 when it is unknown;
            # the stored value stays empty (see below), so nothing is ever invented.
            payload = {"account_id": account.id, **data, "gross_pl": 0.0 if unknown_profit else data["gross_pl"]}
            if attempt == "no-sl-tp":
                payload.update(stop_loss=None, take_profit=None)
                payload["notes"] += " SL/TP were not valid for this direction and were left blank."
            try:
                trade_in = TradeCreate.model_validate(payload)
                break
            except ValidationError as exc:
                err = "; ".join(e["msg"].replace("Value error, ", "") for e in exc.errors())
        if trade_in is None:
            invalid.append({"position_id": c["position_id"], "symbol": c["symbol"], "reason": err})
            continue
        fields = prepare(trade_in.model_dump())
        if unknown_profit:
            fields["gross_pl"] = fields["net_pl"] = None
        db.add(models.Trade(source="tradelocker", external_id=ext, **fields))
        try:
            db.commit()
            imported += 1
            existing[ext] = None  # type: ignore[assignment]
        except IntegrityError:
            db.rollback()
            dups += 1

    recalculated = recalc_missing_profit(db, account.id)
    _calibrate(db, account)
    set_setting(db, f"tradelocker.last_sync.{account.id}", now.isoformat())
    still_open = [s for s in skipped if s.get("status") == "open"]
    other = [s for s in skipped if s.get("status") != "open"] + invalid
    result = {
        "imported": imported, "duplicates_skipped": dups, "still_open": len(still_open), "skipped": other,
        "needs_contract_size": sorted(need), "recalculated": recalculated, "warnings": warnings,
        "range_from": start.isoformat(), "journal_account_id": account.id,
    }
    if imported or recalculated:
        msg = f"Imported {imported} closed trade(s) from TradeLocker."
        if need:
            msg += f" {len(need)} symbol(s) need a contract value for profit: {', '.join(sorted(need))}."
        notify(db, "tradelocker_import", "TradeLocker trades imported", msg, "success" if not need else "warning", "tradelocker")
    return result


def recalc_missing_profit(db: Session, journal_id: int) -> int:
    """Fill profit on TradeLocker trades that have none, using the contract values you typed. Never overwrites a profit."""
    mults = get_multipliers(db, journal_id)
    if not mults:
        return 0
    n = 0
    rows = db.scalars(select(models.Trade).where(models.Trade.account_id == journal_id, models.Trade.source == "tradelocker",
                                                  models.Trade.gross_pl.is_(None), models.Trade.exit_price.is_not(None))).all()
    for t in rows:
        g = gross_from(t.direction, t.entry_price, t.exit_price, t.lot_size, mults.get(t.symbol.upper()))
        if g is not None:
            t.gross_pl = g
            t.net_pl = round(g + t.commission + t.swap, 2)
            n += 1
    if n:
        db.commit()
    return n


def _calibrate(db: Session, account: models.Account) -> None:
    """Once, after the first sync: starting balance = live balance minus the closed profit already in the journal."""
    if account.balance_calibrated or rt.selected is None:
        return
    bal = rt.selected.get("accountBalance")
    if rt.live_cache:
        bal = rt.live_cache[1].get("balance", bal)
    if bal is None:
        return
    if db.scalar(select(func.count()).select_from(models.Trade).where(models.Trade.account_id == account.id, models.Trade.source == "tradelocker", models.Trade.net_pl.is_(None))):
        return  # some profits are unknown, so a calibrated start would be wrong; the user sets the account size instead
    known = db.scalars(select(models.Trade.net_pl).where(models.Trade.account_id == account.id, models.Trade.net_pl.is_not(None), models.Trade.exit_time.is_not(None))).all()
    account.starting_balance = round(float(bal) - sum(known), 2)
    account.balance_calibrated = True
    db.commit()


def symbols_overview(db: Session, journal_id: int) -> list[dict]:
    mults = get_multipliers(db, journal_id)
    rows = db.execute(select(models.Trade.symbol, models.Trade.gross_pl).where(models.Trade.account_id == journal_id, models.Trade.source == "tradelocker")).all()
    seen: dict[str, dict] = {}
    for sym, g in rows:
        d = seen.setdefault(sym, {"symbol": sym, "trades": 0, "missing_profit": 0})
        d["trades"] += 1
        d["missing_profit"] += 1 if g is None else 0
    for sym in mults:
        seen.setdefault(sym, {"symbol": sym, "trades": 0, "missing_profit": 0})
    return sorted(({**d, "contract_value": mults.get(d["symbol"].upper())} for d in seen.values()), key=lambda d: (-d["missing_profit"], d["symbol"]))


def set_starting_balance(db: Session, journal_id: int, value: float) -> float:
    account = db.get(models.Account, journal_id)
    if account is None or not (value >= 0):
        raise TradeLockerError("Type the account size as a number, 0 or more.", "data")
    account.starting_balance = round(float(value), 2)
    account.balance_calibrated = True
    db.commit()
    return account.starting_balance
