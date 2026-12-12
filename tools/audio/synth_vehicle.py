"""Stage 4a: vehicle audio. Original procedural synthesis (no recordings, no sample libraries).

Engines are RPM LAYERS: every layer is one seamless loop whose firing frequency fits an integer number of cycles into the loop (so the loop has no
seam and the layer plays back at rate = rpm / layer_rpm). The engine (src/audio.js Snd.engine) crossfades neighbouring layers by rpm, bends each
with playbackRate, and shapes load with a low-pass / gain. Kinds: `car` (4 cylinder) and `heavy` (6 cylinder diesel for vans / trucks).

Also: tyre/road loops (asphalt, gravel, wet), brake squeal loops, collision crunches (s / m / l) and a metal scrape.

Manifest section `vehicles` (see register()): {engines: {kind: {layers:[{event, rpm}], idleRpm, maxRpm}}, tire:{surface: event}, brake: event, ...}.
"""
import numpy as np
from scipy import signal
from . import dsp
from .synth_ambience import bandf, circ_add, circ_filter, cnoise, hpf, lpf, norm_rms, slow_mod, tone_cycles, _tick_train, _drop_kernel

LOOP_SR = 32000
TWO_PI = 2 * np.pi

ENGINES = {
    'car': dict(cyl=4, layers=[('idle', 820), ('low', 1700), ('mid', 3000), ('high', 4800)], rough=1.0, diesel=0.0, T=2.5, fc0=1500.0, fc_k=0.34, res=(150.0, 290.0), drive=1.5),
    'heavy': dict(cyl=6, layers=[('idle', 600), ('low', 1100), ('mid', 1800), ('high', 2700)], rough=1.6, diesel=1.0, T=3.0, fc0=1100.0, fc_k=0.30, res=(95.0, 190.0), drive=1.9),
}


def _kernel(rng, sp, f_fire, rpm):
    """One exhaust/combustion pulse: damped muffler resonances + (diesel) broadband knock."""
    period = dsp.SR / f_fire
    n = int(min(0.06 * dsp.SR, max(40, period * 1.8)))
    t = np.arange(n) / dsp.SR
    fr = sp['res'][0] + (sp['res'][1] - sp['res'][0]) * min(1.0, rpm / 5200.0)
    tau = min(0.012, 0.42 / f_fire + 0.002)
    k = np.exp(-t / tau) * (1 - np.exp(-t / 0.0007)) * (np.sin(TWO_PI * fr * t) + 0.55 * np.sin(TWO_PI * 2.31 * fr * t + 1.0) + 0.25 * np.sin(TWO_PI * 0.5 * fr * t))
    knock = dsp.bp(rng.standard_normal(n), 500, 3200) * np.exp(-t / (0.0016 + 0.0012 * sp['diesel']))
    return k + (0.18 + 0.9 * sp['diesel']) * knock * 0.8


