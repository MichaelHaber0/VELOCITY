"""Static checks of the audio library (no browser): `python3 -m pytest -q tests/audio`  (npm run test:audio).

These verify the committed assets and tooling against AUDIO_MANIFEST.json. The behaviour of the engine inside the game is covered by
tools/audio/gameplay_audio_test.js (needs a built game + Playwright). Nothing here judges how the sounds *sound*; that is a human review.
"""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from tools.audio import analyze, catalog, dsp, encode, process, validate  # noqa: E402

MANIFEST = json.loads((ROOT / 'AUDIO_MANIFEST.json').read_text())
EVENTS = MANIFEST['events']
FILES = MANIFEST['files']
OGG = ROOT / 'assets/audio/ogg'
SURFACES = ['concrete', 'metal', 'wood', 'plastic', 'grass', 'dirt', 'gravel', 'water', 'tile']
KINDS = ['walk', 'run', 'sprint', 'land', 'slide']


def test_manifest_schema():
    assert MANIFEST['schema'] == 1 and MANIFEST['license'] == 'CC0-1.0'
    assert 'master' in MANIFEST['buses']
    need = {'name', 'bus', 'category', 'pack', 'variations', 'source', 'license', 'trigger', 'gain', 'pitchCents', 'spatial', 'voiceLimit', 'priority', 'cooldownMs', 'loop'}
    for name, e in EVENTS.items():
        assert need <= set(e), f'{name}: missing {need - set(e)}'
        assert e['name'] == name
        assert e['bus'] in MANIFEST['buses'] and e['bus'] != 'master', name
        assert len(e['variations']) >= 1, name
        assert e['license'] == 'CC0-1.0' and 'original' in e['source'], name
        assert 0 < e['gain'][0] <= e['gain'][1] <= 1.5, name
        assert e['voiceLimit'] >= 1 and 0 <= e['priority'] <= 10, name
        assert e['spatial']['mode'] in ('2d', '3d'), name


def test_required_families_exist():
    for s in SURFACES:
        for k in KINDS:
            assert f'step.{s}.{k}' in EVENTS, f'step.{s}.{k}'
    for z in ('xs', 's', 'm', 'l', 'xl'):
        assert f'plastic.hit.{z}' in EVENTS
    for m in ('metal', 'wood', 'glass', 'concrete'):
        for z in 'sml':
            assert f'impact.{m}.{z}' in EVENTS
    for n in ('plastic.click', 'plastic.snap', 'plastic.rattle', 'plastic.scrape', 'plastic.ratchet', 'plastic.scatter.s', 'plastic.scatter.m', 'plastic.scatter.l',
              'combat.hit.light', 'combat.hit.heavy', 'combat.hit.finisher', 'combat.block', 'combat.enemy_ko', 'combat.player_hurt', 'world.explosion.s', 'world.explosion.m',
              'world.explosion.l', 'ui.nav', 'ui.select', 'ui.back', 'ui.error', 'move.jump', 'interact.pickup', 'power.zap'):
        assert n in EVENTS, n


def test_repeated_families_have_enough_variations():
    for name, e in EVENTS.items():
        if validate.MIN6.match(name):
            assert len(e['variations']) >= 6, f'{name}: {len(e["variations"])} variations'


def test_every_file_exists_and_matches_manifest_hash():
    ids = [v for e in EVENTS.values() for v in e['variations']]
    assert len(ids) == len(set(ids)) == len(FILES)
    for vid in ids:
        p = OGG / f'{vid}.ogg'
        assert p.exists(), vid
        assert hashlib.sha256(p.read_bytes()).hexdigest() == FILES[vid]['sha256'], f'{vid}: stale manifest'
    stray = [p.name for p in OGG.glob('**/*.ogg') if p.stem not in set(ids)]
    assert not stray, stray


def test_validate_script_reports_no_errors():
    errs, warns, stats = validate.validate()
    assert errs == [], errs[:10]
    assert stats['events'] == len(EVENTS)


def test_decoded_files_do_not_clip_and_have_headroom():
    worst = -99.0
    for vid in FILES:
        x, fs = sf.read(str(OGG / f'{vid}.ogg'))
        pk = float(np.max(np.abs(x)))
        assert pk < 0.9999, vid
        worst = max(worst, 20 * np.log10(pk))
    assert worst <= -1.0, worst


def test_loops_are_loops():
    for name, e in EVENTS.items():
        if not e['loop']:
            continue
        for vid in e['variations']:
            f = FILES[vid]
            sec = f['body_samples'] / f['sr']
            assert sec >= {'ambience': 20, 'music': 10}.get(e['group'], 1.5), vid
            x, fs = sf.read(str(OGG / f'{vid}.ogg'))
            x = (x if x.ndim == 1 else x.mean(axis=1))[:f['body_samples']]
            jmax_ctx, lvl_ctx = analyze.loop_seam_ctx(x, fs)
            # the seam is judged against the loop's own material (see validate.py): not sharper than 4 mean steps / the sharpest natural step ...
            assert f['seam_jump'] <= max(validate.SEAM_JUMP_MAX, jmax_ctx), vid
            if e['pack'] == 'audio':      # ... and, for non-rhythmic loops, no bigger a 100 ms level step than 95% of the loop's own window pairs
                assert abs(f['seam_db']) <= max(validate.SEAM_DB_MAX, lvl_ctx), vid


