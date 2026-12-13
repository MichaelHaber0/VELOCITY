"""Small reusable sound-design blocks shared by the family modules."""
import numpy as np
from . import dsp


def swell(n, a=0.4, p=1.6):
    """Smooth asymmetric swell envelope (0..1..0): rises over fraction a, falls over the rest."""
    x = np.linspace(0, 1, n)
    up = np.sin(0.5 * np.pi * np.clip(x / a, 0, 1)) ** p
    dn = np.cos(0.5 * np.pi * np.clip((x - a) / (1 - a), 0, 1)) ** p
    return np.where(x < a, up, dn)


def whoosh(rng, dur=0.25, f0=800, f1=3200, q=1.1, a=0.4, flutter=0.15, low=0.0):
    n = dsp.n_of(dur)
    x = rng.standard_normal(n)
    y = dsp.sweep_bp(x, f0, f1, q=q) * swell(n, a, 1.3)
    if low > 0:
        y += low * dsp.lp(x, 380) * swell(n, a * 0.9, 1.6)
    if flutter > 0:
        fr = rng.uniform(28, 55)
        y *= 1 - flutter + flutter * (0.5 + 0.5 * np.sin(dsp.TWO_PI * fr * dsp.tax(n) + rng.uniform(0, 6)))
    return y


def thump(rng, f0=120, f1=48, t60=0.15, n=None, amp=1.0):
    n = n or dsp.n_of(t60 * 1.6)
    return amp * dsp.glide(n, f0, f1, wave='sine') * dsp.env_exp(n, t60)


def noise_burst(rng, dur=0.05, lo=500, hi=6000, t60=0.02, attack=0.0):
    n = dsp.n_of(dur)
    x = dsp.bp(rng.standard_normal(n), lo, hi) * (dsp.env_ad(n, attack, t60) if attack else dsp.env_exp(n, t60))
    return x


def mallet(rng, f, t60=0.35, bright=1.0, ratios=(1, 2.76, 5.4, 8.93), dur=None, soft=0.0):
    """Struck-bar (glockenspiel/marimba-ish) note by modal synthesis; ratios inharmonic like a free bar."""
    n = dsp.n_of(dur or min(2.5, t60 * 1.4 + 0.05))
    r = np.array(ratios)[:4] * rng.uniform(0.995, 1.005, min(4, len(ratios)))
    fr = f * r
    keep = fr < dsp.SR * 0.42
    amps = np.array([1.0, 0.45, 0.22, 0.12])[:len(fr)] * bright ** np.arange(len(fr))
    t60s = t60 / (1 + 1.6 * np.arange(len(fr)))
    x = dsp.modal(n, fr[keep], t60s[keep], amps[keep], rng.uniform(0, 0.3, len(fr))[keep])
    tn = dsp.n_of(0.004)
    x[:tn] += dsp.click_noise(rng, tn, 2500, 0.001) * (0.35 - 0.3 * soft)
    return x


def bell(rng, f, t60=1.2, n_mod=7):
    """Brighter bell/chime: more modes, glassy."""
    n = dsp.n_of(min(3.0, t60 * 1.3))
    r = np.array([1, 2.0, 2.76, 4.07, 5.4, 6.6, 8.1])[:n_mod] * rng.uniform(0.99, 1.01, n_mod)
    fr = f * r
    keep = fr < dsp.SR * 0.42
    t60s = t60 / (1 + 0.9 * np.arange(n_mod))
    amps = 1.0 / (1 + 0.55 * np.arange(n_mod))
    return dsp.modal(n, fr[keep], t60s[keep], amps[keep], rng.uniform(0, 6.28, n_mod)[keep])


def crackle(rng, dur=0.3, rate=400.0, lo=1500, hi=9000, decay=0.0, amp=1.0):
    """Electrical crackle: random sparse impulses through a bandpass, rate (events/sec) optionally decaying."""
    n = dsp.n_of(dur)
    t = dsp.tax(n)
    rt = rate * np.exp(-decay * t)
    imp = (rng.random(n) < rt / dsp.SR).astype(float) * rng.standard_normal(n) * 3
    return dsp.bp(imp, lo, hi) * amp


def vibrato(n, rate=5.5, depth=0.004, ph=0.0):
    return 1 + depth * np.sin(dsp.TWO_PI * rate * dsp.tax(n) + ph)


def tone_note(rng, f, dur, wave='sine', a=0.01, r=0.06, vib=0.0):
    n = dsp.n_of(dur)
    ph = dsp.TWO_PI * np.cumsum(f * (vibrato(n, 5.5, vib) if vib else 1.0) * np.ones(n)) / dsp.SR
    if wave == 'sine':
        y = np.sin(ph)
    elif wave == 'tri':
        y = 2 * np.abs(2 * ((ph / dsp.TWO_PI) % 1) - 1) - 1
    elif wave == 'saw':
        y = 2 * ((ph / dsp.TWO_PI) % 1) - 1
    else:
        y = np.sign(np.sin(ph))
    e = np.minimum(1, dsp.tax(n) / max(a, 1e-4)) * np.minimum(1, (dur - dsp.tax(n)) / max(r, 1e-4))
    return y * np.clip(e, 0, 1)


def stick_slip(rng, n, rate=0.15, block=64):
    v = np.cumsum(rng.standard_normal(n // block + 2)) * rate
    v = np.interp(np.arange(n), np.arange(len(v)) * block, v)
    return v - v.mean()
