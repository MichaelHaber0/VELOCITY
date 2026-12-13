"""Superpower families: zap, bolt, storm, boom, thunder, rewind, freeze, phase, clone, heal, speed whoosh/swoosh, dash, vortex, flash."""
import numpy as np
from . import dsp, synth_plastic as sp
from .synth_common import whoosh, thump, noise_burst, mallet, bell, crackle, swell, tone_note, vibrato


def zap(rng):
    n = dsp.n_of(0.3)
    m = dsp.Mix()
    m.add(dsp.click_noise(rng, dsp.n_of(0.006), 2500, 0.002), 0, 0.9)
    m.add(crackle(rng, 0.3, 700, 1800, 9500, decay=6, amp=0.9), 0.0)
    f0 = rng.uniform(1700, 2400)
    s = dsp.glide(n, f0, f0 * 0.18, wave='saw') * dsp.env_exp(n, 0.2)
    m.add(dsp.lp(s, 5000), 0, 0.25)
    m.add(dsp.sweep_bp(rng.standard_normal(n), 6000, 1500, q=1.5) * dsp.env_exp(n, 0.15), 0, 0.4)
    return m.render()


def bolt(rng):
    n = dsp.n_of(0.45)
    m = dsp.Mix()
    m.add(dsp.click_noise(rng, dsp.n_of(0.01), 1500, 0.003), 0, 1.0)
    m.add(thump(rng, 220, 70, 0.14, amp=0.4), 0)
    m.add(crackle(rng, 0.45, 1200, 1500, 10000, decay=5, amp=0.9), 0.0)
    f0 = rng.uniform(2200, 3000)
    m.add(dsp.lp(dsp.glide(n, f0, f0 * 0.12, wave='saw') * dsp.env_exp(n, 0.18), 6000), 0, 0.25)
    m.add(dsp.sweep_bp(rng.standard_normal(n), 7000, 900, q=1.2) * dsp.env_exp(n, 0.3), 0.0, 0.4)
    return m.render()


def storm(rng):
    n = dsp.n_of(1.7)
    m = dsp.Mix()
    m.add(whoosh(rng, 1.5, 200, 3000, q=0.8, a=0.7, flutter=0.05, low=0.8), 0, 0.6)
    t = 0.0
    while t < 1.5:
        m.add(bolt(rng) * rng.uniform(0.3, 0.7), t, 0.7)
        t += rng.uniform(0.12, 0.35)
    m.add(crackle(rng, 1.7, 500, 2000, 9000, decay=1.2, amp=0.5), 0)
    m.add(thump(rng, 70, 32, 1.0, amp=0.55), 0.8)
    m.add(dsp.lp(rng.standard_normal(n), 300) * swell(n, 0.55, 1.4) * 0.5, 0.0)
    return m.render()


def boom(rng):
    """sonic boom: sharp N-wave crack + big restrained low thump + ring-out"""
    n = dsp.n_of(1.5)
    m = dsp.Mix()
    nw = np.concatenate([np.linspace(0, 1, 40), np.linspace(1, -1, 90), np.linspace(-1, 0, 40)])
    m.add(dsp.lp(nw, 8000), 0, 1.0)
    m.add(dsp.hp(rng.standard_normal(dsp.n_of(0.03)), 800) * dsp.env_exp(dsp.n_of(0.03), 0.012), 0, 0.9)
    m.add(thump(rng, 90, 30, 0.9, amp=0.9), 0.003)
    m.add(dsp.sweep_lp(rng.standard_normal(n), 6000, 120, q=0.7) * dsp.env_exp(n, 0.7), 0.0, 0.55)
    m.add(sp.scatter(rng, dur=0.9, n_events=30, decay=2.5, curve='poisson', gmax=0.5, size=(0.1, 0.9)), 0.05)
    return dsp.softclip(m.render() * 0.75, 1.3)


