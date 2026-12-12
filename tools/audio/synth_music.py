"""Stage 3: original adaptive music. SYNTHESIZED, not performed and not recorded: subtractive/additive voices (band-limited saw/square, detuned stacks,
modal drums, noise percussion) driven by a small note generator. Nothing here is sampled from, or derived from, existing music.

Layout: 104 BPM, 4/4, D minor (natural minor, A major on the dominant). Every loop is exactly 16 bars = 64 beats = 36.923 s at 44.1 kHz; all stems of all
pieces have identical length and start at the same context time in the engine, so any subset of stems can be mixed or swapped on a bar line.
Reverb/echo tails are folded back onto the start of the loop (circular render), so loops have no gap and no click at the seam.

Stems (mono; the engine pans them): pad, bass, pulse (arpeggio/ostinato), strings, brass, perc_light, perc_heavy (taiko/kick), lead.
Pieces: menu, explore_day, explore_night, tension, combat, boss, story (loops), credits (one long ~2 min track), stingers success / failure /
mission_complete / level_up.
"""
import numpy as np
from scipy import signal
from . import dsp

BPM = 104.0
BEAT = 60.0 / BPM
SIXTEENTH = BEAT / 4
BAR = 4 * BEAT
MUS_SR = 44100
BARS = 16
MINOR = [0, 2, 3, 5, 7, 8, 10]                    # D natural minor degrees
STEMS = ['pad', 'bass', 'pulse', 'strings', 'brass', 'perc_light', 'perc_heavy', 'lead']
QUAL = {'m': (0, 3, 7), 'M': (0, 4, 7), 'm7': (0, 3, 7, 10), 'M7': (0, 4, 7, 11), '7': (0, 4, 7, 10), 'sus2': (0, 2, 7), '5': (0, 7, 12), 'dim': (0, 3, 6), 'add9': (0, 4, 7, 14)}
ROOT = {'D': 2, 'Bb': 10, 'F': 5, 'C': 0, 'G': 7, 'A': 9, 'Eb': 3, 'E': 4}


def mtof(m):
    return 440.0 * 2.0 ** ((np.asarray(m, dtype=float) - 69.0) / 12.0)


def deg(d, base=62):
    return base + MINOR[d % 7] + 12 * (d // 7)


def nsmp(sec):
    return int(round(sec * dsp.SR))


def loop_len(bars):
    n = bars * 4 * 60.0 / BPM * dsp.SR
    assert abs(n - round(n)) < 1e-6, 'sample rate must make the loop an integer number of samples'
    return int(round(n))


# ------------------------------------------------------------------ oscillators / envelopes
def _blep(t, dt):
    y = np.zeros_like(t)
    m = t < dt
    x = t[m] / dt[m] if dt.ndim else t[m] / dt
    y[m] = x + x - x * x - 1
    m = t > 1 - dt
    x = (t[m] - 1) / dt[m] if dt.ndim else (t[m] - 1) / dt
    y[m] = x * x + x + x + 1
    return y


def osc(kind, f, n, detune=0.0, ph0=0.0, pw=0.5):
    """Band-limited (polyBLEP) saw / square / pulse / triangle. f: scalar or per-sample array in Hz."""
    f = np.broadcast_to(np.asarray(f, dtype=float) * (1.0 + detune), (n,))
    dt = f / dsp.SR
    ph = (np.cumsum(dt) + ph0) % 1.0
    if kind == 'saw':
        return 2 * ph - 1 - _blep(ph, dt)
    if kind == 'square':
        pw = 0.5
    if kind in ('square', 'pulse'):
        return np.where(ph < pw, 1.0, -1.0) + _blep(ph, dt) - _blep((ph - pw) % 1.0, dt)
    if kind == 'tri':
        return 2 * np.abs(2 * ph - 1) - 1
    return np.sin(2 * np.pi * ph)


def adsr(n, a, d, s, rel, hold=None):
    """attack a, decay d to level s, release over the last `rel` seconds of n samples (hold = samples of sustain before release; default n - rel)."""
    e = np.ones(n)
    na, nd, nr = max(1, nsmp(a)), max(1, nsmp(d)), max(1, min(n - 1, nsmp(rel)))
    na = min(na, n)
    e[:na] = np.linspace(0, 1, na) ** 1.6
    if na < n:
        k = min(nd, n - na)
        e[na:na + k] = s + (1 - s) * np.exp(-np.arange(k) / (nd / 4.0))
        e[na + k:] = s
    r0 = (n - nr) if hold is None else min(n - nr, hold)
    e[r0:r0 + nr] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, nr))
    e[r0 + nr:] = 0
    return e


