"""Central configuration. All paths are local; nothing is exposed publicly."""
import os
import sys
from pathlib import Path

if getattr(sys, "frozen", False):
    # Installed desktop app: the backend is a single packaged program (PyInstaller).
    # alembic.ini and migrations/ are packed next to the code inside it.
    BACKEND_ROOT = Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
    PROJECT_ROOT = Path(sys.executable).resolve().parent
else:
    PROJECT_ROOT = Path(__file__).resolve().parents[2]
    BACKEND_ROOT = PROJECT_ROOT / "backend"
APP_VERSION = "7.0.8"

# Loopback only by default: never reachable from other machines.
# Phone mode is OPT-IN: start with SIVAAHO_LAN=1 (npm run start:phone). It then listens on the home network,
# requires a PIN, and only allows read-only (GET) requests from other devices. See phone_access.py.
LAN_MODE = os.environ.get("SIVAAHO_LAN") == "1"
# Hosted mode (Docker / VPS): FXJ_HOSTED=1. Listens on all interfaces, NOTHING is trusted as "local", login is mandatory and the
# web UI is read-only. Administration (adding cloud accounts) is done with the worker command line, never over the internet.
HOSTED = os.environ.get("FXJ_HOSTED") == "1"
HOST = "0.0.0.0" if (LAN_MODE or HOSTED) else "127.0.0.1"
PORT = int(os.environ.get("SIVAAHO_PORT", "8000")) if os.environ.get("SIVAAHO_DESKTOP")=="1" else 8000

# Browser origins allowed to call the API. "null" is what Electron sends
# when the UI is loaded from a local file in the packaged app.
ALLOWED_ORIGINS = ["http://127.0.0.1:5173", "http://localhost:5173", "null"]


def data_dir() -> Path:
    """Folder holding the database, backups and logs. Override with SIVAAHO_DATA_DIR."""
    path = Path(os.environ.get("SIVAAHO_DATA_DIR", PROJECT_ROOT / "data")).resolve()
    path.mkdir(parents=True, exist_ok=True)
    return path


def db_path() -> Path:
    return data_dir() / "sivaaho.db"


def backup_dir() -> Path:
    path = data_dir() / "backups"
    path.mkdir(parents=True, exist_ok=True)
    return path


def log_dir() -> Path:
    path = data_dir() / "logs"
    path.mkdir(parents=True, exist_ok=True)
    return path


def max_backups() -> int:
    return int(os.environ.get("SIVAAHO_MAX_BACKUPS", "30"))


def auto_backup_interval_hours() -> int:
    return int(os.environ.get("SIVAAHO_AUTO_BACKUP_HOURS", "24"))


def screenshots_dir() -> Path:
    path = data_dir() / "screenshots"
    path.mkdir(parents=True, exist_ok=True)
    return path


def certificates_dir() -> Path:
    path = data_dir() / "certificates"
    path.mkdir(parents=True, exist_ok=True)
    return path
