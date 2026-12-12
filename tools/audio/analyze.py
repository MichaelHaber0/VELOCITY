"""Measurements used by process.py / validate.py / the reports. No subjective judgement: numbers only.

  peak_db, true_peak_db (4x oversampled), clip_count, lufs_momentary_max (BS.1770 K-weighted, 400 ms blocks,
  clip zero-padded to >= 400 ms), lufs_integrated (gated, for >= 1 s material), centroid/bandwidth (Hz, power weighted),
  decay_ms (time from envelope peak to -30 dB below it, 2 ms RMS envelope), lead/tail silence, loop seam metric,
  distinctness between variations (1 - max normalised cross-correlation, plus log-spectral distance).
CLI:  python3 -m tools.audio.analyze FILE.wav|ogg [--png out.png]
"""
import json
import sys
from pathlib import Path
import numpy as np
from scipy import signal

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
    __package__ = 'tools.audio'


def _kw_filters(fs):
    # BS.1770 K-weighting (same analog-prototype derivation as ffmpeg's ebur128), valid for any fs
    f0, G, Q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    K = np.tan(np.pi * f0 / fs)
    Vh = 10 ** (G / 20)
    Vb = Vh ** 0.4996667741545416
    a0 = 1 + K / Q + K * K
    b = np.array([(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0])
    a = np.array([1.0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0])
    f0, Q = 38.13547087602444, 0.5003270373238773
    K = np.tan(np.pi * f0 / fs)
    a0 = 1 + K / Q + K * K
    b2 = np.array([1.0, -2.0, 1.0])
    a2 = np.array([1.0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0])
    return (b, a), (b2, a2)


def kweight(x, fs):
    f1, f2 = _kw_filters(fs)
    return signal.lfilter(*f2, signal.lfilter(*f1, x))


def _blocks(y, fs, win=0.4, hop=0.1):
    w, h = int(win * fs), int(hop * fs)
    if len(y) < w:
        y = np.concatenate([y, np.zeros(w - len(y))])
    n = 1 + (len(y) - w) // h
    ms = np.array([np.mean(y[i * h:i * h + w] ** 2) for i in range(n)])
    return ms


def lufs_momentary_max(x, fs):
    ms = _blocks(kweight(x, fs), fs)
    return float(-0.691 + 10 * np.log10(max(ms.max(), 1e-12)))


def lufs_integrated(x, fs):
    ms = _blocks(kweight(x, fs), fs)
    l = -0.691 + 10 * np.log10(np.maximum(ms, 1e-12))
    g = ms[l > -70]
    if len(g) == 0:
        return -70.0
    rel = -0.691 + 10 * np.log10(g.mean()) - 10
    g2 = ms[l > rel]
    return float(-0.691 + 10 * np.log10(g2.mean())) if len(g2) else -70.0


def peak_db(x):
    return float(20 * np.log10(max(np.max(np.abs(x)), 1e-12)))


def true_peak_db(x, fs):
    up = signal.resample_poly(x, 4, 1, axis=0)
    return float(20 * np.log10(max(np.max(np.abs(up)), 1e-12)))


def clip_count(x, thr=0.9999):
    return int(np.sum(np.abs(x) >= thr))


def spectral(x, fs):
    """power-weighted centroid & bandwidth (Hz) over the whole clip"""
    n = 1 << int(np.ceil(np.log2(max(len(x), 256))))
    S = np.abs(np.fft.rfft(x * np.hanning(len(x)), n)) ** 2
    f = np.fft.rfftfreq(n, 1 / fs)
    tot = S.sum() + 1e-18
    c = float((f * S).sum() / tot)
    bw = float(np.sqrt(((f - c) ** 2 * S).sum() / tot))
    return c, bw


def envelope(x, fs, ms=2.0):
    w = max(1, int(fs * ms / 1000))
    p = np.convolve(x ** 2, np.ones(w) / w, 'same')
    return np.sqrt(p)


def decay_ms(x, fs, drop_db=30.0):
    e = envelope(x, fs)
    i = int(np.argmax(e))
    thr = e[i] * 10 ** (-drop_db / 20)
    after = np.where(e[i:] < thr)[0]
    return float((after[0] if len(after) else len(e) - i) / fs * 1000)


def lead_tail_silence_ms(x, fs, thr_db=-45.0):
    p = np.max(np.abs(x))
    if p < 1e-9:
        return 1e9, 1e9
    idx = np.where(np.abs(x) > p * 10 ** (thr_db / 20))[0]
    return float(idx[0] / fs * 1000), float((len(x) - 1 - idx[-1]) / fs * 1000)


def loop_seam(x, fs, win_ms=100):
    """Discontinuity at the wrap: |x[0]-x[-1]| relative to the mean sample-to-sample step, plus the RMS step (dB) between the last and the first
    win_ms of the loop body. ~0..3 / ~0 for a seamless periodic noise or tonal loop. (100 ms, not 20 ms: a seam is a level or content jump that a
    listener hears, and 20 ms RMS of pulsating material such as a 27 Hz engine idle swings by several dB anywhere in the file.)"""
    step = np.mean(np.abs(np.diff(x))) + 1e-12
    jump = abs(float(x[0] - x[-1])) / step
    w = int(fs * win_ms / 1000)
    a = np.sqrt(np.mean(x[-w:] ** 2) + 1e-18)
    b = np.sqrt(np.mean(x[:w] ** 2) + 1e-18)
    return jump, float(20 * np.log10(a / b))


def loop_seam_ctx(x, fs, win_ms=100):
    """What the material does by itself, to judge a seam against: (sharpest natural step = p99.99 of |x[i+1]-x[i]| in mean-step units,
    p95 of the |level change| between adjacent win_ms windows in dB). Percussive stems legitimately start a loop on a hit whose onset step is
    tens of mean steps; a seam must not be sharper than the sharpest step the loop contains, nor a bigger level jump than 95% of its own window pairs."""
    d = np.abs(np.diff(x))
    step = np.mean(d) + 1e-12
    w = int(fs * win_ms / 1000)
    k = len(x) // w
    r = np.sqrt(np.mean(x[:k * w].reshape(k, w) ** 2, axis=1) + 1e-18)
    return float(np.percentile(d, 99.99) / step), float(np.percentile(np.abs(20 * np.log10(r[1:] / r[:-1])), 95))


def distinct(a, b, fs):
    """1 - max normalised cross-correlation (time-domain) and log-spectral distance (dB) between two clips"""
    n = min(len(a), len(b), int(0.5 * fs))
    a, b = a[:n], b[:n]
    c = signal.correlate(a, b, 'full', method='fft')
    ncc = float(np.max(np.abs(c)) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12))
    nf = 1024
    A = np.log10(np.abs(np.fft.rfft(a, nf)) + 1e-6) * 20
    B = np.log10(np.abs(np.fft.rfft(b, nf)) + 1e-6) * 20
    return 1 - ncc, float(np.sqrt(np.mean((A - B) ** 2)))


