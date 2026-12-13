"""Shared DSP primitives for the VELOCITY procedural audio library (numpy/scipy only).

Everything is deterministic: callers pass a numpy Generator built by rng_for(key...).
Sample rate is a module global (SR) so music can render at 44.1 kHz and SFX at 48 kHz:
always access it as dsp.SR (never `from dsp import SR`).
"""
import zlib
import numpy as np
from scipy import signal

SR = 48000
TWO_PI = 2.0 * np.pi
LN1000 = 6.907755  # ln(1000): T60 -> time constant  tau = T60 / 6.9078


def set_sr(sr):
    global SR
    SR = int(sr)


def rng_for(*key):
    """Deterministic Generator from a string key (crc32), stable across runs and platforms."""
    seed = zlib.crc32('|'.join(str(k) for k in key).encode()) & 0xFFFFFFFF
    return np.random.default_rng(seed)


def n_of(sec):
    return max(1, int(round(sec * SR)))


def tax(n):
    return np.arange(n) / SR


def db(x):
    return 10 ** (x / 20.0)


def to_db(x):
    return 20 * np.log10(max(float(x), 1e-12))


def peak(x):
    return float(np.max(np.abs(x))) if len(x) else 0.0


# ------------------------------------------------------------------ filters
def _sos(kind, fc, order, sr=None):
    sr = sr or SR
    nyq = sr / 2.0
    if kind == 'band':
        f1, f2 = fc
        f1 = float(np.clip(f1, 20.0, nyq * 0.9))
        f2 = float(np.clip(f2, f1 * 1.05, nyq * 0.96))
        return signal.butter(order, [f1 / nyq, f2 / nyq], btype='band', output='sos')
    fc = float(np.clip(fc, 20.0, nyq * 0.96))
    return signal.butter(order, fc / nyq, btype='low' if kind == 'lowpass' else 'high', output='sos')


def lp(x, fc, order=2):
    return signal.sosfilt(_sos('lowpass', fc, order), x)


def hp(x, fc, order=2):
    return signal.sosfilt(_sos('highpass', fc, order), x)


def bp(x, f1, f2, order=2):
    return signal.sosfilt(_sos('band', (f1, f2), order), x)


def resonator(x, f, q):
    """2-pole resonant bandpass (peak gain ~ unity at f) applied to x."""
    f = float(np.clip(f, 30, SR * 0.45))
    w0 = TWO_PI * f / SR
    alpha = np.sin(w0) / (2 * q)
    b = [alpha, 0, -alpha]
    a = [1 + alpha, -2 * np.cos(w0), 1 - alpha]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)


def sweep_bp(x, f0, f1, q=2.0, curve=1.0, block=96):
    """Time-varying resonant band-pass sweep f0->f1 (exponential, `curve` bends it) using block-wise
    biquads with state carry-over. Used for whooshes/swooshes."""
    n = len(x)
    out = np.empty(n)
    zi = np.zeros(2)
    for s in range(0, n, block):
        e = min(n, s + block)
        u = ((s + e) / 2) / max(1, n - 1)
        u = u ** curve
        f = f0 * (f1 / f0) ** u
        w0 = TWO_PI * np.clip(f, 30, SR * 0.45) / SR
        alpha = np.sin(w0) / (2 * q)
        b = np.array([alpha, 0, -alpha])
        a = np.array([1 + alpha, -2 * np.cos(w0), 1 - alpha])
        y, zi = signal.lfilter(b / a[0], a / a[0], x[s:e], zi=zi)
        out[s:e] = y
    return out


def sweep_lp(x, f0, f1, q=0.7, block=96):
    n = len(x)
    out = np.empty(n)
    zi = np.zeros(2)
    for s in range(0, n, block):
        e = min(n, s + block)
        u = ((s + e) / 2) / max(1, n - 1)
        f = f0 * (f1 / f0) ** u
        w0 = TWO_PI * np.clip(f, 30, SR * 0.45) / SR
        alpha = np.sin(w0) / (2 * q)
        cw = np.cos(w0)
        b = np.array([(1 - cw) / 2, 1 - cw, (1 - cw) / 2])
        a = np.array([1 + alpha, -2 * cw, 1 - alpha])
        y, zi = signal.lfilter(b / a[0], a / a[0], x[s:e], zi=zi)
        out[s:e] = y
    return out


def comb(x, delay, g=0.9, damp=0.4):
    """Karplus-Strong style feedback comb with a 2-tap damping lowpass in the loop."""
    d = max(2, int(round(delay)))
    a = np.zeros(d + 2)
    a[0] = 1.0
    a[d] -= g * (1 - damp / 2)
    a[d + 1] -= g * (damp / 2)
    return signal.lfilter([1.0], a, x)


# ------------------------------------------------------------------ envelopes / shaping
def env_exp(n, t60):
    return np.exp(-tax(n) * LN1000 / max(t60, 1e-4))


def env_ad(n, attack, t60):
    e = env_exp(n, t60)
    a = max(1, int(attack * SR))
    e[:a] *= np.linspace(0, 1, a) ** 1.5 if a < n else 1
    return e


def fade(x, fin_ms=2.0, fout_ms=5.0):
    x = x.copy()
    a = min(len(x) // 2, int(fin_ms * SR / 1000))
    b = min(len(x) // 2, int(fout_ms * SR / 1000))
    if a > 0:
        x[:a] *= 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, a))
    if b > 0:
        x[-b:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, b))
    return x


def softclip(x, drive=1.5):
    return np.tanh(drive * x) / np.tanh(drive)


def norm(x, peak_db=-3.0):
    p = peak(x)
    return x * (db(peak_db) / p) if p > 1e-9 else x


