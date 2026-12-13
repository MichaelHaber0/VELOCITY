# Original character gear, boss regalia, metro car and quest beacon modelled in Blender (bpy).
# usage: python tools/blender_gear.py OUT_DIR
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blender_props as bp
from blender_props import PM, B, Y, R, S, TAU, clear, export, OUT
bp.PAL.update({'olive2': (0.12, 0.15, 0.11), 'ice': (0.55, 0.8, 0.95), 'purp': (0.2, 0.1, 0.32), 'pinkd': (0.35, 0.05, 0.3), 'stone': (0.32, 0.27, 0.22), 'void': (0.01, 0.01, 0.015),
               'gold': (0.8, 0.6, 0.12), 'bone': (0.7, 0.7, 0.72), 'navy': (0.06, 0.1, 0.2), 'tealm': (0.06, 0.28, 0.26), 'copper': (0.55, 0.28, 0.1)})
bp.EMIT.update({'e_orange': ((1.0, 0.45, 0.08), 5.0), 'e_ice': ((0.55, 0.88, 1.0), 4.0), 'e_purple': ((0.7, 0.4, 1.0), 4.5), 'e_pink': ((1.0, 0.3, 0.85), 4.5), 'e_amber': ((1.0, 0.7, 0.2), 4.5),
                'e_cyan': ((0.2, 1.0, 0.8), 4.5), 'e_white': ((0.85, 0.9, 1.0), 4.0), 'e_gold': ((1.0, 0.88, 0.3), 4.5)})
MODELS = {}
def model(f): MODELS[f.__name__] = f; return f
def ring(p, c, r, mat, plane='xy', th=0.02, seg=24, a0=0.0, a1=TAU):
    for k in range(seg):
        t0 = a0 + (a1 - a0) * k / seg; t1 = a0 + (a1 - a0) * (k + 1) / seg
        def pt(t): u, v = math.cos(t) * r, math.sin(t) * r; return (c[0] + u, c[1] + v, c[2]) if plane == 'xy' else ((c[0] + u, c[1], c[2] + v) if plane == 'xz' else (c[0], c[1] + u, c[2] + v))
        R(p, pt(t0), pt(t1), th, mat, 5)
def spike(p, base, tip, r, mat): R(p, base, tip, r, mat, 5); R(p, tip, tuple(t + (t - b) * 0.0 for t, b in zip(tip, base)), 0.001, mat, 3)
# ---------------------------------------------------------------- enemy / NPC gear
@model
def gear_helmet():  # origin = head joint
    p = PM('gear_helmet')
    S(p, 0, 0.17, 0.0, 0.128, 0.118, 0.145, 'olive2', 18, 9); B(p, 0, 0.065, -0.115, 0.2, 0.1, 0.05, 'olive2'); B(p, 0, 0.255, 0.0, 0.03, 0.012, 0.2, 'dark')
    for s in (-1, 1): B(p, s * 0.128, 0.13, 0.0, 0.016, 0.07, 0.13, 'dark'); R(p, (s * 0.12, 0.1, 0.05), (s * 0.09, 0.0, 0.07), 0.006, 'black', 4)
    B(p, 0, 0.25, 0.11, 0.07, 0.03, 0.04, 'dark'); B(p, 0, 0.108, 0.13, 0.15, 0.03, 0.02, 'redled'); B(p, 0, 0.135, 0.128, 0.17, 0.018, 0.02, 'dark')
    return p
