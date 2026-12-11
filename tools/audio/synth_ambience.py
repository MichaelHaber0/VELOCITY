"""Stage 2: ambience beds (seamless loops) and ambient one-shots. Original procedural synthesis.

Seamlessness is built in, not patched on: every continuous component is synthesised CIRCULARLY (random-phase spectra / integer cycle counts /
modulators that are periodic in the loop length / events added with wrap-around), so sample N-1 flows into sample 0 exactly before encoding.
The encoder then appends the loop's own first samples as a pad (tools/audio/encode.py ENC_PAD) because the browser decoder drops the tail.

Loop layers (mono, 32 kHz, 24-40 s):  amb.bed.city_day  amb.bed.city_night  amb.traffic  amb.wind_low  amb.wind_high  amb.rain_light
amb.rain_heavy  amb.room_tone  amb.hum  amb.machinery.  One-shots: amb.bird, amb.drip, amb.wind_gust, amb.helicopter_far, amb.pipe_knock,
amb.door_far, amb.cricket_burst, amb.crow.
"""
import numpy as np
from scipy import signal
from . import dsp

LAYER_SR = 32000
TWO_PI = 2 * np.pi


# ------------------------------------------------------------------ circular building blocks
def _freqs(n):
    return np.fft.rfftfreq(n, 1.0 / dsp.SR)


def lpf(f, fc, order=2):
    return 1.0 / np.sqrt(1.0 + (f / fc) ** (2 * order))


def hpf(f, fc, order=2):
    return 1.0 / np.sqrt(1.0 + (fc / np.maximum(f, 1e-3)) ** (2 * order))


def bandf(f, lo, hi, order=2):
    return hpf(f, lo, order) * lpf(f, hi, order)


def peakf(f, fc, q):
    return 1.0 / np.sqrt(1.0 + (q * (f / fc - fc / np.maximum(f, 1e-3))) ** 2)


def cnoise(rng, n, shape):
    """Exactly periodic noise (length n) with magnitude response `shape(f)`; unit RMS."""
    F = _freqs(n)
    mag = shape(F)
    X = mag * np.exp(1j * rng.uniform(0, TWO_PI, len(F)))
    X[0] = 0
    x = np.fft.irfft(X, n)
    return x / (np.sqrt(np.mean(x ** 2)) + 1e-12)


def slow_mod(rng, n, fmax=0.4, fmin=0.03, depth=0.5, shape='lin'):
    """Periodic slow modulator around 1.0 (gusts, swells). depth 0..1 (relative swing)."""
    m = cnoise(rng, n, lambda f: bandf(f, fmin, fmax, 2))
    m = m / (np.max(np.abs(m)) + 1e-12)
    if shape == 'exp':
        return np.exp(depth * 1.6 * m)
    return np.clip(1 + depth * m, 0.02, None)


def circ_add(buf, ev, pos):
    n = len(buf)
    idx = (int(pos) + np.arange(len(ev))) % n
    np.add.at(buf, idx, ev)


def circ_filter(x, shape):
    n = len(x)
    return np.fft.irfft(np.fft.rfft(x) * shape(_freqs(n)), n)


def tone_cycles(n, f, ph=0.0):
    """Sine with an integer number of cycles in n samples (nearest to f)."""
    k = max(1, round(f * n / dsp.SR))
    return np.sin(TWO_PI * k * np.arange(n) / n + ph)


def trim_head(y, thr_db=-40.0, win_ms=8.0):
    """Swells start from silence by construction; drop the part whose short-time RMS is below thr_db re peak so the file does not begin with an
    inaudible lead-in (the player would perceive that as trigger latency). Judged on a smoothed level because low-frequency swells cross zero."""
    y = y - np.mean(y)                       # same DC removal the pipeline applies later, so the lead-in measured here is the final one
    w = max(8, int(win_ms * 0.001 * dsp.SR))
    r = np.sqrt(np.convolve(y ** 2, np.ones(w) / w, mode='same'))
    i = np.where(r > np.max(np.abs(y)) * 10 ** (thr_db / 20))[0]
    return y[int(i[0]):] if len(i) else y