def vib(n, rate=5.3, depth=0.004, delay=0.25, ph=0.0):
    t = np.arange(n) / dsp.SR
    return 1.0 + depth * np.sin(2 * np.pi * rate * t + ph) * np.clip((t - delay) / 0.4, 0, 1)


# ------------------------------------------------------------------ voices (each returns a mono array)
def v_pad(rng, m, dur):
    n = nsmp(dur + 1.6)
    f = mtof(m) * vib(n, 0.27, 0.0025, 0, rng.uniform(0, 6))
    x = sum(osc('saw', f, n, d, rng.uniform(0, 1)) for d in (-0.007, -0.0025, 0.0, 0.0025, 0.007)) / 5 + 0.35 * osc('saw', f * 0.5, n, 0.001)
    x = dsp.sweep_lp(x, 420, 2100, q=0.9, block=256)
    return x * adsr(n, 0.9, 0.6, 0.85, 1.4, nsmp(dur))


def v_strings(rng, m, dur, trem=False):
    n = nsmp(dur + 0.7)
    f = mtof(m) * vib(n, rng.uniform(5.0, 5.8), 0.0055, 0.3, rng.uniform(0, 6))
    x = sum(osc('saw', f, n, d, rng.uniform(0, 1)) for d in (-0.005, 0.0, 0.005, 0.011)) / 4
    x = dsp.lp(x, 2600 + 0.5 * mtof(m), 2) + 0.05 * dsp.bp(rng.standard_normal(n), 2500, 6500)
    if trem:
        x = x * (0.45 + 0.55 * np.maximum(0, np.sin(2 * np.pi * 13.0 * np.arange(n) / dsp.SR)) ** 0.8)
    return x * adsr(n, 0.32, 0.4, 0.8, 0.55, nsmp(dur))


def v_brass(rng, m, dur, bright=1.0, att=0.06):
    n = nsmp(dur + 0.3)
    f = mtof(m) * vib(n, 5.0, 0.004, 0.35, 0)
    x = osc('saw', f, n, -0.002) + 0.7 * osc('saw', f, n, 0.003) + 0.4 * osc('square', f, n)
    env = adsr(n, att, 0.12, 0.8, 0.22, nsmp(dur))
    cut = 500 + 3800 * bright * env ** 1.5
    # time-varying brightness: crossfade a dull and a bright version by the envelope (cheap, no per-sample filter)
    dull, brt = dsp.lp(x, 700, 2), dsp.lp(x, 4200, 2)
    x = dull * (1 - np.clip(cut / 4300, 0, 1) ** 1.3) + brt * np.clip(cut / 4300, 0, 1) ** 1.3
    return x * env


def v_bass(rng, m, dur, kind='sub'):
    n = nsmp(dur + 0.15)
    f = mtof(m)
    x = osc('sine', f, n) + 0.35 * osc('sine', 2 * f, n) + (0.5 * dsp.lp(osc('saw', f, n), 380, 2) if kind != 'soft' else 0.0)
    e = adsr(n, 0.008, 0.18, 0.75, 0.1, nsmp(dur))
    return x * e


def v_pluck(rng, m, dur=0.3, kind='saw'):
    n = nsmp(dur + 0.1)
    f = mtof(m)
    x = osc(kind, f, n) + 0.5 * osc('saw', f * 1.004, n)
    x = dsp.sweep_lp(x, 4500, 500, q=1.2, block=128)
    return x * np.exp(-np.arange(n) / dsp.SR * 6.9 / max(dur, 0.1))


def v_lead(rng, m, dur, bright=1.0):
    n = nsmp(dur + 0.25)
    f = mtof(m) * vib(n, 5.6, 0.007, 0.18, rng.uniform(0, 6))
    x = osc('pulse', f, n, 0.0, 0.0, 0.32) * 0.7 + osc('saw', f, n, 0.004) * 0.5 + 0.2 * osc('sine', 2 * f, n)
    x = dsp.lp(x, 2400 + 2600 * bright, 2)
    return x * adsr(n, 0.02, 0.15, 0.78, 0.2, nsmp(dur))


# drums
def d_kick(rng, deep=1.0, ln=0.35):
    n = nsmp(ln)
    x = dsp.glide(n, 130, 46, wave='sine') * dsp.env_exp(n, 0.22) + 0.3 * dsp.bp(rng.standard_normal(n), 800, 4000) * dsp.env_exp(n, 0.012)
    return x


def d_taiko(rng, size=1.0):
    n = nsmp(1.3)
    f0 = 68 / size
    x = dsp.modal(n, f0 * np.array([1.0, 1.52, 1.98, 2.5, 3.3]), [0.7, 0.5, 0.4, 0.3, 0.2], [1.0, 0.55, 0.35, 0.2, 0.12])
    x += 0.7 * dsp.glide(n, f0 * 2.2, f0 * 0.8, wave='sine') * dsp.env_exp(n, 0.25)
    x += 0.5 * dsp.bp(rng.standard_normal(n), 400, 3000) * dsp.env_exp(n, 0.02)
    return x


