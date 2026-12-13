"""Stage 4b: synthetic character vocalisations. Source-filter synthesis (glottal pulse train + aspiration noise through time-varying formant resonators).

NOT recorded, NOT performed, NOT speech: short non-verbal expressions (effort, hurt, surprise, success, defeat, taunt/laugh) for three voice types:
  hero (adult, medium-low), thug (low, rough, creaky), civ (higher, lighter).
Events: voice.<type>.<expression> with 4 variations each (different phrase shapes + random pitch / formant / jitter draws).
"""
import numpy as np
from scipy import signal
from . import dsp

VOICE_SR = 24000
TWO_PI = 2 * np.pi

VOWELS = {          # F1..F4 of an adult male (Hz); scaled per voice type by the vocal-tract factor
    'a': (730, 1090, 2440, 3400), 'e': (530, 1840, 2480, 3500), 'i': (270, 2290, 3010, 3500), 'o': (570, 840, 2410, 3300),
    'u': (300, 870, 2240, 3300), 'ae': (660, 1720, 2410, 3300), 'uh': (640, 1190, 2390, 3300),
}
BW = (80.0, 100.0, 140.0, 190.0)

TYPES = {
    'hero': dict(f0=118.0, tract=1.00, open_q=0.62, breath=0.10, creak=0.00, rasp=0.00, lp=7800.0),
    'thug': dict(f0=84.0, tract=0.90, open_q=0.50, breath=0.18, creak=0.30, rasp=0.07, lp=6200.0),
    'civ': dict(f0=215.0, tract=1.17, open_q=0.68, breath=0.12, creak=0.00, rasp=0.00, lp=9500.0),
}
EXPRESSIONS = ['effort', 'hurt', 'surprise', 'success', 'defeat', 'taunt']
CAPTION = dict(effort='[exertion]', hurt='[pained grunt]', surprise='[gasp]', success='[cheer]', defeat='[groan]', taunt='[laughs]')


# ------------------------------------------------------------------ keyframes
def kf(t, dur, pts):
    return np.interp(t / dur, [p[0] for p in pts], [p[1] for p in pts])


def vowel_track(t, dur, path, tract):
    """path: [(t_norm, vowel)] -> (4, n) formant frequencies (Hz), linear transitions"""
    F = np.zeros((4, len(t)))
    for k in range(4):
        F[k] = np.interp(t / dur, [p[0] for p in path], [VOWELS[p[1]][k] for p in path]) * tract
    return F


def pulse_env(t, starts, gains, att=0.012, dec=0.07):
    env = np.zeros_like(t)
    for s, g in zip(starts, gains):
        u = t - s
        m = u > 0
        env[m] += g * (1 - np.exp(-u[m] / att)) * np.exp(-u[m] / dec)
    return env


# ------------------------------------------------------------------ source and filter
def glottal(rng, f0, n, open_q, creak):
    """Rosenberg glottal flow derivative with jitter, shimmer and optional creak (every other period weaker/shifted)."""
    jit = signal.sosfilt(signal.butter(2, 30 / (VOICE_SR / 2), 'low', output='sos'), rng.standard_normal(n))
    f = f0 * (1 + 0.012 * jit / (np.std(jit) + 1e-9))
    ph = np.cumsum(f) / VOICE_SR
    cyc = np.floor(ph).astype(int)
    frac = ph - cyc
    tp, tn = open_q * 0.68, open_q * 0.32
    g = np.zeros(n)
    m1 = frac < tp
    g[m1] = 0.5 * (1 - np.cos(np.pi * frac[m1] / tp))
    m2 = (frac >= tp) & (frac < tp + tn)
    g[m2] = np.cos(0.5 * np.pi * (frac[m2] - tp) / tn)
    d = np.diff(g, prepend=0.0) * (VOICE_SR / np.maximum(f, 40.0)) / 6.0
    shim = 1 + 0.04 * rng.standard_normal(cyc.max() + 2)
    d = d * shim[cyc]
    if np.max(creak) > 0:
        alt = np.where(cyc % 2 == 0, 1.0, 1.0 - 0.55 * creak)
        d = d * alt
    return d