def engine_layer(rng, kind, rpm_target):
    sp = ENGINES[kind]
    cyl = sp['cyl']
    n = int(round(sp['T'] * dsp.SR))
    f_t = rpm_target / 60.0 * cyl / 2.0
    n_cyc = max(cyl, cyl * int(round(f_t * sp['T'] / cyl)))              # whole engine cycles (all cylinders) fit: the loop is exactly periodic
    f = n_cyc / (n / dsp.SR)
    rpm = f * 60.0 * 2.0 / cyl
    period = n / n_cyc
    amp = 1 + 0.10 * sp['rough'] * rng.standard_normal(cyl)
    jit = 0.012 * sp['rough'] * rng.standard_normal(cyl)
    y = np.zeros(n)
    kern = _kernel(rng, sp, f, rpm)
    for k in range(n_cyc):
        a = amp[k % cyl] * (1 + 0.03 * rng.standard_normal())
        circ_add(y, kern * a, k * period + jit[k % cyl] * period)
    ph = TWO_PI * n_cyc * np.arange(n) / n
    lope = 1 + 0.10 * sp['rough'] * np.cos(ph / cyl * 1.0 + rng.uniform(0, 6))   # once per engine cycle: the uneven "lope" of a real engine, strongest at idle
    y = y * lope
    mech = cnoise(rng, n, lambda ff: bandf(ff, 350, 3000, 2)) * (0.55 + 0.45 * np.cos(ph + 1.3)) * (0.10 + 0.05 * sp['diesel'])
    y = y / (np.sqrt(np.mean(y ** 2)) + 1e-12) + mech
    for _ in range(int(max(1, n_cyc / cyl * 2))):                           # valve-train ticks, twice per engine cycle
        tk = dsp.hp(rng.standard_normal(dsp.n_of(0.012)), 2600) * dsp.env_exp(dsp.n_of(0.012), 0.003)
        circ_add(y, (0.05 + 0.10 * sp['diesel']) * tk / (np.max(np.abs(tk)) + 1e-9), rng.integers(0, n))
    y = np.tanh(sp['drive'] * y / (np.sqrt(np.mean(y ** 2)) + 1e-12) * 0.8)    # growl
    fc = sp['fc0'] + sp['fc_k'] * rpm
    y = circ_filter(y, lambda ff: lpf(ff, fc, 2) * hpf(ff, 28, 2))
    y = y + 0.03 * tone_cycles(n, 7.1 * rpm / 60.0, 0.7) * min(1.0, rpm / 3000.0)        # transmission whine under load
    return norm_rms(y, 0.1), rpm


# ------------------------------------------------------------------ tyres / brakes
def tire_asphalt(rng, i):
    n = int(round(6.0 * dsp.SR))
    y = cnoise(rng, n, lambda f: bandf(f, 250, 3600, 2)) * slow_mod(rng, n, 0.5, 0.08, 0.25) * 0.6
    y += 0.8 * cnoise(rng, n, lambda f: lpf(f, 260, 2) * hpf(f, 50, 2))
    for k in range(4):                                                      # expansion joints: soft periodic thumps (their rate follows playbackRate)
        th = dsp.lp(rng.standard_normal(dsp.n_of(0.12)), 220) * dsp.env_exp(dsp.n_of(0.12), 0.05)
        circ_add(y, 0.55 * th / (np.max(np.abs(th)) + 1e-9), k * n / 4 + rng.uniform(-0.01, 0.01) * n)
    return norm_rms(y, 0.1)


def tire_gravel(rng, i):
    n = int(round(6.0 * dsp.SR))
    y = cnoise(rng, n, lambda f: bandf(f, 500, 5200, 2)) * slow_mod(rng, n, 0.6, 0.1, 0.3) * 0.5
    y += _tick_train(rng, n, 1500, _drop_kernel(rng, 900, 6500, 0.003), 0.9) * 0.6
    y += _tick_train(rng, n, 260, _drop_kernel(rng, 300, 2200, 0.008), 0.7) * 0.8
    y += 0.5 * cnoise(rng, n, lambda f: lpf(f, 300, 2) * hpf(f, 50, 2))
    return norm_rms(y, 0.1)


def tire_wet(rng, i):
    n = int(round(6.0 * dsp.SR))
    y = cnoise(rng, n, lambda f: bandf(f, 900, 8000, 2)) * slow_mod(rng, n, 0.4, 0.08, 0.2) * 0.7
    y += 0.5 * cnoise(rng, n, lambda f: bandf(f, 120, 700, 2))
    y += _tick_train(rng, n, 700, _drop_kernel(rng, 2500, 9000, 0.005), 0.6) * 0.3
    return norm_rms(y, 0.1)