def thunder(rng, near=True):
    """rolling thunder: crack (near only) + modulated lowpassed noise rolls + low sine rumble"""
    dur = rng.uniform(3.8, 5.2) if near else rng.uniform(4.5, 6.2)
    n = dsp.n_of(dur)
    t = dsp.tax(n)
    base = rng.standard_normal(n)
    # slow irregular amplitude: sum of few random bumps (rolls)
    am = np.zeros(n)
    nb = rng.integers(4, 8)
    for i in range(nb):
        c = rng.uniform(0.05, 0.8) * dur
        w = rng.uniform(0.2, 0.8)
        am += rng.uniform(0.3, 1) * np.exp(-((t - c) / w) ** 2)
    am *= np.exp(-t / (dur * 0.7))
    cut = 450 if near else 220
    body = dsp.lp(base, cut, 2) * am * 2.0
    low = dsp.lp(rng.standard_normal(n), 90, 2) * (am + 0.25 * np.exp(-t / dur)) * 3
    out = body + low
    if near:
        cr = dsp.hp(rng.standard_normal(dsp.n_of(0.4)), 600) * dsp.env_exp(dsp.n_of(0.4), 0.12)
        cr += dsp.sweep_lp(rng.standard_normal(dsp.n_of(0.4)), 4500, 300, q=0.7) * dsp.env_exp(dsp.n_of(0.4), 0.2)
        out[:len(cr)] += cr * 1.6
        out += thump(rng, 70, 30, 1.2, n=n) * 0.5
    return out


def rewind(rng):
    n = dsp.n_of(0.9)
    m = dsp.Mix()
    # reversed-shimmer: rising comb-filtered sweep + accelerating tick pulses (tape-ish)
    sw = dsp.glide(n, 180, 2400, wave='saw')
    sw = dsp.lp(sw, 4500) * swell(n, 0.8, 1.2)
    m.add(sw, 0, 0.3)
    m.add(dsp.sweep_bp(rng.standard_normal(n), 300, 5000, q=1.6) * swell(n, 0.85, 1.3), 0, 0.5)
    t = 0.0
    gap = 0.12
    for _ in range(16):  # accelerating ticks (gap shrinks geometrically)
        if t > 0.85:
            break
        m.add(sp.shell_hit(rng, size=0.08, hardness=0.9, body=0.2, dur=0.04, pitch=1 + t * 0.6), t, 0.45)
        t += gap
        gap *= 0.84
    m.add(dsp.comb(dsp.hp(rng.standard_normal(n), 2000) * swell(n, 0.8, 1.5) * 0.3, dsp.SR / 900, g=0.85, damp=0.3), 0, 0.25)
    return m.render()


def freeze(rng):
    n = dsp.n_of(0.9)
    m = dsp.Mix()
    for i in range(rng.integers(5, 9)):
        f = rng.uniform(2500, 6500)
        m.add(dsp.modal(dsp.n_of(0.5), [f, f * 1.47], [0.25, 0.12], [0.5, 0.25]), rng.uniform(0, 0.25), rng.uniform(0.3, 0.8))
    m.add(dsp.sweep_bp(rng.standard_normal(n), 4500, 500, q=1.3) * dsp.env_exp(n, 0.5), 0, 0.45)
    m.add(crackle(rng, 0.5, 300, 3000, 9000, decay=4, amp=0.5), 0.05)
    m.add(dsp.glide(n, 330, 120, wave='sine') * dsp.env_ad(n, 0.04, 0.7), 0, 0.35)
    return m.render()


def phase(rng):
    n = dsp.n_of(0.6)
    m = dsp.Mix()
    for d in (0.0, 0.012, -0.011):
        f0 = 300 * (1 + d)
        m.add(dsp.glide(n, f0, f0 * 2.6, wave='tri') * swell(n, 0.5, 1.2), 0, 0.22)
    m.add(dsp.sweep_bp(rng.standard_normal(n), 800, 4200, q=2.0) * swell(n, 0.55, 1.2), 0, 0.45)
    m.add(bell(rng, rng.uniform(1100, 1500), 0.5, 4), 0.12, 0.15)
    return m.render()


