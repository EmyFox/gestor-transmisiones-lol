"""Local champion conversion cache. No OBS or League mutations."""
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = Path(__file__).resolve().parent / 'scenes/media/champions'
GAME = Path(os.environ.get('LOL_GAME_DIR', 'D:/lol/Riot Games/League of Legends/Game'))
_pool = ThreadPoolExecutor(max_workers=2, thread_name_prefix='champion3d')
_lock = Lock()
_jobs = {}

def _canonical(name):
    if not re.fullmatch(r'[A-Za-z][A-Za-z0-9]{0,39}', name):
        raise ValueError('Invalid champion identifier')
    existing = next((p.stem for p in OUTPUT.glob('*.json') if p.stem.lower() == name.lower()), None)
    if existing: return existing
    return next((p.name.split('.')[0] for p in (GAME/'DATA/FINAL/Champions').glob('*.wad.client') if p.name.lower() == name.lower()+'.wad.client'), name)

def status(name, animation='idle'):
    if animation not in ('idle','death'): raise ValueError('Invalid animation')
    name = _canonical(name)
    output = OUTPUT if animation == 'idle' else OUTPUT.parent/'champions-death'
    key = name if animation == 'idle' else name+':death'
    meta = output/(name+'.json')
    if meta.is_file() and (output/(name+'.glb')).is_file():
        return {'status':'ready', **json.loads(meta.read_text())}
    with _lock:
        return {'id':name,'status':_jobs.get(key,'missing')}

def _convert(name, animation='idle'):
    key = name if animation == 'idle' else name+':death'
    try:
        subprocess.run([sys.executable, str(ROOT/'tools/lol2gltf/prepare_champions.py'), name, '--game', str(GAME), '--animation', animation], cwd=ROOT, check=True, timeout=180, capture_output=True)
        value='ready'
    except (OSError, subprocess.SubprocessError):
        value='unavailable'
    with _lock: _jobs[key]=value

def request(name, animation='idle'):
    current=status(name, animation)
    name=current['id']
    key=name if animation == 'idle' else name+':death'
    if current['status'] in ('ready','preparing'): return current
    if not (GAME/'DATA/FINAL/Champions'/(name+'.wad.client')).is_file():
        return {'id':name,'status':'unavailable'}
    with _lock:
        if _jobs.get(key) != 'preparing':
            if sum(s=='preparing' for s in _jobs.values()) >= 20:
                return {'id':name,'status':'busy'}
            _jobs[key]='preparing'
            _pool.submit(_convert,name,animation)
    return {'id':name,'status':'preparing'}