def pad_to(x, n):
    if len(x) >= n:
        return x[:n]
    return np.concatenate([x, np.zeros(n - len(x))])


class Mix:
    """Additive timeline: Mix.add(sig, t_seconds, gain)."""

    def __init__(self):
        self.parts = []

    def add(self, x, t=0.0, g=1.0):
        self.parts.append((int(round(t * SR)), np.asarray(x, dtype=float) * g))
        return self

    def render(self, min_len=0):
        n = max([s + len(x) for s, x in self.parts] + [min_len, 1])
        out = np.zeros(n)
        for s, x in self.parts:
            out[s:s + len(x)] += x
        return out


def shift(x, ratio):
    """Cheap pitch/rate shift by linear-interpolated resampling (ratio>1 = higher & shorter)."""
    n = len(x)
    m = max(2, int(n / ratio))
    idx = np.arange(m) * ratio
    idx = idx[idx < n - 1]
    i0 = idx.astype(int)
    fr = idx - i0
    return x[i0] * (1 - fr) + x[i0 + 1] * fr


# ------------------------------------------------------------------ oscillators
def sine(n, f, ph=0.0):
    return np.sin(TWO_PI * f * tax(n) + ph)


def chirp_phase(n, f0, f1, curve='exp'):
    """Instantaneous phase for an exponential (or linear) frequency glide f0->f1 over n samples."""
    t = np.linspace(0, 1, n)
    if curve == 'exp':
        f = f0 * (f1 / f0) ** t
    else:
        f = f0 + (f1 - f0) * t
    return TWO_PI * np.cumsum(f) / SR


def glide(n, f0, f1, curve='exp', wave='sine'):
    ph = chirp_phase(n, f0, f1, curve)
    if wave == 'sine':
        return np.sin(ph)
    if wave == 'saw':
        return 2 * ((ph / TWO_PI) % 1.0) - 1
    if wave == 'square':
        return np.sign(np.sin(ph))
    if wave == 'tri':
        return 2 * np.abs(2 * ((ph / TWO_PI) % 1.0) - 1) - 1
    raise ValueError(wave)


def saw_bl(n, f, detune=0.0):
    """Band-limited-ish saw via additive harmonics (cheap; fine for f < 2 kHz)."""
    t = tax(n)
    out = np.zeros(n)
    f = f * (1 + detune)
    k = 1
    while f * k < SR * 0.42 and k < 60:
        out += np.sin(TWO_PI * f * k * t) / k
        k += 1
    return out * (2 / np.pi)


# ------------------------------------------------------------------ physical building blocks
def modal(n, freqs, t60s, amps, phases=None):
    """Sum of exponentially decaying sinusoids = struck resonator."""
    t = tax(n)[None, :]
    freqs = np.atleast_1d(freqs)[:, None]
    t60s = np.atleast_1d(t60s)[:, None]
    amps = np.atleast_1d(amps)[:, None]
    ph = 0.0 if phases is None else np.atleast_1d(phases)[:, None]
    dec = np.exp(-t * LN1000 / np.maximum(t60s, 1e-4))
    return np.sum(amps * dec * np.sin(TWO_PI * freqs * t + ph), axis=0)


def contact_pulse(width_s, n=None):
    """Half-sine force pulse of the given width (seconds): the contact-force model of an impact."""
    w = max(3, int(width_s * SR))
    p = np.sin(np.pi * np.arange(w) / w)
    return p if n is None else pad_to(p, n)


def excite_weight(freqs, width_s):
    """Spectral weight with which a half-sine contact of width_s excites modes at `freqs` (soft lowpass)."""
    fc = 0.6 / max(width_s, 1e-5)
    return 1.0 / (1.0 + (np.asarray(freqs) / fc) ** 2) ** 0.75


def click_noise(rng, n, hp_hz=1500, t60=0.004):
    """Broadband contact transient: short noise burst with fast decay."""
    x = rng.standard_normal(n) * env_exp(n, t60)
    return hp(x, hp_hz, 2)


def rand_pitch(rng, cents=60):
    return 2 ** (rng.uniform(-cents, cents) / 1200)


# ------------------------------------------------------------------ spaces
def reverb_ir(rng, rt60=1.2, pre=0.012, lp_hz=7000, early=6, stereo=False, density=1.0, sr=None, hp_hz=120):
    """Synthetic room impulse response: early reflections + exponentially decaying noise whose high
    frequencies decay faster (one-pole darkening over time)."""
    sr = sr or SR
    n = int((rt60 * 1.15 + pre) * sr)
    chans = 2 if stereo else 1
    out = np.zeros((chans, n))
    for c in range(chans):
        t = np.arange(n) / sr
        tail = rng.standard_normal(n) * np.exp(-np.maximum(t - pre, 0) * LN1000 / rt60) * (t >= pre)
        # darken progressively: crossfade between full-band and lowpassed versions
        tail_lp = signal.sosfilt(signal.butter(2, lp_hz / (sr / 2), 'low', output='sos'), tail)
        tail_lp2 = signal.sosfilt(signal.butter(2, (lp_hz * 0.35) / (sr / 2), 'low', output='sos'), tail)
        u = np.clip(t / max(rt60, 0.1), 0, 1)
        tail = tail_lp * (1 - u) + tail_lp2 * u
        tail = signal.sosfilt(signal.butter(2, hp_hz / (sr / 2), 'high', output='sos'), tail)
        for _ in range(early):
            d = pre + rng.uniform(0.002, 0.045)
            i = int(d * sr)
            if i < n:
                tail[i] += rng.uniform(0.3, 0.9) * rng.choice([-1, 1]) * 3.0 * density
        out[c] = tail
    out /= np.sqrt(np.sum(out ** 2) / chans) + 1e-9
    return out