def best_rotation(y, win_ms=100.0, step_ms=100.0):
    """A circularly synthesised loop is seamless at EVERY rotation, so the loop point is a free choice: pick the join whose level just before and
    just after (win_ms windows) match best, i.e. where the wrap does not coincide with a swell, a gust or a car pass. Deterministic, lossless."""
    n = len(y)
    w = max(1, int(win_ms * 0.001 * dsp.SR))
    ext = np.concatenate([y, y]) ** 2
    cs = np.concatenate([[0.0], np.cumsum(ext)])
    best, best_off = None, 0
    for off in range(w, n, max(1, int(step_ms * 0.001 * dsp.SR))):
        a = (cs[off] - cs[off - w]) / w
        b = (cs[off + w] - cs[off]) / w
        sc = abs(10 * np.log10((a + 1e-18) / (b + 1e-18)))
        if best is None or sc < best:
            best, best_off = sc, off
    return np.roll(y, -best_off)


def norm_rms(x, rms=0.1):
    return x * (rms / (np.sqrt(np.mean(x ** 2)) + 1e-12))


def _dur(sec):
    # an integer number of 1/16 s keeps integer cycle counts friendly for 24/28/30/60 Hz components
    return int(round(sec * dsp.SR / 16.0)) * 16


# ------------------------------------------------------------------ events (rendered at positive times and added circularly)
def car_pass(rng, sr_dur=5.0, level=1.0, near=0.4, speed=1.0):
    """A far/near vehicle pass: engine harmonics with doppler glide + tyre/road wash + closest-approach swell. Mono."""
    n = dsp.n_of(sr_dur)
    t = np.arange(n) / dsp.SR
    u = (t / sr_dur - 0.5)
    env = np.exp(-(u / (0.19 + 0.1 * (1 - near))) ** 2)            # bell around the closest approach
    dop = 1.0 + 0.11 * speed * np.tanh(-u * 9.0)                    # approaching sharp, receding lower
    f0 = rng.uniform(55, 95) * dop
    ph = np.cumsum(f0) / dsp.SR * TWO_PI
    eng = sum((1.0 / (k ** 1.15)) * np.sin(k * ph + rng.uniform(0, 6)) for k in range(1, 10))
    eng = dsp.lp(eng, 900 + 700 * near)
    wash = dsp.sweep_bp(rng.standard_normal(n), 300, 1900 + 1500 * near, q=0.7)
    y = (0.5 * eng + 0.7 * wash) * env * (0.35 + 0.65 * np.exp(-(u / 0.1) ** 2))
    return level * y / (np.max(np.abs(y)) + 1e-9)


def far_horn(rng, level=1.0):
    f = rng.choice([329.6, 349.2, 392.0, 440.0]) * rng.uniform(0.98, 1.02)
    n = dsp.n_of(rng.uniform(0.28, 0.6))
    x = dsp.saw_bl(n, f) + 0.8 * dsp.saw_bl(n, f * 1.26)
    x = dsp.lp(x, 1800) * np.minimum(1, np.arange(n) / 600) * np.minimum(1, (n - np.arange(n)) / 1500)
    ir = dsp.reverb_ir(rng, rt60=1.8, pre=0.02, lp_hz=2500)[0]
    y = signal.fftconvolve(x, ir)[:n + dsp.n_of(1.8)]
    return level * y / (np.max(np.abs(y)) + 1e-9)