def d_snare(rng, ln=0.3):
    n = nsmp(ln)
    return 0.7 * dsp.bp(rng.standard_normal(n), 1500, 7000) * dsp.env_exp(n, 0.16) + 0.6 * dsp.glide(n, 230, 170, wave='sine') * dsp.env_exp(n, 0.09)


def d_hat(rng, open_=False):
    n = nsmp(0.22 if open_ else 0.07)
    return dsp.hp(rng.standard_normal(n), 7000) * dsp.env_exp(n, 0.12 if open_ else 0.03)


def d_shaker(rng):
    n = nsmp(0.11)
    return dsp.bp(rng.standard_normal(n), 4500, 11000) * dsp.env_ad(n, 0.025, 0.06)


def d_rim(rng):
    n = nsmp(0.09)
    return dsp.modal(n, [900, 1740, 2900], [0.025, 0.02, 0.012], [1.0, 0.6, 0.4]) + 0.4 * dsp.hp(rng.standard_normal(n), 3000) * dsp.env_exp(n, 0.006)


# ------------------------------------------------------------------ timeline buffer with circular fold
class Track:
    def __init__(self, bars, tail=5.5, length=None):
        self.bars = bars
        self.n = loop_len(bars) if length is None else nsmp(length)      # stingers are one-shots: plain length in seconds, no loop arithmetic
        self.tail = nsmp(tail)
        self.x = np.zeros(self.n + self.tail)

    def at(self, bar, step):
        return int(round((bar * 16 + step) * SIXTEENTH * dsp.SR))

    def add(self, sig, pos, gain=1.0):
        end = min(len(self.x), pos + len(sig))
        if end > pos:
            self.x[pos:end] += gain * sig[:end - pos]

    def effects(self, rng, rt60=1.6, wet=0.25, echo=None, lp_hz=5500):
        dry = self.x.copy()
        if echo:                                                     # (delay_in_steps, feedback, mix) dotted-8th style echo
            d = int(echo[0] * SIXTEENTH * dsp.SR)
            e = np.zeros_like(dry)
            for k in range(1, 5):
                if k * d < len(e):
                    e[k * d:] += dry[:len(e) - k * d] * (echo[1] ** k)
            dry = dry + echo[2] * dsp.lp(e, 4200)
        if wet > 0:
            ir = dsp.reverb_ir(rng, rt60=rt60, pre=0.018, lp_hz=lp_hz, early=8)[0]
            dry = dry + wet * signal.fftconvolve(dry, ir)[:len(dry)]
        self.x = dry

    def fold(self):
        y = self.x[:self.n].copy()
        t = self.x[self.n:]
        y[:len(t)] += t[:self.n]
        return y


# ------------------------------------------------------------------ harmony helpers
def chords(spec):
    """'Dm Bb F C' -> [(root_pc, quality)], one per bar. Suffixes: m, m7, 7, M7, sus2, 5, dim."""
    out = []
    for tok in spec.split():
        r = tok[1] if len(tok) > 1 and tok[1] in 'b#' else ''
        name = tok[0] + r
        q = tok[len(name):] or 'M'
        if q == 'm':
            q = 'm'
        out.append((ROOT[name], q))
    return out


def voicing(prev, root, q, lo, hi):
    """Closest-motion voicing of a chord inside [lo, hi] (list of midi notes, one per chord tone)."""
    tones = [(root + i) % 12 for i in QUAL[q]]
    centre = (lo + hi) / 2
    out = []
    for i, t in enumerate(tones):
        opts = [m for m in range(lo, hi + 1) if m % 12 == t]
        ref = prev[i % len(prev)] if prev else centre
        out.append(min(opts, key=lambda m: abs(m - ref)))
    return sorted(set(out))


def bass_note(root, lo=33, hi=45):
    for m in range(lo, hi + 1):
        if m % 12 == root:
            return m
    return lo + (root - lo) % 12


PAT = lambda s: [{'X': 1.0, 'x': 0.72, 'o': 0.45, '.': 0.0}[c] for c in s.replace(' ', '')]   # noqa: E731

