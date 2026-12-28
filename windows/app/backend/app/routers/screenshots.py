"""Screenshot attachments. Files are validated by content (not just name) and stored under data/screenshots/."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, UploadFile, Form
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from .. import models
from ..config import screenshots_dir
from ..database import get_db
from ..trade_schemas import ScreenshotOut

router = APIRouter(prefix="/api", tags=["screenshots"])

MAX_BYTES = 5 * 1024 * 1024
MAX_PER_TRADE = 10
MEDIA = {"png": "image/png", "jpg": "image/jpeg", "webp": "image/webp"}


def sniff_type(data: bytes) -> str | None:
    """Identify the image type from the file's first bytes."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    return None


@router.post("/trades/{trade_id}/screenshots", response_model=ScreenshotOut, status_code=201)
async def upload_screenshot(trade_id: int, file: UploadFile, screenshot_type: str = Form(default='trade_chart'), title: str = Form(default=''), description: str = Form(default=''), db: Session = Depends(get_db)):
    if screenshot_type not in {"entry", "exit", "before", "after", "tradingview", "mt5_chart", "other", "trade_chart"}:
        raise HTTPException(status_code=422, detail="Unsupported screenshot type")
    trade = db.get(models.Trade, trade_id)
    if trade is None:
        raise HTTPException(status_code=404, detail="Trade not found")
    if len(trade.screenshots) >= MAX_PER_TRADE:
        raise HTTPException(status_code=400, detail=f"A trade can have at most {MAX_PER_TRADE} screenshots")
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Screenshot is larger than 5 MB")
    kind = sniff_type(data)
    if kind is None:
        raise HTTPException(status_code=400, detail="Only PNG, JPG or WEBP images are allowed")

    stored = f"{uuid.uuid4().hex}.{kind}"  # server-chosen name: user input never reaches the file path
    folder = screenshots_dir() / str(trade_id)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / stored).write_bytes(data)
    shot = models.TradeScreenshot(trade_id=trade_id, filename=stored, screenshot_type=screenshot_type[:40], title=title.strip()[:160] or None, description=description.strip()[:2000] or None)
    db.add(shot)
    db.commit()
    return shot


def _get(db: Session, shot_id: int) -> models.TradeScreenshot:
    shot = db.get(models.TradeScreenshot, shot_id)
    if shot is None:
        raise HTTPException(status_code=404, detail="Screenshot not found")
    return shot


@router.get("/screenshots/{shot_id}/file")
def get_screenshot_file(shot_id: int, db: Session = Depends(get_db)):
    shot = _get(db, shot_id)
    path = screenshots_dir() / str(shot.trade_id) / shot.filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Screenshot file is missing on disk")
    media = MEDIA.get(shot.filename.rsplit(".", 1)[-1], "application/octet-stream")
    return FileResponse(path, media_type=media, headers={"X-Content-Type-Options": "nosniff"})


@router.delete("/screenshots/{shot_id}", status_code=204)
def delete_screenshot(shot_id: int, db: Session = Depends(get_db)):
    shot = _get(db, shot_id)
    (screenshots_dir() / str(shot.trade_id) / shot.filename).unlink(missing_ok=True)
    db.delete(shot)
    db.commit()