def measure(x, fs, long=False):
    x = np.asarray(x, dtype=float)
    mono = x if x.ndim == 1 else x.mean(axis=1)
    c, bw = spectral(mono, fs)
    lead, tail = lead_tail_silence_ms(mono, fs)
    d = dict(dur_s=len(mono) / fs, peak_db=peak_db(x), true_peak_db=true_peak_db(x, fs), clips=clip_count(x),
             lufs_m=lufs_momentary_max(mono, fs), centroid_hz=c, bandwidth_hz=bw, decay30_ms=decay_ms(mono, fs),
             lead_ms=lead, tail_ms=tail)
    if long or len(mono) / fs >= 1.0:
        d['lufs_i'] = lufs_integrated(mono, fs)
    return d


# ---------------------------------------------------------------- spectrogram png
_CM = np.array([[0, 0, 0], [20, 10, 60], [80, 20, 120], [160, 40, 110], [230, 90, 50], [250, 170, 30], [255, 240, 150], [255, 255, 255]], dtype=float)


def _colormap(v):
    v = np.clip(v, 0, 1) * (len(_CM) - 1)
    i = np.minimum(v.astype(int), len(_CM) - 2)
    f = (v - i)[..., None]
    return (_CM[i] * (1 - f) + _CM[i + 1] * f).astype(np.uint8)


def spectrogram_image(x, fs, width=640, height=200, fmax=12000, dyn=80, tmax=None):
    from PIL import Image
    x = np.asarray(x, dtype=float)
    if tmax:
        x = x[:int(tmax * fs)]
    nper = 1024 if len(x) > 4096 else 256
    f, t, S = signal.spectrogram(x, fs, nperseg=nper, noverlap=int(nper * 0.75), scaling='spectrum', mode='magnitude')
    keep = f <= fmax
    S = 20 * np.log10(S[keep] + 1e-9)
    S = (S - (S.max() - dyn)) / dyn
    S = S[::-1]
    img = Image.fromarray(_colormap(S)).resize((width, height), Image.BILINEAR)
    return img


def contact_sheet(items, out, cols=2, width=520, height=150, fmax=12000, tmax=None):
    """items: list of (label, mono samples, fs). Writes a labelled grid of spectrograms."""
    from PIL import Image, ImageDraw
    rows = (len(items) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * width, rows * (height + 14)), (10, 10, 10))
    dr = ImageDraw.Draw(sheet)
    for i, (lab, x, fs) in enumerate(items):
        r, c = divmod(i, cols)
        img = spectrogram_image(x, fs, width, height, fmax, tmax=tmax)
        sheet.paste(img, (c * width, r * (height + 14) + 14))
        dr.text((c * width + 3, r * (height + 14) + 1), f'{lab}  {len(x) / fs:.2f}s', fill=(255, 255, 255))
    sheet.quantize(colors=96, dither=Image.Dither.NONE).save(out, optimize=True)   # palette PNG: spectrogram sheets are documentation, keep the repo small


def analyze_dir(d, out=None):
    """Measure every .wav below d (e.g. the captures written by gameplay_audio_test.js). Returns {relative path: measure()}."""
    import soundfile as sf
    res = {}
    for p in sorted(Path(d).rglob('*.wav')):
        x, fs = sf.read(str(p), dtype='float32', always_2d=True)
        m = measure(x, fs)
        m['sr'] = int(fs)
        m['channels'] = int(x.shape[1])
        res[str(p.relative_to(d))] = {k: (round(v, 3) if isinstance(v, float) else v) for k, v in m.items()}
    if out:
        Path(out).write_text(json.dumps(res, indent=1))
    return res


if __name__ == '__main__' and '--dir' in sys.argv:
    d = sys.argv[sys.argv.index('--dir') + 1]
    out = sys.argv[sys.argv.index('--json') + 1] if '--json' in sys.argv else None
    r = analyze_dir(d, out)
    print(f'analysed {len(r)} files' + (f' -> {out}' if out else ''))
elif __name__ == '__main__':
    import soundfile as sf
    p = sys.argv[1]
    x, fs = sf.read(p)
    print(json.dumps(measure(x, fs), indent=1))
    if '--png' in sys.argv:
        contact_sheet([(Path(p).name, x if x.ndim == 1 else x.mean(1), fs)], sys.argv[sys.argv.index('--png') + 1], cols=1, width=900, height=260)