def bird_chirp(rng, level=1.0, kind=None):
    """Synthetic songbird phrase: 1-6 FM chirps with rising/falling contours (not a recording)."""
    kind = kind if kind is not None else rng.integers(0, 3)
    out = np.zeros(dsp.n_of(1.2))
    t = 0.0
    ncs = int(rng.integers(2, 7))
    base = rng.uniform(2400, 4300)
    for k in range(ncs):
        d = rng.uniform(0.035, 0.11)
        n = dsp.n_of(d)
        if kind == 0:
            f0, f1 = base * rng.uniform(0.9, 1.1), base * rng.uniform(1.25, 1.6)
        elif kind == 1:
            f0, f1 = base * rng.uniform(1.3, 1.7), base * rng.uniform(0.8, 1.0)
        else:
            f0 = base * rng.uniform(1.0, 1.3)
            f1 = f0
        fm = f0 + (f1 - f0) * np.linspace(0, 1, n) + (base * 0.07) * np.sin(TWO_PI * rng.uniform(25, 60) * np.arange(n) / dsp.SR)
        ph = np.cumsum(fm) / dsp.SR * TWO_PI
        x = np.sin(ph) + 0.25 * np.sin(2 * ph)
        x *= np.sin(np.pi * np.linspace(0, 1, n)) ** 1.2
        i = dsp.n_of(t)
        if i + n < len(out):
            out[i:i + n] += x
        t += d + rng.uniform(0.03, 0.12)
    return level * out / (np.max(np.abs(out)) + 1e-9)


def murmur_babble(rng, dur=3.0, level=1.0):
    n = dsp.n_of(dur)
    x = rng.standard_normal(n)
    y = np.zeros(n)
    for f1, f2, q in ((420, 150, 5), (1500, 300, 6), (2600, 400, 7)):                    # vowel-ish formant noise, no pitched voice
        ff = f1 * (1 + 0.5 * np.sin(TWO_PI * rng.uniform(0.7, 2.1) * np.arange(n) / dsp.SR + rng.uniform(0, 6)))
        y += dsp.sweep_bp(x, float(ff.min()), float(ff.max()), q=q)
    syll = 0.5 + 0.5 * np.sin(TWO_PI * rng.uniform(3.0, 5.0) * np.arange(n) / dsp.SR + rng.uniform(0, 6)) ** 2
    y *= syll * np.sin(np.pi * np.linspace(0, 1, n)) ** 0.6
    return level * y / (np.max(np.abs(y)) + 1e-9)


def metal_ping(rng, f=None, t60=0.6, level=1.0):
    f = f or rng.uniform(300, 1900)
    n = dsp.n_of(t60 * 1.6)
    ratios = np.array([1.0, 2.32, 4.25, 6.63]) * rng.uniform(0.99, 1.01, 4)
    y = dsp.modal(n, f * ratios, [t60, t60 * 0.7, t60 * 0.45, t60 * 0.3], [1.0, 0.55, 0.3, 0.18])
    y = dsp.hp(y, 150)
    return level * y / (np.max(np.abs(y)) + 1e-9)


# ------------------------------------------------------------------ loop layers
def _wash(rng, n, lo, hi, order=2, mod=None):
    x = cnoise(rng, n, lambda f: bandf(f, lo, hi, order))
    return x * (mod if mod is not None else 1.0)


def city_day(rng, i):
    n = _dur(40.0)
    rumble = cnoise(rng, n, lambda f: lpf(f, 180, 2) * hpf(f, 35, 2)) * 0.9
    trafficw = _wash(rng, n, 160, 1800, 2, slow_mod(rng, n, 0.35, 0.05, 0.35)) * 0.55
    air = _wash(rng, n, 2500, 9000, 1, slow_mod(rng, n, 0.5, 0.1, 0.3)) * 0.05
    y = rumble + trafficw + air
    for _ in range(int(rng.integers(6, 9))):
        circ_add(y, car_pass(rng, rng.uniform(4.0, 7.5), rng.uniform(0.18, 0.4), near=0.2, speed=rng.uniform(0.6, 1.0)), rng.integers(0, n))
    for _ in range(2):
        circ_add(y, far_horn(rng, rng.uniform(0.07, 0.14)), rng.integers(0, n))
    for _ in range(int(rng.integers(3, 6))):
        circ_add(y, murmur_babble(rng, rng.uniform(2.0, 4.0), rng.uniform(0.04, 0.09)), rng.integers(0, n))
    for _ in range(int(rng.integers(10, 15))):
        circ_add(y, bird_chirp(rng, rng.uniform(0.04, 0.12)), rng.integers(0, n))
    for _ in range(int(rng.integers(3, 6))):                                                 # far construction/metal taps
        circ_add(y, metal_ping(rng, rng.uniform(600, 2200), 0.25, rng.uniform(0.02, 0.05)), rng.integers(0, n))
    return norm_rms(y, 0.1)


