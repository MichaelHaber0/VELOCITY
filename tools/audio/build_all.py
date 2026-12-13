"""One command rebuilds the whole audio library deterministically:

    python3 tools/audio/build_all.py [--only PREFIX ...] [--jobs N] [--no-pack]

Synthesis (fixed seeds, rng_for(event, variation)) -> process (trim, fades, loudness, peak) -> WAV master (gitignored,
assets/audio/_masters) -> ffmpeg libvorbis -> OGG (assets/audio/ogg, committed) -> manifest (AUDIO_MANIFEST.json) -> packs
(assets/audio/pack/audio.pack.js, music.pack.js, committed; appended to game/vendor.js by tools/build.mjs).
"""
import hashlib
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    __package__ = 'tools.audio'

import numpy as np
from . import analyze, catalog, dsp, encode, process

ROOT = Path(__file__).resolve().parents[2]
OGG = ROOT / 'assets/audio/ogg'
MASTERS = ROOT / 'assets/audio/_masters'


def render(job):
    name, i = job
    ev = catalog.EVENTS[name]
    dsp.set_sr(ev['sr'])
    rng = dsp.rng_for(name, i)
    x = ev['fn'](rng, i)
    x = np.asarray(x, dtype=float)
    if not np.isfinite(x).all():
        raise RuntimeError(f'{name}.{i}: non-finite samples')
    y, info = process.process(x, ev['sr'], ev['cat'], loop=ev['loop'])
    vid = catalog.var_id(name, i)
    (MASTERS / Path(vid).parent).mkdir(parents=True, exist_ok=True)
    y, einfo = encode.encode_verified(y, ev['sr'], ev['q'], MASTERS / f'{vid}.wav', OGG / f'{vid}.ogg', loop=ev['loop'])
    import soundfile as sf
    dec, fs = sf.read(str(OGG / f'{vid}.ogg'))
    m = analyze.measure(dec, fs, long=ev['loop'] or len(dec) / fs > 1.0)
    m.update(id=vid, event=name, pad_samples=einfo['pad'], body_samples=einfo['body_samples'], bytes=os.path.getsize(OGG / f'{vid}.ogg'), sr=fs, channels=1 if dec.ndim == 1 else dec.shape[1],
             gain_db=info['gain_db'], peak_limited=info['peak_limited'], target=info['target'],
             sha256=hashlib.sha256((OGG / f'{vid}.ogg').read_bytes()).hexdigest())
    if ev['loop']:
        mono = dec if dec.ndim == 1 else dec.mean(axis=1)
        mono = mono[:einfo['body_samples']]
        m['seam_jump'], m['seam_db'] = analyze.loop_seam(mono, fs)
    return m


def main(argv):
    only = []
    jobs_n = os.cpu_count() or 2
    do_pack = True
    a = list(argv)
    while a:
        t = a.pop(0)
        if t == '--only':
            while a and not a[0].startswith('--'):
                only.append(a.pop(0))
        elif t == '--jobs':
            jobs_n = int(a.pop(0))
        elif t == '--no-pack':
            do_pack = False
    OGG.mkdir(parents=True, exist_ok=True)
    MASTERS.mkdir(parents=True, exist_ok=True)
    catalog.load()
    names = [n for n in catalog.EVENTS if not only or any(n.startswith(p) for p in only)]
    jobs = [(n, i) for n in names for i in range(catalog.EVENTS[n]['nvar'])]
    t0 = time.time()
    print(f'{len(names)} events, {len(jobs)} variations, {jobs_n} workers')
    results = {}
    with ProcessPoolExecutor(max_workers=jobs_n) as ex:
        for k, m in enumerate(ex.map(render, jobs, chunksize=4)):
            results[m['id']] = m
            if k % 100 == 0:
                print(f'  {k}/{len(jobs)}', flush=True)
    print(f'rendered in {time.time() - t0:.1f}s')
    from . import manifest
    manifest.write(results, partial=bool(only))
    if do_pack and not only:
        from . import pack_audio
        pack_audio.build()
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