# ------------------------------------------------------------------ piece definitions
BASE_PHRASES = [[4, 5, 4, 2, 3, 2, 1, 0], [4, 7, 6, 4, 5, 4, 2, 1], [2, 4, 5, 6, 5, 4, 2, 4], [0, 2, 4, 2, 5, 4, 2, 0]]
RHY = {
    'sustain': [(0, 3), (4, 3), (8, 3), (12, 4), (16, 3), (20, 3), (24, 4), (28, 4)],
    'dotted': [(0, 6), (6, 2), (8, 4), (12, 4), (16, 6), (22, 2), (24, 6), (30, 2)],
    'drive': [(0, 2), (2, 2), (4, 4), (8, 2), (10, 2), (12, 4), (16, 2), (18, 2)],
    'long': [(0, 8), (8, 8), (16, 6), (22, 2), (24, 4), (28, 4), (32, 0), (34, 0)],
}


def P(name, prog, **kw):
    d = dict(name=name, prog=chords(prog), bars=BARS)
    d.update(kw)
    return d


PIECES = {
    'menu': P('menu', 'Dm Bb F C Dm Bb F C Dm Bb F C Dm Bb Gm A',
              pad=dict(on=range(16)), strings=dict(on=range(0, 16), style='sus'), bass=dict(on=range(16), pat='X...............'),
              pulse=dict(on=range(16), pat='x.o.x.o.x.o.x.o.', arp=[0, 1, 2, 1], oct=1), brass=dict(on=range(8, 16), style='swell'),
              perc_light=dict(on=range(4, 16), pat='o...o.o.o...o.o.', kind='shaker'), perc_heavy=dict(on=[3, 7, 11, 15], pat='X...............'),
              lead=dict(on=range(16), rhy='sustain', order=[0, 1, 0, 3, 2, 1, 2, 3], oct=0, vel=0.7),
              rev=2.4, wet=0.34),
    'explore_day': P('explore_day', 'Dm F C Bb Dm F C Bb Dm F C Bb Dm F A A',
                     pad=dict(on=range(16)), strings=dict(on=range(16), style='sus'), bass=dict(on=range(16), pat='X..x..x.X..x..x.'),
                     pulse=dict(on=range(16), pat='xoxoxoxoxoxoxoxo', arp=[0, 1, 2, 1, 3, 2], oct=1), brass=dict(on=range(4, 16), style='swell'),
                     perc_light=dict(on=range(16), pat='x.o.x.o.x.o.x.oo', kind='hat'), perc_heavy=dict(on=range(8, 16), pat='X.....x.X.......'),
                     lead=dict(on=range(16), rhy='dotted', order=[0, 1, 0, 3, 2, 1, 2, 3], oct=1, vel=0.8),
                     rev=1.8, wet=0.26, echo=(3, 0.45, 0.25)),
    'explore_night': P('explore_night', 'Dm Dm Bb A Dm Dm Bb A Dm Bb F A Dm Bb A A',
                       pad=dict(on=range(16)), strings=dict(on=range(0, 16, 1), style='sus'), bass=dict(on=range(16), pat='X.......o.......'),
                       pulse=dict(on=range(16), pat='x...o...x...o...', arp=[0, 2, 1], oct=1), brass=dict(on=[12, 13, 14, 15], style='swell'),
                       perc_light=dict(on=range(8, 16), pat='o.......o.......', kind='rim'), perc_heavy=dict(on=[7, 15], pat='X...............'),
                       lead=dict(on=range(4, 16), rhy='long', order=[0, 0, 1, 3, 2, 1, 2, 3], oct=0, vel=0.6),
                       rev=3.0, wet=0.4, echo=(6, 0.5, 0.35)),
    'tension': P('tension', 'Dm Eb Dm A Dm Eb Dm A Dm Eb Gm A Dm Eb A A',
                 pad=dict(on=range(16)), strings=dict(on=range(16), style='trem'), bass=dict(on=range(16), pat='X.x.x.x.X.x.x.x.'),
                 pulse=dict(on=range(16), pat='x.x.x.x.x.x.x.x.', arp=[0, 0], oct=0, tick=True), brass=dict(on=[6, 7, 14, 15], style='swell'),
                 perc_light=dict(on=range(16), pat='o.o.o.o.o.o.o.o.', kind='rim'), perc_heavy=dict(on=range(16), pat='X.......o.......'),
                 lead=dict(on=[4, 5, 6, 7, 12, 13, 14, 15], rhy='long', order=[2, 3, 0, 1, 2, 3, 0, 1], oct=0, vel=0.5),
                 rev=2.6, wet=0.36, echo=(4, 0.5, 0.25)),
    'combat': P('combat', 'Dm Bb C A Dm Bb C A Dm Bb C A Dm Bb Gm A',
                pad=dict(on=range(16)), strings=dict(on=range(16), style='stac'), bass=dict(on=range(16), pat='Xx.xXx.xXx.xXx.x'),
                pulse=dict(on=range(16), pat='xxoxxxoxxxoxxxox', arp=[0, 1, 2, 1], oct=1), brass=dict(on=range(16), style='stab'),
                perc_light=dict(on=range(16), pat='xoxoxoxoxoxoxoxx', kind='hat'), perc_heavy=dict(on=range(16), pat='X.x.X.x.X.x.X.xx', snare='....X.......X...'),
                lead=dict(on=range(16), rhy='drive', order=[0, 1, 2, 1, 0, 3, 2, 3], oct=1, vel=0.9),
                rev=1.2, wet=0.16, echo=(3, 0.4, 0.18)),
    'boss': P('boss', 'Dm Bb Gm A Dm Bb Gm A Dm Eb Bb A Dm Eb A A',
              pad=dict(on=range(16)), strings=dict(on=range(16), style='stac'), bass=dict(on=range(16), pat='XxxXxxXxXxxXxxXx'),
              pulse=dict(on=range(16), pat='xxxxxxxxxxxxxxxx', arp=[0, 2, 1, 2], oct=0), brass=dict(on=range(16), style='stab'),
              perc_light=dict(on=range(16), pat='xxxxxxxxxxxxxxxx', kind='hat'), perc_heavy=dict(on=range(16), pat='X.xxX.x.X.xxX.xx', snare='....X.......X.X.'),
              lead=dict(on=range(16), rhy='drive', order=[3, 2, 1, 0, 3, 2, 1, 0], oct=1, vel=1.0),
              rev=1.4, wet=0.2, echo=(3, 0.42, 0.2)),
    'story': P('story', 'Dm Bb Gm A Dm Bb Gm A Dm Bb F C Dm Bb A Dm',
               pad=dict(on=range(16)), strings=dict(on=range(16), style='sus'), bass=dict(on=range(16), pat='X...............'),
               pulse=dict(on=range(16), pat='x.o.x.o.x.o.x.o.', arp=[0, 1, 2, 3], oct=1), brass=dict(on=range(8, 16), style='swell'),
               perc_light=dict(on=range(8, 16), pat='o...o...o...o...', kind='shaker'), perc_heavy=dict(on=[7, 15], pat='X...............'),
               lead=dict(on=range(16), rhy='sustain', order=[1, 3, 0, 3, 2, 3, 1, 0], oct=1, vel=0.7),
               rev=3.2, wet=0.42, echo=(6, 0.4, 0.2)),
}