def cricket_layer(rng, n, level=1.0):
    """Cluster of insects: narrow-band pulse trains (chirps of ~6-9 pulses) per 'insect', periodic envelope."""
    out = np.zeros(n)
    t = np.arange(n) / dsp.SR
    for _ in range(int(rng.integers(5, 8))):
        f = rng.uniform(3900, 5200)
        k = round(f * n / dsp.SR)
        car = np.sin(TWO_PI * k * np.arange(n) / n + rng.uniform(0, 6))
        rate = rng.uniform(9, 14)                                                            # pulses per second inside a chirp
        chirp_rate = rng.uniform(0.7, 1.3)
        p = np.maximum(0, np.sin(TWO_PI * np.round(rate * n / dsp.SR) / n * np.arange(n) * (dsp.SR / dsp.SR) + rng.uniform(0, 6))) ** 2
        g = np.maximum(0, np.sin(TWO_PI * np.round(chirp_rate * n / dsp.SR) / n * np.arange(n) + rng.uniform(0, 6))) ** 1.5
        out += car * p * g * rng.uniform(0.5, 1.0)
    return level * out / (np.max(np.abs(out)) + 1e-9)


def city_night(rng, i):
    n = _dur(40.0)
    rumble = cnoise(rng, n, lambda f: lpf(f, 140, 2) * hpf(f, 30, 2)) * 0.9
    trafficw = _wash(rng, n, 120, 1100, 2, slow_mod(rng, n, 0.25, 0.04, 0.3)) * 0.38
    vent = sum(0.25 / k * tone_cycles(n, 118 * k, rng.uniform(0, 6)) for k in (1, 2, 3)) * (1 + 0.15 * slow_mod(rng, n, 0.2, 0.03, 0.5))   # AC / ventilation hum
    y = rumble + trafficw + vent * 0.35
    y += cricket_layer(rng, n, 0.07)
    for _ in range(int(rng.integers(2, 4))):
        circ_add(y, car_pass(rng, rng.uniform(4.5, 8.0), rng.uniform(0.12, 0.28), near=0.1, speed=0.7), rng.integers(0, n))
    circ_add(y, far_horn(rng, 0.05), rng.integers(0, n))
    for _ in range(int(rng.integers(2, 4))):
        circ_add(y, metal_ping(rng, rng.uniform(250, 900), 0.5, rng.uniform(0.02, 0.05)), rng.integers(0, n))
    return norm_rms(y, 0.1)


def traffic(rng, i):
    n = _dur(32.0)
    road = cnoise(rng, n, lambda f: lpf(f, 700, 2) * hpf(f, 50, 2)) * 0.8
    tyre = _wash(rng, n, 300, 3200, 2, slow_mod(rng, n, 0.5, 0.06, 0.4)) * 0.5
    y = road + tyre
    for _ in range(int(rng.integers(7, 10))):
        circ_add(y, car_pass(rng, rng.uniform(3.0, 6.0), rng.uniform(0.5, 1.0), near=0.8, speed=rng.uniform(0.7, 1.2)), rng.integers(0, n))
    return norm_rms(y, 0.1)


