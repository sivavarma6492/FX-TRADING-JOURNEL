"""7.0 private, read-only on paired devices via the existing PhoneGuard."""
from collections import defaultdict
from datetime import date
from decimal import Decimal
import json
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from .. import models as m, snapshot_service
from ..database import get_db

router = APIRouter(prefix="/api/professional", tags=["professional"])

def account(db, id):
    row = db.get(m.Account, id)
    if not row:
        raise HTTPException(404, "Account not found")
    return row

class AccountEdit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=120)
    account_type: str = Field(max_length=60)
    archived: bool = False

@router.get("/accounts")
def accounts(db: Session = Depends(get_db)):
    return [{**snapshot_service.for_account(db,a), "archived":a.archived, "account_type":a.account_type,
             "provider":a.provider,"login":a.mt5_login,"server":a.server,"broker":a.broker,
             "created_at":a.created_at.isoformat(), "size":a.starting_balance} for a in db.scalars(select(m.Account).order_by(m.Account.id))]

@router.put("/accounts/{id}")
def edit_account(id:int, p:AccountEdit, db:Session=Depends(get_db)):
    a=account(db,id)
    if not p.name.strip(): raise HTTPException(422,"Enter a name")
    a.name=p.name.strip(); a.account_type=p.account_type; a.archived=p.archived
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409,"An account already has this name")
    return {"ok":True}

class WalletIn(BaseModel):
    model_config=ConfigDict(extra="forbid",allow_inf_nan=False)
    account_id:int|None=None
    currency:str=Field(min_length=3,max_length=10,pattern=r"^[A-Z0-9]{3,10}$")
    kind:Literal["deposit","withdrawal","purchase_fee","reset_fee","expense"]
    amount:Decimal=Field(gt=0,max_digits=18,decimal_places=4)
    day:date
    notes:str=Field(default="",max_length=2000)

def wallet_dict(r):
    return {"id":r.id,"account_id":r.account_id,"currency":r.currency,"kind":r.kind,"amount":float(r.amount),"day":r.day,"notes":r.notes,"source":"manual"}

@router.post("/wallet",status_code=201)
def add_wallet(p:WalletIn,db:Session=Depends(get_db)):
    if p.account_id is not None and account(db,p.account_id).currency.upper()!=p.currency:
        raise HTTPException(422,"Currency must match the linked account")
    row=m.WalletEntry(**p.model_dump(exclude={"day"}),day=p.day.isoformat())
    db.add(row);db.commit();db.refresh(row);return wallet_dict(row)

@router.delete("/wallet/{id}",status_code=204)
def remove_wallet(id:int,db:Session=Depends(get_db)):
    row=db.get(m.WalletEntry,id)
    if not row: raise HTTPException(404,"Entry not found")
    db.delete(row);db.commit()

@router.get("/wallet")
def wallet(db:Session=Depends(get_db)):
    accounts_by_id={a.id:a for a in db.scalars(select(m.Account))}
    totals=defaultdict(lambda:{"balance":0,"equity":0,"floating":0,"available_margin":0,"available_margin_count":0,"net_pl":0,"deposits":0,"withdrawals":0,"fees":0,"payouts":0,"accounts":0,"equity_count":0,"floating_count":0})
    rows=[]
    for a in accounts_by_id.values():
        s=snapshot_service.for_account(db,a); g=totals[a.currency.upper()]
        g["balance"]+=s["balance"];g["net_pl"]+=s["net_pl"];g["accounts"]+=1
        for k,sk in (("equity","equity"),("floating","floating_profit"),("available_margin","available_margin")):
            if s[sk] is not None: g[k]+=s[sk];g[k+"_count"]+=1
    for r in db.scalars(select(m.CashEvent)):
        a=accounts_by_id.get(r.account_id)
        if not a: continue
        c=a.currency.upper(); kind="deposit" if r.amount>0 else "withdrawal"
        totals[c]["deposits" if r.amount>0 else "withdrawals"]+=abs(r.amount)
        rows.append({"id":r.id,"account_id":r.account_id,"currency":c,"kind":kind,"amount":abs(r.amount),"day":r.time.date().isoformat(),"notes":r.comment,"source":"broker cash event"})
    for r in db.scalars(select(m.WalletEntry)):
        g=totals[r.currency];v=float(r.amount)
        g[{"deposit":"deposits","withdrawal":"withdrawals"}.get(r.kind,"fees")]+=v
        rows.append(wallet_dict(r))
    profiles={p.id:p for p in db.scalars(select(m.FundedAccountProfile))}
    for r in db.scalars(select(m.FundedPayoutRecord).where(m.FundedPayoutRecord.status=="paid")):
        c=r.currency.upper();totals[c]["payouts"]+=r.amount
        profile=profiles.get(r.profile_id)
        rows.append({"id":r.id,"account_id":profile.account_id if profile else None,"currency":c,"kind":"payout","amount":r.amount,"day":(r.paid_at or r.requested_at).date().isoformat(),"notes":r.notes,"source":"funded payout"})
    for g in totals.values():
        g["net_after_fees"]=g["net_pl"]-g["fees"]
        for k in ("equity","floating","available_margin"):
            if not g["accounts"] or g[k+"_count"]!=g["accounts"]:g[k]=None
        if not g["accounts"]:g["balance"]=None;g["net_pl"]=None;g["net_after_fees"]=None
        for k,v in g.items():
            if isinstance(v,float):g[k]=round(v,4)
    return {"currencies":dict(totals),"transactions":sorted(rows,key=lambda r:r["day"],reverse=True)}

