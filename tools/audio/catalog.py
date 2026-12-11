"""Event catalog: every sound event of the game (name, bus, loudness category, variation count, synth function,
spatial/limits metadata). Synth modules register their events here via register(add)."""
import importlib
import os

BUSES = ['master', 'music', 'voice', 'combat', 'movement', 'environment', 'interface', 'vehicles', 'cinematics']
SOURCE = 'original procedural synthesis (numpy/scipy), CC0'
LICENSE = 'CC0-1.0'
EVENTS = {}
SECTIONS = {}      # extra top-level manifest sections (ambience layer map, music pieces, vehicles) filled by the synth modules in register()
MODULES = ['synth_move', 'synth_combat', 'synth_powers', 'synth_ui', 'synth_ambience', 'synth_vehicle', 'synth_voice', 'synth_music']


def group_of(name):
    p = name.split('.')[0]
    if p == 'amb':
        return 'ambience'
    if p == 'music':
        return 'music'
    return 'essential'


def add(name, cat, nvar, fn, trigger, bus, spatial=('2d', 1, 20, 1), limit=4, prio=5, cd=0, gain=(1.0, 1.0), cents=(0, 0), loop=False,
        q=4, sr=48000, channels=1, pack='audio', group=None, extra=None):
    assert name not in EVENTS, name
    assert bus in BUSES, bus
    EVENTS[name] = dict(name=name, cat=cat, nvar=nvar, fn=fn, trigger=trigger, bus=bus, spatial=spatial, limit=limit, prio=prio, cd=cd, gain=gain,
                        cents=cents, loop=loop, q=q, sr=sr, channels=channels, pack=pack, group=group or group_of(name), extra=extra or {})


def load():
    if EVENTS:
        return EVENTS
    skip = {x for x in os.environ.get('VELOCITY_AUDIO_SKIP', '').split(',') if x}   # development: build a subset of the synth modules, e.g. VELOCITY_AUDIO_SKIP=synth_music
    for m in MODULES:
        if m in skip:
            continue
        try:
            mod = importlib.import_module(f'{__package__}.{m}')
        except ModuleNotFoundError as e:  # modules for later stages may not exist yet
            if m in str(e):
                continue
            raise
        if hasattr(mod, 'register'):
            mod.register(add)
    return EVENTS


def var_id(name, i):
    return f'{name}.{i + 1:02d}'