def wind_low(rng, i):
    n = _dur(32.0)
    g1, g2 = slow_mod(rng, n, 0.22, 0.03, 0.75, 'exp'), slow_mod(rng, n, 0.35, 0.05, 0.6, 'exp')
    y = _wash(rng, n, 25, 260, 3, g1) + 0.55 * _wash(rng, n, 120, 700, 2, g2)
    y += 0.25 * cnoise(rng, n, lambda f: peakf(f, 165, 14)) * g1 ** 1.5
    return norm_rms(y, 0.1)


def wind_high(rng, i):
    n = _dur(32.0)
    g1, g2, g3 = (slow_mod(rng, n, 0.7, 0.06, 0.8, 'exp') for _ in range(3))
    y = _wash(rng, n, 500, 3200, 2, g1) + 0.5 * _wash(rng, n, 1800, 7500, 2, g2)
    for fc, g in ((1150, g1), (2050, g2), (3300, g3)):                                       # whistles through gaps: narrow peaks that swell in turn
        y += 0.5 * cnoise(rng, n, lambda f, fc=fc: peakf(f, fc, 38)) * g ** 2.2
    return norm_rms(y, 0.1)


def _tick_train(rng, n, rate, kernel, amp_sigma=0.8):
    """Poisson impulse train convolved (circularly) with a short kernel: dense droplet textures."""
    cnt = rng.poisson(rate * n / dsp.SR)
    pos = rng.integers(0, n, cnt)
    amp = np.exp(rng.normal(0, amp_sigma, cnt))
    imp = np.zeros(n)
    np.add.at(imp, pos, amp * rng.choice([-1.0, 1.0], cnt))
    K = np.fft.rfft(kernel, n)
    return np.fft.irfft(np.fft.rfft(imp) * K, n)


def _drop_kernel(rng, lo, hi, t60, n=None):
    n = n or dsp.n_of(t60 * 1.8)
    k = dsp.bp(rng.standard_normal(n), lo, hi) * dsp.env_exp(n, t60)
    return k / (np.sqrt(np.sum(k ** 2)) + 1e-9)


def rain_light(rng, i):
    n = _dur(30.0)
    hiss = _wash(rng, n, 1800, 9500, 2, slow_mod(rng, n, 0.3, 0.05, 0.2)) * 0.25
    y = hiss
    for lo, hi, t60, rate, w in ((3000, 9000, 0.004, 700, 1.0), (1500, 5000, 0.007, 220, 0.9), (700, 2500, 0.012, 60, 0.7)):
        y = y + w * _tick_train(rng, n, rate, _drop_kernel(rng, lo, hi, t60)) * 1.0
    for _ in range(int(rng.integers(26, 44))):                                               # larger drips on hard surfaces
        circ_add(y, metal_ping(rng, rng.uniform(900, 2800), 0.05, rng.uniform(0.05, 0.14)), rng.integers(0, n))
    y += 0.12 * cnoise(rng, n, lambda f: lpf(f, 300, 2) * hpf(f, 60, 2))
    return norm_rms(y, 0.1)


def rain_heavy(rng, i):
    n = _dur(30.0)
    roar = _wash(rng, n, 1200, 11000, 2, slow_mod(rng, n, 0.25, 0.04, 0.12)) * 0.6
    y = roar
    for lo, hi, t60, rate, w in ((2500, 10000, 0.005, 2600, 0.9), (1000, 4500, 0.008, 700, 0.9), (400, 1800, 0.016, 160, 0.8)):
        y = y + w * _tick_train(rng, n, rate, _drop_kernel(rng, lo, hi, t60), 0.6)
    y += 0.55 * cnoise(rng, n, lambda f: bandf(f, 80, 520, 2)) * slow_mod(rng, n, 0.18, 0.03, 0.2)
    for _ in range(int(rng.integers(50, 80))):
        circ_add(y, metal_ping(rng, rng.uniform(500, 2200), 0.06, rng.uniform(0.04, 0.1)), rng.integers(0, n))
    return norm_rms(y, 0.1)