def clone(rng):
    m = dsp.Mix()
    for i in range(rng.integers(3, 5)):
        f = 520 * 2 ** (rng.choice([0, 3, 5, 7, 10]) / 12)
        m.add(mallet(rng, f, 0.25, bright=0.9), i * 0.055, 0.55)
        m.add(dsp.sweep_bp(rng.standard_normal(dsp.n_of(0.12)), 1200, 3800, q=1.4) * swell(dsp.n_of(0.12), 0.3, 1.3), i * 0.055, 0.35)
        m.add(sp.shell_hit(rng, size=0.1, hardness=0.9, body=0.2, dur=0.04), i * 0.055, 0.35)
    return m.render()


def heal(rng):
    m = dsp.Mix()
    base = rng.choice([392.0, 440.0, 466.16])
    for i, st in enumerate([0, 4, 7, 12]):
        f = base * 2 ** (st / 12)
        m.add(tone_note(rng, f, 0.7, 'sine', a=0.04, r=0.3, vib=0.002), i * 0.09, 0.2)
        m.add(tone_note(rng, f * 2.0, 0.6, 'sine', a=0.04, r=0.3), i * 0.09, 0.1)
    m.add(bell(rng, base * 4, 0.7, 4), 0.2, 0.18)
    m.add(dsp.hp(rng.standard_normal(dsp.n_of(0.8)), 6000) * swell(dsp.n_of(0.8), 0.4, 1.5) * 0.05, 0.1)
    return m.render()


def speed_whoosh(rng, long=False):
    """teleport-like streak: very fast bandpass sweep + doppler-ish whine"""
    dur = rng.uniform(0.5, 0.7) if long else rng.uniform(0.28, 0.4)
    n = dsp.n_of(dur)
    m = dsp.Mix()
    m.add(dsp.sweep_bp(rng.standard_normal(n), 250 if long else 400, 7000, q=1.6, curve=0.8) * swell(n, 0.32, 1.1), 0, 0.8)
    f0 = rng.uniform(600, 900)
    m.add(dsp.lp(dsp.glide(n, f0, f0 * 5.5, wave='saw'), 6000) * swell(n, 0.3, 1.5), 0, 0.08)
    m.add(dsp.lp(rng.standard_normal(n), 400) * swell(n, 0.4, 1.4), 0, 0.5)
    if long:
        m.add(dsp.sweep_bp(rng.standard_normal(n), 6000, 300, q=1.2) * swell(n, 0.7, 1.2), dur * 0.35, 0.4)
    return m.render()


def dash(rng):
    m = dsp.Mix()
    m.add(whoosh(rng, 0.3, 350, 3800, q=1.0, a=0.3, flutter=0.1, low=0.3), 0, 0.8)
    m.add(thump(rng, 130, 60, 0.12, amp=0.5), 0)
    m.add(sp.shell_hit(rng, size=0.2, hardness=0.9, body=0.4, dur=0.1), 0.0, 0.3)
    return m.render()


def vortex(rng):
    n = dsp.n_of(1.3)
    m = dsp.Mix()
    sw = dsp.sweep_bp(rng.standard_normal(n), 250, 1800, q=1.4, curve=0.6)
    m.add(sw * swell(n, 0.35, 1.2) * (0.7 + 0.3 * np.sin(dsp.TWO_PI * 7 * dsp.tax(n))), 0, 0.8)
    m.add(dsp.glide(n, 80, 150, wave='sine') * swell(n, 0.5), 0, 0.4)
    m.add(dsp.lp(rng.standard_normal(n), 250) * swell(n, 0.4) * 0.5, 0)
    return m.render()


def flash(rng):
    m = dsp.Mix()
    m.add(dsp.click_noise(rng, dsp.n_of(0.006), 2000, 0.002), 0, 0.8)
    m.add(whoosh(rng, 0.22, 600, 6500, q=1.5, a=0.25, flutter=0), 0, 0.7)
    m.add(thump(rng, 160, 70, 0.1, amp=0.35), 0)
    m.add(bell(rng, 2400, 0.35, 3), 0.02, 0.15)
    return m.render()