def stem_for(piece, stem, rng):
    """Render one stem of a loop piece -> mono array of exactly nsmp(bars * BAR) samples."""
    Pc = PIECES[piece]
    S = Pc.get(stem)
    bars = Pc['bars']
    T = Track(bars)
    prog = Pc['prog']
    if not S:
        return T.fold()
    on = set(S['on'])
    prev = None
    # --- harmonic stems
    if stem in ('pad', 'strings', 'brass'):
        lo, hi = {'pad': (50, 69), 'strings': (57, 79), 'brass': (50, 67)}[stem]
        for b in range(bars):
            root, q = prog[b % len(prog)]
            notes = voicing(prev, root, q, lo, hi)
            prev = notes
            if b not in on:
                continue
            style = S.get('style', 'sus')
            if stem == 'pad':
                same = b > 0 and prog[b - 1] == prog[b]
                if same and (b - 1) in on:
                    continue
                run = 1
                while b + run < bars and prog[(b + run) % len(prog)] == prog[b] and (b + run) in on:
                    run += 1
                for m in notes:
                    T.add(v_pad(rng, m, run * BAR + 0.15), T.at(b, 0), 0.9 / len(notes))
                T.add(v_pad(rng, bass_note(root, 38, 50), run * BAR + 0.15), T.at(b, 0), 0.55)
            elif stem == 'strings':
                if style == 'sus':
                    for m in notes:
                        T.add(v_strings(rng, m + (12 if m < 60 else 0), BAR + 0.05), T.at(b, 0), 0.9 / len(notes))
                elif style == 'trem':
                    for m in notes:
                        T.add(v_strings(rng, m, BAR + 0.05, trem=True), T.at(b, 0), 0.9 / len(notes))
                else:   # stac: 8th-note staccato pulses
                    for k in range(8):
                        for m in notes:
                            T.add(v_strings(rng, m, 0.16), T.at(b, 2 * k), (0.9 if k % 2 == 0 else 0.55) / len(notes))
            else:   # brass
                tri = [bass_note(root, 45, 56), bass_note(root, 45, 56) + 7, bass_note(root, 45, 56) + 12, notes[-1]]
                if style == 'swell':
                    if (b % 2) == 0:
                        for m in tri:
                            T.add(v_brass(rng, m, 2 * BAR - 0.2, bright=0.9, att=0.9), T.at(b, 0), 0.4)
                else:
                    for st, ln in ((0, 3), (6, 2), (10, 3), (14, 2)):
                        if (b % 4 == 3) and st == 10:
                            continue
                        for m in tri:
                            T.add(v_brass(rng, m, ln * SIXTEENTH * 0.9, bright=1.0, att=0.02), T.at(b, st), 0.4)
        T.effects(rng, Pc['rev'], Pc['wet'] * (0.8 if stem == 'brass' else 1.0))
        return T.fold()
    # --- bass
    if stem == 'bass':
        pat = PAT(S['pat'])
        for b in range(bars):
            if b not in on:
                continue
            root, q = prog[b % len(prog)]
            r = bass_note(root)
            hits = [(i, v) for i, v in enumerate(pat) if v > 0]
            for k, (i, v) in enumerate(hits):
                nxt = hits[k + 1][0] if k + 1 < len(hits) else 16
                m = r + (12 if (v < 0.6 and k % 2 == 1 and len(hits) > 4) else 0)
                T.add(v_bass(rng, m, max(0.1, (nxt - i) * SIXTEENTH * 0.95)), T.at(b, i), 0.9 * (0.6 + 0.4 * v))
        T.effects(rng, 0.8, 0.06)
        return T.fold()
    # --- pulse / arp
    if stem == 'pulse':
        pat = PAT(S['pat'])
        for b in range(bars):
            if b not in on:
                continue
            root, q = prog[b % len(prog)]
            tones = [root + i for i in QUAL[q]] + [root + QUAL[q][0] + 12]
            base = 60 + 12 * S.get('oct', 0)
            for i, v in enumerate(pat):
                if v <= 0:
                    continue
                idx = S['arp'][(b * 16 + i) % len(S['arp'])] % len(tones)
                m = base + (tones[idx] - base) % 12 + (12 if idx == len(tones) - 1 else 0)
                if S.get('tick'):
                    T.add(v_pluck(rng, m - 12, 0.12, 'square'), T.at(b, i), 0.5 * v)
                else:
                    T.add(v_pluck(rng, m, 0.28), T.at(b, i), 0.7 * v)
        T.effects(rng, Pc['rev'], Pc['wet'] * 0.8, Pc.get('echo'))
        return T.fold()
    # --- percussion
    if stem == 'perc_light':
        pat = PAT(S['pat'])
        for b in range(bars):
            if b not in on:
                continue
            for i, v in enumerate(pat):
                if v <= 0:
                    continue
                s = {'hat': lambda: d_hat(rng, open_=(i % 8 == 6)), 'shaker': lambda: d_shaker(rng), 'rim': lambda: d_rim(rng)}[S['kind']]()
                T.add(s, T.at(b, i), 0.7 * v * (1.0 if i % 4 == 0 else 0.7))
        T.effects(rng, 1.0, 0.1)
        return T.fold()
    if stem == 'perc_heavy':
        pat = PAT(S['pat'])
        sn = PAT(S['snare']) if S.get('snare') else None
        for b in range(bars):
            if b not in on:
                continue
            for i, v in enumerate(pat):
                if v > 0:
                    T.add(d_kick(rng) if Pc['name'] in ('combat', 'boss') else d_taiko(rng, 1.0 + 0.15 * (i % 3 == 0)), T.at(b, i), v)
            if sn:
                for i, v in enumerate(sn):
                    if v > 0:
                        T.add(d_snare(rng), T.at(b, i), 0.8 * v)
            if b % 4 == 3 and Pc['name'] not in ('tension',):               # tom fill into the next phrase
                for k, st in enumerate((12, 13, 14, 15)):
                    T.add(d_taiko(rng, 0.8 + 0.1 * k), T.at(b, st), 0.5 + 0.12 * k)
        T.effects(rng, 1.8, 0.28)
        return T.fold()
    # --- lead melody
    if stem == 'lead':
        rhy = RHY[S['rhy']]
        for pi, ph in enumerate(S['order']):
            bar0 = pi * 2
            if bar0 not in on and (bar0 + 1) not in on:
                continue
            phrase = BASE_PHRASES[ph]
            for k, (st, ln) in enumerate(rhy):
                if ln == 0 or k >= len(phrase):
                    continue
                bar, step = bar0 + st // 16, st % 16
                if bar >= bars or bar not in on:
                    continue
                m = deg(phrase[k] + 7 * S['oct'] - (0 if S['oct'] else 0), 62)
                T.add(v_lead(rng, m, ln * SIXTEENTH * 0.92, bright=S['vel']), T.at(bar, step), 0.7 * S['vel'])
        T.effects(rng, Pc['rev'], Pc['wet'] * 0.9, Pc.get('echo'))
        return T.fold()
    return T.fold()