def room_tone(rng, i):
    n = _dur(24.0)
    y = cnoise(rng, n, lambda f: lpf(f, 700, 2) * hpf(f, 40, 2)) * slow_mod(rng, n, 0.12, 0.03, 0.12)
    y += 0.12 * _wash(rng, n, 1500, 6000, 1) * slow_mod(rng, n, 0.2, 0.04, 0.2)
    y += 0.06 * tone_cycles(n, 96.0, rng.uniform(0, 6))
    return norm_rms(y, 0.1)


def hum_layer(rng, i):
    n = _dur(24.0)
    y = np.zeros(n)
    for k, a in ((1, 0.5), (2, 1.0), (3, 0.55), (4, 0.35), (5, 0.2), (7, 0.1)):
        y += a * tone_cycles(n, 60.0 * k, rng.uniform(0, 6)) * (1 + 0.04 * tone_cycles(n, 0.25 * k, rng.uniform(0, 6)))
    y += 0.1 * cnoise(rng, n, lambda f: bandf(f, 3500, 9500, 2)) * (0.6 + 0.4 * slow_mod(rng, n, 0.6, 0.1, 0.5))   # fluorescent buzz
    for _ in range(3):                                                                       # ballast ticks
        tk = dsp.hp(rng.standard_normal(dsp.n_of(0.02)), 1200) * dsp.env_exp(dsp.n_of(0.02), 0.006)
        circ_add(y, 0.2 * tk / (np.max(np.abs(tk)) + 1e-9), rng.integers(0, n))
    return norm_rms(y, 0.1)


def machinery(rng, i):
    n = _dur(32.0)
    thrum_f = 28.0
    pulse = 0.6 + 0.4 * np.maximum(0, tone_cycles(n, 4.0, 0.3)) ** 1.5
    y = sum(a * tone_cycles(n, thrum_f * k, rng.uniform(0, 6)) for k, a in ((1, 1.0), (2, 0.7), (3, 0.5), (4, 0.3), (6, 0.14))) * pulse
    y += 0.12 * cnoise(rng, n, lambda f: lpf(f, 300, 2))
    whine = tone_cycles(n, 480.0, 0.4) * (1 + 0.5 * tone_cycles(n, 7.5, 1.1)) * 0.07 + tone_cycles(n, 960.0, 2.0) * 0.03
    steam = _wash(rng, n, 2200, 8500, 2) * np.maximum(0, tone_cycles(n, 0.125, 0.8)) ** 3 * 0.35
    y = y * 0.65 + whine + steam + 0.15 * cnoise(rng, n, lambda f: bandf(f, 200, 1200, 2)) * slow_mod(rng, n, 0.3, 0.05, 0.3)
    for _ in range(int(rng.integers(9, 15))):
        circ_add(y, metal_ping(rng, rng.uniform(180, 1100), 0.35, rng.uniform(0.06, 0.18)), rng.integers(0, n))
    return norm_rms(y, 0.1)


# ------------------------------------------------------------------ one-shots
def bird(rng, i):
    return bird_chirp(rng, 1.0, kind=i % 3) * 0.8


def drip(rng, i):
    n = dsp.n_of(0.4)
    f = rng.uniform(900, 2200)
    y = dsp.modal(n, [f, f * 2.0, f * 3.1], [0.05, 0.03, 0.02], [1.0, 0.4, 0.2]) * (1 + 0.4 * np.exp(-np.arange(n) / 90.0))
    y = dsp.glide(n, f * 0.85, f * 1.15, wave='sine') * dsp.env_exp(n, 0.045) * 0.7 + y
    ir = dsp.reverb_ir(rng, rt60=0.9, pre=0.006, lp_hz=5000)[0]
    return signal.fftconvolve(y, ir * 0.4)[:dsp.n_of(0.9)] + np.pad(y, (0, dsp.n_of(0.9) - n))[:dsp.n_of(0.9)] * 0.0


