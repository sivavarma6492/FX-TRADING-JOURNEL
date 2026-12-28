"""Refresh staged installer payload hashes after compiling the NSIS launchers."""
import hashlib,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'stage/windows'
for file in ('FXJournal.exe','FXJournal-root.exe','FXJournal-forward.exe','app/backend/website.py','app/dist/index.html'):
    if not (root/file).is_file(): raise SystemExit('Missing staged file: '+file)
manifest={'version':'7.0.8','sha256':{p.relative_to(root).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(root.rglob('*')) if p.is_file() and p.name!='upgrade-manifest.json'}}
(root/'upgrade-manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
print('Verified payload manifest generated:',len(manifest['sha256']),'files')