@model
def gear_vest():  # origin = vest centre on the spine
    p = PM('gear_vest')
    B(p, 0, 0, 0.09, 0.32, 0.28, 0.06, 'olive2'); B(p, 0, 0, -0.09, 0.32, 0.28, 0.06, 'olive2'); B(p, 0, -0.1, 0.0, 0.35, 0.07, 0.2, 'dark')
    for s in (-1, 1):
        B(p, s * 0.1, 0.16, 0.0, 0.06, 0.04, 0.2, 'olive2'); B(p, s * 0.18, 0.0, 0.0, 0.03, 0.26, 0.2, 'dark')
        B(p, s * 0.085, -0.06, 0.13, 0.08, 0.1, 0.05, 'olive'); B(p, s * 0.085, -0.06, 0.158, 0.05, 0.02, 0.01, 'black')
    B(p, 0, 0.02, 0.13, 0.1, 0.1, 0.02, 'steel'); B(p, 0, 0.1, 0.12, 0.12, 0.02, 0.02, 'dark')
    return p
@model
def gear_shield():  # riot shield, ~0.9 x 1.3 x 0.08, curved, faces +z
    p = PM('gear_shield'); n = 9
    for i in range(n):
        x = (i - (n - 1) / 2) * 0.1; z = -0.05 * (1 - (x / 0.45) ** 2) * -1 * 0.0 + 0.06 * (x / 0.45) ** 2
        B(p, x, -0.65, z, 0.102, 1.3, 0.05, 'dark')
    B(p, 0, 0.18, 0.0 + 0.012, 0.6, 0.28, 0.06, 'glass'); B(p, 0, 0.18, 0.04, 0.64, 0.02, 0.01, 'steel')
    for y in (-0.64, 0.64): B(p, 0, y, 0.03, 0.92, 0.04, 0.07, 'steel')
    for s in (-1, 1): B(p, s * 0.46, 0, 0.04, 0.04, 1.3, 0.07, 'steel')
    B(p, 0, -0.35, 0.04, 0.5, 0.1, 0.01, 'yellow'); R(p, (0, 0.0, -0.06), (0, -0.2, -0.06), 0.025, 'black', 6)
    return p
@model
def gear_goggles():  # origin = head joint
    p = PM('gear_goggles')
    for s in (-1, 1): S(p, s * 0.05, 0.076, 0.15, 0.04, 0.032, 0.02, 'greenled', 12, 6); ring(p, (s * 0.05, 0.076, 0.158), 0.042, 'dark', 'xy', 0.01, 12)
    B(p, 0, 0.076, 0.155, 0.04, 0.02, 0.02, 'dark')
    for s in (-1, 1): R(p, (s * 0.092, 0.076, 0.14), (s * 0.11, 0.076, 0.0), 0.009, 'black', 4)
    return p
@model
def gear_veins():  # origin = (0, 0.3, 0.125) on spine
    p = PM('gear_veins')
    for s in (-1, 1):
        R(p, (s * 0.1, -0.17, 0.0), (s * 0.1, 0.17, 0.0), 0.012, 'amber', 6); R(p, (s * 0.1, 0.17, 0.0), (s * 0.05, 0.22, 0.0), 0.01, 'amber', 5); S(p, s * 0.1, 0.0, 0.01, 0.022, 0.022, 0.015, 'amber', 8, 4)
    S(p, 0, 0.03, 0.0, 0.04, 0.04, 0.02, 'amber', 10, 5); R(p, (-0.1, 0.0, 0.0), (0.1, 0.0, 0.0), 0.007, 'amber', 5)
    return p
@model
def gear_cap():  # police peaked cap, origin = head joint
    p = PM('gear_cap')
    S(p, 0, 0.2, -0.005, 0.125, 0.06, 0.135, 'navy', 16, 6); B(p, 0, 0.165, 0, 0.255, 0.035, 0.27, 'navy')
    B(p, 0, 0.17, 0.15, 0.2, 0.012, 0.1, 'black'); B(p, 0, 0.175, 0.0, 0.262, 0.012, 0.278, 'black')
    S(p, 0, 0.215, 0.12, 0.022, 0.025, 0.01, 'yellow', 8, 4); R(p, (-0.12, 0.17, 0.1), (0.12, 0.17, 0.1), 0.006, 'yellow', 4)
    return p
