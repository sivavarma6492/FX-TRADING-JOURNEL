from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import ai_service, models, psychology_service, report_service
from ..database import get_db
from ..ollama_client import OllamaError

router = APIRouter(prefix="/api", tags=["ai-reports"])


def _fail(e: OllamaError) -> HTTPException:
    return HTTPException(503 if e.kind == "unavailable" else 400 if e.kind in ("no_model", "bad_host") else 502, str(e))


@router.get("/ai/status")
def ai_status(db: Session = Depends(get_db)) -> dict:
    return ai_service.status(db)


class AiSettingsIn(BaseModel):
    model: str | None = Field(default=None, max_length=100)
    host: str | None = Field(default=None, max_length=200)


@router.put("/ai/settings")
def ai_settings(p: AiSettingsIn, db: Session = Depends(get_db)) -> dict:
    try:
        ai_service.save_settings(db, p.model, p.host)
    except OllamaError as e:
        raise _fail(e)
    return ai_service.status(db)


class AnalyzeIn(BaseModel):
    mode: str = "weekly"
    question: str | None = Field(default=None, max_length=500)
    account_id: int | None = None
    period: str = "month"
    trade_id: int | None = None


@router.post("/ai/analyze")
def analyze(p: AnalyzeIn, db: Session = Depends(get_db)) -> dict:
    try:
        return ai_service.analyze(db, p.mode, p.question, p.account_id, p.period, p.trade_id)
    except OllamaError as e:
        raise _fail(e)
    except ValueError as e:
        raise HTTPException(400, str(e))


# ------------------------------------------------------------------ reports
class ReportIn(BaseModel):
    period: str = "week"
    account_id: int | None = None
    with_ai: bool = False


def _build(db: Session, p: ReportIn) -> tuple[str, str, bool]:
    try:
        f = report_service.facts(db, p.account_id, p.period)
    except ValueError as e:
        raise HTTPException(400, str(e))
    start, _ = report_service._bounds(p.period)
    psy = psychology_service.insights(db, p.account_id, start, None)
    ai_text = None
    if p.with_ai:
        try:
            ai_text = ai_service.analyze(db, "weekly", None, p.account_id, p.period, None)["answer"]
        except OllamaError as e:
            raise _fail(e)
        except ValueError as e:
            raise HTTPException(400, str(e))
    title = f"{f['account']} {p.period} report {f['to']}"
    return title, report_service.markdown(f, psy, ai_text), ai_text is not None


@router.post("/reports/preview")
def preview(p: ReportIn, db: Session = Depends(get_db)) -> dict:
    title, md, has_ai = _build(db, p)
    return {"title": title, "markdown": md, "has_ai": has_ai}


@router.post("/reports")
def save_report(p: ReportIn, db: Session = Depends(get_db)) -> dict:
    title, md, has_ai = _build(db, p)
    r = models.SavedReport(title=title, period=p.period, account_id=p.account_id, markdown=md, has_ai=int(has_ai))
    db.add(r)
    db.commit()
    return {"id": r.id, "title": title, "markdown": md, "has_ai": has_ai}


@router.get("/reports")
def list_reports(db: Session = Depends(get_db)) -> dict:
    rows = db.scalars(select(models.SavedReport).order_by(models.SavedReport.id.desc()).limit(100)).all()
    return {"reports": [{"id": r.id, "title": r.title, "period": r.period, "has_ai": bool(r.has_ai), "created_at": r.created_at.isoformat()} for r in rows]}


@router.get("/reports/{rid}")
def get_report(rid: int, db: Session = Depends(get_db)) -> dict:
    r = db.get(models.SavedReport, rid)
    if r is None:
        raise HTTPException(404, "Report not found.")
    return {"id": r.id, "title": r.title, "markdown": r.markdown, "has_ai": bool(r.has_ai), "created_at": r.created_at.isoformat()}


@router.get("/reports/{rid}/html", response_class=HTMLResponse)
def report_html(rid: int, db: Session = Depends(get_db)) -> HTMLResponse:
    r = db.get(models.SavedReport, rid)
    if r is None:
        raise HTTPException(404, "Report not found.")
    return HTMLResponse(report_service.to_html(r.markdown, r.title))


@router.delete("/reports/{rid}")
def delete_report(rid: int, db: Session = Depends(get_db)) -> dict:
    r = db.get(models.SavedReport, rid)
    if r is None:
        raise HTTPException(404, "Report not found.")
    db.delete(r)
    db.commit()
    return {"ok": True}
