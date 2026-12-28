from fastapi import APIRouter, Depends, HTTPException
import json

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db
from ..settings_store import get_setting, set_setting

router = APIRouter(prefix="/api/preferences", tags=["preferences"])
K_SCOPE = "ui.selected_scope"
K_BRAND = "ui.brand"
DEFAULT_BRAND = {"name": "FX-TRADING JOURNAL", "tagline": "Trade Smarter • Earn Bigger • Achieve More"}


class ScopeIn(BaseModel):
    scope: str  # "all" or an account id


@router.get("")
def get_preferences(db: Session = Depends(get_db)) -> dict:
    """The selected account is stored here, so it is the same after a refresh, a new login or on another device."""
    raw = get_setting(db, K_SCOPE, "all") or "all"
    if raw != "all" and (not raw.isdigit() or db.get(models.Account, int(raw)) is None):
        raw = "all"  # the account was deleted
    return {"scope": raw}


@router.put("/scope")
def put_scope(p: ScopeIn, db: Session = Depends(get_db)) -> dict:
    v = p.scope.strip()
    if v != "all" and (not v.isdigit() or db.get(models.Account, int(v)) is None):
        v = "all"
    set_setting(db, K_SCOPE, v)
    return {"scope": v}


class BrandIn(BaseModel):
    name: str = Field(min_length=1, max_length=32)
    tagline: str = Field(default="", max_length=80)


def _brand(db: Session) -> dict:
    try:
        raw = json.loads(get_setting(db, K_BRAND, "") or "{}")
    except ValueError:
        raw = {}
    name = str(raw.get("name", "")).strip()[:32] or DEFAULT_BRAND["name"]
    tagline = raw.get("tagline")
    return {"name": name, "tagline": DEFAULT_BRAND["tagline"] if tagline is None else str(tagline).strip()[:80]}


@router.get("/brand")
def get_brand(db: Session = Depends(get_db)) -> dict:
    """The app's display name, shown in the sidebar, login screen, browser tab and on the phone."""
    return _brand(db)


@router.put("/brand")
def put_brand(p: BrandIn, db: Session = Depends(get_db)) -> dict:
    name = " ".join(p.name.split())
    if not name:
        raise HTTPException(status_code=422, detail="The name cannot be empty.")
    set_setting(db, K_BRAND, json.dumps({"name": name, "tagline": " ".join(p.tagline.split())}))
    return _brand(db)
