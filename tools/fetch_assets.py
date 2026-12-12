#!/usr/bin/env python3
"""Download CC0 glTF models from Poly Haven (https://polyhaven.com, CC0) into a scratch dir.
usage: fetch_assets.py OUTDIR [id ...]   (no ids = everything in assets_manifest.json)"""
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
out = sys.argv[1]; ids = sys.argv[2:]
here = os.path.dirname(os.path.abspath(__file__))
if not ids:
    m = json.load(open(os.path.join(here, 'assets_manifest.json'))); ids = [i for v in m.values() for i in v]
def get(url, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if os.path.exists(dst) and os.path.getsize(dst) > 0: return
    req = urllib.request.Request(url, headers={'User-Agent': 'velocity-asset-fetch'})
    with urllib.request.urlopen(req, timeout=60) as r, open(dst, 'wb') as f: f.write(r.read())
def one(i):
    try:
        info = json.load(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/info/' + i, headers={'User-Agent': 'velocity-asset-fetch'}), timeout=30))
        files = json.load(urllib.request.urlopen(urllib.request.Request('https://api.polyhaven.com/files/' + i, headers={'User-Agent': 'velocity-asset-fetch'}), timeout=30))
        g = files['gltf']['1k']['gltf']; d = os.path.join(out, i)
        get(g['url'], os.path.join(d, os.path.basename(g['url'])))
        for rel, f in g['include'].items(): get(f['url'], os.path.join(d, rel))
        json.dump({'id': i, 'name': info.get('name'), 'authors': info.get('authors'), 'polycount': info.get('polycount'), 'dims': info.get('dimensions'), 'license': 'CC0'}, open(os.path.join(d, 'info.json'), 'w'))
        return i, info.get('polycount'), None
    except Exception as e: return i, None, repr(e)
with ThreadPoolExecutor(6) as ex:
    for i, pc, err in ex.map(one, ids): print(i, pc, err or 'ok', flush=True)
