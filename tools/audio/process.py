"""Post-processing of synthesized masters: trim silence, 2-5 ms fades, loudness normalisation per category,
peak ceiling, clip detection. Masters are 48 kHz (SFX/ambience) or 44.1 kHz (music) float arrays.

Loudness targets (documented; ITU-R BS.1770 K-weighted):
  * SFX one-shots: momentary-max LUFS (400 ms window; clip zero-padded to 400 ms) = LUFS_M target below.
  * Loops (ambience layers / music stems): integrated LUFS target (gated).
  * Peak ceiling: PEAK_CEIL dBFS sample peak BEFORE encoding; validate.py re-checks the DECODED ogg <= -1.0 dBFS.
If the loudness gain would push the peak above the ceiling the gain is limited (clip flagged 'peak_limited').
"""
import numpy as np
from . import analyze, dsp

PEAK_CEIL = -1.5      # dBFS, pre-encode sample peak ceiling
TRIM_DB = -45.0       # trim leading/trailing material below this (relative to clip peak); same threshold validate.py uses
LEAD_KEEP_MS = 1.0
TAIL_KEEP_MS = 8.0

# category -> (target LUFS, kind) ; kind 'm' = momentary-max, 'i' = integrated.
# Values were chosen after measuring the natural (peak-limited) level of every family: transient families sit at/just below what the
# -1.5 dBFS ceiling allows, others are placed to give the mix hierarchy explosions > heavy hits > powers > light hits/whooshes > plastic > footsteps/UI.
CATS = {
    'ui_tick': (-31.0, 'm'), 'ui': (-29.0, 'm'), 'ui_chime': (-26.0, 'm'),
    'plastic_xs': (-30.0, 'm'), 'plastic_s': (-29.0, 'm'), 'plastic_m': (-26.5, 'm'), 'plastic_l': (-24.5, 'm'), 'plastic_xl': (-22.0, 'm'),
    'plastic_scatter_s': (-24.0, 'm'), 'plastic_scatter_m': (-23.0, 'm'), 'plastic_scatter_l': (-21.5, 'm'),
    'impact_s': (-26.0, 'm'), 'impact_m': (-23.0, 'm'), 'impact_l': (-21.0, 'm'),
    'step_walk': (-33.0, 'm'), 'step_run': (-30.0, 'm'), 'step_sprint': (-28.0, 'm'), 'step_land': (-26.0, 'm'), 'step_slide': (-31.0, 'm'),
    'hit_light': (-27.0, 'm'), 'hit_heavy': (-24.0, 'm'), 'whoosh': (-24.0, 'm'),
    'power': (-21.0, 'm'), 'power_crackle': (-25.5, 'm'), 'power_big': (-17.5, 'm'), 'hit_counter': (-27.5, 'm'), 'hurt': (-26.0, 'm'), 'plastic_snap': (-31.5, 'm'),
    'explosion_s': (-17.0, 'm'), 'explosion_m': (-15.0, 'm'), 'explosion_l': (-13.0, 'm'), 'explosion': (-22.0, 'm'),
    'thunder': (-22.0, 'm'), 'thunder_far': (-27.0, 'm'),
    'move': (-28.0, 'm'), 'move_soft': (-35.0, 'm'),
    'interact': (-26.0, 'm'), 'interact_chime': (-24.0, 'm'),
    'honk': (-19.0, 'm'), 'siren': (-21.0, 'm'), 'siren_far': (-27.0, 'm'), 'creak': (-30.0, 'm'), 'clank': (-26.0, 'm'), 'murmur': (-32.0, 'm'),
    'bird': (-33.0, 'm'), 'drip': (-33.0, 'm'), 'gust': (-33.0, 'm'), 'heli': (-32.0, 'm'), 'knock': (-30.0, 'm'), 'doorfar': (-31.0, 'm'), 'cricket': (-37.0, 'm'), 'crow': (-31.0, 'm'),
    # music stems: foundation layers (pad, bass, strings, pulse) at about -31 LUFS-I; the climax layers (brass, heavy percussion, lead) sit 1.5 dB above so the top of the intensity range adds measurable energy (tests/audio checks this offline)
    'mus_pad': (-31.0, 'i'), 'mus_bass': (-30.0, 'i'), 'mus_pulse': (-33.0, 'i'), 'mus_strings': (-31.0, 'i'), 'mus_brass': (-30.5, 'i'), 'mus_perc_light': (-37.0, 'i'),
    'mus_perc_heavy': (-29.5, 'i'), 'mus_lead': (-29.5, 'i'), 'mus_credits': (-22.0, 'i'), 'mus_sting': (-19.0, 'm'), 'mus_sting_l': (-17.0, 'm'),
    'veh_engine': (-30.0, 'i'), 'veh_tire': (-34.0, 'i'), 'veh_squeal': (-33.0, 'i'), 'veh_crash_s': (-22.0, 'm'), 'veh_crash_m': (-19.0, 'm'), 'veh_crash_l': (-16.0, 'm'), 'veh_scrape': (-27.0, 'm'),
    'voice': (-24.0, 'm'),
    'amb_bed': (-33.0, 'i'), 'amb_layer': (-36.0, 'i'),
    'music_stem': (-24.0, 'i'),
}
SFX_OFFSET = 0.0   # global trim added to every 'm' target (kept at 0: targets above are final)
WINDOW = (-3.0, 0.7)   # validate: achieved LUFS must be within [target+WINDOW[0], target+WINDOW[1]]


