"""Interface, interaction, alerts/vehicles-horns/siren, creaks/clanks/murmur one-shots (original modal synthesis)."""
import numpy as np
from . import dsp, synth_plastic as sp, synth_surfaces as ss
from .synth_common import whoosh, thump, noise_burst, mallet, bell, crackle, swell, tone_note, stick_slip

PENT = [0, 2, 4, 7, 9, 12]


def ui_nav(rng):
    return sp.shell_hit(rng, size=0.05, hardness=0.7, body=0.15, dur=0.05, pitch=rng.uniform(0.9, 1.12))


def ui_select(rng):
    m = dsp.Mix()
    m.add(sp.shell_hit(rng, size=0.1, hardness=0.9, body=0.25, dur=0.06), 0, 0.9)
    f = 988 * 2 ** (rng.choice(PENT[:4]) / 12)
    m.add(mallet(rng, f, 0.22, bright=0.8, soft=0.6), 0.012, 0.35)
    m.add(mallet(rng, f * 1.5, 0.16, bright=0.7, soft=0.6), 0.05, 0.22)
    return m.render()


def ui_back(rng):
    m = dsp.Mix()
    m.add(sp.shell_hit(rng, size=0.25, hardness=0.8, body=0.5, dur=0.09, pitch=0.9), 0, 0.9)
    m.add(mallet(rng, 660 * rng.uniform(0.95, 1.05), 0.14, bright=0.6, soft=0.8), 0.01, 0.25)
    return m.render()


def ui_error(rng):
    m = dsp.Mix()
    for i in range(2):
        m.add(sp.shell_hit(rng, size=0.42, hardness=0.5, body=0.9, dur=0.12, pitch=0.8), i * 0.095, 0.8 - 0.2 * i)
    m.add(thump(rng, 120, 70, 0.09, amp=0.25), 0)
    return m.render()


def ui_toggle(rng, on=True):
    m = dsp.Mix()
    m.add(sp.snap(rng, 0.8, 0.1), 0, 0.9)
    f = 880 * rng.uniform(0.97, 1.03)
    m.add(mallet(rng, f * (1.26 if on else 0.84), 0.12, bright=0.7, soft=0.8), 0.04, 0.2)
    return m.render()


def ui_slider(rng):
    return sp.shell_hit(rng, size=0.03, hardness=0.6, body=0.1, dur=0.03, pitch=rng.uniform(0.95, 1.1))


def ui_open(rng, opening=True):
    m = dsp.Mix()
    n = dsp.n_of(0.16)
    w = dsp.sweep_bp(rng.standard_normal(n), 1200 if opening else 3500, 3500 if opening else 1200, q=1.5) * swell(n, 0.5, 1.2)
    m.add(w, 0, 0.35)
    m.add(sp.shell_hit(rng, size=0.12, hardness=0.8, body=0.3, dur=0.07, pitch=1.1 if opening else 0.9), 0.1 if opening else 0.02, 0.8)
    return m.render()


def ui_unlock(rng):
    m = dsp.Mix()
    f = 784
    for i, st in enumerate([0, 4, 7, 12]):
        m.add(mallet(rng, f * 2 ** (st / 12), 0.5, bright=1.0), i * 0.07, 0.5)
    m.add(sp.shell_hit(rng, size=0.1, hardness=1.0, body=0.2, dur=0.05), 0, 0.5)
    return m.render()


def ui_achievement(rng):
    m = dsp.Mix()
    f = 523.25
    for i, st in enumerate([0, 4, 7, 12, 16]):
        m.add(mallet(rng, f * 2 ** (st / 12), 0.7, bright=1.1), i * 0.095, 0.5)
    m.add(bell(rng, f * 4, 1.3, 5), 0.38, 0.28)
    m.add(dsp.hp(rng.standard_normal(dsp.n_of(0.9)), 6500) * swell(dsp.n_of(0.9), 0.35, 1.6) * 0.04, 0.2)
    return m.render()


def ui_alert(rng):
    m = dsp.Mix()
    for i, f in enumerate([880, 660]):
        m.add(mallet(rng, f * rng.uniform(0.99, 1.01), 0.18, bright=0.8, soft=0.4), i * 0.15, 0.6)
        m.add(sp.shell_hit(rng, size=0.08, hardness=0.9, body=0.2, dur=0.05), i * 0.15, 0.4)
    return m.render()


