import logging
from logging.handlers import RotatingFileHandler

from .config import log_dir


def setup_logging() -> None:
    """Log to console and to data/logs/backend.log (rotating, 1 MB x 5 files)."""
    root = logging.getLogger()
    if any(getattr(h, "_sivaaho", False) for h in root.handlers):
        return  # already configured
    root.setLevel(logging.INFO)
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s")
    file_handler = RotatingFileHandler(
        log_dir() / "backend.log", maxBytes=1_000_000, backupCount=5, encoding="utf-8"
    )
    console = logging.StreamHandler()
    for handler in (file_handler, console):
        handler.setFormatter(fmt)
        handler._sivaaho = True  # type: ignore[attr-defined]
        root.addHandler(handler)