def brake_squeal(rng, i):
    n = int(round(2.0 * dsp.SR))
    t = np.arange(n) / n
    f1 = [2650.0, 3420.0][i % 2] * rng.uniform(0.97, 1.03)
    k1 = round(f1 * n / dsp.SR)
    wob = 1 + 0.004 * np.sin(TWO_PI * 3 * t) + 0.002 * np.sin(TWO_PI * 7 * t + 1)
    ph = TWO_PI * k1 * t
    y = np.sin(ph + 0.9 * np.sin(TWO_PI * 5 * t)) * wob + 0.55 * np.sin(1.47 * ph + 2.0 + 0.7 * np.sin(TWO_PI * 4 * t + 2)) + 0.25 * np.sin(2.01 * ph)
    y *= 0.55 + 0.45 * np.maximum(0, np.sin(TWO_PI * 9 * t + 0.6)) ** 0.7          # stick-slip pulsing
    y += 0.25 * cnoise(rng, n, lambda f: bandf(f, 2200, 5200, 2)) * (0.5 + 0.5 * np.sin(TWO_PI * 2 * t))
    return norm_rms(y, 0.1)


# ------------------------------------------------------------------ collisions
def _crunch(rng, n, t_span, count, flo, fhi, level):
    out = np.zeros(n)
    for _ in range(count):
        f = np.exp(rng.uniform(np.log(flo), np.log(fhi)))
        t60 = rng.uniform(0.04, 0.35)
        m = dsp.n_of(t60 * 1.6)
        ratios = np.array([1.0, 2.76, 5.4, 8.9]) * rng.uniform(0.97, 1.03, 4)
        p = dsp.modal(m, f * ratios, [t60, t60 * 0.6, t60 * 0.4, t60 * 0.25], [1.0, 0.6, 0.35, 0.2]) * (0.6 + rng.random() * 0.4)
        a = dsp.n_of(rng.uniform(0.0, t_span))
        e = min(n, a + len(p))
        out[a:e] += level * p[:e - a]
    return out


def crash(size):
    """size: 's' | 'm' | 'l' -> synth fn(rng, i)"""
    cfg = dict(s=(0.9, 0.18, 8, 6, 0.6), m=(1.4, 0.35, 14, 12, 0.85), l=(2.1, 0.6, 24, 22, 1.0))[size]

    def fn(rng, i):
        dur, span, ncrunch, nglass, lv = cfg
        n = dsp.n_of(dur)
        t = np.arange(n) / dsp.SR
        thud = dsp.glide(n, 110, 38, wave='sine') * dsp.env_exp(n, 0.35 * lv + 0.1) * 1.3
        body = dsp.bp(rng.standard_normal(n), 120, 900) * dsp.env_exp(n, 0.18 * lv + 0.06)
        crunch = _crunch(rng, n, span, ncrunch, 280, 3600, 0.55)
        crack = dsp.hp(rng.standard_normal(n), 1400) * dsp.env_exp(n, 0.02)
        y = thud * 0.8 + body * 0.7 + crunch + crack * 0.6
        if size != 's':                                                    # glass / trim bits tinkling after the hit
            for _ in range(nglass * 2):
                f = rng.uniform(3200, 9000)
                m = dsp.n_of(0.12)
                p = dsp.modal(m, [f, f * 1.51], [0.05, 0.03], [1.0, 0.5]) * rng.uniform(0.04, 0.2)
                a = dsp.n_of(rng.uniform(0.02, dur * 0.8))
                e = min(n, a + len(p))
                y[a:e] += p[:e - a]
        ir = dsp.reverb_ir(rng, rt60=0.7, pre=0.01, lp_hz=4000)[0]
        wet = signal.fftconvolve(y, ir)[:n]
        return y + 0.12 * wet

    return fn


def scrape(rng, i):
    n = dsp.n_of(1.3)
    t = np.arange(n) / dsp.SR
    x = rng.standard_normal(n)
    y = dsp.sweep_bp(x, 800, rng.uniform(1800, 3200), q=3.0, curve=0.8) + 0.5 * dsp.sweep_bp(x, 2400, 6000, q=2.0)
    y *= (0.5 + 0.5 * np.maximum(0, np.sin(TWO_PI * rng.uniform(38, 72) * t))) * np.sin(np.pi * np.minimum(1, t / 1.3)) ** 0.5
    return y