def ui_news(rng):
    m = dsp.Mix()
    for i, f in enumerate([392, 523.25, 659.25]):
        m.add(mallet(rng, f, 0.45 if i == 2 else 0.25, bright=0.9, soft=0.3), i * 0.13, 0.55)
    return m.render()


def ui_notify(rng):
    m = dsp.Mix()
    m.add(mallet(rng, rng.choice([1046.5, 1174.7, 1318.5]), 0.3, bright=0.8, soft=0.5), 0, 0.5)
    m.add(sp.shell_hit(rng, size=0.06, hardness=0.9, body=0.1, dur=0.04), 0, 0.3)
    return m.render()


# ---------------------------------------------------------------- interaction
def button(rng):
    m = dsp.Mix()
    m.add(sp.shell_hit(rng, size=0.18, hardness=1.0, body=0.4, bounce=0.3, dur=0.09), 0, 0.9)
    m.add(ss.metal_hit(rng, 0.08, 1.0, dur=0.1), 0, 0.12)
    m.add(sp.shell_hit(rng, size=0.1, hardness=0.9, body=0.2, dur=0.05, pitch=1.15), 0.085, 0.45)
    return m.render()


def switch(rng):
    m = dsp.Mix()
    m.add(sp.snap(rng, 0.9, 0.2), 0, 0.9)
    m.add(dsp.modal(dsp.n_of(0.1), [rng.uniform(1700, 2300)], [0.05], [0.5]), 0.01)
    m.add(thump(rng, 200, 110, 0.04, amp=0.25), 0.0)
    return m.render()


def door(rng, opening=True):
    dur = rng.uniform(0.75, 1.05)
    n = dsp.n_of(dur)
    m = dsp.Mix()
    # hinge creak: resonant noise with stick-slip pitch/amp modulation
    v = stick_slip(rng, n, 0.25)
    f = rng.uniform(380, 650)
    cr = dsp.resonator(rng.standard_normal(n), f, 18) + 0.6 * dsp.resonator(rng.standard_normal(n), f * 2.03, 22)
    am = np.clip(0.5 + 0.5 * np.tanh(3 * v), 0, 1) * swell(n, 0.5, 1.0)
    m.add(cr * am, 0.04 if opening else 0.0, 0.5)
    sw = whoosh(rng, 0.35, 300, 1200, q=0.9, a=0.5, flutter=0.1, low=0.3)
    m.add(sw, 0.1, 0.25)
    if opening:
        m.add(sp.shell_hit(rng, size=0.22, hardness=1.0, body=0.4, dur=0.08), 0, 0.6)  # latch release
        m.add(ss.wood_hit(rng, 0.3, 0.5), dur * 0.85, 0.25)  # stop against frame
    else:
        m.add(ss.wood_hit(rng, 0.65, 0.9), dur * 0.7, 0.9)  # thunk
        m.add(thump(rng, 110, 55, 0.15, amp=0.3), dur * 0.7)
        m.add(sp.shell_hit(rng, size=0.22, hardness=1.0, body=0.4, dur=0.08), dur * 0.72, 0.5)  # latch
    return m.render()


def lever(rng):
    m = dsp.Mix()
    m.add(sp.ratchet(rng, ticks=rng.integers(4, 7), span=0.22, size=0.14), 0, 0.7)
    m.add(ss.metal_hit(rng, 0.45, 0.9, dur=0.5), 0.26, 0.6)
    m.add(thump(rng, 120, 55, 0.12, amp=0.35), 0.26)
    return m.render()


def pickup(rng):
    """plastic-stud pop + chime"""
    m = dsp.Mix()
    n = dsp.n_of(0.05)
    m.add(dsp.glide(n, rng.uniform(450, 600), rng.uniform(1300, 1700), wave='sine') * dsp.env_exp(n, 0.04), 0, 0.5)
    m.add(sp.shell_hit(rng, size=0.07, hardness=0.95, body=0.3, dur=0.06), 0, 0.8)
    f = 1318.5 * 2 ** (rng.choice([0, 2, 4, 7]) / 12)
    m.add(mallet(rng, f, 0.3, bright=0.9, soft=0.4), 0.025, 0.4)
    m.add(mallet(rng, f * 1.5, 0.35, bright=0.8, soft=0.4), 0.075, 0.33)
    return m.render()


