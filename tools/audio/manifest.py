"""AUDIO_MANIFEST.json (repo root) = event table + per-file measurements. A slimmed copy is embedded in the pack."""
import json
import os
import sys
from pathlib import Path

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    __package__ = 'tools.audio'

from . import analyze, catalog

ROOT = Path(__file__).resolve().parents[2]
PATH = ROOT / 'AUDIO_MANIFEST.json'
OGG = ROOT / 'assets/audio/ogg'


def event_record(ev):
    sp = ev['spatial']
    rec = dict(name=ev['name'], bus=ev['bus'], category=ev['cat'], group=ev['group'], pack=ev['pack'],
               variations=[catalog.var_id(ev['name'], i) for i in range(ev['nvar'])],
               source=catalog.SOURCE, license=catalog.LICENSE, trigger=ev['trigger'],
               gain=list(ev['gain']), pitchCents=list(ev['cents']),
               spatial=dict(mode=sp[0], refDistance=sp[1], maxDistance=sp[2], rolloff=sp[3]),
               voiceLimit=ev['limit'], priority=ev['prio'], cooldownMs=ev['cd'], loop=ev['loop'])
    rec.update(ev.get('extra') or {})
    return rec


def write(results, partial=False):
    catalog.load()
    prev = {}
    if PATH.exists():
        try:
            prev = json.loads(PATH.read_text()).get('files', {})
        except Exception:
            prev = {}
    import soundfile as sf
    events, files = {}, {}
    for name, ev in catalog.EVENTS.items():
        events[name] = event_record(ev)
        for vid in events[name]['variations']:
            if vid in results:
                files[vid] = results[vid]
            elif vid in prev and (OGG / f'{vid}.ogg').exists():
                files[vid] = prev[vid]
            elif (OGG / f'{vid}.ogg').exists():
                dec, fs = sf.read(str(OGG / f'{vid}.ogg'))
                m = analyze.measure(dec, fs, long=ev['loop'])
                m.update(id=vid, event=name, bytes=os.path.getsize(OGG / f'{vid}.ogg'), sr=fs)
                files[vid] = m
    for name, e in events.items():   # loops: tell the engine where the loop really ends (the file carries ENC_PAD extra samples)
        if e['loop']:
            f0 = files.get(e['variations'][0])
            if f0 and f0.get('body_samples'):
                e['loopLen'] = round(f0['body_samples'] / f0['sr'], 6)
    doc = dict(schema=1, generator='tools/audio/build_all.py', method='original procedural synthesis (numpy/scipy), deterministic seeds',
               license=catalog.LICENSE, buses=catalog.BUSES, events=events, files=files)
    extra = getattr(catalog, 'SECTIONS', {})
    for k, v in extra.items():
        doc[k] = v
    PATH.write_text(json.dumps(doc, indent=1, sort_keys=False) + '\n')
    n_ev, n_f = len(events), len(files)
    tot = sum(f.get('bytes', 0) for f in files.values())
    print(f'manifest: {n_ev} events, {n_f} files, {tot / 1e6:.2f} MB ogg')
    return doc


def slim(doc):
    """what the game needs at runtime (no measurements)"""
    out = dict(schema=doc['schema'], buses=doc['buses'], events={}, music=doc.get('music'), ambience=doc.get('ambience'), vehicles=doc.get('vehicles'))
    for n, e in doc['events'].items():
        out['events'][n] = {k: e[k] for k in ('bus', 'variations', 'gain', 'pitchCents', 'spatial', 'voiceLimit', 'priority', 'cooldownMs', 'loop', 'group', 'pack')}
        for k in ('startSample', 'bpm', 'loopLen'):
            if k in e:
                out['events'][n][k] = e[k]
        if e.get('stem'):
            out['events'][n]['stem'] = e['stem']
    return {k: v for k, v in out.items() if v is not None}