def trim(x, fs, thr_db=TRIM_DB, lead_ms=LEAD_KEEP_MS, tail_ms=TAIL_KEEP_MS):
    p = np.max(np.abs(x))
    if p < 1e-9:
        return x
    idx = np.where(np.abs(x) > p * 10 ** (thr_db / 20))[0]
    a = max(0, idx[0] - int(lead_ms * fs / 1000))
    b = min(len(x), idx[-1] + 1 + int(tail_ms * fs / 1000))
    return x[a:b]


def tail_guard(x, fs, thr_db=-48.0, max_ms=120.0):
    """If the clip still ends louder than thr_db (relative to its peak) the synth was cut while decaying: apply a longer
    cosine fade-out (<= max_ms, <= 25% of the clip) so the end is smooth instead of a hard truncation."""
    p = np.max(np.abs(x))
    k = max(8, int(0.005 * fs))
    if p < 1e-9 or len(x) < 4 * k:
        return x
    end = np.sqrt(np.mean(x[-k:] ** 2))
    if end < p * 10 ** (thr_db / 20):
        return x
    n = int(min(max_ms * fs / 1000, 0.25 * len(x)))
    x = x.copy()
    x[-n:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, n))
    return x


def fades(x, fs, fin_ms=2.0, fout_ms=5.0):
    x = x.copy()
    a = min(len(x) // 3, int(fin_ms * fs / 1000))
    b = min(len(x) // 3, int(fout_ms * fs / 1000))
    if a > 0:
        x[:a] *= 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, a))
    if b > 0:
        x[-b:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, b))
    return x


def process(x, fs, cat, loop=False):
    """returns (processed float array, info dict)"""
    x = np.asarray(x, dtype=float)
    x = x - np.mean(x) if not loop else x - np.mean(x)  # remove DC
    if not loop:
        x = trim(x, fs)
        x = tail_guard(x, fs)
        x = fades(x, fs)
    tgt, kind = CATS[cat]
    if kind == 'm':
        tgt += SFX_OFFSET
    cur = analyze.lufs_momentary_max(x, fs) if kind == 'm' else analyze.lufs_integrated(x, fs)
    g = 10 ** ((tgt - cur) / 20)
    ceil = 10 ** (PEAK_CEIL / 20)
    pk = np.max(np.abs(x)) * g
    limited = pk > ceil
    if limited:
        g *= ceil / pk
    y = x * g
    return y, dict(target=tgt, kind=kind, gain_db=float(20 * np.log10(g)), peak_limited=bool(limited))