class ProfileIn(BaseModel):
    model_config=ConfigDict(extra="forbid")
    name:str=Field(min_length=1,max_length=120)
    fields:dict[str,str]=Field(default_factory=dict,max_length=40)
    @field_validator("fields")
    @classmethod
    def bounded(cls,v):
        if any(len(k)>60 or len(val)>4000 for k,val in v.items()):raise ValueError("Profile field too long")
        return v

def profile_dict(r):
    return {"id":r.id,"name":r.name,"fields":json.loads(r.payload)}

@router.get("/profiles/{kind}")
def profiles(kind:Literal["strategy","firm"],db:Session=Depends(get_db)):
    return [profile_dict(r) for r in db.scalars(select(m.ProfessionalProfile).where(m.ProfessionalProfile.kind==kind).order_by(m.ProfessionalProfile.name))]

def save_profile(kind,p,db,id=None):
    row=db.get(m.ProfessionalProfile,id) if id else m.ProfessionalProfile(kind=kind)
    if not row or row.kind!=kind:raise HTTPException(404,"Profile not found")
    if not p.name.strip():raise HTTPException(422,"Name is required")
    if id and kind=="strategy" and row.name!=p.name.strip():
        # Keep exact existing strategy links when a playbook entry is renamed.
        from sqlalchemy import update
        db.execute(update(m.Trade).where(m.Trade.strategy==row.name).values(strategy=p.name.strip()))
    row.name=p.name.strip();row.payload=json.dumps(p.fields);db.add(row)
    try:db.commit()
    except IntegrityError:db.rollback();raise HTTPException(409,"A profile with that name exists")
    db.refresh(row);return profile_dict(row)

@router.post("/profiles/{kind}",status_code=201)
def create_profile(kind:Literal["strategy","firm"],p:ProfileIn,db:Session=Depends(get_db)):
    return save_profile(kind,p,db)

@router.put("/profiles/{kind}/{id}")
def update_profile(kind:Literal["strategy","firm"],id:int,p:ProfileIn,db:Session=Depends(get_db)):
    return save_profile(kind,p,db,id)

@router.delete("/profiles/{kind}/{id}",status_code=204)
def delete_profile(kind:Literal["strategy","firm"],id:int,db:Session=Depends(get_db)):
    row=db.get(m.ProfessionalProfile,id)
    if not row or row.kind!=kind:raise HTTPException(404,"Profile not found")
    db.delete(row);db.commit()

