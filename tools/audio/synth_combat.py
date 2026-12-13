"""Combat families: hits (light/heavy/finisher), whooshes, block/counter/dodge/perfect, hurt/ko, projectiles, explosions.
Layered: transient + body impact + plastic crack/shell resonance + restrained sub thump + short tail."""
import numpy as np
from . import dsp, synth_plastic as sp, synth_surfaces as ss
from .synth_common import whoosh, thump, noise_burst, mallet, crackle, swell


def _body(rng, f, t60, n):
    x = dsp.modal(n, [f, f * 1.72, f * 2.6], [t60, t60 * 0.6, t60 * 0.4], [1, 0.5, 0.28], rng.uniform(0, 6.28, 3))
    x += 0.5 * dsp.lp(rng.standard_normal(n), f * 5) * dsp.env_exp(n, t60 * 0.55)
    return x


def hit(rng, heavy=0.0, finisher=False):
    """heavy 0..1"""
    n = dsp.n_of(0.12 + 0.22 * heavy + (0.25 if finisher else 0))
    m = dsp.Mix()
    f = rng.uniform(300, 430) * (1 - 0.5 * heavy)
    m.add(_body(rng, f, 0.045 + 0.07 * heavy, n), 0, 0.9)
    tn = dsp.n_of(0.006)
    m.add(dsp.click_noise(rng, tn, 1800, 0.0014 + 0.001 * heavy), 0, 0.8)
    m.add(sp.shell_hit(rng, size=0.18 + 0.28 * heavy + rng.uniform(0, 0.08), hardness=rng.uniform(0.82, 1.0), body=0.35, bounce=0.25, dur=0.1 + 0.18 * heavy), 0.001, 0.75 + 0.3 * heavy)
    if heavy > 0.3:
        m.add(thump(rng, 108 * rng.uniform(0.9, 1.1), 50, 0.1 + 0.08 * heavy, amp=0.32 * heavy), 0.0)
    if finisher:
        m.add(thump(rng, 80, 36, 0.35, amp=0.45), 0.004)
        m.add(ss.metal_hit(rng, 0.12, 1.0, dur=0.35), 0.002, 0.25)
        m.add(whoosh(rng, 0.18, 3500, 700, a=0.1, flutter=0), 0.0, 0.25)
    m.add(sp.scatter(rng, dur=0.22 + 0.2 * heavy + (0.25 if finisher else 0), n_events=int(5 + 12 * heavy + (10 if finisher else 0)), decay=5.0, gmax=0.28 + 0.12 * heavy), 0.02 + 0.015 * heavy)
    return m.render()


def enemy_hurt(rng):
    m = dsp.Mix()
    m.add(hit(rng, heavy=0.2), 0, 0.85)
    m.add(sp.rattle(rng, dur=0.2, f=rng.uniform(2800, 4200)), 0.015, 0.25)
    return m.render()


def player_hurt(rng):
    """duller + lower than a delivered hit: muffled body, ring of the shell, brief low swell"""
    n = dsp.n_of(0.32)
    m = dsp.Mix()
    m.add(dsp.lp(_body(rng, rng.uniform(120, 190), 0.1, n), 1600), 0, 1.0)
    m.add(thump(rng, 90, 42, 0.18, amp=0.5), 0)
    m.add(sp.shell_hit(rng, size=0.5, hardness=0.55, body=0.7, dur=0.25), 0.0, 0.5)
    m.add(dsp.hp(dsp.lp(dsp.tax(dsp.n_of(0.25)) * 0 + rng.standard_normal(dsp.n_of(0.25)), 3000), 700) * swell(dsp.n_of(0.25), 0.15, 2) * 0.2, 0.01)
    return m.render()


def enemy_ko(rng):
    """fall + clatter of loose plastic parts"""
    m = dsp.Mix()
    m.add(ss.concrete_hit(rng, 0.6, 0.8), 0.0, 0.7)
    m.add(sp.plastic_impact(rng, 'l'), 0.0, 0.7)
    m.add(sp.scatter(rng, dur=0.7, n_events=26, decay=2.0, gmax=0.5, curve='bounce', size=(0.05, 0.6)), 0.08)
    m.add(sp.rattle(rng, dur=0.5, f=rng.uniform(2500, 3800)), 0.2, 0.2)
    return m.render()