def register(add):
    P = dict(bus='combat', spatial=('3d', 6, 140, 1.0))
    L = dict(cents=(-60, 60))
    add('power.zap', cat='power_crackle', nvar=4, fn=lambda r, i: zap(r), trigger='Lightning attack / zap (Player.lightning, setHero flash)', limit=3, prio=7, cd=50, gain=(0.9, 1.0), **L, **P)
    add('power.bolt', cat='power_crackle', nvar=4, fn=lambda r, i: bolt(r), trigger='Bolt chain / ranged lightning hit', limit=4, prio=6, cd=40, gain=(0.9, 1.0), **L, **P)
    add('power.storm', cat='power_big', nvar=3, fn=lambda r, i: storm(r), trigger='Lightning storm / friction-fire / vortex cast', limit=2, prio=8, cd=300, gain=(0.95, 1.0), cents=(-40, 40), **P)
    add('power.boom', cat='explosion_m', nvar=3, fn=lambda r, i: boom(r), trigger='Sonic boom (Player.boom)', limit=2, prio=9, cd=300, gain=(0.95, 1.0), cents=(-40, 40), **P)
    add('amb.thunder.near', cat='thunder', nvar=3, fn=lambda r, i: thunder(r, True), trigger='Lightning strike close to the player (World.strike)', limit=2, prio=7, cd=800, gain=(0.9, 1.0), cents=(-100, 100), bus='environment', spatial=('2d', 1, 20, 1))
    add('amb.thunder.far', cat='thunder_far', nvar=3, fn=lambda r, i: thunder(r, False), trigger='Distant thunder rolls (storm weather one-shot)', limit=2, prio=4, cd=2000, gain=(0.8, 1.0), cents=(-150, 100), bus='environment', spatial=('2d', 1, 20, 1))
    add('power.rewind', cat='power', nvar=3, fn=lambda r, i: rewind(r), trigger='Time rewind', limit=1, prio=8, cd=300, gain=(0.95, 1.0), cents=(-30, 30), bus='combat', spatial=('2d', 1, 20, 1))
    add('power.freeze', cat='power', nvar=3, fn=lambda r, i: freeze(r), trigger='Speed Vision / time freeze', limit=1, prio=8, cd=300, gain=(0.95, 1.0), cents=(-30, 30), bus='combat', spatial=('2d', 1, 20, 1))
    add('power.phase', cat='power', nvar=3, fn=lambda r, i: phase(r), trigger='Phase through walls / flash-step', limit=2, prio=7, cd=150, gain=(0.95, 1.0), cents=(-40, 40), bus='combat', spatial=('2d', 1, 20, 1))
    add('power.clone', cat='power', nvar=3, fn=lambda r, i: clone(r), trigger='Speed clones / mirage', limit=2, prio=6, cd=150, gain=(0.95, 1.0), cents=(-40, 40), **P)
    add('power.heal', cat='power', nvar=3, fn=lambda r, i: heal(r), trigger='Rapid healing', limit=1, prio=7, cd=300, gain=(0.95, 1.0), cents=(-30, 30), bus='combat', spatial=('2d', 1, 20, 1))
    add('power.speed_whoosh', cat='power', nvar=4, fn=lambda r, i: speed_whoosh(r), trigger='Super-speed streak start (teleport-like)', limit=2, prio=6, cd=120, gain=(0.9, 1.0), cents=(-100, 100), **P)
    add('power.swoosh', cat='power', nvar=4, fn=lambda r, i: speed_whoosh(r, True), trigger='Speed swoosh (sideways/turning at speed becomes a streak)', limit=2, prio=6, cd=150, gain=(0.9, 1.0), cents=(-100, 100), **P)
    add('power.dash', cat='power', nvar=4, fn=lambda r, i: dash(r), trigger='Air dash / dash attack', limit=2, prio=6, cd=100, gain=(0.9, 1.0), cents=(-80, 80), **P)
    add('power.vortex', cat='power_big', nvar=3, fn=lambda r, i: vortex(r), trigger='Tornado / vortex pull', limit=1, prio=7, cd=300, gain=(0.95, 1.0), cents=(-40, 40), **P)
    add('power.flash', cat='power', nvar=3, fn=lambda r, i: flash(r), trigger='Flash step / short teleport', limit=2, prio=6, cd=100, gain=(0.95, 1.0), cents=(-60, 60), **P)
