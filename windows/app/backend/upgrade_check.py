"""Installer-only integrity check, safe pre-upgrade backup and launcher migration.
Never rewrites the live database, user settings, browser profile or broker credentials.
"""
import hashlib
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import traceback
from datetime import datetime, timezone
from pathlib import Path
from contextlib import closing

VERSION = "7.0.8"
OLD_VERSIONS = ("5.1.0","5.1.1","5.2.0","5.3.0","5.4.0","5.4.1","5.5.0","5.5.1","5.6.0","5.7.0","5.8.0","5.8.1","5.9.0","6.0.0","6.1.0","6.2.0","6.3.0","6.4.0","6.5.0","6.6.0","6.7.0","6.7.1","7.0.0","7.0.1","7.0.2","7.0.3","7.0.4","7.0.5","7.0.6","7.0.7")

def verify_payload(payload):
    manifest=json.loads((payload/'upgrade-manifest.json').read_text(encoding="utf-8"))
    if manifest["version"]!=VERSION: raise RuntimeError("Wrong package version")
    for name, digest in manifest["sha256"].items():
        f=payload/name
        if not f.is_file() or hashlib.sha256(f.read_bytes()).hexdigest()!=digest:
            raise RuntimeError("Missing or incomplete installed file: "+name)
    ui=payload/'app/dist'
    if not any(b'Match-Trader' in f.read_bytes() and b'Trading command center' in f.read_bytes() and b'Journal background' in f.read_bytes() and b'Appearance Studio' in f.read_bytes() and b'Category colours' in f.read_bytes() and b'Metric card colours' in f.read_bytes() and b'Clean Glass' in f.read_bytes() and b'Classic Navy' in f.read_bytes() and b'Legacy Classic' in f.read_bytes() and b'Interface colours' in f.read_bytes() and b'Sidebar background' in f.read_bytes() and b'Selected menu highlight' in f.read_bytes() and b'Reset area' in f.read_bytes() and b'Decrease font size' in f.read_bytes() and b'Increase font size' in f.read_bytes() and b'Hybrid 7.0.8' in f.read_bytes() and b'Trading Terminal' in f.read_bytes() and b'Market charts powered by TradingView' in f.read_bytes() and b'Premium Glass' in f.read_bytes() and b'Connect broker / prop firm account' in f.read_bytes() and b'Strategy playbook' in f.read_bytes() and b'Trading accounts' in f.read_bytes() and b'Directional Bias' in f.read_bytes() and b'Cinematic HUD' in f.read_bytes() and b'hud-stage' in f.read_bytes() and b'Account performance' in f.read_bytes() for f in ui.glob('assets/*.js')):
        raise RuntimeError("The new journal / terminal user interface is missing")
    if not (payload/'app/backend/app/routers/matchtrader.py').exists():
        raise RuntimeError("Match-Trader backend is missing")
    if not (payload/'app/backend/chart_assets/terminal-chart.html').is_file() or not (payload/'app/backend/chart_assets/terminal-chart.js').is_file(): raise RuntimeError('TradingView chart assets missing')
    return len(manifest["sha256"])

def backup_data(data):
    db=data/'sivaaho.db'
    if not db.exists(): return None
    backups=data/'backups';backups.mkdir(parents=True,exist_ok=True)
    stamp=datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S_%f')
    # This distinct name is not auto-pruned by the normal backup quota.
    target=backups/f'upgrade-7.0.8-{stamp}.db'
    tmp=target.with_suffix('.tmp')
    try:
        with closing(sqlite3.connect(db.resolve().as_uri()+'?mode=ro',uri=True,timeout=15)) as src, closing(sqlite3.connect(tmp)) as dst:
            src.backup(dst)
            if dst.execute('PRAGMA quick_check').fetchone()[0]!='ok':
                raise RuntimeError('Safety backup failed integrity verification')
        os.replace(tmp,target)
    finally:
        tmp.unlink(missing_ok=True)
    return target

def replace_launcher(source,target):
    """Keep original executable for diagnosis/rollback; stage in the destination directory."""
    target.parent.mkdir(parents=True,exist_ok=True)
    if target.exists() and target.read_bytes()==source.read_bytes(): return
    if target.exists():
        original=target.with_name('FXJournal.pre-7.0.8.exe')
        if not original.exists():
            shutil.copy2(target,original)
    fd, name=tempfile.mkstemp(prefix='FXJournal-',suffix='.tmp',dir=target.parent)
    os.close(fd)
    tmp=Path(name)
    try:
        shutil.copyfile(source,tmp)
        os.replace(tmp,target)
    finally:
        tmp.unlink(missing_ok=True)

def migrate_launchers(root,payload):
    # Only known previous FX Journal installation paths. Do not touch trading terminals.
    replace_launcher(payload/'FXJournal-root.exe',root/'FXJournal.exe')
    done=[]
    for ver in OLD_VERSIONS:
        old=root/'versions'/ver/'FXJournal.exe'
        if old.is_file():
            replace_launcher(payload/'FXJournal-forward.exe',old)
            done.append(ver)
    return done

def upgrade(root,data):
    payload=root/'versions'/VERSION
    n=verify_payload(payload)
    copy=backup_data(data)
    changed=migrate_launchers(root,payload)
    return n,copy,changed

def main():
    root=Path(sys.argv[1]).resolve()
    state=Path(os.environ['LOCALAPPDATA'])/'FXJournalWeb'
    state.mkdir(parents=True,exist_ok=True)
    data=Path(os.environ['APPDATA'])/'FX-TRADING JOURNAL'/'data'
    with (state/'upgrade-7.0.8.log').open('a',encoding='utf-8') as log:
        try:
            n,copy,changed=upgrade(root,data)
            print('OK: verified',n,'files; backup:',copy,'; launchers:',changed,file=log,flush=True)
            return 0
        except Exception:
            traceback.print_exc(file=log)
            if sys.platform=='win32':
                import ctypes
                ctypes.windll.user32.MessageBoxW(None,'Hybrid 7.0.8 upgrade could not finish. Your previous journal database has not been overwritten. See '+str(state/'upgrade-7.0.8.log'),'FX Trading Journal',0x10010)
            return 1

if __name__=='__main__':sys.exit(main())