# ------------------------------------------------------------------ credits (one ~2 min track) and stingers
CREDITS_BARS = 56


def credits(rng, i):
    """56 bars (129.2 s): intro, theme, build, climax, outro. One full-mix mono track built from the same voices; loops cleanly (tails folded)."""
    bars = CREDITS_BARS
    prog = chords('Dm Bb F C Dm Bb F C ' 'Dm Bb Gm A Dm Bb Gm A Dm Bb F C Dm Bb F C ' 'Dm F C Bb Dm F C Bb Gm Bb A A Dm Bb A A ' 'Dm Bb Gm A Dm Bb A Dm ' 'Dm Bb F C Dm Dm Dm Dm')
    assert len(prog) == bars
    levels = {'pad': 1.0, 'strings': 0.9, 'bass': 0.9, 'pulse': 0.5, 'brass': 0.55, 'perc_light': 0.35, 'perc_heavy': 0.7, 'lead': 0.8}
    base = dict(PIECES['story'])
    base.update(name='credits', bars=bars, prog=prog, wet=0.4, rev=3.0,
                pad=dict(on=range(0, 56)), strings=dict(on=range(4, 56), style='sus'), bass=dict(on=range(8, 52), pat='X.......x.......'),
                pulse=dict(on=range(12, 48), pat='x.o.x.o.x.o.x.o.', arp=[0, 1, 2, 3], oct=1), brass=dict(on=range(16, 52), style='swell'),
                perc_light=dict(on=range(16, 48), pat='o.o.x.o.o.o.x.o.', kind='shaker'), perc_heavy=dict(on=range(24, 48), pat='X...............'),
                lead=dict(on=range(8, 52), rhy='sustain', order=([0, 1, 0, 3, 2, 1, 2, 3] * 4)[:bars // 2], oct=1, vel=0.75))
    PIECES['_credits'] = base
    mix = np.zeros(loop_len(bars))
    for st in STEMS:
        y = stem_for('_credits', st, np.random.default_rng(int(rng.integers(0, 2 ** 31))))
        mix += levels[st] * y / (np.sqrt(np.mean(y ** 2)) + 1e-9) * 0.2
    return mix


def _arp_up(rng, midi_list, step, vel=1.0, dur=0.5, bright=1.0):
    parts = []
    for k, m in enumerate(midi_list):
        parts.append((k * step, v_lead(rng, m, dur, bright) * vel))
    return parts


STING_LEN = dict(success=3.0, failure=4.2, mission_complete=5.2, level_up=2.2)      # seconds before the reverb tail


def _stinger(rng, kind):
    T = Track(0, tail=2.4, length=STING_LEN[kind])

    def put(sig, t, g=1.0):
        T.add(sig, nsmp(t), g)

    if kind == 'success':        # rising D major fanfare: brass triad + shimmer
        for k, (t, ms) in enumerate(((0.0, (62, 66, 69)), (0.28, (64, 67, 71)), (0.56, (66, 69, 74)))):
            for m in ms:
                put(v_brass(rng, m, 0.42 if k < 2 else 1.5, 1.0, 0.03), t, 0.4)
        for m in (74, 78, 81, 86):
            put(v_strings(rng, m, 1.6), 0.56, 0.18)
        put(d_taiko(rng, 1.0), 0.0, 0.9)
        put(d_taiko(rng, 1.0), 0.56, 0.9)
    elif kind == 'failure':      # falling minor with low drone
        for k, (t, ms) in enumerate(((0.0, (62, 65, 69)), (0.5, (61, 64, 67)), (1.0, (58, 62, 65)))):
            for m in ms:
                put(v_strings(rng, m - 12, 1.4 if k < 2 else 2.8), t, 0.3)
        put(v_pad(rng, 38, 3.2), 0.0, 0.5)
        put(d_taiko(rng, 1.4), 0.0, 1.0)
        put(d_taiko(rng, 1.6), 1.0, 0.8)
    elif kind == 'mission_complete':   # longer triumphant: D major progression, brass + strings + taiko roll
        seq = (((62, 66, 69), 0.0, 0.9), ((67, 71, 74), 0.9, 0.9), ((69, 73, 76), 1.8, 0.7), ((74, 78, 81), 2.5, 2.4))
        for ms, t, d in seq:
            for m in ms:
                put(v_brass(rng, m, d, 1.0, 0.04), t, 0.36)
                put(v_strings(rng, m + 12, d + 0.4), t, 0.2)
        for k in range(8):
            put(d_taiko(rng, 1.0 + 0.1 * (k % 2)), 1.9 + k * 0.08, 0.35 + 0.08 * k)
        put(d_taiko(rng, 0.9), 2.5, 1.0)
        for k, m in enumerate((86, 90, 93, 98)):
            put(v_lead(rng, m, 0.8, 1.0), 2.5 + 0.12 * k, 0.25)
    else:                        # level_up: sparkling ascending arpeggio + soft pad
        for k, m in enumerate((74, 78, 81, 86, 90, 93, 98)):
            put(v_pluck(rng, m, 0.5, 'square'), 0.07 * k, 0.5)
            put(v_lead(rng, m, 0.5, 1.0), 0.07 * k, 0.18)
        for m in (62, 66, 69, 74):
            put(v_pad(rng, m, 1.4), 0.0, 0.25)
        put(d_taiko(rng, 1.2), 0.0, 0.6)
    T.effects(rng, 2.0, 0.3)
    return T.x


# ------------------------------------------------------------------ registry
STEM_CAT = {'pad': 'mus_pad', 'bass': 'mus_bass', 'pulse': 'mus_pulse', 'strings': 'mus_strings', 'brass': 'mus_brass', 'perc_light': 'mus_perc_light', 'perc_heavy': 'mus_perc_heavy', 'lead': 'mus_lead'}
STEM_Q = {'pad': 0, 'bass': 3, 'pulse': 1, 'strings': 1, 'brass': 1, 'perc_light': 0, 'perc_heavy': 1, 'lead': 1}
# sample rates are multiples of 13 so that 16 bars at 104 BPM (3840/104 s) is an EXACT integer number of samples for every stem (480*sr/13)
SR13 = {'lo': 22022, 'mid': 32032, 'hi': 44044}
STEM_SR = {'pad': SR13['mid'], 'bass': SR13['lo'], 'pulse': SR13['hi'], 'strings': SR13['mid'], 'brass': SR13['hi'], 'perc_light': SR13['hi'], 'perc_heavy': SR13['mid'], 'lead': SR13['hi']}
# intensity (0..1) at which each stem fades in (smoothstep between the two values); the engine reads these from the manifest (src/audio.js keeps the same defaults as a fallback)
STEM_THR = {'pad': [0, 0.05], 'bass': [0.12, 0.3], 'strings': [0.25, 0.45], 'pulse': [0.3, 0.5], 'perc_light': [0.35, 0.55], 'brass': [0.55, 0.75], 'perc_heavy': [0.65, 0.85], 'lead': [0.75, 0.95]}
STEM_PAN = {'pad': 0.0, 'bass': 0.0, 'pulse': -0.28, 'strings': 0.18, 'brass': 0.12, 'perc_light': 0.32, 'perc_heavy': 0.0, 'lead': -0.12}


def register(add):
    from . import catalog
    pieces = {}
    for name, Pc in PIECES.items():
        stems = {}
        for stem in STEMS:
            if not Pc.get(stem):
                continue
            ev = f'music.{name}.{stem}'
            sr = STEM_SR[stem]
            add(ev, STEM_CAT[stem], 1, (lambda nm, st, s: lambda r, i: _loop_stem(nm, st, r, s))(name, stem, sr), f'Music stem {stem} of the {name} piece (loops, 16 bars @ {BPM:g} BPM)', 'music',
                limit=1, prio=9, loop=True, q=STEM_Q[stem], sr=sr, pack='music', group='music')
            stems[stem] = ev
        pieces[name] = dict(stems=stems, bars=BARS, bpm=BPM, key='D minor', pan={s: STEM_PAN[s] for s in stems}, thresholds={s: STEM_THR[s] for s in stems})
    add('music.credits', 'mus_credits', 1, lambda r, i: credits(r, i), 'Credits music (single ~2 min track)', 'music', limit=1, prio=9, loop=True, q=1, sr=SR13['mid'], pack='music', group='music')
    pieces['credits'] = dict(stems={'full': 'music.credits'}, bars=CREDITS_BARS, bpm=BPM, key='D minor', pan={'full': 0.0}, thresholds={'full': [0, 0.1]})
    for st, cat, nm in (('success', 'mus_sting', 4), ('failure', 'mus_sting', 4), ('mission_complete', 'mus_sting_l', 3), ('level_up', 'mus_sting', 4)):
        add(f'music.stinger.{st}', cat, 1, (lambda k: lambda r, i: _stinger(r, k))(st), f'Music stinger: {st}', 'music', limit=1, prio=9, q=3, sr=44100, pack='audio', group='essential')
    catalog.SECTIONS['music'] = dict(pieces=pieces, bpm=BPM, bars=BARS, note='synthesized, not performed; stems loop in lockstep (identical length); pan per stem is applied by the engine')


def _loop_stem(piece, stem, rng, sr):
    y = stem_for(piece, stem, rng)
    return y