def unlock(rng):
    m = dsp.Mix()
    m.add(sp.ratchet(rng, 3, 0.09, 0.1), 0, 0.6)
    m.add(ss.metal_hit(rng, 0.2, 1.0, dur=0.25), 0.1, 0.5)
    m.add(mallet(rng, 1568, 0.5, bright=1.0), 0.14, 0.4)
    m.add(mallet(rng, 2093, 0.6, bright=1.0), 0.2, 0.3)
    return m.render()


def puzzle(rng):
    m = dsp.Mix()
    for i, st in enumerate([0, 4, 7, 12, 16, 19]):
        m.add(mallet(rng, 659.25 * 2 ** (st / 12), 0.5, bright=1.0), i * 0.075, 0.45)
    m.add(sp.snap(rng, 0.9, 0.15), 0, 0.6)
    m.add(bell(rng, 2637, 1.0, 5), 0.4, 0.22)
    return m.render()


def equip(rng):
    m = dsp.Mix()
    m.add(sp.snap(rng, 0.8, 0.22), 0, 0.9)
    n = dsp.n_of(0.2)
    m.add(dsp.hp(rng.standard_normal(n), 2800) * swell(n, 0.3, 1.5) * (0.6 + 0.4 * np.sin(dsp.TWO_PI * 30 * dsp.tax(n))), 0.01, 0.22)
    m.add(mallet(rng, rng.uniform(1400, 2000), 0.25, bright=0.8, soft=0.3), 0.07, 0.28)
    return m.render()


# ---------------------------------------------------------------- vehicles horn / siren / world one-shots
def honk(rng):
    base = rng.uniform(340, 470)
    ratio = rng.choice([1.2, 1.26, 1.335])
    dur = rng.uniform(0.28, 0.4)
    n = dsp.n_of(dur)
    t = dsp.tax(n)
    out = np.zeros(n)
    for f in (base, base * ratio):
        out += dsp.saw_bl(n, f, rng.uniform(-0.002, 0.002)) * 0.6 + 0.3 * np.sign(np.sin(dsp.TWO_PI * f * t))
    out = dsp.lp(out, 2400) + 0.15 * dsp.resonator(out, base * 3.1, 6)
    e = np.minimum(1, t / 0.012) * np.minimum(1, (dur - t) / 0.03)
    return out * np.clip(e, 0, 1)


def siren(rng, far=False):
    dur = rng.uniform(3.2, 4.0)
    n = dsp.n_of(dur)
    t = dsp.tax(n)
    per = rng.uniform(1.1, 1.5)
    # two-tone / wail frequency track
    wail = 0.5 + 0.5 * np.sin(dsp.TWO_PI * t / per - 1.0)
    f = 720 + 330 * wail
    ph = dsp.TWO_PI * np.cumsum(f) / dsp.SR
    x = np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.3 * np.sin(3 * ph)
    x = dsp.lp(x, 3500)
    e = np.minimum(1, t / 0.4) * np.minimum(1, (dur - t) / 0.6) * (0.85 + 0.15 * np.sin(dsp.TWO_PI * 3 * t))
    x = x * e
    if far:
        x = dsp.lp(x, 1400) * 0.8
    return x


def creak(rng):
    dur = rng.uniform(0.8, 1.6)
    n = dsp.n_of(dur)
    f = rng.uniform(180, 520)
    v = stick_slip(rng, n, 0.3)
    fm = f * (1 + 0.25 * np.tanh(2 * v))
    ph = dsp.TWO_PI * np.cumsum(fm) / dsp.SR
    x = np.sin(ph) + 0.6 * np.sin(2.01 * ph) + 0.4 * np.sin(3.02 * ph)
    x += 0.5 * dsp.resonator(rng.standard_normal(n), f * 2.4, 14)
    am = np.clip(0.45 + 0.55 * np.tanh(2.5 * (v - 0.2 * v.std())), 0, 1) * swell(n, 0.4, 1.0)
    return dsp.lp(x, 3200) * am