def player_ko(rng):
    m = dsp.Mix()
    m.add(thump(rng, 70, 33, 0.5, amp=0.7), 0)
    m.add(sp.plastic_impact(rng, 'xl'), 0, 0.9)
    m.add(sp.scatter(rng, dur=1.1, n_events=40, decay=1.4, gmax=0.5, curve='bounce', size=(0.05, 0.8)), 0.1)
    return m.render()


def whoosh_light(rng):
    n = dsp.n_of(rng.uniform(0.15, 0.22))
    return whoosh(rng, n / dsp.SR, rng.uniform(700, 1100), rng.uniform(3000, 4600), q=1.0, a=0.42, flutter=0.12)


def whoosh_heavy(rng):
    return whoosh(rng, rng.uniform(0.28, 0.4), rng.uniform(260, 420), rng.uniform(1500, 2600), q=0.8, a=0.5, flutter=0.1, low=0.5)


def block(rng):
    m = dsp.Mix()
    m.add(ss.metal_hit(rng, 0.16, 1.0, dur=0.3), 0, 0.5)
    m.add(sp.shell_hit(rng, size=0.25, hardness=1.0, body=0.3, dur=0.12), 0, 0.9)
    m.add(thump(rng, 160, 80, 0.06, amp=0.4), 0)
    return m.render()


def counter(rng):
    m = dsp.Mix()
    m.add(block(rng), 0, 0.8)
    m.add(hit(rng, heavy=0.7), 0.03, 1.0)
    m.add(mallet(rng, rng.uniform(1900, 2300), 0.5, bright=1.2), 0.0, 0.2)
    return m.render()


def dodge(rng):
    m = dsp.Mix()
    m.add(whoosh(rng, rng.uniform(0.17, 0.24), 500, rng.uniform(2200, 3200), q=1.3, a=0.35, flutter=0.2), 0, 0.8)
    n = dsp.n_of(0.12)
    cloth = dsp.hp(rng.standard_normal(n), 3500) * swell(n, 0.3, 1.5) * (0.6 + 0.4 * np.sin(dsp.TWO_PI * 38 * dsp.tax(n)))
    m.add(cloth, 0.02, 0.3)
    m.add(sp.shell_hit(rng, size=0.1, hardness=0.8, body=0.2, dur=0.05), 0.01, 0.15)
    return m.render()


def perfect(rng):
    m = dsp.Mix()
    f = rng.uniform(1700, 2100)
    m.add(mallet(rng, f, 0.8, bright=1.15), 0, 0.7)
    m.add(mallet(rng, f * 1.5, 0.6, bright=1.0), 0.04, 0.45)
    m.add(thump(rng, 130, 52, 0.18, amp=0.65), 0)
    m.add(dsp.hp(rng.standard_normal(dsp.n_of(0.5)), 5000) * dsp.env_ad(dsp.n_of(0.5), 0.03, 0.3) * 0.08, 0.03)
    return m.render()


def shot(rng, drone=False):
    f0 = rng.uniform(1500, 2100) * (1.4 if drone else 1.0)
    n = dsp.n_of(0.14 if not drone else 0.1)
    pew = dsp.glide(n, f0, f0 * 0.2, wave='tri') * dsp.env_exp(n, 0.09)
    pew += 0.5 * dsp.glide(n, f0 * 2.01, f0 * 0.41, wave='sine') * dsp.env_exp(n, 0.05)
    m = dsp.Mix()
    m.add(pew, 0.002, 0.45)
    m.add(sp.shell_hit(rng, size=0.12, hardness=1.0, body=0.4, dur=0.06), 0, 0.7)
    m.add(noise_burst(rng, 0.06, 1500, 7000, 0.02), 0, 0.5)
    if drone:
        m.add(dsp.lp(dsp.saw_bl(dsp.n_of(0.09), 220) * dsp.env_exp(dsp.n_of(0.09), 0.05), 900), 0, 0.25)
    return m.render()


