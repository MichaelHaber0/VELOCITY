"""Surface materials and footsteps. Each material is a small physical model:
 concrete: dull contact tick + damped low thud + sparse grit      metal: ringing modal bars/plates, clank
 wood: heavily damped low modes + knock transient                  glass: bright high-Q modes, tinkle scatter
 grass: soft band-limited swish                                    dirt/gravel: dense micro-impacts
 water: splash noise + rising-pitch bubble resonances              tile: sharp tick with short hollow ring
A footstep = toy-plastic foot component (small shell tick) + surface component, scaled by 'kind'."""
import numpy as np
from . import dsp, synth_plastic as sp


# ------------------------------------------------------------------ material impacts (size 0..1)
def metal_hit(rng, size=0.4, strength=0.7, dur=None):
    f0 = 1500 * 2 ** (-3.0 * size) * rng.uniform(0.9, 1.1)
    t60 = 0.15 + 1.4 * size ** 1.2
    n = dsp.n_of(dur or min(2.2, t60 * 1.3 + 0.06))
    # free-bar-ish ratios plus dense plate modes for bigger sheets
    ratios = np.array([1, 2.76, 5.40, 8.93, 13.34])
    nd = int(4 + 22 * size)
    dense = rng.uniform(1.1, 9.0, nd)
    freqs = f0 * np.concatenate([ratios, dense])
    keep = freqs < dsp.SR * 0.42
    freqs = freqs[keep]
    amps = np.concatenate([[1, .7, .5, .35, .25], rng.uniform(0.05, 0.4, nd)])[keep]
    t60s = (t60 / (1 + 0.15 * np.arange(len(freqs)) ** 0.8)) * rng.uniform(0.7, 1.2, len(freqs))
    width = 0.0002 + 0.0008 * (1 - strength)
    x = dsp.modal(n, freqs, t60s, amps * dsp.excite_weight(freqs, width), rng.uniform(0, 6.28, len(freqs)))
    tn = dsp.n_of(0.004)
    x[:tn] += dsp.click_noise(rng, tn, 2500, 0.001) * 0.9
    x = dsp.softclip(x * 0.55, 1.4)
    return x


def wood_hit(rng, size=0.4, strength=0.7):
    f0 = 520 * 2 ** (-2.6 * size) * rng.uniform(0.92, 1.08)
    t60 = 0.05 + 0.2 * size
    n = dsp.n_of(t60 * 2 + 0.06)
    ratios = np.array([1, 2.4, 4.1, 6.3])
    freqs = f0 * ratios * rng.uniform(0.97, 1.03, 4)
    x = dsp.modal(n, freqs, t60 / (1 + 0.6 * np.arange(4)), [1, .55, .3, .15], rng.uniform(0, 6.28, 4))
    tn = dsp.n_of(0.01)
    x[:tn] += dsp.lp(dsp.click_noise(rng, tn, 500, 0.003), 3500) * 0.9
    x += 0.5 * dsp.lp(rng.standard_normal(n), 900) * dsp.env_exp(n, 0.03)
    return dsp.softclip(x * 0.7, 1.3)


def glass_hit(rng, size=0.4, strength=0.7):
    f0 = 3000 * 2 ** (-1.5 * size) * rng.uniform(0.9, 1.1)
    t60 = 0.25 + 0.8 * size
    n = dsp.n_of(t60 * 1.2 + 0.05)
    freqs = f0 * np.array([1, 1.51, 2.32, 3.05, 4.4, 5.9]) * rng.uniform(0.97, 1.03, 6)
    keep = freqs < dsp.SR * 0.42
    x = dsp.modal(n, freqs[keep], t60 / (1 + 0.5 * np.arange(6))[keep], np.array([1, .8, .6, .45, .3, .2])[keep], rng.uniform(0, 6.28, 6)[keep])
    tn = dsp.n_of(0.004)
    x[:tn] += dsp.click_noise(rng, tn, 3500, 0.0012) * 0.7
    return x


