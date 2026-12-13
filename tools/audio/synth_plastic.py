"""Brick-toy plastic: physical / modal synthesis.

A moulded hollow ABS shell rings as a small set of inharmonic modes (~0.5-9 kHz depending on size) with
short, frequency-dependent decay, excited by a very brief contact-force pulse. Layers per hit:
  1. broadband contact transient (noise burst, ~1-4 ms)
  2. shell modes (inharmonic, size sets pitch and T60), weighted by the contact-pulse spectrum
  3. cavity / body "tok" (one low damped mode, hollow brick resonance)
  4. optional bounce (second micro-contact a few ms later) and tiny tanh non-linearity
Many-micro-impact scatter, comb rattles, friction scrapes and ratchet clicks build on the same blocks.
"""
import numpy as np
from . import dsp
from .dsp import rng_for  # noqa: F401  (re-export)

# plate/shell-like frequency ratios (not harmonic); perturbed per hit
SHELL_RATIOS = np.array([1.0, 1.62, 2.09, 2.76, 3.31, 4.12, 5.05, 6.2])
SHELL_AMPS = np.array([1.0, 0.82, 0.62, 0.5, 0.36, 0.26, 0.18, 0.12])


def shell_hit(rng, size=0.4, hardness=0.7, body=0.5, bounce=0.0, dur=None, drive=1.5, pitch=1.0, sub=0.0):
    """One plastic impact. size 0..1 (stud..big panel), hardness 0..1 (soft..sharp), body 0..1 hollow thock level."""
    f0 = 5400.0 * 2 ** (-3.3 * size) * pitch * rng.uniform(0.93, 1.07)
    t60 = (0.016 + 0.13 * size ** 1.4) * rng.uniform(0.8, 1.25)
    width = (0.00022 + 0.0011 * (1 - hardness)) * (1 + 1.6 * size)
    n = dsp.n_of(dur if dur else min(0.9, t60 * 2.2 + 0.05))
    ratios = SHELL_RATIOS * rng.uniform(0.96, 1.04, len(SHELL_RATIOS))
    freqs = f0 * ratios
    keep = freqs < dsp.SR * 0.42
    freqs = freqs[keep]
    k = np.arange(len(freqs))
    t60s = t60 / (1 + 0.42 * k) * rng.uniform(0.85, 1.15, len(freqs))
    amps = SHELL_AMPS[keep] * dsp.excite_weight(freqs, width) * rng.uniform(0.7, 1.0, len(freqs))
    x = dsp.modal(n, freqs, t60s, amps, rng.uniform(0, 6.28, len(freqs)))
    # cavity / body thock
    fc = f0 * rng.uniform(0.26, 0.38)
    x += body * 1.1 * dsp.modal(n, [fc, fc * 1.9], [t60 * 0.8, t60 * 0.45], [1.0, 0.35], rng.uniform(0, 6.28, 2))
    # contact transient
    tn = dsp.n_of(0.006)
    tr = dsp.click_noise(rng, tn, hp_hz=1200 + 2500 * hardness, t60=0.0012 + 0.003 * (1 - hardness))
    x[:tn] += tr * (0.5 + 0.9 * hardness) * (1.0 + 0.0 * size)
    if sub > 0:  # restrained low thump for big/heavy pieces
        fs = 62 * 2 ** (rng.uniform(-0.2, 0.3))
        x += sub * dsp.glide(n, fs * 1.6, fs, wave='sine') * dsp.env_exp(n, 0.11 + 0.1 * size)
    if bounce > 0:
        d = int(rng.uniform(0.003, 0.012) * dsp.SR)
        if d < n:
            x[d:] += bounce * x[:n - d] * rng.uniform(0.5, 0.9)
    x = dsp.softclip(x * 0.8, drive)
    return x


def snap(rng, tight=0.6, size=0.15):
    """Brick connect 'click-snap': press tick, then seating click ~25-60 ms later with a faint ring."""
    a = shell_hit(rng, size=size, hardness=0.9, body=0.25, dur=0.07)
    b = shell_hit(rng, size=size * 0.7, hardness=1.0, body=0.1, dur=0.06, pitch=1.18)
    m = dsp.Mix()
    m.add(a, 0, 0.75)
    m.add(b, rng.uniform(0.022, 0.05) * (1.4 - tight), 1.0)
    # faint friction slip between the two contacts
    slip = dsp.bp(rng.standard_normal(dsp.n_of(0.03)), 2500, 7000) * dsp.env_ad(dsp.n_of(0.03), 0.004, 0.02) * 0.12
    m.add(slip, 0.006)
    return m.render()


def click(rng, size=0.1, hardness=0.9, pitch=1.0):
    return shell_hit(rng, size=size, hardness=hardness, body=0.2, dur=0.05 + 0.1 * size, pitch=pitch)


def micro_bank(rng, count=28, hard=(0.55, 1.0), size=(0.02, 0.55)):
    """Pre-rendered pool of small plastic hits to scatter."""
    return [shell_hit(rng, size=rng.uniform(*size), hardness=rng.uniform(*hard), body=rng.uniform(0.1, 0.5),
                      dur=0.06 + rng.uniform(0, 0.08)) for _ in range(count)]