@router.get("/strategy-stats")
def strategy_stats(db:Session=Depends(get_db)):
    # Separate currencies, exact strategy labels, closed records only.
    groups=defaultdict(list)
    for t,c in db.execute(select(m.Trade,m.Account.currency).join(m.Account).where(m.Trade.strategy.is_not(None),m.Trade.exit_time.is_not(None),m.Trade.net_pl.is_not(None)).order_by(m.Trade.exit_time,m.Trade.id)):
        groups[(t.strategy,c)].append((t.net_pl,t.rr_ratio))
    results=[]
    for (name,c),rows in groups.items():
        p=[v for v,_ in rows];r=[v for _,v in rows if v is not None];loss=-sum(v for v in p if v<0);win=sum(v for v in p if v>0);peak=running=dd=0
        for v in p:running+=v;peak=max(peak,running);dd=max(dd,peak-running)
        results.append({"name":name,"currency":c,"trades":len(p),"net":round(sum(p),2),"win_rate":100*sum(v>0 for v in p)/len(p),"profit_factor":win/loss if loss else None,"avg_rr":sum(r)/len(r) if r else None,"drawdown":dd})
    return results

class ReviewIn(BaseModel):
    model_config=ConfigDict(extra="forbid")
    pre_trade:str=Field(default="",max_length=4000)
    post_trade:str=Field(default="",max_length=4000)
    checklist:str=Field(default="",max_length=4000)
    tags:str=Field(default="",max_length=500)
    rating:int|None=Field(default=None,ge=1,le=5)
    lessons:str=Field(default="",max_length=4000)

@router.get("/reviews/{id}")
def review(id:int,db:Session=Depends(get_db)):
    if not db.get(m.Trade,id):raise HTTPException(404,"Trade not found")
    r=db.get(m.ProfessionalReview,id)
    return json.loads(r.payload) if r else ReviewIn().model_dump()

@router.put("/reviews/{id}")
def save_review(id:int,p:ReviewIn,db:Session=Depends(get_db)):
    if not db.get(m.Trade,id):raise HTTPException(404,"Trade not found")
    r=db.get(m.ProfessionalReview,id) or m.ProfessionalReview(trade_id=id)
    r.payload=p.model_dump_json();db.add(r);db.commit();return p.model_dump()

# External AI provider requests always require the local authenticated desktop and
# affirmative consent for the individual request. PhoneGuard already denies writes.
from fastapi import Request
from .. import cloud_ai, phone_access
from ..providers import credential_manager as credentials
from ..ollama_client import OllamaError

class CloudKey(BaseModel):
    model_config=ConfigDict(extra="forbid")
    key:str=Field(min_length=10,max_length=4096,pattern=r"^[^\s]+$")

def check_local(req):
    if not phone_access.is_local_host(req.client.host if req.client else None):
        raise HTTPException(403,"Configure AI on the private desktop.")

@router.get("/ai/keys")
def ai_keys(req:Request):
    check_local(req)
    return {p:bool(credentials.get_secret(cloud_ai.key_name(p))) for p in cloud_ai.PROVIDERS}

@router.put("/ai/keys/{provider}")
def ai_save(provider:Literal["openai","anthropic"],p:CloudKey,req:Request):
    check_local(req)
    try:credentials.save_secret(cloud_ai.key_name(provider),p.key)
    except Exception:raise HTTPException(503,"Secure credential storage is not available. No key was saved.") from None
    return {"ok":True}

@router.delete("/ai/keys/{provider}")
def ai_remove(provider:Literal["openai","anthropic"],req:Request):
    check_local(req);credentials.remove_secret(cloud_ai.key_name(provider));return {"ok":not bool(credentials.get_secret(cloud_ai.key_name(provider)))}

class CloudAnalyze(BaseModel):
    model_config=ConfigDict(extra="forbid")
    provider:Literal["openai","anthropic"]
    model:str=Field(min_length=1,max_length=100,pattern=r"^[A-Za-z0-9._:/-]+$")
    account_id:int
    period:Literal["today","week","month","quarter","year","all"]
    question:str=Field(min_length=1,max_length=500)
    consent:Literal[True]

@router.post("/ai/analyze")
def ai_analyze(p:CloudAnalyze,req:Request,db:Session=Depends(get_db)):
    check_local(req)
    try:return cloud_ai.analyze(db,p.provider,p.model,p.account_id,p.period,p.question)
    except ValueError as e:raise HTTPException(400,str(e)) from None
    except OllamaError as e:raise HTTPException(502,str(e)) from None
