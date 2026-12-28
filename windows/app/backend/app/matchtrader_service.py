"""Read-only official Match-Trader Trader API. Credentials stay in the OS keyring."""
import hashlib
import json
import math
import re
import threading
from datetime import datetime, timedelta, timezone
import httpx
from sqlalchemy import select
from . import database, models
from .providers import credential_manager as creds

BASE = "https://trader-api.match-trader.com"
lock = threading.RLock()
stop_event = threading.Event()
worker = None

class Error(Exception): pass

def number(v):
    if isinstance(v, bool): raise Error("Invalid numeric value from broker.")
    try: n = float(v)
    except (ValueError, TypeError): raise Error("Missing numeric value from broker.") from None
    if not math.isfinite(n): raise Error("Invalid numeric value from broker.")
    return n

def stamp(v):
    try: return datetime.fromtimestamp(number(v)/1000, timezone.utc)
    except (ValueError, OverflowError, OSError): raise Error("Invalid broker timestamp.") from None

def ident(profile, platform):
    login = str(profile.get("login") or "")
    url = platform.get("platformUrl")
    created = profile.get("createTime")
    if not login or not isinstance(url, str) or not url.startswith("https://") or not created:
        raise Error("Broker did not provide a complete account identity.")
    return "matchtrader|" + hashlib.sha256(json.dumps([url.rstrip("/").lower(), login, int(number(created))]).encode()).hexdigest()

def key(a): return "match-" + a.identity_key.split("|",1)[1]

def validate_token(token):
    if not isinstance(token,str) or not 20 <= len(token) <= 16000 or not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+",token):
        raise Error("Enter the account Trader API JWT token, not your password.")

def read(token, days, since=None):
    validate_token(token)
    deadline = datetime.now(timezone.utc)
    start = deadline - timedelta(days=days) if since is None else min(deadline, since - timedelta(days=1))
    budget = 22
    with httpx.Client(base_url=BASE, headers={"Authorization":"Bearer "+token, "Accept":"application/json"}, timeout=15, follow_redirects=False, trust_env=False) as c:
        def get(path, params=None):
            nonlocal budget
            budget -= 1
            if budget < 0: raise Error("History is very large. Select a shorter import period.")
            try: r=c.get("/v1/"+path,params=params)
            except httpx.HTTPError: raise Error("Cannot reach Match-Trader. Check internet and retry.") from None
            if r.status_code==401: raise Error("Token expired, revoked or invalid. Create a new token.")
            if r.status_code==403: raise Error("Broker API access or read permission is not enabled.")
            if r.status_code==429: raise Error("Broker rate limit reached. Wait before retrying.")
            if r.status_code!=200: raise Error("Match-Trader returned an unsuccessful response.")
            try:
                data=r.json()
                if not isinstance(data,dict): raise ValueError()
                return data
            except ValueError: raise Error("Unexpected response from Match-Trader.") from None
        p=get("account"); platform=get("platform-details")
        identity=ident(p,platform)
        if p.get("currency")!="USD": raise Error("This journal currently imports USD accounts only.")
        raw=get("account-summary")
        summary={k:number(raw.get(k)) for k in ("balance","equity","profit","margin","freeFunds")}
        def rows(path,k,params=None):
            data=get(path,params).get(k)
            if not isinstance(data,list) or any(not isinstance(t,dict) for t in data): raise Error("Incomplete broker position data.")
            return data
        def convert(t,closed):
            side=str(t.get("side","")).upper()
            symbol=str(t.get("symbol") or "")
            uid=str(t.get("uid" if closed else "id") or "")
            if not uid or not symbol or len(symbol)>30 or side not in ("BUY","SELL"): raise Error("Incomplete broker position identity.")
            out=dict(uid=uid,symbol=symbol,direction=side,lot_size=number(t.get("volume")),entry_price=number(t.get("openPrice")),entry_time=stamp(t.get("openTime")).isoformat(),net_pl=number(t.get("netProfit")),gross_pl=number(t.get("profit")),commission=number(t.get("commission")),swap=number(t.get("swap")))
            for field,remote in (("stop_loss","slPrice"),("take_profit","tpPrice")):
                out[field]=number(t[remote]) if t.get(remote) not in (None,0) else None
            if closed: out.update(exit_time=stamp(t.get("closeTime")).isoformat(),exit_price=number(t.get("closePrice")))
            else: out["current_price"]=number(t.get("currentPrice"))
            return out
        positions=[convert(t,False) for t in rows("positions","positions")]
        def history(lo,hi):
            batch=rows("closed-positions","closedPositions",{"from":lo,"to":hi,"limit":500})
            if len(batch)>=500:
                if lo>=hi: raise Error("Too many trades in one instant; cannot safely import.")
                mid=(lo+hi)//2
                return history(lo,mid)+history(mid+1,hi)
            return [convert(t,True) for t in batch]
        closed={t["uid"]:t for t in history(int(start.timestamp()*1000),int(deadline.timestamp()*1000))}
    return dict(identity=identity,login=str(p["login"]),broker=str(platform.get("brokerName") or "Match-Trader")[:80],server=str(platform["platformUrl"])[:120],account_type=str(p.get("accountType") or "Unknown"),currency="USD",summary=summary,positions=positions,closed=list(closed.values()),at=deadline.isoformat())

