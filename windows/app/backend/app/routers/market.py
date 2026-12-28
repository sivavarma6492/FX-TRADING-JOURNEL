"""Authenticated, read-only market snapshots and explicitly requested AI explanation."""
import json
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session
from .. import models, market_service, ai_service, cloud_ai, phone_access
from ..database import get_db
from ..mt5_client import Mt5Error
from ..ollama_client import OllamaError
from ..providers import credential_manager as credentials

router=APIRouter(prefix="/api",tags=["market-research"])
Frame=Literal["5","15","60","240","D"]
SYMBOL=r"^[A-Za-z0-9_.#-]{1,30}$"
SYSTEM=("Explain the supplied computed market scenario in plain English. Use only the supplied snapshot. "
        "Do not make additional trade signals, invent prices, predict success or recommend execution. "
        "Distinguish conditional candidate from wait; explain confirmation, invalidation, uncertainty and unchecked news or firm rules. "
        "Do not include any new numeric entry/exit levels. Be concise. Informational research only.")

def _scan(db,account_id,symbol,frame):
    account=db.get(models.Account,account_id)
    if not account:raise HTTPException(404,"Select an existing MT5 account.")
    try:return market_service.scan(account,symbol,frame)
    except (Mt5Error,ValueError) as e:raise HTTPException(409,getattr(e,"message",str(e))) from None
    except Exception:raise HTTPException(503,"MT5 market history is unavailable. Open the symbol in MT5 and retry.") from None

@router.get("/market/scan")
def scan(account_id:int, symbol:str=Query(pattern=SYMBOL), timeframe:Frame="60", db:Session=Depends(get_db)):
    return _scan(db,account_id,symbol,timeframe)

class Explain(BaseModel):
    model_config=ConfigDict(extra="forbid")
    account_id:int
    symbol:str=Field(pattern=SYMBOL)
    timeframe:Frame
    provider:Literal["local","anthropic","openai"]
    model:str=Field(default="",max_length=100,pattern=r"^[A-Za-z0-9._:/-]*$")
    consent:Literal[True]

@router.post("/professional/ai/market-explain")
def explain(p:Explain,req:Request,db:Session=Depends(get_db)):
    if not phone_access.is_local_host(req.client.host if req.client else None):raise HTTPException(403,"AI market explanation is restricted to your private Windows journal.")
    snapshot=_scan(db,p.account_id,p.symbol,p.timeframe)
    if not snapshot["fresh"]:raise HTTPException(409,"Market data is stale. Refresh when fresh broker readings are available.")
    context={k:v for k,v in snapshot.items() if k!="series"}
    prompt="Explain this snapshot and its rule-based research scenario.\n"+json.dumps(context,allow_nan=False)
    try:
        if p.provider=="local":
            st=ai_service.status(db)
            if not st["running"] or not st["model"]:raise OllamaError(st["message"] or "Configure a local model first.")
            model=st["model"];answer=ai_service.client(db).chat(model,SYSTEM,prompt,timeout=90)
        else:
            key=credentials.get_secret(cloud_ai.key_name(p.provider))
            if not key or not p.model:raise ValueError("Save your provider key and enter its model ID in Chat with SAAHO below.")
            model=p.model;answer=cloud_ai.chat(p.provider,model,key,prompt,system=SYSTEM)
        return {"snapshot":snapshot,"answer":answer[:6000],"model":model,"provider":p.provider}
    except ValueError as e:raise HTTPException(400,str(e)) from None
    except OllamaError as e:raise HTTPException(502,str(e)) from None