# ---------------------------------------------------------------- boss regalia (origin = spine joint, +z front, shoulders ~y 0.42)
def shoulders(p, mat, w=0.24, h=0.4, big=1.0):
    for s in (-1, 1): S(p, s * w, h, 0.0, 0.11 * big, 0.07 * big, 0.12 * big, mat, 12, 6)
@model
def boss_overload():
    p = PM('boss_overload'); shoulders(p, 'steel', big=1.2)
    B(p, 0, 0.25, -0.2, 0.3, 0.42, 0.12, 'dark')
    for i, x in enumerate((-0.09, 0, 0.09)): Y(p, x, 0.46, -0.2, 0.035, 0.17, 'copper', 10); S(p, x, 0.65, -0.2, 0.04, 0.04, 0.04, 'e_orange', 8, 4)
    for s in (-1, 1): R(p, (s * 0.3, 0.44, 0.0), (s * 0.42, 0.7, 0.0), 0.018, 'steel', 5); S(p, s * 0.42, 0.7, 0.0, 0.03, 0.03, 0.03, 'e_orange', 8, 4)
    S(p, 0, 0.27, 0.12, 0.07, 0.07, 0.03, 'e_orange', 12, 6); ring(p, (0, 0.27, 0.115), 0.09, 'steel', 'xy', 0.012, 14); return p
@model
def boss_frostbite():
    p = PM('boss_frostbite'); shoulders(p, 'ice', big=1.1)
    for s in (-1, 1):
        for k, (dx, h) in enumerate(((0, 0.3), (0.06, 0.2), (-0.06, 0.22))): R(p, (s * (0.24 + dx), 0.44, 0.0 + dx * 0.5), (s * (0.26 + dx * 1.4), 0.44 + h, -0.02), 0.03, 'e_ice', 5)
    for s in (-1, 1): Y(p, s * 0.09, 0.2, -0.2, 0.06, 0.3, 'steel', 12); Y(p, s * 0.09, 0.5, -0.2, 0.03, 0.03, 'e_ice', 8)
    ring(p, (0, 0.27, 0.1), 0.15, 'e_ice', 'xy', 0.01, 18, 0.5, 2.6); return p
@model
def boss_gravitas():
    p = PM('boss_gravitas'); shoulders(p, 'purp', 0.27, 0.42, 1.9)
    for s in (-1, 1): ring(p, (s * 0.27, 0.42, 0.0), 0.2, 'e_purple', 'xz', 0.014, 18)
    ring(p, (0, 0.2, 0.0), 0.5, 'e_purple', 'xz', 0.02, 36); ring(p, (0, 0.2, 0.0), 0.56, 'purp', 'xy', 0.025, 36, 0.4, 2.7); S(p, 0, 0.27, 0.13, 0.06, 0.06, 0.03, 'e_purple', 12, 6)
    for k in range(5): S(p, math.cos(k * TAU / 5) * 0.5, 0.2, math.sin(k * TAU / 5) * 0.5, 0.04, 0.04, 0.04, 'purp', 8, 4)
    return p
@model
def boss_mirage():
    p = PM('boss_mirage'); shoulders(p, 'pinkd', 0.23, 0.41, 0.9)
    for k in range(7):
        a = -0.9 + k * 0.3; R(p, (0, 0.3, -0.12), (math.sin(a) * 0.6, 0.35 + math.cos(a * 2) * 0.25, -0.5), 0.016, 'e_pink', 4); R(p, (0, 0.3, -0.12), (math.sin(a) * 0.5, 0.33 + math.cos(a * 2) * 0.2, -0.38), 0.03, 'pinkd', 4)
    for s in (-1, 1): R(p, (s * 0.24, 0.45, 0.0), (s * 0.34, 0.75, -0.1), 0.02, 'e_pink', 5)
    return p