def concrete_hit(rng, size=0.4, strength=0.7):
    n = dsp.n_of(0.06 + 0.25 * size)
    f0 = 210 * 2 ** (-1.6 * size) * rng.uniform(0.9, 1.1)
    x = dsp.modal(n, [f0, f0 * 1.9, f0 * 3.4], [0.05 + 0.1 * size, 0.04, 0.025], [1, 0.4, 0.25], rng.uniform(0, 6.28, 3))
    tn = dsp.n_of(0.012)
    x[:tn] += dsp.lp(dsp.click_noise(rng, tn, 600, 0.004), 3000) * 1.2
    x += 0.35 * dsp.lp(rng.standard_normal(n), 1800) * dsp.env_exp(n, 0.04 + 0.05 * size)
    # grit
    g = (rng.random(n) < 0.004).astype(float) * rng.standard_normal(n)
    x += dsp.bp(g, 1800, 5500) * 0.5 * dsp.env_exp(n, 0.1)
    return x


def glass_shatter(rng, size=0.5):
    """glass + plastic shatter: initial crack, dense tinkle cloud, plastic bits settling."""
    m = dsp.Mix()
    m.add(glass_hit(rng, 0.25, 1.0), 0, 0.7)
    m.add(dsp.hp(rng.standard_normal(dsp.n_of(0.05)), 2500) * dsp.env_exp(dsp.n_of(0.05), 0.03), 0, 0.5)
    bank = [glass_hit(rng, rng.uniform(0, 0.25)) * rng.uniform(0.3, 1.0) for _ in range(14)]
    cloud = sp.scatter(rng, dur=0.5 + 0.5 * size, n_events=int(30 + 50 * size), bank=bank, decay=2.2, curve='poisson', pshift=(0.85, 1.8), gmax=0.6)
    m.add(cloud, 0.02)
    m.add(sp.scatter(rng, dur=0.45, n_events=14, decay=4, gmax=0.4), 0.05)
    return m.render()


MATERIALS = {'metal': metal_hit, 'wood': wood_hit, 'glass': glass_hit, 'concrete': concrete_hit, 'plastic': None}


def material_impact(rng, kind, cls):
    size = sp.SIZE_CLASSES[cls]
    if kind == 'plastic':
        return sp.plastic_impact(rng, cls)
    x = MATERIALS[kind](rng, size=size, strength=rng.uniform(0.5, 1.0))
    if size >= 0.68:  # big ones: debris tail
        m = dsp.Mix().add(x, 0).add(sp.scatter(rng, dur=0.3 + 0.3 * size, n_events=int(10 + 14 * size), decay=5, gmax=0.3), 0.04)
        x = m.render()
    return x


# ------------------------------------------------------------------ footsteps
def _micro_noise(rng, n_ticks, span, f1, f2, amp=1.0, t60=0.004):
    n = dsp.n_of(span + 0.03)
    x = np.zeros(n)
    for _ in range(n_ticks):
        i = int(rng.exponential(span * 0.35) * dsp.SR)
        if i < n - 400:
            k = dsp.n_of(0.01)
            b = dsp.bp(rng.standard_normal(k), f1 * rng.uniform(0.8, 1.25), f2 * rng.uniform(0.8, 1.2)) * dsp.env_exp(k, t60 * rng.uniform(0.7, 1.5))
            b = b[:n - i]
            x[i:i + len(b)] += b * rng.uniform(0.3, 1.0) * amp
    return x