def clank(rng):
    m = dsp.Mix()
    m.add(ss.metal_hit(rng, rng.uniform(0.45, 0.8), 0.9), 0, 0.9)
    m.add(thump(rng, 120, 60, 0.12, amp=0.25), 0)
    return dsp.lp(m.render(), 3500)


def murmur(rng):
    """crowd babble: syllable-modulated formant-filtered noise, several 'talkers' (synthetic, not speech)"""
    dur = rng.uniform(3.8, 5.5)
    n = dsp.n_of(dur)
    out = np.zeros(n)
    for _ in range(7):
        x = rng.standard_normal(n)
        f1, f2 = rng.uniform(300, 750), rng.uniform(900, 2400)
        y = dsp.resonator(x, f1, 5) + 0.6 * dsp.resonator(x, f2, 7)
        sy = np.abs(np.convolve(rng.standard_normal(n // 400 + 2) * 1.0, np.ones(3) / 3, 'same'))
        sy = np.interp(np.arange(n), np.arange(len(sy)) * 400, sy)
        sy = np.clip(sy * rng.uniform(1.3, 2.2) - 0.3, 0, 1.5) ** 1.3
        out += y * sy
    out = dsp.lp(out, 3200)
    return out * np.minimum(1, dsp.tax(n) / 0.8) * np.minimum(1, (dur - dsp.tax(n)) / 1.0)


def register(add):
    U = dict(bus='interface', spatial=('2d', 1, 20, 1), gain=(0.95, 1.0))
    add('ui.nav', cat='ui_tick', nvar=6, fn=lambda r, i: ui_nav(r), trigger='Menu cursor moves / hover', limit=3, prio=4, cd=25, cents=(-80, 80), **U)
    add('ui.select', cat='ui', nvar=6, fn=lambda r, i: ui_select(r), trigger='Menu confirm / button click (Snd.sfx ui)', limit=3, prio=6, cd=30, cents=(-30, 30), **U)
    add('ui.back', cat='ui', nvar=4, fn=lambda r, i: ui_back(r), trigger='Menu back / cancel', limit=2, prio=5, cd=40, cents=(-40, 40), **U)
    add('ui.error', cat='ui', nvar=4, fn=lambda r, i: ui_error(r), trigger='Invalid action / error', limit=2, prio=7, cd=100, cents=(-30, 30), **U)
    add('ui.toggle_on', cat='ui', nvar=3, fn=lambda r, i: ui_toggle(r, True), trigger='Checkbox / toggle on', limit=2, prio=5, cd=40, cents=(-30, 30), **U)
    add('ui.toggle_off', cat='ui', nvar=3, fn=lambda r, i: ui_toggle(r, False), trigger='Checkbox / toggle off', limit=2, prio=5, cd=40, cents=(-30, 30), **U)
    add('ui.slider', cat='ui_tick', nvar=6, fn=lambda r, i: ui_slider(r), trigger='Slider tick', limit=2, prio=3, cd=45, cents=(-100, 100), **U)
    add('ui.open', cat='ui', nvar=4, fn=lambda r, i: ui_open(r, True), trigger='Panel / menu opens', limit=2, prio=5, cd=60, cents=(-40, 40), **U)
    add('ui.close', cat='ui', nvar=4, fn=lambda r, i: ui_open(r, False), trigger='Panel / menu closes', limit=2, prio=5, cd=60, cents=(-40, 40), **U)
    add('ui.unlock', cat='ui_chime', nvar=3, fn=lambda r, i: ui_unlock(r), trigger='Skill / outfit / item unlocked', limit=1, prio=7, cd=200, cents=(-20, 20), **U)
    add('ui.achievement', cat='ui_chime', nvar=3, fn=lambda r, i: ui_achievement(r), trigger='Achievement / level milestone', limit=1, prio=8, cd=300, cents=(-20, 20), **U)
    add('ui.alert', cat='ui_chime', nvar=3, fn=lambda r, i: ui_alert(r), trigger='Alert (crime nearby, warning)', limit=1, prio=7, cd=300, cents=(-20, 20), **U)
    add('ui.news', cat='ui_chime', nvar=3, fn=lambda r, i: ui_news(r), trigger='News bulletin chime', limit=1, prio=6, cd=500, cents=(-20, 20), **U)
    add('ui.notify', cat='ui', nvar=3, fn=lambda r, i: ui_notify(r), trigger='Toast / notification', limit=2, prio=5, cd=120, cents=(-30, 30), **U)
    E = dict(bus='movement', spatial=('3d', 3, 60, 1.3), gain=(0.9, 1.0))   # world interactions follow the SFX slider (the 'environment' bus is the ambience slider)
    add('interact.button', cat='interact', nvar=4, fn=lambda r, i: button(r), trigger='Press a button / terminal', limit=3, prio=5, cd=60, cents=(-50, 50), **E)
    add('interact.switch', cat='interact', nvar=4, fn=lambda r, i: switch(r), trigger='Flip a switch', limit=3, prio=5, cd=60, cents=(-50, 50), **E)
    add('interact.door_open', cat='interact', nvar=4, fn=lambda r, i: door(r, True), trigger='Door opens / enter interior', limit=3, prio=6, cd=150, cents=(-60, 60), **E)
    add('interact.door_close', cat='interact', nvar=4, fn=lambda r, i: door(r, False), trigger='Door closes / leave interior', limit=3, prio=6, cd=150, cents=(-60, 60), **E)
    add('interact.lever', cat='interact', nvar=3, fn=lambda r, i: lever(r), trigger='Pull a lever', limit=2, prio=5, cd=200, cents=(-40, 40), **E)
    add('interact.pickup', cat='interact_chime', nvar=6, fn=lambda r, i: pickup(r), trigger='Collectible / pickup', limit=4, prio=6, cd=40, cents=(-40, 40), **E)
    add('interact.unlock', cat='interact_chime', nvar=3, fn=lambda r, i: unlock(r), trigger='Lock opens / gate unlocked', limit=2, prio=6, cd=200, cents=(-30, 30), **E)
    add('interact.puzzle', cat='interact_chime', nvar=3, fn=lambda r, i: puzzle(r), trigger='Puzzle / objective step completed', limit=1, prio=7, cd=300, cents=(-20, 20), **E)
    add('interact.equip', cat='interact', nvar=4, fn=lambda r, i: equip(r), trigger='Equip / outfit change', limit=2, prio=5, cd=120, cents=(-50, 50), **E)
    add('car.honk', cat='honk', nvar=4, fn=lambda r, i: honk(r), trigger='Car horn (NPC cars blocked, cinematics)', limit=3, prio=5, cd=250, bus='vehicles', spatial=('3d', 8, 140, 1.0), gain=(0.9, 1.0), cents=(-120, 120))
    add('amb.siren', cat='siren', nvar=3, fn=lambda r, i: siren(r), trigger='Police/emergency siren (alert, news, crimes)', limit=2, prio=4, cd=1000, bus='environment', spatial=('3d', 20, 400, 0.8), gain=(0.9, 1.0), cents=(-60, 60))
    add('amb.siren_far', cat='siren_far', nvar=3, fn=lambda r, i: siren(r, True), trigger='Distant siren one-shot (ambience)', limit=1, prio=2, cd=8000, bus='environment', spatial=('2d', 1, 20, 1), gain=(0.9, 1.0), cents=(-80, 80))
    add('amb.creak', cat='creak', nvar=4, fn=lambda r, i: creak(r), trigger='Metal/wood creak one-shot (ambience, interiors)', limit=1, prio=2, cd=3000, bus='environment', spatial=('3d', 4, 60, 1.3), gain=(0.8, 1.0), cents=(-150, 150))
    add('amb.clank', cat='clank', nvar=4, fn=lambda r, i: clank(r), trigger='Distant clank one-shot (ambience)', limit=1, prio=2, cd=3000, bus='environment', spatial=('3d', 4, 80, 1.2), gain=(0.7, 1.0), cents=(-200, 200))
    add('amb.murmur', cat='murmur', nvar=3, fn=lambda r, i: murmur(r), trigger='Crowd murmur one-shot (city ambience)', limit=1, prio=1, cd=6000, bus='environment', spatial=('2d', 1, 20, 1), gain=(0.7, 1.0), cents=(-100, 100))