def test_music_stems_are_lockstep_when_present():
    """All stems of a piece must have exactly the same DURATION (they start at one context time and loop together).
    Stems use different sample rates (multiples of 13), so counts differ; the duration must be an exact integer
    sample count at each stem's rate: 16 bars at 104 BPM = 3840/104 s = 480*sr/13 samples (credits: 56 bars = 1680*sr/13)."""
    pieces = (MANIFEST.get('music') or {}).get('pieces') or {}
    for state, P in pieces.items():
        bars = P['bars']
        assert bars in (16, 56), (state, bars)
        want = {}
        for stem, ev in P['stems'].items():
            f = FILES[EVENTS[ev]['variations'][0]]
            sr, body = f['sr'], f['body_samples']
            assert sr % 13 == 0, (state, stem, sr)
            assert body * 13 == 30 * bars * sr, f'{state}/{stem}: body {body} @ {sr} Hz is not {bars} bars at 104 BPM'
            want[stem] = body / sr
        assert max(want.values()) - min(want.values()) < 1e-9, f'{state}: stem durations differ {want}'


def test_music_intensity_builds_the_mix():
    """Offline, deterministic check of the adaptive layering (the browser test cannot compare levels at one loop position):
    mixing each 16-bar piece over a whole loop with the manifest's stem thresholds, the level must rise with intensity
    (lowest = pad only, 0.5 = core layers, 0.95 = everything) by at least 1 dB per step and 5 dB end to end."""
    import numpy as np
    from scipy.signal import resample_poly
    pieces = (MANIFEST.get('music') or {}).get('pieces') or {}

    def gain(th, i):
        lo, hi = th
        u = min(1.0, max(0.0, (i - lo) / max(0.01, hi - lo)))
        return u * u * (3 - 2 * u)

    for state, P in pieces.items():
        if P['bars'] != 16:
            continue
        assert set(P['thresholds']) == set(P['stems']), state
        sig = {}
        for stem, ev in P['stems'].items():
            vid = EVENTS[ev]['variations'][0]
            x, fs = sf.read(str(OGG / f'{vid}.ogg'))
            x = x[:FILES[vid]['body_samples']]
            sig[stem] = resample_poly(x, 44044, fs) if fs != 44044 else x
        n = min(len(v) for v in sig.values())
        lv = []
        for i in (0.05, 0.5, 0.95):
            mix = sum(gain(P['thresholds'][s], i) * sig[s][:n] for s in sig)
            lv.append(20 * np.log10(float(np.sqrt(np.mean(mix ** 2))) + 1e-12))
        assert lv[1] - lv[0] >= 1.0 and lv[2] - lv[1] >= 1.0 and lv[2] - lv[0] >= 5.0, (state, [round(v, 1) for v in lv])


def test_pack_budgets():
    errs, _, stats = validate.validate(skip_measure=True)
    assert errs == [], errs
    assert stats.get('audio_ogg_bytes', 0) <= validate.BUDGET['audio']
    assert stats.get('music_ogg_bytes', 0) <= validate.BUDGET['music']


def test_packs_are_embedded_in_the_game_bundle():
    v = ROOT / 'game/vendor.js'
    if not v.exists():
        pytest.skip('game/vendor.js not built')
    head = v.read_text()
    assert 'window.AUDIO_PACK' in head and 'window.AUDIO_MANIFEST' in head, 'run node tools/build.mjs (vendor.js has no audio pack)'


def test_synthesis_is_deterministic():
    """Re-render three events and compare the encoded bytes with the committed files (seeded synthesis + bitexact vorbis)."""
    catalog.load()
    for name, i in (('ui.select', 0), ('step.metal.run', 2), ('combat.hit.heavy', 1)):
        ev = catalog.EVENTS[name]
        dsp.set_sr(ev['sr'])
        x = np.asarray(ev['fn'](dsp.rng_for(name, i), i), dtype=float)
        y, _ = process.process(x, ev['sr'], ev['cat'], loop=ev['loop'])
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            encode.encode_verified(y, ev['sr'], ev['q'], Path(d) / 'a.wav', Path(d) / 'a.ogg', loop=ev['loop'])
            got = hashlib.sha256((Path(d) / 'a.ogg').read_bytes()).hexdigest()
        assert got == FILES[catalog.var_id(name, i)]['sha256'], name


def test_no_unlisted_external_audio_and_no_masters_committed():
    """Only OGG + packs are tracked. Any external audio file must be declared in THIRD_PARTY_ASSETS.md (expected: none)."""
    tp = (ROOT / 'THIRD_PARTY_ASSETS.md').read_text()
    assert re.search(r'^#+\s*Audio', tp, re.M), 'THIRD_PARTY_ASSETS.md needs an Audio section'
    out = subprocess.run(['git', 'ls-files', '--cached', '--others', '--exclude-standard'], cwd=ROOT, capture_output=True, text=True).stdout.split('\n')
    bad = [f for f in out if re.search(r'\.(wav|mp3|flac|aif|aiff|m4a|opus)$', f, re.I)]
    assert not bad, f'untracked/ignored-by-policy audio files in the tree: {bad[:5]}'


def test_analyzer_matches_reference_loudness():
    fs = 48000
    t = np.arange(fs * 2) / fs
    x = 0.1 * np.sin(2 * np.pi * 1000 * t)  # -20 dBFS 1 kHz sine -> -23.0 LUFS (BS.1770 reference point)
    assert analyze.lufs_integrated(x, fs) == pytest.approx(-23.0, abs=0.1)
