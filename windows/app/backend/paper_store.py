"""Separate, local-only PAPER journal. Never imports broker clients or trades database."""
import json, os, tempfile, threading
from pathlib import Path
_LOCK=threading.Lock()
MAX_BYTES=2_500_000
PLATFORMS={"MT5","Match-Trader","TradeLocker"}
SYMBOLS={"XAUUSD","EURUSD","GBPUSD","BTCUSD","US100"}

def valid_state(s):
    return (isinstance(s,dict) and s.get("schema")==1 and type(s.get("revision")) is int and
            0<=s["revision"]<=2**53-1 and type(s.get("seed")) is int and type(s.get("step")) is int and
            isinstance(s.get("books"),dict) and set(s["books"])==PLATFORMS and
            isinstance(s.get("quotes"),dict) and set(s["quotes"])==SYMBOLS and
            all(isinstance(v,list) and 1<=len(v)<=1440 for v in s["quotes"].values()) and
            all(isinstance(b,dict) and all(isinstance(b.get(k),list) and len(b[k])<=1500 for k in ("positions","pending","closed","events")) and isinstance(b.get("limits"),dict) for b in s["books"].values()))

def get(path):
    if not path.exists(): return None
    if path.stat().st_size>MAX_BYTES: raise ValueError("Practice ledger too large")
    state=json.loads(path.read_text(encoding="utf-8"))
    if not valid_state(state): raise ValueError("Practice ledger invalid")
    return state

def load(path):
    with _LOCK: return get(path)

def save(path,expected,state):
    if type(expected) is not int or not valid_state(state) or state["revision"]!=expected+1:
        raise ValueError("Invalid practice ledger revision")
    data=json.dumps(state,allow_nan=False,separators=(",",":")).encode("utf-8")
    if len(data)>MAX_BYTES: raise ValueError("Practice ledger too large")
    with _LOCK:
        old=get(path)
        if (old["revision"] if old is not None else 0)!=expected: return False
        path.parent.mkdir(parents=True,exist_ok=True)
        fd,name=tempfile.mkstemp(prefix="paper-",suffix=".tmp",dir=path.parent)
        try:
            with os.fdopen(fd,"wb") as stream:
                stream.write(data);stream.flush();os.fsync(stream.fileno())
            os.replace(name,path)
        finally:
            Path(name).unlink(missing_ok=True)
        return True