def formant_filter(x, F, tract, block=48):
    """Cascade of four 2-pole resonators with block-wise time-varying centre frequencies (unity DC gain each)."""
    n = len(x)
    out = np.empty(n)
    zi = [np.zeros(2) for _ in range(4)]
    for s in range(0, n, block):
        e = min(n, s + block)
        seg = x[s:e]
        for k in range(4):
            fc = float(np.clip(F[k, (s + e) // 2], 150, VOICE_SR * 0.45))
            bw = BW[k] * (0.7 + 0.3 * tract)
            r = np.exp(-np.pi * bw / VOICE_SR)
            a1, a2 = 2 * r * np.cos(TWO_PI * fc / VOICE_SR), -r * r
            b0 = 1 - a1 - a2
            seg, zi[k] = signal.lfilter([b0], [1, -a1, -a2], seg, zi=zi[k])
        out[s:e] = seg
    return out


def render(rng, typ, d):
    """d: dict(dur, f0 [(t_norm, mult)], vowels [(t_norm, v)], amp (array fn) , breath (array fn), strain)"""
    ty = TYPES[typ]
    dur = d['dur']
    n = int(round(dur * VOICE_SR))
    t = np.arange(n) / VOICE_SR
    f0 = ty['f0'] * rng.uniform(0.94, 1.06) * kf(t, dur, d['f0'])
    if d.get('vib'):
        f0 = f0 * (1 + d['vib'] * np.sin(TWO_PI * 5.4 * t + rng.uniform(0, 6)) * np.clip(t / 0.25, 0, 1))
    tract = ty['tract'] * rng.uniform(0.97, 1.03)
    F = vowel_track(t, dur, d['vowels'], tract) * (1 + 0.10 * d.get('strain', 0.0))
    amp = d['amp'](t)
    breath = np.clip(d['breath'](t) + ty['breath'], 0, 1.4)
    creak = np.clip(ty['creak'] + d.get('creak', 0.0), 0, 0.9) * np.ones(n)
    src = glottal(rng, f0, n, np.clip(ty['open_q'] - 0.12 * d.get('strain', 0.0), 0.3, 0.8), creak)
    voiced = (1 - 0.6 * np.clip(breath, 0, 1)) * (1 - d.get('whisper', 0.0))
    asp = rng.standard_normal(n) * 0.35
    rasp = ty['rasp'] * rng.standard_normal(n) * (np.abs(src) > 0.05 * np.max(np.abs(src)))
    x = (src * voiced + asp * breath * 0.6 + rasp) * amp
    y = formant_filter(x, F, tract)
    y = dsp.hp(y, 70)
    y = dsp.lp(y, ty['lp'], 2)
    return y


# ------------------------------------------------------------------ expressions (each: list of phrase shapes, picked by variation index)
def _env(att, hold, dec, dur):
    """simple A-H-D envelope as a function of t (seconds)"""
    def f(t):
        a = np.clip(t / att, 0, 1) ** 1.5
        r = np.where(t < att + hold, 1.0, np.exp(-(t - att - hold) / dec))
        e = a * r
        return e * np.clip((dur - t) / 0.03, 0, 1)
    return f


def _breath(pts, dur):
    return lambda t: kf(t, dur, pts)


def effort(i):
    P = [
        dict(dur=0.26, f0=[(0, 1.12), (0.3, 1.0), (1, 0.82)], vowels=[(0, 'uh'), (0.2, 'a'), (1, 'uh')], amp=_env(0.012, 0.05, 0.09, 0.26), breath=_breath([(0, 0.9), (0.12, 0.25), (1, 0.2)], 0.26), strain=0.3),
        dict(dur=0.20, f0=[(0, 1.05), (1, 0.9)], vowels=[(0, 'uh'), (0.4, 'u'), (1, 'u')], amp=_env(0.01, 0.03, 0.07, 0.20), breath=_breath([(0, 0.7), (0.2, 0.15), (1, 0.1)], 0.20), strain=0.1),
        dict(dur=0.34, f0=[(0, 1.25), (0.4, 1.3), (1, 0.95)], vowels=[(0, 'i'), (0.25, 'ae'), (1, 'a')], amp=_env(0.018, 0.09, 0.1, 0.34), breath=_breath([(0, 0.5), (0.2, 0.15), (1, 0.15)], 0.34), strain=0.8),
        dict(dur=0.22, f0=[(0, 1.0), (1, 0.8)], vowels=[(0, 'uh'), (1, 'o')], amp=_env(0.01, 0.04, 0.08, 0.22), breath=_breath([(0, 0.8), (0.15, 0.3), (1, 0.3)], 0.22), strain=0.2),
    ]
    return P[i % len(P)]


def hurt(i):
    P = [
        dict(dur=0.32, f0=[(0, 1.0), (1, 0.7)], vowels=[(0, 'o'), (1, 'uh')], amp=_env(0.008, 0.02, 0.12, 0.32), breath=_breath([(0, 0.8), (0.15, 0.3), (1, 0.5)], 0.32), strain=0.4),
        dict(dur=0.50, f0=[(0, 1.1), (0.3, 0.95), (1, 0.7)], vowels=[(0, 'uh'), (0.5, 'a'), (1, 'uh')], amp=_env(0.02, 0.18, 0.14, 0.50), breath=_breath([(0, 0.4), (1, 0.4)], 0.50), strain=0.5, creak=0.4),
        dict(dur=0.55, f0=[(0, 1.3), (0.35, 1.15), (1, 0.8)], vowels=[(0, 'a'), (0.45, 'o'), (1, 'u')], amp=_env(0.012, 0.2, 0.15, 0.55), breath=_breath([(0, 0.2), (1, 0.35)], 0.55), strain=0.9, vib=0.01),
        dict(dur=0.45, f0=[(0, 1.35), (1, 0.9)], vowels=[(0, 'ae'), (1, 'a')], amp=_env(0.01, 0.15, 0.13, 0.45), breath=_breath([(0, 0.3), (1, 0.4)], 0.45), strain=0.9),
    ]
    return P[i % len(P)]


def surprise(i):
    P = [
        dict(dur=0.40, f0=[(0, 1.0), (0.25, 1.4), (1, 1.2)], vowels=[(0, 'a'), (1, 'a')], amp=_env(0.02, 0.14, 0.12, 0.40), breath=_breath([(0, 0.5), (0.3, 0.15), (1, 0.25)], 0.40), strain=0.7),
        dict(dur=0.45, f0=[(0, 0.9), (1, 1.35)], vowels=[(0, 'uh'), (1, 'a')], amp=_env(0.03, 0.14, 0.14, 0.45), breath=_breath([(0, 0.7), (0.25, 0.2), (1, 0.15)], 0.45), strain=0.4),
        dict(dur=0.70, f0=[(0, 1.0), (0.4, 1.25), (1, 0.95)], vowels=[(0, 'u'), (0.35, 'o'), (1, 'a')], amp=_env(0.05, 0.3, 0.18, 0.70), breath=_breath([(0, 0.2), (1, 0.3)], 0.70), strain=0.5, vib=0.008),
        dict(dur=0.50, f0=[(0, 1.2), (1, 1.5)], vowels=[(0, 'u'), (1, 'i')], amp=lambda t: np.sin(np.pi * np.clip(t / 0.5, 0, 1)) ** 1.5, breath=_breath([(0, 1.0), (1, 1.0)], 0.5), strain=0.2, whisper=0.75),   # inhaled gasp
    ]
    return P[i % len(P)]


def success(i):
    P = [
        dict(dur=0.60, f0=[(0, 1.0), (0.25, 1.3), (0.7, 1.15), (1, 0.95)], vowels=[(0, 'i'), (0.25, 'e'), (0.6, 'a'), (1, 'a')], amp=_env(0.03, 0.3, 0.12, 0.60), breath=_breath([(0, 0.15), (1, 0.2)], 0.60), strain=0.6),
        dict(dur=0.30, f0=[(0, 1.2), (1, 1.0)], vowels=[(0, 'a'), (1, 'a')], amp=_env(0.012, 0.08, 0.09, 0.30), breath=_breath([(0, 0.9), (0.15, 0.2), (1, 0.2)], 0.30), strain=0.6),
        dict(dur=0.65, f0=[(0, 0.9), (0.6, 1.45), (1, 1.35)], vowels=[(0, 'u'), (0.5, 'o'), (1, 'o')], amp=_env(0.05, 0.35, 0.12, 0.65), breath=_breath([(0, 0.1), (1, 0.2)], 0.65), strain=0.7, vib=0.012),
        dict(dur=0.42, f0=[(0, 1.05), (1, 0.95)], vowels=[(0, 'e'), (1, 'e')], amp=lambda t: pulse_env(t, [0.0, 0.2], [1.0, 0.8], 0.01, 0.06), breath=lambda t: 0.8 * np.exp(-(t % 0.2) / 0.02), strain=0.2),
    ]
    return P[i % len(P)]


def defeat(i):
    P = [
        dict(dur=1.00, f0=[(0, 1.1), (0.3, 1.0), (1, 0.65)], vowels=[(0, 'a'), (0.6, 'o'), (1, 'u')], amp=_env(0.04, 0.4, 0.3, 1.0), breath=_breath([(0, 0.1), (1, 0.6)], 1.0), strain=0.2),
        dict(dur=1.10, f0=[(0, 1.0), (0.15, 1.2), (1, 0.6)], vowels=[(0, 'o'), (0.3, 'o'), (1, 'u')], amp=_env(0.05, 0.5, 0.3, 1.1), breath=_breath([(0, 0.1), (1, 0.4)], 1.1), strain=0.5, vib=0.015),
        dict(dur=0.90, f0=[(0, 0.85), (1, 0.6)], vowels=[(0, 'a'), (1, 'uh')], amp=lambda t: np.sin(np.pi * np.clip(t / 0.9, 0, 1)) ** 1.2, breath=_breath([(0, 1.0), (1, 1.0)], 0.9), strain=0.0, whisper=0.7),   # sigh
        dict(dur=0.80, f0=[(0, 1.0), (1, 0.62)], vowels=[(0, 'uh'), (1, 'uh')], amp=_env(0.03, 0.3, 0.25, 0.8), breath=_breath([(0, 0.3), (1, 0.4)], 0.8), strain=0.3, creak=0.5),
    ]
    return P[i % len(P)]


def taunt(i):
    """laughter: a train of 'ha' bursts: breathy onset, voiced decay, pitch drifting down across the bursts"""
    cfg = [(4, 0.22, 'a', 1.0), (3, 0.18, 'e', 0.9), (5, 0.16, 'a', 1.05), (3, 0.26, 'o', 0.8)][i % 4]
    nb, per, v, pm = cfg
    dur = per * nb + 0.28

    def amp(t):
        return pulse_env(t, [k * per for k in range(nb)], [1.0 - 0.09 * k for k in range(nb)], 0.012, 0.075)

    def br(t):
        ph = np.zeros_like(t)
        for k in range(nb):
            u = t - k * per
            ph += np.where(u > 0, 0.9 * np.exp(-u / 0.022), 0.0)
        return ph + 0.18

    pts = [(0, 1.15 * pm)] + [((k * per + 0.05) / dur, (1.1 - 0.06 * k) * pm) for k in range(nb)] + [(1, 0.8 * pm)]
    pts = sorted(pts)
    return dict(dur=dur, f0=pts, vowels=[(0, v), (1, v)], amp=amp, breath=br, strain=0.4)


BUILD = dict(effort=effort, hurt=hurt, surprise=surprise, success=success, defeat=defeat, taunt=taunt)


def voice_fn(typ, expr):
    def fn(rng, i):
        return render(rng, typ, BUILD[expr](i))
    return fn


def register(add):
    from . import catalog
    names = {}
    for typ in TYPES:
        for expr in EXPRESSIONS:
            ev = f'voice.{typ}.{expr}'
            add(ev, 'voice', 4, voice_fn(typ, expr), f'{typ} voice, {expr} (synthetic non-verbal vocalisation)', 'voice', spatial=('3d', 5, 60, 1.3), limit=2, prio=6 if expr in ('hurt', 'defeat') else 5, cd=120 if expr != 'effort' else 250,
                gain=(0.85, 1.0), cents=(-60, 60), q=2, sr=VOICE_SR, group='essential', extra=dict(caption=CAPTION[expr]))
            names[ev] = CAPTION[expr]
    catalog.SECTIONS['voice'] = dict(types=list(TYPES), expressions=EXPRESSIONS, captions=CAPTION,
                                     note='synthetic formant vocalisations (non-verbal), not recordings and not speech; Snd.voice(type, expr, pos)')
