"""Read-only conditional market research, never an order or price simulator."""
from math import isfinite, ceil, floor
from datetime import datetime, timezone
from .mt5_client import Mt5Error, get_gateway

FRAMES={"5":("M5",300,"15"),"15":("M15",900,"60"),"60":("H1",3600,"240"),"240":("H4",14400,"D"),"D":("D1",86400,"W"),"W":("W1",604800,None)}
MAX_TICK_AGE=120

def stamp(t):
    return datetime.fromtimestamp(t,timezone.utc).isoformat()

def _number(value):
    try:
        n=float(value)
        return n if isfinite(n) else None
    except (TypeError,ValueError,OverflowError):
        return None

def normalize(rows, seconds, now):
    result=[]
    for raw in rows or []:
        try:
            t,o,h,l,c=(_number(raw[k]) for k in ("time","open","high","low","close"))
        except (TypeError,KeyError):
            raise ValueError("Incomplete broker candle history.") from None
        if None in (t,o,h,l,c) or t<=0 or min(o,h,l,c)<=0 or h<max(o,c,l) or l>min(o,c,h):
            raise ValueError("Invalid broker candle history.")
        if t+seconds>now+1: continue # never use a forming candle
        result.append({"time":int(t),"open":o,"high":h,"low":l,"close":c})
    result.sort(key=lambda r:r["time"])
    if len(result)<60 or len({r["time"] for r in result})!=len(result):
        raise ValueError("At least 60 distinct closed candles are needed. Open the symbol in MT5 and load more history.")
    return result

def ema(values,n):
    v=sum(values[:n])/n
    a=2/(n+1)
    for x in values[n:]:v+=a*(x-v)
    return v

def indicators(rows):
    values=[r["close"] for r in rows]
    fast,slow=ema(values,20),ema(values,50)
    tr=[max(r["high"]-r["low"],abs(r["high"]-p["close"]),abs(r["low"]-p["close"])) for p,r in zip(rows,rows[1:])]
    atr=sum(tr[-14:])/14
    delta=[b-a for a,b in zip(values,values[1:])][-14:]
    gain=sum(max(0,v) for v in delta);loss=sum(max(0,-v) for v in delta)
    rsi=100*gain/(gain+loss) if gain+loss else 50
    trend="bullish" if values[-1]>fast>slow else "bearish" if values[-1]<fast<slow else "mixed"
    return {"ema20":fast,"ema50":slow,"atr14":atr,"rsi14":rsi,"trend":trend,
            "resistance":max(r["high"] for r in rows[-20:]),"support":min(r["low"] for r in rows[-20:])}