def scatter(rng, dur=0.6, n_events=24, bank=None, decay=3.0, size=(0.02, 0.5), gmax=1.0, pshift=(0.8, 1.35), first_big=True,
            curve='bounce'):
    """Stochastic many-micro-impact cloud: events with random timing, pitch and amplitude.
    curve='bounce': gaps shrink geometrically like a bouncing/settling pile; 'poisson': exponentially thinning rate."""
    bank = bank or micro_bank(rng, 22, size=size)
    m = dsp.Mix()
    if curve == 'bounce':
        gap = rng.uniform(0.012, 0.03)
        t = 0.0
        for i in range(n_events):
            amp = gmax * np.exp(-t * decay) * rng.uniform(0.5, 1.0)
            h = dsp.shift(bank[rng.integers(len(bank))], rng.uniform(*pshift))
            m.add(h, t, amp)
            t += gap * rng.uniform(0.6, 1.5)
            gap *= rng.uniform(0.86, 0.97)
            if t > dur:
                break
    else:
        # inhomogeneous Poisson via thinning
        t = 0.0
        rate0 = n_events / (dur * 0.45)
        while t < dur:
            t += rng.exponential(1.0 / (rate0 * np.exp(-t * decay * 0.5) + 1e-3))
            if t >= dur:
                break
            amp = gmax * np.exp(-t * decay) * rng.uniform(0.25, 1.0)
            m.add(dsp.shift(bank[rng.integers(len(bank))], rng.uniform(*pshift)), t, amp)
    out = m.render(dsp.n_of(dur))
    return out


def rattle(rng, dur=0.45, f=3200.0, g=0.93):
    """Loose-part rattle: comb/Karplus-resonant tail excited by a quick burst of micro-ticks."""
    n = dsp.n_of(dur)
    x = np.zeros(n)
    for i in range(rng.integers(6, 14)):
        j = int(rng.exponential(0.035) * dsp.SR)
        if j < n:
            x[j] += rng.uniform(0.3, 1.0) * rng.choice([-1, 1])
    x = dsp.hp(x, 900)
    ring = dsp.comb(x, dsp.SR / (f * rng.uniform(0.8, 1.2)), g=g, damp=0.55)
    ring *= dsp.env_exp(n, dur * 0.9)
    ring = dsp.resonator(ring, f * rng.uniform(0.9, 1.15), 4.0) + 0.4 * dsp.bp(ring, 1800, 6500)
    return ring


def scrape(rng, dur=0.5, f=2800.0, rough=0.6, bright=1.0):
    """Plastic-on-surface friction: noise through shell resonances with stick-slip amplitude modulation."""
    n = dsp.n_of(dur)
    x = rng.standard_normal(n)
    # stick-slip: random walk velocity + occasional micro-slips
    v = np.cumsum(rng.standard_normal(n // 64 + 2)) * 0.15
    v = np.interp(np.arange(n), np.arange(len(v)) * 64, v)
    am = 0.55 + 0.45 * np.tanh(2 * (v - v.mean()) * rough)
    slip = (rng.random(n) < 0.0012 * rough).astype(float)
    slip = np.convolve(slip, np.exp(-np.arange(300) / 40.0), 'same')
    am = np.clip(am + slip * 1.5, 0, 2.0)
    y = dsp.resonator(x, f, 3.0) + 0.6 * dsp.resonator(x, f * 1.62, 5.0) + 0.35 * dsp.hp(x, 2500 * bright)
    env = dsp.env_ad(n, 0.02, dur * 1.4) ** 0.5 * np.minimum(1, np.linspace(1, 0, n) * 6)
    return y * am * env


def ratchet(rng, ticks=5, span=0.22, size=0.12, rising=True):
    """Hip / joint ratchet: evenly spaced tiny clicks with slowly changing pitch and amplitude."""
    m = dsp.Mix()
    for i in range(ticks):
        u = i / max(1, ticks - 1)
        p = (1.0 + 0.18 * u) if rising else (1.18 - 0.18 * u)
        h = shell_hit(rng, size=size, hardness=0.95, body=0.15, dur=0.04, pitch=p)
        m.add(h, u * span * rng.uniform(0.96, 1.04), 0.55 + 0.45 * np.sin(np.pi * (0.2 + 0.6 * u)))
    return m.render()


# ------------------------------------------------------------------ size-class impacts
SIZE_CLASSES = {'xs': 0.06, 's': 0.22, 'm': 0.42, 'l': 0.68, 'xl': 0.92}


def plastic_impact(rng, cls='m'):
    s = SIZE_CLASSES[cls]
    sub = {'xs': 0, 's': 0, 'm': 0.1, 'l': 0.3, 'xl': 0.5}[cls]
    x = shell_hit(rng, size=s, hardness=rng.uniform(0.6, 0.95), body=0.5 + 0.3 * s, bounce=rng.uniform(0, 0.5) if cls != 'xs' else 0.2, sub=sub,
                  dur=0.05 + 0.5 * s)
    # tail of settling bits for larger pieces
    if s >= 0.4:
        tail = scatter(rng, dur=0.25 + 0.3 * s, n_events=int(6 + 10 * s), decay=6.0, gmax=0.22 + 0.1 * s)
        m = dsp.Mix().add(x, 0).add(tail, 0.03 + 0.03 * s)
        x = m.render()
    return x


def debris_burst(rng, size='s'):
    """Short 'many pieces landing' burst used by Snd.debris layers (scatter group)."""
    d = {'s': (0.32, 14), 'm': (0.55, 26), 'l': (0.9, 44)}[size]
    return scatter(rng, dur=d[0], n_events=d[1], decay=2.6, curve='poisson', size=(0.03, 0.55 if size == 's' else 0.8))
