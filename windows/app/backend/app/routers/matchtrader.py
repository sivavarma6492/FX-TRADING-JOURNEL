from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from ..database import get_db
from .. import matchtrader_service as svc
def local_write(request:Request):
    from ..phone_access import is_local_host
    if request.method!="GET" and not is_local_host(request.client.host if request.client else None):
        raise HTTPException(403,"Manage Match-Trader credentials on Windows.")
router=APIRouter(prefix="/api/matchtrader",dependencies=[Depends(local_write)])

@router.get("/status")
def status(db:Session=Depends(get_db)): return svc.status(db)

def action(fn):
    try: return fn()
    except svc.Error as e: raise HTTPException(400,str(e)) from None
    except Exception: raise HTTPException(500,"Match-Trader operation failed. Existing journal data was not intentionally removed.") from None

@router.post("/connect")
def connect(body:dict,db:Session=Depends(get_db)):
    if body.get("read_only") is not True: raise HTTPException(400,"Confirm that your token has read-only permissions.")
    days=body.get("days",30)
    if days not in (30,90,365): raise HTTPException(400,"Invalid history period.")
    return action(lambda: {"imported":svc.connect(db,body.get("token"),days)})

@router.post("/{id}/sync")
def sync(id:int,body:dict,db:Session=Depends(get_db)):
    days=body.get("days")
    if days not in (None,30,90,365): raise HTTPException(400,"Invalid history period.")
    return action(lambda: {"imported":svc.sync(db,id,days)})

@router.post("/{id}/disconnect")
def disconnect(id:int,db:Session=Depends(get_db)):
    return action(lambda: (svc.disconnect(db,id),{"ok":True})[1])
