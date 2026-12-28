"""Payout portfolio, achievement certificates and earnings analytics."""
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from .. import models
from ..config import certificates_dir
from ..database import get_db

router = APIRouter(prefix="/api/portfolio", tags=["payout portfolio"])
MAX_CERT_BYTES = 15 * 1024 * 1024
ALLOWED = {
    "application/pdf": ".pdf",
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
}


def iso(value):
    return value.isoformat() if value else None


def payout_dict(row, profile):
    return {
        "id": row.id, "profile_id": row.profile_id,
        "broker_name": profile.firm_name if profile else "Unknown broker",
        "account_name": profile.profile_name if profile else "",
        "amount": row.amount, "currency": row.currency, "status": row.status,
        "requested_at": iso(row.requested_at), "paid_at": iso(row.paid_at),
        "reference": row.reference, "notes": row.notes,
    }


@router.get("/overview")
def overview(db: Session = Depends(get_db)):
    rows = db.scalars(select(models.FundedPayoutRecord).order_by(models.FundedPayoutRecord.requested_at.desc())).all()
    profiles = {p.id: p for p in db.scalars(select(models.FundedAccountProfile)).all()}
    payouts = [payout_dict(r, profiles.get(r.profile_id)) for r in rows]
    certs = len(db.scalars(select(models.AchievementCertificate)).all())
    milestones = len(db.scalars(select(models.AchievementMilestone)).all())
    paid = [r for r in payouts if r["status"] == "paid"]
    currencies = {}
    for r in paid:
        currencies[r["currency"]] = round(currencies.get(r["currency"], 0) + r["amount"], 2)
    pending = [r for r in payouts if r["status"] in ("requested", "approved")]
    firms = sorted({p.firm_name for p in profiles.values() if p.firm_name})
    broker_totals = {
        name: {"broker_name": name, "paid": {}, "pending": {}, "count": 0}
        for name in firms
    }
    # Monthly totals use the paid date, never the request date.
    monthly = {}
    yearly = {}
    for r in paid:
        if not r["paid_at"]:
            continue
        dt = datetime.fromisoformat(r["paid_at"])
        key_m, key_y = dt.strftime("%Y-%m"), dt.strftime("%Y")
        monthly.setdefault(key_m, {}).setdefault(r["currency"], 0.0)
        yearly.setdefault(key_y, {}).setdefault(r["currency"], 0.0)
        monthly[key_m][r["currency"]] += r["amount"]
        yearly[key_y][r["currency"]] += r["amount"]
    for r in payouts:
        b = broker_totals.setdefault(r["broker_name"], {"broker_name": r["broker_name"], "paid": {}, "pending": {}, "count": 0})
        b["count"] += 1
        target = b["paid"] if r["status"] == "paid" else b["pending"] if r["status"] in ("requested", "approved") else None
        if target is not None:
            target[r["currency"]] = round(target.get(r["currency"], 0) + r["amount"], 2)
    certificates = db.scalars(select(models.AchievementCertificate)).all()
    achievement_rows = db.scalars(select(models.AchievementMilestone)).all()
    passed = sum(1 for c in certificates if c.category in {"evaluation", "phase1", "phase2"})
    passed += sum(1 for m in achievement_rows if m.category == "evaluation")
    return {
        "payouts": payouts,
        "total_payout_records": len(payouts),
        "total_certificates": certs,
        "total_achievements": milestones,
        "challenges_passed": passed,
        "funded_accounts_count": len(profiles),
        "active_brokers": len(firms),
        "received_by_currency": currencies,
        "pending_by_currency": _sum_by_currency(pending),
        "monthly": [{"month": k, "totals": v} for k, v in sorted(monthly.items())],
        "yearly": [{"year": k, "totals": v} for k, v in sorted(yearly.items())],
        "brokers": list(broker_totals.values()),
        "certificates": [_certificate_dict(c) for c in sorted(certificates, key=lambda x: x.created_at, reverse=True)],
        "achievements": [_milestone_dict(m) for m in sorted(achievement_rows, key=lambda x: x.achieved_at, reverse=True)],
    }