def wind_gust(rng, i):
    n = dsp.n_of(rng.uniform(3.0, 4.2))
    x = rng.standard_normal(n)
    env = np.sin(np.pi * np.linspace(0, 1, n)) ** 2.2
    y = dsp.sweep_bp(x, 260, rng.uniform(1100, 1800), q=0.8) * env + 0.6 * dsp.lp(x, 220) * env
    return trim_head(y)


def helicopter_far(rng, i):
    n = dsp.n_of(9.0)
    t = np.arange(n) / dsp.SR
    env = np.exp(-((t / 9.0 - 0.5) / 0.22) ** 2)
    rate = 11.0 + 0.8 * np.tanh(-(t / 9.0 - 0.5) * 6)
    ph = np.cumsum(rate) / dsp.SR * TWO_PI
    blade = np.maximum(0, np.sin(ph)) ** 6
    y = dsp.lp(rng.standard_normal(n), 380) * blade * 1.3 + dsp.bp(rng.standard_normal(n), 90, 240) * 0.5 + 0.12 * dsp.lp(rng.standard_normal(n), 2500)
    return trim_head(y * env * (0.5 + 0.5 * env))


def pipe_knock(rng, i):
    n = dsp.n_of(1.4)
    y = np.zeros(n)
    t = 0.0
    for k in range(int(rng.integers(2, 5))):
        p = metal_ping(rng, rng.uniform(140, 330), 0.5, rng.uniform(0.6, 1.0))
        a = dsp.n_of(t)
        y[a:a + len(p)] += p[:max(0, n - a)] if a + len(p) <= n else p[:n - a]
        t += rng.uniform(0.18, 0.4)
    return y


def door_far(rng, i):
    n = dsp.n_of(1.6)
    thud = dsp.glide(dsp.n_of(0.25), 90, 42, wave='sine') * dsp.env_exp(dsp.n_of(0.25), 0.1)
    clack = dsp.bp(rng.standard_normal(dsp.n_of(0.05)), 300, 1800) * dsp.env_exp(dsp.n_of(0.05), 0.012)
    y = np.zeros(n)
    y[:len(thud)] += thud
    y[:len(clack)] += 0.6 * clack
    ir = dsp.reverb_ir(rng, rt60=1.4, pre=0.02, lp_hz=1800)[0]
    return signal.fftconvolve(y, ir)[:n]


def cricket_burst(rng, i):
    n = dsp.n_of(3.0)
    out = np.zeros(n)
    f = rng.uniform(4000, 5000)
    t = np.arange(n) / dsp.SR
    p = np.maximum(0, np.sin(TWO_PI * rng.uniform(10, 14) * t)) ** 2
    g = np.sin(np.pi * np.linspace(0, 1, n)) ** 1.2 * (np.maximum(0, np.sin(TWO_PI * 0.9 * t)) ** 1.2)
    return np.sin(TWO_PI * f * t) * p * g * 0.8


def crow(rng, i):
    n = dsp.n_of(0.45)
    t = np.arange(n) / dsp.SR
    f0 = rng.uniform(380, 520)
    f = f0 * (1.15 - 0.35 * t / 0.45) * (1 + 0.02 * np.sin(TWO_PI * 38 * t))
    ph = np.cumsum(f) / dsp.SR * TWO_PI
    y = sum(np.sin(k * ph) / k ** 0.8 for k in range(1, 12))
    y = dsp.sweep_bp(y, 700, 1500, q=1.2) * np.sin(np.pi * np.minimum(1, t / 0.45)) ** 0.8
    return y * (0.6 + 0.4 * np.maximum(0, np.sin(TWO_PI * 55 * t)))