def proj_hit(rng):
    m = dsp.Mix()
    m.add(sp.shell_hit(rng, size=0.25, hardness=0.9, body=0.4, dur=0.12), 0, 0.8)
    m.add(crackle(rng, 0.18, 900, 2500, 9000, decay=14, amp=0.5), 0.003)
    m.add(noise_burst(rng, 0.08, 800, 5000, 0.03), 0, 0.4)
    return m.render()


def explosion(rng, size='m'):
    k = {'s': 0.5, 'm': 1.0, 'l': 1.7}[size]
    n = dsp.n_of(0.9 * k + 0.6)
    m = dsp.Mix()
    m.add(dsp.click_noise(rng, dsp.n_of(0.008), 800, 0.002), 0, 1.0)
    body = dsp.sweep_lp(rng.standard_normal(n), 5000, 90, q=0.7) * dsp.env_exp(n, 0.55 * k + 0.2)
    m.add(body, 0, 0.9)
    m.add(thump(rng, 78, 28, 0.9 * k + 0.2, amp=0.9), 0)
    m.add(dsp.lp(rng.standard_normal(n), 220) * dsp.env_ad(n, 0.05, 0.75 * n / dsp.SR) * (0.6 + 0.4 * np.sin(dsp.TWO_PI * 9 * dsp.tax(n))), 0.05, 0.5)
    m.add(sp.scatter(rng, dur=0.7 * k + 0.35, n_events=int(26 * k + 10), decay=1.8, curve='poisson', gmax=0.6, size=(0.05, 0.9)), 0.08)
    m.add(ss.glass_shatter(rng, 0.3), 0.04, 0.22 * k)
    return dsp.softclip(m.render() * 0.7, 1.4)


def shatter(rng):
    return ss.glass_shatter(rng, rng.uniform(0.3, 0.9))


