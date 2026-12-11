"""Validation of the audio library against AUDIO_MANIFEST.json. Exit code 0 = all hard checks pass.

Checks: manifest schema/fields; >=1 variation per event (>=6 for frequently repeated families); every referenced file exists and decodes;
decoded peak <= -1.0 dBFS; zero clipped samples; leading/trailing silence limits; loop seam metric; loudness inside the category window;
duration sanity; bus names valid; license present (non-original sources must be listed in THIRD_PARTY_ASSETS.md); no stray OGGs;
packs contain exactly the manifest files (byte-identical); pack size budgets.
"""
import base64
import hashlib
import json
import re
import sys
from pathlib import Path

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    __package__ = 'tools.audio'

import numpy as np
import soundfile as sf
from . import analyze, catalog, process

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / 'AUDIO_MANIFEST.json'
OGG = ROOT / 'assets/audio/ogg'
PACKS = {'audio': ROOT / 'assets/audio/pack/audio.pack.js', 'music': ROOT / 'assets/audio/pack/music.pack.js'}
BUDGET = {'audio': 9 * 1024 * 1024, 'music': 14 * 1024 * 1024}
MIN6 = re.compile(r'^(step\.|plastic\.hit\.|combat\.hit\.(light|heavy)$|ui\.(nav|select)$|interact\.pickup$|combat\.whoosh\.)')
PEAK_LIMIT_DB = -1.0
LEAD_MAX_MS = 10.0
TAIL_MAX_MS = 60.0       # clips < 1 s (clips >= 1 s: 120 ms, the lossy codec smears very long decays)
SEAM_JUMP_MAX = 4.0
SEAM_DB_MAX = 1.5


def parse_pack(path):
    ids = {}
    pat = re.compile(r'^"([^"]+)":"([A-Za-z0-9+/=]+)",?$')
    for line in path.read_text().splitlines():
        m = pat.match(line)
        if m:
            ids[m.group(1)] = m.group(2)
    return ids