@model
def boss_rupture():
    p = PM('boss_rupture')
    for s in (-1, 1):
        B(p, s * 0.28, 0.42, 0.0, 0.2, 0.12, 0.22, 'stone'); B(p, s * 0.3, 0.5, 0.0, 0.14, 0.1, 0.16, 'stone'); B(p, s * 0.27, 0.54, 0.02, 0.07, 0.1, 0.07, 'stone')
        B(p, s * 0.28, 0.485, 0.11, 0.1, 0.012, 0.012, 'e_amber'); B(p, s * 0.3, 0.38, 0.1, 0.012, 0.06, 0.012, 'e_amber')
    B(p, 0, 0.25, -0.2, 0.34, 0.4, 0.12, 'stone'); B(p, 0, 0.3, -0.27, 0.25, 0.3, 0.05, 'stone'); B(p, 0, 0.3, -0.3, 0.012, 0.3, 0.012, 'e_amber'); B(p, 0.06, 0.4, -0.3, 0.1, 0.012, 0.012, 'e_amber')
    B(p, 0, 0.27, 0.12, 0.2, 0.2, 0.03, 'stone'); B(p, 0, 0.27, 0.14, 0.04, 0.12, 0.01, 'e_amber'); return p
@model
def boss_deadlock():
    p = PM('boss_deadlock'); shoulders(p, 'tealm', big=1.0)
    ring(p, (0, 0.32, -0.24), 0.36, 'e_cyan', 'xy', 0.016, 36); ring(p, (0, 0.32, -0.24), 0.27, 'steel', 'xy', 0.012, 28)
    for k in range(12): a = k * TAU / 12; R(p, (math.cos(a) * 0.3, 0.32 + math.sin(a) * 0.3, -0.24), (math.cos(a) * 0.34, 0.32 + math.sin(a) * 0.34, -0.24), 0.01, 'e_cyan', 4)
    R(p, (0, 0.32, -0.24), (0.0, 0.58, -0.24), 0.012, 'e_cyan', 4); R(p, (0, 0.32, -0.24), (0.15, 0.25, -0.24), 0.012, 'e_cyan', 4); B(p, 0, 0.32, -0.2, 0.06, 0.06, 0.04, 'steel')
    for s in (-1, 1): B(p, s * 0.22, 0.05, 0.0, 0.05, 0.12, 0.24, 'tealm'); B(p, s * 0.22, 0.05, 0.12, 0.02, 0.03, 0.02, 'e_cyan')
    return p
@model
def boss_null():
    p = PM('boss_null')
    for k in range(8):
        a = k * TAU / 8 + 0.2; pts = [(0, 0.3, -0.12)]
        for j in range(1, 5): t = j / 4; pts.append((math.cos(a) * 0.25 * t + math.sin(a * 2 + j) * 0.04, 0.3 + math.sin(a) * 0.5 * t + 0.1 * t, -0.12 - 0.3 * t))
        for j in range(4): R(p, pts[j], pts[j + 1], 0.035 - j * 0.007, 'void', 5)
        S(p, *pts[-1], 0.02, 0.02, 0.02, 'e_white', 6, 3)
    S(p, 0, 0.27, 0.1, 0.1, 0.12, 0.05, 'void', 14, 7); ring(p, (0, 0.27, 0.1), 0.115, 'e_white', 'xy', 0.01, 24); shoulders(p, 'void', big=1.0); return p
@model
def boss_architect():
    p = PM('boss_architect'); shoulders(p, 'gold', 0.24, 0.42, 1.1)
    ring(p, (0, 0.72, -0.16), 0.42, 'e_gold', 'xy', 0.016, 40); ring(p, (0, 0.72, -0.16), 0.34, 'gold', 'xy', 0.01, 32); ring(p, (0, 0.72, -0.16), 0.48, 'e_gold', 'xz', 0.01, 36)
    for k in range(6): a = k * TAU / 6; x, z = math.cos(a) * 0.55, math.sin(a) * 0.55; B(p, x, 0.3 + 0.12 * math.sin(a * 2), z, 0.07, 0.07, 0.07, 'e_gold')
    B(p, 0, 0.27, 0.12, 0.12, 0.12, 0.03, 'gold'); B(p, 0, 0.27, 0.14, 0.05, 0.05, 0.02, 'e_gold'); return p
