"""Stage a private 7.0 installer build from an extracted official release runtime.
This never reads or changes installed journal data. Run from the ZIP checkout.
"""
import argparse, hashlib, json, re, shutil
from pathlib import Path
parser=argparse.ArgumentParser(__doc__)
parser.add_argument("release_payload",type=Path,help="Path to versions/6.7.1 extracted from the original EXE by 7-Zip")
parser.add_argument("--editable",action="store_true",help="Use desktop/frontend/dist after npm run build (rather than exact release UI)")
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
source=args.release_payload.resolve()
assert (source/'python/pythonw.exe').is_file(), "Expected original release payload with Python runtime"
original=json.loads((root/'windows/base-upgrade-manifest.json').read_text())
assert original['version']=='6.7.1'
for f,digest in original['sha256'].items():
    p=source/f
    if not p.is_file() or hashlib.sha256(p.read_bytes()).hexdigest()!=digest:raise SystemExit("Original release integrity mismatch: "+f)
dest=root/'stage/windows'
if dest.exists():shutil.rmtree(dest)
shutil.copytree(source,dest)
shutil.rmtree(dest/'app')
shutil.copytree(root/'windows/app',dest/'app',ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
if args.editable:
    dist=root/'desktop/frontend/dist'
    assert (dist/'index.html').is_file(), "Build the desktop frontend first."
    shutil.rmtree(dest/'app/dist')
    shutil.copytree(dist,dest/'app/dist')
# Launcher checks exactly these generated UI bytes.
ui=dest/'app/dist'
files=[ui/'index.html',*sorted((ui/'assets').glob('*'))]
hashes={p.relative_to(ui).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in files if p.is_file()}
p=dest/'app/backend/website.py'
s,n=re.subn(r'for name,digest in \{.*?\}\.items\(\):','for name,digest in '+repr(hashes)+'.items():',p.read_text(),count=1)
assert n==1
p.write_text(s,encoding='utf-8',newline='\n')
manifest={'version':'7.0.8','sha256':{p.relative_to(dest).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(dest.rglob('*')) if p.is_file() and p.name!='upgrade-manifest.json'}}
(dest/'upgrade-manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
print(f"Staged {len(manifest['sha256'])} files: {dest}")