def status(db):
    out=[]
    for a in db.scalars(select(models.Account).where(models.Account.provider=="matchtrader")).all():
        meta=json.loads(a.provider_meta or "{}")
        out.append(dict(id=a.id,name=a.name,broker=a.broker,server=a.server,status=a.connection_status,error=a.sync_error,at=a.last_sync_at.isoformat() if a.last_sync_at else None, **meta))
    return out

def apply(db,a,data):
    if a.identity_key!=data["identity"]: raise Error("Token belongs to a different account.")
    at=datetime.fromisoformat(data["at"])
    existing={t.external_id:t for t in db.scalars(select(models.Trade).where(models.Trade.account_id==a.id,models.Trade.source=="matchtrader")).all()}
    imported=0
    for row in data["closed"]:
        uid=hashlib.sha256(row["uid"].encode()).hexdigest()
        t=existing.get(uid)
        if t is None:
            t=models.Trade(account_id=a.id,source="matchtrader",external_id=uid)
            db.add(t); imported+=1
        for k,v in row.items():
            if k=="uid": continue
            setattr(t,k,datetime.fromisoformat(v) if k in ("entry_time","exit_time") else v)
    if not a.balance_calibrated:
        a.starting_balance=data["summary"]["balance"]-sum(t["net_pl"] for t in data["closed"])
        a.balance_calibrated=True
    a.connection_status="connected"; a.last_sync_at=at; a.sync_checkpoint=at; a.sync_error=None; a.sync_failures=0
    a.provider_meta=json.dumps({k:data[k] for k in ("login","summary","positions")})
    def setting(k,v):
        s=db.get(models.AppSetting,k)
        if s: s.value=v
        else: db.add(models.AppSetting(key=k,value=v))
    s=data["summary"]
    setting(f"snapshot.{a.id}",json.dumps(dict(balance=s["balance"],equity=s["equity"],floating=s["profit"],open_positions=len(data["positions"]),source="matchtrader",at=data["at"])))
    from .mt5_settings import last_sync_key
    setting(last_sync_key(a.id),data["at"])
    db.commit()
    return imported

def connect(db, token, days):
    with lock:
        data=read(token,days)
        a=db.scalar(select(models.Account).where(models.Account.identity_key==data["identity"]))
        if a is None:
            name=(data["broker"]+" · "+data["login"])[:105]+" · "+data["identity"][-6:]
            a=models.Account(name=name,broker=data["broker"],server=data["server"],account_type=data["account_type"],platform="Match-Trader",provider="matchtrader",identity_key=data["identity"],currency="USD",auto_created=True)
            db.add(a); db.flush()
        try:
            if not creds.store.available(): raise Error("Windows secure credential storage is unavailable.")
            old=creds.store.get(key(a))
            creds.store.set(key(a),token)
        except Exception: raise Error("Could not save token in Windows Credential Manager.") from None
        try: return apply(db,a,data)
        except Exception:
            if old: creds.store.set(key(a),old)
            else: creds.store.delete(key(a))
            raise

def sync(db,id,days=None):
    with lock:
        a=db.get(models.Account,id)
        if not a or a.provider!="matchtrader": raise Error("Account not found.")
        if a.connection_status=="disconnected": raise Error("Reconnect with a Trader API token first.")
        token=creds.get_secret(key(a))
        try:
            if not token: raise Error("Saved token unavailable. Reconnect.")
            since=a.sync_checkpoint
            if since and since.tzinfo is None: since=since.replace(tzinfo=timezone.utc)
            return apply(db,a,read(token,days or 30,None if days else since))
        except Error as e:
            db.rollback()
            a=db.get(models.Account,id)
            a.connection_status="error"; a.sync_error=str(e); a.sync_failures+=1; db.commit()
            raise

def disconnect(db,id):
    with lock:
        a=db.get(models.Account,id)
        if not a or a.provider!="matchtrader": raise Error("Account not found.")
        try:
            if not creds.store.available(): raise Error("Secure credential storage unavailable.")
            creds.store.delete(key(a))
            if creds.store.get(key(a)): raise Error("Could not remove saved credential.")
        except Exception: raise Error("Could not remove saved credential.") from None
        a.connection_status="disconnected"; a.sync_error=None; db.commit()

def start():
    global worker
    if worker and worker.is_alive(): return
    stop_event.clear()
    def run():
        while not stop_event.wait(90):
            try:
                with database.SessionLocal() as db:
                    ids=list(db.scalars(select(models.Account.id).where(models.Account.provider=="matchtrader",models.Account.connection_status=="connected")))
                for id in ids:
                    if stop_event.is_set(): return
                    try:
                        with database.SessionLocal() as db: sync(db,id)
                    except Exception: pass
            except Exception: pass
    worker=threading.Thread(target=run,daemon=True,name="matchtrader-sync"); worker.start()

def stop(): stop_event.set()