def _surface_contact(rng, surf, s):
    """surface component for one foot contact, strength s ~ 0.3..1.4; returns mono array."""
    if surf == 'concrete':
        n = dsp.n_of(0.12)
        f = rng.uniform(150, 230)
        x = dsp.modal(n, [f, f * 2.1], [0.06, 0.03], [0.7, 0.3], rng.uniform(0, 6.28, 2)) * s
        tn = dsp.n_of(0.012)
        x[:tn] += dsp.lp(dsp.click_noise(rng, tn, 400, 0.004), 2600) * 1.0 * s
        x[:dsp.n_of(0.1)] += _micro_noise(rng, int(3 + 5 * s), 0.07, 1500, 5000, 0.18 * s)[:dsp.n_of(0.1)]
        return x
    if surf == 'metal':
        n = dsp.n_of(0.3)
        f = rng.uniform(330, 720)
        fr = f * np.array([1, 2.76, 5.4, 8.9]) * rng.uniform(0.97, 1.03, 4)
        x = dsp.modal(n, fr, [0.22, 0.12, 0.07, 0.04], [0.8, 0.5, 0.3, 0.2], rng.uniform(0, 6.28, 4)) * s * 0.6
        tn = dsp.n_of(0.006)
        x[:tn] += dsp.click_noise(rng, tn, 2000, 0.0015) * s * 0.9
        return x
    if surf == 'wood':
        n = dsp.n_of(0.14)
        f = rng.uniform(170, 330)
        x = dsp.modal(n, [f, f * 2.4, f * 4.3], [0.07, 0.04, 0.025], [1, 0.45, 0.25], rng.uniform(0, 6.28, 3)) * s
        tn = dsp.n_of(0.01)
        x[:tn] += dsp.lp(dsp.click_noise(rng, tn, 500, 0.003), 3500) * 0.9 * s
        return x
    if surf == 'plastic':
        return sp.shell_hit(rng, size=rng.uniform(0.18, 0.3), hardness=0.85, body=0.55, dur=0.11) * s * 0.9
    if surf == 'grass':
        n = dsp.n_of(0.16)
        sw = dsp.bp(rng.standard_normal(n), 900, 5200) * dsp.env_ad(n, 0.012, 0.09) * 0.55
        th = dsp.modal(n, [95 * rng.uniform(0.9, 1.1)], [0.07], [0.6]) * 0.6
        return (sw + th) * s
    if surf == 'dirt':
        n = dsp.n_of(0.16)
        d = dsp.lp(rng.standard_normal(n), 1300) * dsp.env_ad(n, 0.004, 0.07)
        th = dsp.modal(n, [rng.uniform(110, 160)], [0.06], [0.8])
        g = _micro_noise(rng, int(5 + 8 * s), 0.1, 1200, 4200, 0.22)[:n]
        return (0.8 * d + th * 0.6 + np.pad(g, (0, n - len(g)))[:n]) * s
    if surf == 'gravel':
        n = dsp.n_of(0.24)
        g = _micro_noise(rng, int(16 + 22 * s), 0.17, 1500, 6500, 0.5, t60=0.006)[:n]
        d = dsp.lp(rng.standard_normal(n), 1500) * dsp.env_ad(n, 0.004, 0.06) * 0.35
        return (np.pad(g, (0, n - len(g)))[:n] + d) * s
    if surf == 'water':
        n = dsp.n_of(0.4)
        sp_ = dsp.sweep_bp(rng.standard_normal(n), 500, 2600, q=1.1) * dsp.env_ad(n, 0.004, 0.16) * 0.9
        x = sp_.copy()
        for _ in range(rng.integers(2, 5)):  # bubbles: rising-pitch decaying sines
            t0 = rng.uniform(0.01, 0.16)
            f = rng.uniform(500, 1700)
            k = dsp.n_of(0.08)
            b = dsp.glide(k, f, f * 1.45, wave='sine') * dsp.env_exp(k, 0.07) * rng.uniform(0.15, 0.4)
            i = int(t0 * dsp.SR)
            x[i:i + k] += b[:n - i]
        x += dsp.modal(n, [130], [0.12], [0.5])
        return x * s
    if surf == 'tile':
        n = dsp.n_of(0.14)
        f = rng.uniform(2200, 3600)
        x = dsp.modal(n, [f, f * 1.6, f * 2.5, 520], [0.035, 0.02, 0.012, 0.05], [0.9, 0.5, 0.3, 0.4], rng.uniform(0, 6.28, 4)) * s
        tn = dsp.n_of(0.005)
        x[:tn] += dsp.click_noise(rng, tn, 2500, 0.001) * 0.9 * s
        return x
    raise ValueError(surf)


SURFACES = ['concrete', 'metal', 'wood', 'plastic', 'grass', 'dirt', 'gravel', 'water', 'tile']
KINDS = ['walk', 'run', 'sprint', 'land', 'slide']
# per-kind: (strength, foot-plastic level, heel->toe gap range s, total dur s)
_KIND = {'walk': (0.55, 0.45, (0.04, 0.07), 0.22), 'run': (0.8, 0.55, (0.025, 0.04), 0.2), 'sprint': (1.1, 0.75, (0.02, 0.03), 0.26)}