def _sum_by_currency(rows):
    result = {}
    for r in rows:
        result[r["currency"]] = round(result.get(r["currency"], 0) + r["amount"], 2)
    return result


class PayoutIn(BaseModel):
    profile_id: int
    amount: float = Field(gt=0)
    currency: str = Field(default="USD", min_length=3, max_length=10)
    status: str = Field(default="requested", pattern="^(requested|approved|paid|rejected|cancelled)$")
    requested_at: datetime | None = None
    paid_at: datetime | None = None
    reference: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=2000)


@router.post("/payouts", status_code=201)
def create_payout(payload: PayoutIn, db: Session = Depends(get_db)):
    profile = db.get(models.FundedAccountProfile, payload.profile_id)
    if not profile:
        raise HTTPException(404, "Funded account profile not found")
    data = payload.model_dump()
    data.pop("profile_id")
    if not data["requested_at"]:
        data["requested_at"] = datetime.now(timezone.utc)
    if data["status"] == "paid" and not data["paid_at"]:
        data["paid_at"] = datetime.now(timezone.utc)
    row = models.FundedPayoutRecord(profile_id=profile.id, **data)
    db.add(row); db.commit(); db.refresh(row)
    return payout_dict(row, profile)


class PayoutEdit(BaseModel):
    profile_id: int | None = None
    amount: float | None = Field(default=None, gt=0)
    currency: str | None = Field(default=None, min_length=3, max_length=10)
    status: str | None = Field(default=None, pattern="^(requested|approved|paid|rejected|cancelled)$")
    requested_at: datetime | None = None
    paid_at: datetime | None = None
    reference: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=2000)


@router.patch("/payouts/{payout_id}")
def edit_payout(payout_id: int, payload: PayoutEdit, db: Session = Depends(get_db)):
    row = db.get(models.FundedPayoutRecord, payout_id)
    if not row:
        raise HTTPException(404, "Payout not found")
    data = payload.model_dump(exclude_unset=True)
    profile_id = data.pop("profile_id", row.profile_id)
    profile = db.get(models.FundedAccountProfile, profile_id)
    if not profile:
        raise HTTPException(404, "Funded account profile not found")
    for key, value in data.items():
        if value is not None or key in {"notes", "reference"}:
            setattr(row, key, value)
    if row.status == "paid" and not row.paid_at:
        row.paid_at = datetime.now(timezone.utc)
    if row.status != "paid":
        row.paid_at = None
    db.commit(); db.refresh(row)
    return payout_dict(row, profile)


@router.delete("/payouts/{payout_id}", status_code=204)
def delete_payout(payout_id: int, db: Session = Depends(get_db)):
    row = db.get(models.FundedPayoutRecord, payout_id)
    if not row:
        raise HTTPException(404, "Payout not found")
    db.delete(row); db.commit()


def _certificate_dict(c):
    return {"id": c.id, "profile_id": c.profile_id, "broker_name": c.broker_name, "title": c.title,
            "category": c.category, "achievement_date": iso(c.achievement_date), "original_filename": c.original_filename,
            "content_type": c.content_type, "description": c.description, "created_at": iso(c.created_at)}