# ---------------------------------------------------------------- world objects
@model
def quest_beacon():
    p = PM('quest_beacon')
    S(p, 0, 0, 0, 0.3, 0.56, 0.3, 'greenled', 4, 2)
    for k in range(3): a = k * TAU / 3; S(p, math.cos(a) * 0.5, 0.0, math.sin(a) * 0.5, 0.08, 0.16, 0.08, 'greenled', 4, 2)
    ring(p, (0, 0, 0), 0.5, 'steel', 'xz', 0.012, 24); return p
@model
def metro_car():  # 3.4 wide x 3.1 tall x 14 long, origin at floor centre
    p = PM('metro_car')
    B(p, 0, 0.5, 0, 3.4, 2.4, 14, 'white'); B(p, 0, 2.9, 0, 3.0, 0.2, 13.6, 'white')
    B(p, 0, 0.9, 0, 3.44, 0.3, 14.04, 'redp'); B(p, 0, 0.55, 0, 3.42, 0.12, 14.02, 'steel')
    for s in (-1, 1):
        for i in range(8):
            z = -5.6 + i * 1.6
            if i in (2, 5): B(p, s * 1.71, 0.7, z, 0.06, 2.1, 1.3, 'steel'); B(p, s * 1.74, 1.6, z, 0.03, 0.9, 0.5, 'glass'); R(p, (s * 1.76, 0.8, z), (s * 1.76, 2.4, z), 0.02, 'dark', 4)
            else: B(p, s * 1.71, 1.65, z, 0.06, 0.95, 1.2, 'glass'); B(p, s * 1.73, 1.65, z, 0.03, 0.85, 1.1, 'screen')
    for e in (-1, 1):
        B(p, 0, 0.7, e * 7.01, 3.2, 2.2, 0.06, 'steel'); B(p, 0, 1.8, e * 7.04, 2.2, 0.9, 0.04, 'glass'); B(p, 0, 0.8, e * 7.05, 0.3, 0.1, 0.04, 'bulb')
        for s in (-1, 1): S(p, s * 1.1, 0.5, e * 7.06, 0.18, 0.1, 0.03, 'bulb', 8, 4)
    for z in (-3.5, 0.5, 4.0): B(p, 0, 3.05, z, 1.2, 0.3, 1.6, 'grey')
    for z in (-4.8, 4.8):
        B(p, 0, 0.1, z, 2.6, 0.3, 2.6, 'dark')
        for s in (-1, 1):
            for dz in (-0.8, 0.8): R(p, (s * 1.0, 0.0, z + dz - 0.0), (s * 1.0 + s * 0.12, 0.0, z + dz), 0.42, 'rubber', 10)
    return p