# ------------------------------------------------------------------ registry
def register(add):
    from . import catalog
    eng = {}
    for kind, sp in ENGINES.items():
        layers = []
        for lname, rpm in sp['layers']:
            ev = f'vehicle.engine.{kind}.{lname}'
            def mk(kind=kind, rpm=rpm):
                return lambda rng, i: engine_layer(rng, kind, rpm)[0]
            add(ev, 'veh_engine', 1, mk(), f'{kind} engine loop around {rpm} rpm ({sp["cyl"]} cylinders); crossfaded and pitch-bent by rpm', 'vehicles', spatial=('3d', 6, 80, 1.4), limit=4, prio=3, loop=True, q=2,
                sr=LOOP_SR, group='vehicles', extra=dict(rpm=_exact_rpm(kind, rpm)))
            layers.append(dict(event=ev, rpm=_exact_rpm(kind, rpm), name=lname))
        eng[kind] = dict(layers=layers, idleRpm=sp['layers'][0][1], maxRpm=sp['layers'][-1][1] * 1.25, cylinders=sp['cyl'])
    tire = {}
    for k, fn in (('asphalt', tire_asphalt), ('gravel', tire_gravel), ('wet', tire_wet)):
        add(f'vehicle.tire.{k}', 'veh_tire', 1, fn, f'Tyre / road loop on {k} (gain and playbackRate follow speed)', 'vehicles', spatial=('3d', 6, 60, 1.4), limit=4, prio=2, loop=True, q=1, sr=LOOP_SR, group='vehicles')
        tire[k] = f'vehicle.tire.{k}'
    add('vehicle.brake.squeal', 'veh_squeal', 2, brake_squeal, 'Brake squeal loop (gain follows braking)', 'vehicles', spatial=('3d', 6, 60, 1.4), limit=3, prio=2, loop=True, q=2, sr=LOOP_SR, group='vehicles')
    for z in 'sml':
        add(f'vehicle.crash.{z}', f'veh_crash_{z}', 4, crash(z), f'Vehicle collision {z}: body thud, metal crunch, glass bits', 'vehicles', spatial=('3d', 8, 160, 1.0), limit=3, prio=7, cd=60, gain=(0.85, 1.0), cents=(-120, 120), q=3, sr=44100, group='vehicles')
    add('vehicle.scrape', 'veh_scrape', 3, scrape, 'Metal scrape along a wall / another car', 'vehicles', spatial=('3d', 8, 100, 1.0), limit=2, prio=4, cd=150, gain=(0.8, 1.0), cents=(-150, 150), q=3, sr=32000, group='vehicles')
    catalog.SECTIONS['vehicles'] = dict(engines=eng, tire=tire, brake='vehicle.brake.squeal', crash=dict(s='vehicle.crash.s', m='vehicle.crash.m', l='vehicle.crash.l'), scrape='vehicle.scrape',
                                        note='engine layers loop seamlessly; Snd.engine(id, rpmN, loadN, surface, pos, kind) crossfades them and pitch-bends by rpm / layer rpm')


def _exact_rpm(kind, rpm):
    """Layer rpm actually produced (firing frequency rounded to whole cycles per loop): same arithmetic as engine_layer()."""
    sp = ENGINES[kind]
    cyl = sp['cyl']
    f_t = rpm / 60.0 * cyl / 2.0
    n_cyc = max(cyl, cyl * int(round(f_t * sp['T'] / cyl)))
    n = int(round(sp['T'] * LOOP_SR))
    return round(n_cyc / (n / LOOP_SR) * 60.0 * 2.0 / cyl, 2)
