"""Movement, plastic/material impact families and footstep registration."""
import numpy as np
from . import dsp, synth_plastic as sp, synth_surfaces as ss
from .synth_common import whoosh, thump, noise_burst, swell


def jump(rng):
    m = dsp.Mix()
    m.add(sp.shell_hit(rng, size=0.15, hardness=0.7, body=0.4, dur=0.08), 0.0, 0.6)
    n = dsp.n_of(0.16)
    cloth = dsp.bp(rng.standard_normal(n), 1500, 6000) * swell(n, 0.25, 1.5) * (0.6 + 0.4 * np.sin(dsp.TWO_PI * 33 * dsp.tax(n)))
    m.add(cloth, 0.01, 0.35)
    m.add(thump(rng, 170, 95, 0.06, amp=0.3), 0)
    m.add(whoosh(rng, 0.18, 500, 1600, q=1.1, a=0.3, flutter=0.1), 0.02, 0.25)
    return m.render()


def climb(rng):
    m = dsp.Mix()
    for i in range(rng.integers(2, 4)):
        m.add(sp.shell_hit(rng, size=rng.uniform(0.1, 0.25), hardness=0.8, body=0.4, dur=0.07), i * rng.uniform(0.09, 0.14), 0.7)
        m.add(sp.scrape(rng, dur=0.08, f=rng.uniform(2400, 3600)), i * 0.1, 0.4)
    return m.render()


def wallrun(rng):
    return sp.scrape(rng, dur=rng.uniform(0.35, 0.55), f=rng.uniform(2200, 3400), rough=0.9) * 0.9


def cloth(rng):
    n = dsp.n_of(rng.uniform(0.12, 0.25))
    x = dsp.hp(rng.standard_normal(n), 1800)
    x = dsp.lp(x, 9000) * swell(n, 0.35, 1.4) * (0.55 + 0.45 * np.abs(np.sin(dsp.TWO_PI * rng.uniform(18, 40) * dsp.tax(n))))
    return x


def register(add):
    M = dict(bus='movement', gain=(0.9, 1.0))
    add('move.jump', cat='move', nvar=6, fn=lambda r, i: jump(r), trigger='Player jumps', spatial=('3d', 2, 40, 1.4), limit=2, prio=5, cd=60, cents=(-80, 80), **M)
    add('move.climb', cat='move', nvar=4, fn=lambda r, i: climb(r), trigger='Climb / mantle / ledge grab', spatial=('3d', 2, 40, 1.4), limit=2, prio=4, cd=60, cents=(-80, 80), **M)
    add('move.wallrun', cat='move', nvar=4, fn=lambda r, i: wallrun(r), trigger='Wall-run scrape segment (repeat while running)', spatial=('3d', 2, 40, 1.4), limit=2, prio=4, cd=120, cents=(-100, 100), **M)
    add('move.cloth', cat='move_soft', nvar=6, fn=lambda r, i: cloth(r), trigger='Cape / equipment rustle (turns, landings, idles)', spatial=('3d', 2, 25, 1.5), limit=2, prio=2, cd=80, cents=(-150, 150), **M)
    # plastic impacts by size class (frequently repeated: 6 variations each)
    PL = dict(bus='combat', gain=(0.85, 1.0), cents=(-100, 100))
    for cls in sp.SIZE_CLASSES:
        add(f'plastic.hit.{cls}', cat='plastic_' + cls, nvar=6, fn=(lambda c: lambda r, i: sp.plastic_impact(r, c))(cls), trigger=f'Plastic brick/panel impact, size class {cls}',
            spatial=('3d', 2 + 4 * sp.SIZE_CLASSES[cls], 40 + 90 * sp.SIZE_CLASSES[cls], 1.3), limit=6, prio=3 + int(3 * sp.SIZE_CLASSES[cls]), cd=15, **PL)
    add('plastic.click', cat='plastic_xs', nvar=6, fn=lambda r, i: sp.click(r, 0.1, 0.9), trigger='Single brick click (detail layer)', spatial=('3d', 2, 30, 1.5), limit=4, prio=3, cd=20, **PL)
    add('plastic.snap', cat='plastic_snap', nvar=6, fn=lambda r, i: sp.snap(r, 0.7, 0.18), trigger='Brick connect snap (build/attach)', spatial=('3d', 2, 35, 1.5), limit=3, prio=4, cd=30, **PL)
    add('plastic.rattle', cat='plastic_s', nvar=4, fn=lambda r, i: sp.rattle(r), trigger='Loose-part rattle', spatial=('3d', 2, 35, 1.5), limit=2, prio=3, cd=60, **PL)
    add('plastic.scrape', cat='plastic_s', nvar=4, fn=lambda r, i: sp.scrape(r), trigger='Plastic friction scrape', spatial=('3d', 2, 35, 1.5), limit=2, prio=3, cd=80, **PL)
    add('plastic.ratchet', cat='plastic_xs', nvar=4, fn=lambda r, i: sp.ratchet(r), trigger='Hip/joint ratchet clicks', spatial=('3d', 2, 25, 1.5), limit=2, prio=3, cd=60, **PL)
    for s in ('s', 'm', 'l'):
        add(f'plastic.scatter.{s}', cat='plastic_scatter_' + s, nvar=4, fn=(lambda z: lambda r, i: sp.debris_burst(r, z))(s), trigger=f'Many-piece debris landing burst ({s}), used by Snd.debris',
            spatial=('3d', 4, 90, 1.2), limit=3, prio=4, cd=40, **PL)
    # other materials x size (3-4 variations)
    for kind in ('metal', 'wood', 'glass', 'concrete'):
        for cls in ('s', 'm', 'l'):
            add(f'impact.{kind}.{cls}', cat=f'impact_{cls}', nvar=4, fn=(lambda k, c: lambda r, i: ss.material_impact(r, k, c))(kind, cls), trigger=f'{kind} impact, size {cls}',
                spatial=('3d', 3 + 5 * sp.SIZE_CLASSES[cls], 50 + 100 * sp.SIZE_CLASSES[cls], 1.3), limit=4, prio=3 + int(3 * sp.SIZE_CLASSES[cls]), cd=25, **PL)
    # footsteps: surface x kind, 6 variations
    cats = {'walk': 'step_walk', 'run': 'step_run', 'sprint': 'step_sprint', 'land': 'step_land', 'slide': 'step_slide'}
    for surf in ss.SURFACES:
        for kind in ss.KINDS:
            add(f'step.{surf}.{kind}', cat=cats[kind], nvar=6, fn=(lambda s, k: lambda r, i: ss.step(r, s, k))(surf, kind),
                trigger=f'Footstep on {surf}, {kind}: toy-plastic foot + {surf} component', bus='movement', spatial=('3d', 2.5, 38 if kind in ('walk', 'run') else 55, 1.5),
                limit=3 if kind != 'slide' else 1, prio=3 if kind in ('walk', 'run') else 4, cd={'walk': 120, 'run': 90, 'sprint': 70, 'land': 150, 'slide': 250}[kind], gain=(0.85, 1.0), cents=(-70, 70))