@router.post("/certificates", status_code=201)
async def upload_certificate(
    file: UploadFile = File(...),
    title: str = Form(...), broker_name: str = Form(""), category: str = Form("evaluation"),
    profile_id: int | None = Form(None), achievement_date: str | None = Form(None),
    description: str = Form(""), db: Session = Depends(get_db),
):
    if category not in {"evaluation", "phase1", "phase2", "funded", "verification", "payout", "receipt", "other"}:
        raise HTTPException(422, "Unsupported certificate category")
    if profile_id is not None and not db.get(models.FundedAccountProfile, profile_id):
        raise HTTPException(404, "Funded account profile not found")
    if file.content_type not in ALLOWED:
        raise HTTPException(400, "Upload a PDF, PNG, JPG or WEBP certificate")
    data = await file.read(MAX_CERT_BYTES + 1)
    if not data or len(data) > MAX_CERT_BYTES:
        raise HTTPException(413, "Certificate must be between 1 byte and 15 MB")
    # Basic content checks prevent a renamed arbitrary file being stored as a certificate.
    valid = (
        file.content_type == "application/pdf" and data.startswith(b"%PDF-")
        or file.content_type == "image/png" and data.startswith(b"\x89PNG\r\n\x1a\n")
        or file.content_type == "image/jpeg" and data.startswith(b"\xff\xd8\xff")
        or file.content_type == "image/webp" and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    )
    if not valid:
        raise HTTPException(400, "File content does not match its declared type")
    suffix = ALLOWED[file.content_type]
    stored = uuid.uuid4().hex + suffix
    (certificates_dir() / stored).write_bytes(data)
    try:
        date = datetime.fromisoformat(achievement_date) if achievement_date else None
        row = models.AchievementCertificate(profile_id=profile_id, broker_name=broker_name.strip(),
            title=title.strip()[:180], category=category, achievement_date=date,
            original_filename=Path(file.filename or ("certificate" + suffix)).name[:255],
            stored_filename=stored, content_type=file.content_type, description=description.strip() or None)
        db.add(row); db.commit(); db.refresh(row)
        return _certificate_dict(row)
    except Exception:
        db.rollback()
        (certificates_dir() / stored).unlink(missing_ok=True)
        raise


@router.get("/certificates/{certificate_id}/file")
def certificate_file(certificate_id: int, db: Session = Depends(get_db)):
    row = db.get(models.AchievementCertificate, certificate_id)
    if not row:
        raise HTTPException(404, "Certificate not found")
    path = certificates_dir() / row.stored_filename
    if not path.is_file():
        raise HTTPException(404, "Certificate file is missing")
    return FileResponse(path, media_type=row.content_type, filename=row.original_filename, content_disposition_type="inline", headers={"X-Content-Type-Options": "nosniff"})


@router.delete("/certificates/{certificate_id}", status_code=204)
def delete_certificate(certificate_id: int, db: Session = Depends(get_db)):
    row = db.get(models.AchievementCertificate, certificate_id)
    if not row:
        raise HTTPException(404, "Certificate not found")
    (certificates_dir() / row.stored_filename).unlink(missing_ok=True)
    db.delete(row); db.commit()


def _milestone_dict(m):
    return {"id": m.id, "profile_id": m.profile_id, "broker_name": m.broker_name, "title": m.title,
            "category": m.category, "achieved_at": iso(m.achieved_at), "notes": m.notes, "certificate_id": m.certificate_id}


class MilestoneIn(BaseModel):
    profile_id: int | None = None
    broker_name: str = ""
    title: str = Field(min_length=1, max_length=180)
    category: str = "milestone"
    achieved_at: datetime | None = None
    notes: str | None = None
    certificate_id: int | None = None


@router.post("/achievements", status_code=201)
def add_achievement(payload: MilestoneIn, db: Session = Depends(get_db)):
    if payload.profile_id and not db.get(models.FundedAccountProfile, payload.profile_id):
        raise HTTPException(404, "Funded account profile not found")
    if payload.certificate_id and not db.get(models.AchievementCertificate, payload.certificate_id):
        raise HTTPException(404, "Certificate not found")
    row = models.AchievementMilestone(**payload.model_dump(exclude={"achieved_at"}), achieved_at=payload.achieved_at or datetime.now(timezone.utc))
    db.add(row); db.commit(); db.refresh(row)
    return _milestone_dict(row)


@router.delete("/achievements/{achievement_id}", status_code=204)
def delete_achievement(achievement_id: int, db: Session = Depends(get_db)):
    row = db.get(models.AchievementMilestone, achievement_id)
    if not row:
        raise HTTPException(404, "Achievement not found")
    db.delete(row); db.commit()