# The toy rig has a larger head and shorter torso than the sculpted-character fallback.
# Emit unpainted, named pieces so Char.buildToy can colour and batch them per joint.
def figure_gear():
    from blender_toy import (build_all, export as export_parts, cap, arc, lock,
                             prim_box as box, prim_cyl as cyl, prim_wedge as plate, prim_sph as bead)
    parts = {}

    def piece(fn):
        parts['toy_' + fn.__name__] = (fn, 'white')
        return fn

    @piece
    def hat_cop(m):
        cap(m,.158,.341,.242,.199)
        cyl(m,0,.309,-.011,.179,.163,.071,seg=24,bevel=.013)
        box(m,0,.241,.131,.236,.021,.148,bevel=.008)

    @piece
    def band_cop(m):
        cyl(m,0,.269,0,.163,.163,.019,seg=22,bevel=.004,bseg=1)
        plate(m,[(-.028,.311),(0,.32),(.028,.311),(.027,.279),(0,.263),(-.027,.279)],.017,.17,.004)

    @piece
    def hat_builder(m):
        cap(m,.165,.358,.246,.208)
        cyl(m,0,.237,.021,.186,.185,.025,seg=28,bevel=.008)
        for x in (-.063,0,.063):
            box(m,x,.342,0,.036,.06,.242,bevel=.016)

    @piece
    def band_builder(m):
        arc(m,.165,-2.5,2.5,.27,.024,.011,24)
        box(m,0,.304,.16,.073,.039,.015,bevel=.006,seg=1)

    @piece
    def hat_chef(m):
        cyl(m,0,.279,0,.152,.16,.104,seg=24,bevel=.012)
        for i in range(7):
            a=i*math.tau/7
            bead(m,.096*math.sin(a),.364,.096*math.cos(a),.091,.093,.088,10,6)
        bead(m,0,.406,0,.118,.112,.063,14,7)

    @piece
    def band_chef(m):
        cyl(m,0,.256,0,.164,.164,.017,seg=22,bevel=.003,bseg=1)

    @piece
    def hat_courier(m):
        cap(m,.157,.34,.257,.165)
        box(m,0,.25,.148,.23,.026,.155,bevel=.011)
        cyl(m,0,.344,0,.025,.025,.015,seg=14,bevel=.004,bseg=1)

    @piece
    def band_courier(m):
        arc(m,.156,-1.88,1.88,.273,.018,.012,20)
        box(m,0,.297,.154,.066,.049,.011,bevel=.004,seg=1)

    @piece
    def hat_guard(m):
        cap(m,.168,.35,.223,.047)
        arc(m,.169,-1.32,1.32,.236,.036,.041,18,.025)
        box(m,0,.339,0,.08,.046,.26,bevel=.017)
        for s in (-1,1):
            cyl(m,.167*s,.137,0,.065,.065,.041,seg=14,axis='x',bevel=.007,bseg=1)

    @piece
    def band_guard(m):
        arc(m,.17,1.22,math.tau-1.22,.189,.032,.014,19)
        box(m,0,.27,.174,.108,.022,.016,bevel=.004,seg=1)
        for s in (-1,1):
            cyl(m,.189*s,.137,0,.037,.037,.012,seg=14,axis='x',bevel=.003,bseg=1)

    @piece
    def brow_guard(m):
        arc(m,.176,-1.18,1.18,.218,.041,.018,16,.013)

    @piece
    def visor_guard(m):
        arc(m,.187,-1.12,1.12,.218,.022,.009,16,.013)

    @piece
    def harness(m):
        for s in (-1,1):
            box(m,s*.154,.237,0,.085,.449,.353,bevel=.024,seg=2)
            box(m,s*.104,.113,.19,.132,.126,.062,bevel=.016,seg=1)
        box(m,0,.238,-.173,.341,.319,.047,bevel=.018)

    @piece
    def cuirass(m):
        plate(m,[(-.203,.365),(-.144,.428),(-.071,.396),(.071,.396),(.144,.428),(.203,.365),
                 (.179,.238),(.068,.175),(-.068,.175),(-.179,.238)],.066,.183,.014)
        box(m,0,.249,-.198,.275,.216,.043,bevel=.018)
        for s in (-1,1):
            box(m,s*.101,.135,.218,.123,.052,.017,bevel=.007,seg=1)

    @piece
    def reflectors(m):
        for s in (-1,1):
            plate(m,[(s*.02,.29),(s*.159,.355),(s*.159,.31),(s*.02,.247)],.013,.218,.003)
            box(m,s*.101,.136,.228,.058,.02,.009,bevel=.003,seg=1)
        for y in (.194,.251,.308):
            box(m,0,y,-.221,.198,.023,.012,bevel=.005,seg=1)

    @piece
    def goggles(m):
        arc(m,.15,1.04,math.tau-1.04,.165,.036,.013,22)
        box(m,0,.166,.142,.254,.028,.044,bevel=.01,seg=1)
        for s in (-1,1):
            cyl(m,s*.064,.165,.153,.06,.06,.051,seg=18,axis='z',bevel=.009,bseg=1)

    @piece
    def optics(m):
        for s in (-1,1):
            cyl(m,s*.064,.165,.18,.044,.044,.012,seg=18,axis='z',bevel=.003,bseg=1)

    @piece
    def shades(m):
        arc(m,.15,-1.36,1.36,.167,.067,.016,18,.012)

    @piece
    def bandana(m):
        arc(m,.164,-1.78,1.78,.222,.043,.016,22,.005)
        for x in (-.141,-.095):
            lock(m,[(x,.217,-.071,.02,.017),(x-.031,.212,-.141,.023,.018),
                    (x-.065,.175,-.205,.011,.006)])

    @piece
    def charge(m):
        for s in (-1,1):
            plate(m,[(s*.19,.39),(s*.118,.382),(s*.043,.262),(s*.115,.193),
                     (s*.092,.085),(s*.169,.217),(s*.11,.284)],.024,.16,.005)
        cyl(m,0,.264,.172,.054,.054,.047,seg=16,axis='z',bevel=.007,bseg=1)

    # The shield's origin is the hand socket. The upper opening remains see-through.
    @piece
    def guard_rim(m):
        plate(m,[(-.195,.235),(.524,.235),(.524,-.342),(.398,-.545),(-.075,-.545),(-.195,-.342)],.073,.168,.017)
        plate(m,[(-.195,.484),(.524,.484),(.524,.529),(.44,.594),(-.109,.594),(-.195,.529)],.077,.168,.014)
        for x in (-.156,.485):
            box(m,x,.357,.167,.083,.298,.071,bevel=.012)
        for x, k in ((-.21,-1),(.54,1)):
            box(m,x,.055,.132,.079,.856,.136,bevel=.021,ry=k*.39)
        # Grip sits through the C-clip. Two mounting blocks connect it to the face.
        cyl(m,0,0,0,.031,.031,.247,seg=14,axis='x',bevel=.005,bseg=1)
        for x in (-.105,.105):
            box(m,x,0,.07,.038,.102,.183,bevel=.013,seg=1)

    @piece
    def guard_shell(m):
        plate(m,[(-.151,.176),(.48,.176),(.48,-.304),(.361,-.486),(-.037,-.486),(-.151,-.304)],.049,.211,.012)
        for x in (-.149,.48):
            box(m,x,.36,.21,.037,.27,.028,bevel=.006,seg=1)
        for y in (.227,.485):
            box(m,.164,y,.21,.658,.037,.028,bevel=.007,seg=1)
        for x in (-.115,.442):
            for y in (.156,-.288):
                cyl(m,x,y,.238,.023,.023,.012,seg=10,axis='z',bevel=.003,bseg=1)

    @piece
    def guard_signal(m):
        for y in (.016,-.137):
            plate(m,[(-.055,y+.057),(.162,y-.029),(.38,y+.057),(.38,y-.017),(.162,y-.11),(-.055,y-.017)],.014,.24,.004)
        box(m,.164,.544,.209,.344,.032,.014,bevel=.005,seg=1)
        for x in (-.215,.545):
            for y in (.279,-.19):
                box(m,x,y,.211,.052,.122,.014,bevel=.005,seg=1)

    @piece
    def guard_window(m):
        box(m,.164,.359,.175,.573,.258,.018,bevel=.007,seg=1)

    objects, _ = build_all(parts)
    export_parts(objects, 'figure_gear')


def run():
    figure_gear()
    if '--figures-only' in sys.argv: return
    for n, f in MODELS.items():
        clear(); p = f(); export([p.done()], os.path.join(OUT, n + '.glb'))
    print('done', len(MODELS))
if __name__ == '__main__': run()