# ------------------------------------------------------------------ registry
LAYERS = [
    # key, event, fn, category, trigger text
    ('bed_city_day', 'amb.bed.city_day', city_day, 'amb_bed', 'City background day: rumble, traffic wash, passes, far horns, murmur, birds'),
    ('bed_city_night', 'amb.bed.city_night', city_night, 'amb_bed', 'City background night: low rumble, ventilation, insects, rare far passes'),
    ('traffic', 'amb.traffic', traffic, 'amb_layer', 'Street traffic layer (louder passes)'),
    ('wind_low', 'amb.wind_low', wind_low, 'amb_layer', 'Wind low body (gusts)'),
    ('wind_high', 'amb.wind_high', wind_high, 'amb_layer', 'Wind high body with whistles (fast speed)'),
    ('rain_light', 'amb.rain_light', rain_light, 'amb_layer', 'Light rain: fine droplets and drips'),
    ('rain_heavy', 'amb.rain_heavy', rain_heavy, 'amb_layer', 'Heavy rain: dense roar and splashes'),
    ('room_tone', 'amb.room_tone', room_tone, 'amb_layer', 'Indoor room tone'),
    ('hum', 'amb.hum', hum_layer, 'amb_layer', 'Indoor electrical / fluorescent hum'),
    ('machinery', 'amb.machinery', machinery, 'amb_layer', 'Industrial interiors: pump thrum, gear whine, steam, clanks'),
]


def register(add):
    from . import catalog
    layers = {}
    for key, name, fn, cat, trig in LAYERS:
        add(name, cat, 1, (lambda f: lambda rng, i: best_rotation(f(rng, i)))(fn), trig, 'environment', spatial=('2d', 1, 20, 1), limit=1, prio=2, cd=0, gain=(1.0, 1.0), cents=(0, 0), loop=True, q=1, sr=LAYER_SR, group='ambience')
        layers[key] = catalog.var_id(name, 0)
    catalog.SECTIONS['ambience'] = dict(layers=layers, note='looping layers; the engine crossfades gains from game state (indoor/night/rain/speed/machinery)')
    sp = lambda mx: ('3d', 8, mx, 1.0)  # noqa: E731
    add('amb.bird', 'bird', 6, bird, 'Daytime city birds (director one-shot)', 'environment', spatial=sp(120), limit=2, prio=1, cd=800, gain=(0.7, 1.0), cents=(-200, 200), q=3, sr=32000)
    add('amb.drip', 'drip', 6, drip, 'Indoor drip', 'environment', spatial=sp(40), limit=2, prio=1, cd=400, gain=(0.6, 1.0), cents=(-250, 250), q=3, sr=32000)
    add('amb.wind_gust', 'gust', 3, wind_gust, 'Wind gust swell', 'environment', spatial=('2d', 1, 20, 1), limit=1, prio=1, cd=3000, gain=(0.7, 1.0), cents=(-150, 150), q=2, sr=32000)
    add('amb.helicopter_far', 'heli', 2, helicopter_far, 'Distant helicopter pass', 'environment', spatial=sp(300), limit=1, prio=1, cd=20000, gain=(0.8, 1.0), q=2, sr=32000)
    add('amb.pipe_knock', 'knock', 4, pipe_knock, 'Pipe knocking inside buildings', 'environment', spatial=sp(60), limit=1, prio=1, cd=3000, gain=(0.6, 1.0), cents=(-120, 120), q=3, sr=32000)
    add('amb.door_far', 'doorfar', 4, door_far, 'Distant door slam', 'environment', spatial=sp(160), limit=1, prio=1, cd=3000, gain=(0.6, 1.0), cents=(-150, 150), q=3, sr=32000)
    add('amb.cricket_burst', 'cricket', 3, cricket_burst, 'Night insects (one-shot burst)', 'environment', spatial=sp(80), limit=1, prio=1, cd=2000, gain=(0.6, 1.0), cents=(-100, 100), q=2, sr=32000)
    add('amb.crow', 'crow', 4, crow, 'Distant crow', 'environment', spatial=sp(140), limit=1, prio=1, cd=3000, gain=(0.6, 1.0), cents=(-300, 300), q=3, sr=32000)