def _slide(rng, surf, dur):
    n = dsp.n_of(dur)
    x = rng.standard_normal(n)
    cfg = {'concrete': (700, 5000, 0.6), 'metal': (1800, 7000, 0.7), 'wood': (400, 3000, 0.5), 'plastic': (2600, 7500, 0.8), 'grass': (900, 4200, 0.3),
           'dirt': (400, 2500, 0.4), 'gravel': (1200, 6500, 0.7), 'water': (500, 3500, 0.3), 'tile': (1500, 6500, 0.55)}[surf]
    y = dsp.bp(x, cfg[0], cfg[1]) * cfg[2]
    if surf in ('gravel', 'dirt'):
        gr = (rng.random(n) < 0.02).astype(float) * rng.standard_normal(n)
        y += dsp.bp(gr, 1500, 6500) * 1.4
    if surf == 'metal':
        y += 0.5 * dsp.resonator(x, rng.uniform(900, 1400), 12.0) + 0.3 * dsp.resonator(x, rng.uniform(2500, 3300), 14.0)
    if surf == 'water':
        y = dsp.sweep_bp(x, 400, 2200, q=0.9) * 1.1
    v = np.cumsum(rng.standard_normal(n // 128 + 2)) * 0.12
    v = np.interp(np.arange(n), np.arange(len(v)) * 128, v)
    y *= 0.7 + 0.3 * np.tanh(2 * (v - v.mean()))
    env = dsp.env_ad(n, 0.03, dur * 1.6) ** 0.6 * np.minimum(1, np.linspace(1, 0, n) * 5)
    # toy-plastic skitter underneath
    pl = sp.scrape(rng, dur=dur, f=rng.uniform(2200, 3400), rough=0.5) * 0.35
    return (y * env + pl) * 0.8


def step(rng, surf, kind):
    if kind == 'slide':
        return _slide(rng, surf, rng.uniform(0.38, 0.6))
    if kind == 'land':
        s = rng.uniform(1.05, 1.35)
        m = dsp.Mix()
        for k, (dly, g) in enumerate([(0.0, 1.0), (rng.uniform(0.006, 0.02), 0.85)]):  # both feet nearly together
            m.add(_surface_contact(rng, surf, s * 1.1), dly, g)
            m.add(sp.shell_hit(rng, size=rng.uniform(0.25, 0.4), hardness=0.7, body=0.7, dur=0.14), dly, 0.55 * g)
        n = dsp.n_of(0.45)
        thump = dsp.glide(n, 140, 62, wave='sine') * dsp.env_exp(n, 0.16) * (0.45 if surf not in ('metal', 'tile') else 0.3)
        if surf in ('grass', 'dirt', 'water'):
            thump *= 0.9
        m.add(thump, 0)
        m.add(sp.scatter(rng, dur=0.25, n_events=10, decay=7, gmax=0.28, size=(0.02, 0.3)), 0.03)  # loose toy bits
        return m.render()
    s, pf, gap, dur = _KIND[kind]
    m = dsp.Mix()
    g1 = rng.uniform(*gap)
    m.add(_surface_contact(rng, surf, s * rng.uniform(0.9, 1.08)), 0, 1.0)
    m.add(sp.shell_hit(rng, size=rng.uniform(0.1, 0.24), hardness=rng.uniform(0.75, 0.95), body=0.4, dur=0.09), 0, pf)
    m.add(_surface_contact(rng, surf, s * 0.6), g1, 0.6)  # toe contact
    m.add(sp.shell_hit(rng, size=rng.uniform(0.08, 0.2), hardness=0.9, body=0.3, dur=0.07), g1, pf * 0.55)
    if kind == 'sprint':
        n = dsp.n_of(0.2)
        m.add(dsp.glide(n, 120, 70, wave='sine') * dsp.env_exp(n, 0.09) * 0.25, 0)
    return m.render()
