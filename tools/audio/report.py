"""Spectrogram contact sheets + per-family measurement table (feeds docs/AUDIO_REPORT.md).
   python3 tools/audio/report.py [--sheets] [--table]"""
import json
import statistics as st
import sys
from pathlib import Path

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    __package__ = 'tools.audio'

import numpy as np
import soundfile as sf
from . import analyze

ROOT = Path(__file__).resolve().parents[2]
OGG = ROOT / 'assets/audio/ogg'
OUT = ROOT / 'docs/audio'

SHEETS = {
    'ui': ['ui.nav.01', 'ui.select.01', 'ui.back.01', 'ui.error.01', 'ui.toggle_on.01', 'ui.slider.01', 'ui.open.01', 'ui.unlock.01', 'ui.achievement.01', 'ui.alert.01'],
    'plastic': ['plastic.hit.xs.01', 'plastic.hit.s.01', 'plastic.hit.m.01', 'plastic.hit.l.01', 'plastic.hit.xl.01', 'plastic.click.01', 'plastic.snap.01', 'plastic.rattle.01', 'plastic.scrape.01', 'plastic.scatter.m.01', 'plastic.scatter.l.01', 'plastic.ratchet.01'],
    'steps': ['step.concrete.walk.01', 'step.metal.run.01', 'step.wood.walk.01', 'step.grass.walk.01', 'step.gravel.run.01', 'step.dirt.sprint.01', 'step.water.walk.01', 'step.tile.walk.01', 'step.concrete.land.01', 'step.gravel.slide.01', 'step.water.land.01', 'step.plastic.sprint.01'],
    'combat': ['combat.hit.light.01', 'combat.hit.heavy.01', 'combat.hit.finisher.01', 'combat.whoosh.light.01', 'combat.whoosh.heavy.01', 'combat.block.01', 'combat.counter.01', 'combat.dodge.01', 'combat.enemy_ko.01', 'combat.player_hurt.01', 'proj.shot.01', 'world.explosion.m.01'],
    'powers': ['power.zap.01', 'power.bolt.01', 'power.storm.01', 'power.boom.01', 'power.rewind.01', 'power.freeze.01', 'power.phase.01', 'power.clone.01', 'power.heal.01', 'power.speed_whoosh.01', 'power.swoosh.01', 'power.dash.01'],
    'interact': ['interact.button.01', 'interact.switch.01', 'interact.door_open.01', 'interact.door_close.01', 'interact.lever.01', 'interact.pickup.01', 'interact.unlock.01', 'interact.puzzle.01', 'car.honk.01', 'amb.siren.01', 'amb.thunder.near.01', 'impact.shatter.01'],
    'ambience_loops': ['amb.bed.city_day.01', 'amb.bed.city_night.01', 'amb.traffic.01', 'amb.wind_low.01', 'amb.wind_high.01', 'amb.rain_light.01', 'amb.rain_heavy.01', 'amb.room_tone.01', 'amb.hum.01', 'amb.machinery.01'],
    'ambience_oneshots': ['amb.bird.01', 'amb.bird.02', 'amb.drip.01', 'amb.wind_gust.01', 'amb.helicopter_far.01', 'amb.pipe_knock.01', 'amb.door_far.01', 'amb.cricket_burst.01', 'amb.crow.01', 'amb.creak.01', 'amb.clank.01', 'amb.murmur.01'],
}
SHEET_OPTS = {'ambience_loops': dict(tmax=40.0, fmax=12000, width=640, height=120), 'ambience_oneshots': dict(tmax=9.5, fmax=12000, width=520, height=120)}


def sheets(only=None):
    OUT.mkdir(parents=True, exist_ok=True)
    for name, ids in SHEETS.items():
        if only and name not in only:
            continue
        items = []
        for i in ids:
            p = OGG / f'{i}.ogg'
            if not p.exists():
                continue
            x, fs = sf.read(str(p))
            items.append((i, x if x.ndim == 1 else x.mean(1), fs))
        o = dict(cols=2, width=520, height=130, fmax=16000, tmax=1.5)
        o.update(SHEET_OPTS.get(name, {}))
        analyze.contact_sheet(items, OUT / f'spec_{name}.png', **o)
        print('wrote', OUT / f'spec_{name}.png')


def table():
    d = json.loads((ROOT / 'AUDIO_MANIFEST.json').read_text())
    rows = {}
    for fid, f in d['files'].items():
        ev = d['events'][f['event']]
        rows.setdefault(ev['category'], []).append(f)
    out = ['| category | files | peak dBFS (mean/max) | true peak max | LUFS-M mean | LUFS-I mean | centroid Hz | bandwidth Hz | decay-30 ms | dur s | KB/file |', '|---|---|---|---|---|---|---|---|---|---|---|']
    for c, fs in sorted(rows.items()):
        li = [f['lufs_i'] for f in fs if 'lufs_i' in f]
        out.append(f"| {c} | {len(fs)} | {st.mean(f['peak_db'] for f in fs):.1f} / {max(f['peak_db'] for f in fs):.1f} | {max(f['true_peak_db'] for f in fs):.1f} | {st.mean(f['lufs_m'] for f in fs):.1f} | {(f'{st.mean(li):.1f}' if li else '-')} | {st.mean(f['centroid_hz'] for f in fs):.0f} | {st.mean(f['bandwidth_hz'] for f in fs):.0f} | {st.mean(f['decay30_ms'] for f in fs):.0f} | {st.mean(f['dur_s'] for f in fs):.2f} | {st.mean(f['bytes'] for f in fs) / 1024:.1f} |")
    return '\n'.join(out)


if __name__ == '__main__':
    if '--sheets' in sys.argv or len(sys.argv) == 1:
        sheets()
    if '--table' in sys.argv:
        print(table())