def evaluate(symbol,frame,tick,spec,rows,higher_rows,now):
    label,seconds,higher=FRAMES[frame];hlabel,hseconds,_=FRAMES[higher]
    rows=normalize(rows,seconds,now);higher_rows=normalize(higher_rows,hseconds,now)
    readings=indicators(rows);confirmation=indicators(higher_rows)
    bid,ask,t=(_number(tick.get(k)) for k in ("bid","ask","time"))
    step=_number(spec.get("trade_tick_size"));point=_number(spec.get("point"))
    digits=spec.get("digits")
    if not isinstance(digits,int) or not 0<=digits<=10 or not step or step<=0 or not point or point<=0:
        raise ValueError("Broker tick size or price precision is unavailable.")
    if None in (bid,ask,t) or not 0<bid<=ask or not 0<t<=now+5:
        raise ValueError("Broker did not return a valid bid/ask and quote timestamp.")
    qage=max(0,now-t);spread=ask-bid;atr=readings["atr14"]
    fresh=qage<=MAX_TICK_AGE and now-(rows[-1]["time"]+seconds)<=seconds*2 and now-(higher_rows[-1]["time"]+hseconds)<=hseconds*2
    status="wait";reasons=[];setup=None
    if not fresh:reasons.append("Quote or closed-candle history is stale; no setup is generated.")
    elif atr<=0 or spread>atr*.2:reasons.append("Spread is too large relative to recent volatility, or ATR is zero.")
    elif readings["trend"]=="mixed" or readings["trend"]!=confirmation["trend"]:
        reasons.append("EMA trend and higher-timeframe trend do not align.")
    else:
        up=readings["trend"]=="bullish"
        momentum=readings["rsi14"]
        if not (52<=momentum<=75 if up else 25<=momentum<=48):
            reasons.append("Recent momentum is outside the strategy's specified range.")
        else:
            # Prior twenty closed candles mark the breakout range. Price must not have
            # already breached the trigger; no chasing or immediate market order.
            direction=1 if up else -1
            raw=readings["resistance"]+atr*.1 if up else readings["support"]-atr*.1
            round_up=lambda n:round(ceil(n/step-1e-9)*step,digits)
            round_down=lambda n:round(floor(n/step+1e-9)*step,digits)
            entry=round_up(raw) if up else round_down(raw)
            distance=direction*(entry-(ask if up else bid))
            if distance<=0 or distance>2*atr:
                reasons.append("Trigger has already been passed or is more than two ATR away; do not chase.")
            else:
                stop=round_down(entry-1.5*atr) if up else round_up(entry+1.5*atr)
                risk=abs(entry-stop)
                target=round_up(entry+2*risk) if up else round_down(entry-2*risk)
                if min(entry,stop,target)>0 and risk>0 and direction*(target-entry)>0:
                    status="candidate"
                    setup={"direction":"LONG" if up else "SHORT","trigger":entry,"invalidation":stop,"objective":target,
                           "reward_risk":round(abs(target-entry)/risk,2),
                           "condition":"A new closed "+label+" candle must confirm beyond the trigger. Re-scan and verify spread, news and account rules before any decision.",
                           "expiry":"Illustrative levels are tied to this snapshot; expire after 120 seconds unless rescanned. No executable order."}
                    reasons.append("Both timeframe trends align; momentum, spread and distance filters passed.")
                else:reasons.append("Price precision did not permit a valid scenario.")
    return {"symbol":symbol,"timeframe":label,"confirmation_timeframe":hlabel,"source":"Connected MT5 broker feed",
            "captured_at":stamp(now),"quote_at":stamp(t),"quote_age_seconds":round(qage,1),"fresh":fresh,
            "last_closed_at":stamp(rows[-1]["time"]+seconds),"higher_closed_at":stamp(higher_rows[-1]["time"]+hseconds),
            "bid":bid,"ask":ask,"spread":spread,"digits":digits,"readings":readings,"confirmation":confirmation,
            "bars_used":len(rows),"higher_bars_used":len(higher_rows),"status":status,"reasons":reasons,"setup":setup,
            "series":[{"time":stamp(r["time"]),"close":r["close"]} for r in rows[-48:]],
            "method":"Two-timeframe EMA 20/50 alignment; 14-period simple RSI and ATR; 20-bar breakout; 1.5 ATR invalidation; 2R objective. Unbacktested research rule; not a probability estimate."}

def scan(account,symbol,frame):
    if frame not in FRAMES or FRAMES[frame][2] is None:raise ValueError("Unsupported timeframe.")
    gw=get_gateway()
    if getattr(gw,"simulated",True) or not gw.is_connected():raise ValueError("Connect a real MT5 terminal on Windows. Simulated feeds are not accepted.")
    if not account.mt5_login or not account.server:raise ValueError("Select the matching synced MT5 account.")
    result=gw.market_history(symbol,frame,FRAMES[frame][2],account.mt5_login,account.server)
    if not result:raise ValueError("Market data unavailable. Open the exact broker symbol in MT5 Market Watch, then retry.")
    return evaluate(symbol,frame,result["tick"],result["spec"],result["rows"],result["higher_rows"],datetime.now(timezone.utc).timestamp())