def validate(verbose=False, skip_measure=False):
    errs, warns = [], []
    stats = dict(files=0, events=0)
    doc = json.loads(MANIFEST.read_text())
    buses = set(doc['buses'])
    third = (ROOT / 'THIRD_PARTY_ASSETS.md').read_text() if (ROOT / 'THIRD_PARTY_ASSETS.md').exists() else ''
    seen_ids = set()
    by_pack = {'audio': {}, 'music': {}}
    for name, e in doc['events'].items():
        stats['events'] += 1
        if e['bus'] not in buses or e['bus'] == 'master':
            errs.append(f'{name}: bad bus {e["bus"]}')
        if not e.get('license'):
            errs.append(f'{name}: license missing')
        if not e.get('source'):
            errs.append(f'{name}: source missing')
        if 'original' not in e.get('source', '') and name not in third:
            errs.append(f'{name}: external source not listed in THIRD_PARTY_ASSETS.md')
        if not e['variations']:
            errs.append(f'{name}: no variations')
        if MIN6.match(name) and len(e['variations']) < 6:
            errs.append(f'{name}: only {len(e["variations"])} variations (<6)')
        if e['spatial']['mode'] not in ('2d', '3d'):
            errs.append(f'{name}: spatial mode')
        if e['voiceLimit'] < 1 or e['cooldownMs'] < 0 or not (e['gain'][0] <= e['gain'][1]) or not (e['pitchCents'][0] <= e['pitchCents'][1]):
            errs.append(f'{name}: limits/ranges')
        if e['spatial']['maxDistance'] < e['spatial']['refDistance']:
            errs.append(f'{name}: maxDistance < refDistance')
        cat = e['category']
        if cat not in process.CATS:
            errs.append(f'{name}: unknown loudness category {cat}')
            continue
        tgt, kind = process.CATS[cat]
        if kind == 'm':
            tgt += process.SFX_OFFSET
        for vid in e['variations']:
            if vid in seen_ids:
                errs.append(f'{vid}: duplicate id')
            seen_ids.add(vid)
            by_pack[e['pack']][vid] = e
            p = OGG / f'{vid}.ogg'
            if not p.exists():
                errs.append(f'{vid}: file missing')
                continue
            if skip_measure:
                continue
            try:
                x, fs = sf.read(str(p))
            except Exception as ex:  # noqa: BLE001
                errs.append(f'{vid}: does not decode ({ex})')
                continue
            stats['files'] += 1
            mono = x if x.ndim == 1 else x.mean(axis=1)
            bodyN = (doc['files'].get(vid) or {}).get('body_samples')
            if bodyN:  # judge the content, not the encoder's decoder-loss pad (see encode.ENC_PAD)
                mono = mono[:bodyN]
            dur = len(mono) / fs
            pk = analyze.peak_db(x)
            if pk > PEAK_LIMIT_DB:
                errs.append(f'{vid}: peak {pk:.2f} dBFS > {PEAK_LIMIT_DB}')
            c = analyze.clip_count(x)
            if c:
                errs.append(f'{vid}: {c} clipped samples')
            if not e['loop']:
                lead, tail = analyze.lead_tail_silence_ms(mono, fs)
                if lead > LEAD_MAX_MS:
                    errs.append(f'{vid}: leading silence {lead:.1f} ms > {LEAD_MAX_MS}')
                if tail > (TAIL_MAX_MS if dur < 1.0 else 2 * TAIL_MAX_MS):
                    errs.append(f'{vid}: trailing silence {tail:.1f} ms > {TAIL_MAX_MS if dur < 1.0 else 2 * TAIL_MAX_MS}')
                if not (0.008 <= dur <= 8.5):
                    errs.append(f'{vid}: duration {dur:.2f}s out of range')
                lm = analyze.lufs_momentary_max(mono, fs) if kind == 'm' else analyze.lufs_integrated(mono, fs)
            else:
                if e['group'] == 'ambience' and dur < 20:
                    errs.append(f'{vid}: ambience loop shorter than 20 s ({dur:.1f})')
                if dur > 200:
                    errs.append(f'{vid}: loop longer than 200 s')
                jump, sdb = analyze.loop_seam(mono, fs)
                # the seam is judged against the material itself: not sharper than 4 mean steps or the sharpest step inside the loop (a percussive stem may start on a hit),
                # and for non-rhythmic (audio pack) loops no bigger a level step than 95% of the loop's own 100 ms window pairs (or SEAM_DB_MAX if steadier)
                jmax_ctx, lvl_ctx = analyze.loop_seam_ctx(mono, fs)
                jlim = max(SEAM_JUMP_MAX, jmax_ctx)
                llim = max(SEAM_DB_MAX, lvl_ctx) if e['pack'] == 'audio' else None
                if jump > jlim or (llim is not None and abs(sdb) > llim):
                    errs.append(f'{vid}: loop seam jump={jump:.2f} step-units (limit {jlim:.1f}), level delta={sdb:.2f} dB (limit {llim})')
                lm = analyze.lufs_integrated(mono, fs)
            lo, hi = tgt + process.WINDOW[0], tgt + process.WINDOW[1]
            if kind == 'i':
                lo, hi = tgt - 3.0, tgt + 3.0
            if not (lo <= lm <= hi):
                errs.append(f'{vid}: loudness {lm:.1f} LUFS outside [{lo:.1f}, {hi:.1f}] for category {cat}')
            mf = doc['files'].get(vid)
            if not mf:
                errs.append(f'{vid}: no measurement record in manifest')
            elif abs(mf['peak_db'] - pk) > 0.1:
                errs.append(f'{vid}: manifest peak {mf["peak_db"]:.2f} != actual {pk:.2f} (stale manifest)')
    # stray files
    for p in OGG.glob('**/*.ogg'):
        if p.stem not in seen_ids:
            errs.append(f'stray ogg not in manifest: {p.name}')
    # packs
    for pack, path in PACKS.items():
        want = by_pack[pack]
        if not want and not path.exists():
            continue
        if not path.exists():
            errs.append(f'{path.name}: missing')
            continue
        got = parse_pack(path)
        if set(got) != set(want):
            errs.append(f'{path.name}: contents differ from manifest (missing {sorted(set(want) - set(got))[:3]}, extra {sorted(set(got) - set(want))[:3]})')
        tot = 0
        for vid, b64 in got.items():
            raw = base64.b64decode(b64)
            tot += len(raw)
            p = OGG / f'{vid}.ogg'
            if p.exists() and hashlib.sha256(raw).digest() != hashlib.sha256(p.read_bytes()).digest():
                errs.append(f'{path.name}: {vid} differs from ogg on disk')
        stats[f'{pack}_ogg_bytes'] = tot
        stats[f'{pack}_js_bytes'] = path.stat().st_size
        if tot > BUDGET[pack]:
            errs.append(f'{pack} pack {tot / 1e6:.2f} MB exceeds budget {BUDGET[pack] / 1e6:.1f} MB')
    if verbose:
        print(json.dumps(stats))
        for w in warns:
            print('warn:', w)
        for e in errs:
            print('ERR:', e)
    return errs, warns, stats


if __name__ == '__main__':
    errs, warns, stats = validate(verbose=True)
    print(f'{len(errs)} errors, {len(warns)} warnings; {stats}')
    sys.exit(1 if errs else 0)