def register(add):
    G = dict(bus='combat')
    add('combat.hit.light', cat='hit_light', nvar=8, fn=lambda r, i: hit(r, heavy=rng_u(r, 0.0, 0.12)), trigger='Player light attack connects with a foe (Foes.hit kind light/combo)', spatial=('3d', 3, 70, 1.3), limit=5, prio=6, cd=40, gain=(0.85, 1.0), cents=(-70, 70), **G)
    add('combat.hit.heavy', cat='hit_heavy', nvar=8, fn=lambda r, i: hit(r, heavy=rng_u(r, 0.65, 1.0)), trigger='Heavy / speed-punch / dash / counter hit connects', spatial=('3d', 4, 90, 1.2), limit=4, prio=7, cd=60, gain=(0.9, 1.0), cents=(-60, 60), **G)
    add('combat.hit.finisher', cat='hit_heavy', nvar=4, fn=lambda r, i: hit(r, heavy=1.0, finisher=True), trigger='Finishing blow (lethal hit on the last foe / boss phase end)', spatial=('3d', 5, 110, 1.1), limit=2, prio=8, cd=150, gain=(0.95, 1.0), cents=(-40, 40), **G)
    add('combat.whoosh.light', cat='whoosh', nvar=6, fn=lambda r, i: whoosh_light(r), trigger='Light attack swing (hit or miss)', spatial=('3d', 3, 40, 1.4), limit=4, prio=4, cd=40, gain=(0.8, 1.0), cents=(-120, 120), **G)
    add('combat.whoosh.heavy', cat='whoosh', nvar=6, fn=lambda r, i: whoosh_heavy(r), trigger='Heavy attack swing', spatial=('3d', 3, 50, 1.3), limit=3, prio=5, cd=80, gain=(0.85, 1.0), cents=(-100, 100), **G)
    add('combat.block', cat='hit_light', nvar=4, fn=lambda r, i: block(r), trigger='Attack blocked / parried by a shield or weapon', spatial=('3d', 3, 60, 1.2), limit=3, prio=6, cd=60, gain=(0.85, 1.0), cents=(-80, 80), **G)
    add('combat.counter', cat='hit_counter', nvar=4, fn=lambda r, i: counter(r), trigger='Counter-attack after a perfect dodge', spatial=('3d', 4, 80, 1.2), limit=2, prio=8, cd=100, gain=(0.9, 1.0), cents=(-50, 50), **G)
    add('combat.dodge', cat='whoosh', nvar=4, fn=lambda r, i: dodge(r), trigger='Player dodge / side-step', spatial=('3d', 2, 30, 1.5), limit=2, prio=5, cd=120, gain=(0.85, 1.0), cents=(-100, 100), **G)
    add('combat.perfect', cat='power', nvar=3, fn=lambda r, i: perfect(r), trigger='Perfect dodge / parry window hit', spatial=('2d', 1, 20, 1), limit=1, prio=9, cd=300, gain=(0.95, 1.0), cents=(-20, 20), **G)
    add('combat.enemy_hurt', cat='hit_light', nvar=6, fn=lambda r, i: enemy_hurt(r), trigger='Enemy takes damage (non-lethal)', spatial=('3d', 3, 60, 1.3), limit=4, prio=5, cd=50, gain=(0.8, 0.95), cents=(-100, 100), **G)
    add('combat.enemy_ko', cat='hit_heavy', nvar=4, fn=lambda r, i: enemy_ko(r), trigger='Enemy knocked out / defeated (fall + plastic clatter)', spatial=('3d', 4, 70, 1.2), limit=3, prio=6, cd=100, gain=(0.9, 1.0), cents=(-80, 80), **G)
    add('combat.player_hurt', cat='hurt', nvar=6, fn=lambda r, i: player_hurt(r), trigger='Player takes damage', spatial=('2d', 1, 20, 1), limit=2, prio=9, cd=90, gain=(0.9, 1.0), cents=(-60, 60), **G)
    add('combat.player_ko', cat='explosion', nvar=3, fn=lambda r, i: player_ko(r), trigger='Player downed / knocked out', spatial=('2d', 1, 20, 1), limit=1, prio=10, cd=500, gain=(1.0, 1.0), cents=(-20, 20), **G)
    add('proj.shot', cat='hit_light', nvar=6, fn=lambda r, i: shot(r), trigger='Enemy fires a projectile', spatial=('3d', 3, 90, 1.2), limit=6, prio=5, cd=30, gain=(0.8, 1.0), cents=(-150, 150), **G)
    add('proj.drone', cat='hit_light', nvar=4, fn=lambda r, i: shot(r, True), trigger='Drone fires a projectile', spatial=('3d', 3, 90, 1.2), limit=4, prio=4, cd=30, gain=(0.8, 1.0), cents=(-150, 150), **G)
    add('proj.hit', cat='hit_light', nvar=6, fn=lambda r, i: proj_hit(r), trigger='Projectile impact on player/world', spatial=('3d', 3, 70, 1.3), limit=5, prio=5, cd=30, gain=(0.8, 1.0), cents=(-100, 100), **G)
    for s in ('s', 'm', 'l'):
        add(f'world.explosion.{s}', cat='explosion_' + s, nvar=3, fn=(lambda sz: lambda r, i: explosion(r, sz))(s), trigger=f'Explosion ({s})', spatial=('3d', {'s': 8, 'm': 14, 'l': 24}[s], 320, 0.9), limit=2, prio=9, cd=80, gain=(0.95, 1.0), cents=(-60, 60), **G)
    add('impact.shatter', cat='hit_heavy', nvar=4, fn=lambda r, i: shatter(r), trigger='Glass + plastic shatter (windows, props)', spatial=('3d', 5, 110, 1.1), limit=3, prio=6, cd=60, gain=(0.9, 1.0), cents=(-80, 80), **G)


def rng_u(r, a, b):
    return r.uniform(a, b)
