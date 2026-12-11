# Original combat/gameplay models modelled in Blender (bpy): combat drone, enemy pistol, race/checkpoint gate.
# usage: python tools/blender_combat.py OUT_DIR
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blender_props as bp
from blender_props import PM, B, Y, R, S, TAU, clear, export, OUT
MODELS = {}
def model(f): MODELS[f.__name__] = f; return f
@model
def drone_unit():
    p = PM('drone_unit')  # front = +z, ~1.6 m across rotor tips
    S(p, 0, 0, 0, 0.42, 0.26, 0.5, 'dark', 20, 10)               # fuselage
    S(p, 0, 0.12, -0.05, 0.3, 0.2, 0.36, 'steel', 18, 8)          # top dome shell
    B(p, 0, -0.3, 0.0, 0.5, 0.08, 0.6, 'steel')                   # belly plate
    for sx in (-1, 1):
        B(p, sx * 0.4, -0.08, 0.1, 0.05, 0.18, 0.5, 'steel')      # side armour plates
        B(p, sx * 0.43, -0.02, 0.25, 0.02, 0.05, 0.2, 'amber')    # status strips
        R(p, (sx * 0.28, -0.28, 0.25), (sx * 0.5, -0.5, 0.3), 0.025, 'dark'); R(p, (sx * 0.28, -0.28, -0.25), (sx * 0.5, -0.5, -0.3), 0.025, 'dark')  # skid legs
        R(p, (sx * 0.5, -0.5, 0.45), (sx * 0.5, -0.5, -0.45), 0.03, 'dark')                                                           # skid rails
    # sensor eye: housing + glowing lens + lens ring
    Y(p, 0, -0.02, 0.4, 0.2, 0.16, 'dark', 20) if False else None
    S(p, 0, 0.0, 0.42, 0.22, 0.2, 0.14, 'dark', 16, 8); S(p, 0, 0.0, 0.5, 0.15, 0.15, 0.09, 'redled', 16, 8)
    R(p, (0, 0.2, 0.42), (0, 0.24, 0.1), 0.02, 'steel')
    # gun pod under the nose
    R(p, (0, -0.2, 0.2), (0, -0.2, 0.66), 0.045, 'dark', 10); R(p, (0, -0.2, 0.62), (0, -0.2, 0.72), 0.03, 'steel', 8); B(p, 0, -0.27, 0.1, 0.16, 0.1, 0.22, 'steel')
    # antenna + rear thruster glow
    R(p, (0.15, 0.3, -0.3), (0.2, 0.62, -0.45), 0.012, 'steel', 6); S(p, 0.2, 0.63, -0.45, 0.03, 0.03, 0.03, 'redled', 8, 4)
    S(p, 0, 0.02, -0.5, 0.12, 0.1, 0.05, 'neon', 12, 5)
    # four arms with motors, guard rings and rotors
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4; dx, dz = math.cos(a), math.sin(a); tx, tz = dx * 0.82, dz * 0.82
        R(p, (dx * 0.3, 0.02, dz * 0.3), (tx, 0.08, tz), 0.045, 'steel', 8); R(p, (dx * 0.3, -0.06, dz * 0.3), (tx, 0.04, tz), 0.03, 'dark', 6)
        Y(p, tx, 0.06, tz, 0.11, 0.12, 'dark', 14); Y(p, tx, 0.18, tz, 0.045, 0.04, 'steel', 10)
        for k in range(20):                                      # guard ring
            a0, a1 = k * TAU / 20, (k + 1) * TAU / 20
            R(p, (tx + math.cos(a0) * 0.3, 0.1, tz + math.sin(a0) * 0.3), (tx + math.cos(a1) * 0.3, 0.1, tz + math.sin(a1) * 0.3), 0.014, 'steel', 5)
        for b in (0, math.pi / 2):                               # rotor blades (thin)
            R(p, (tx + math.cos(b + a) * 0.27, 0.2, tz + math.sin(b + a) * 0.27), (tx - math.cos(b + a) * 0.27, 0.2, tz - math.sin(b + a) * 0.27), 0.018, 'rubber', 4)
        S(p, tx, 0.0, tz, 0.04, 0.03, 0.04, 'neon', 8, 4)        # underside thruster light
    return p
@model
def enemy_pistol():
    p = PM('enemy_pistol')  # barrel along +z, grip down; ~0.07 x 0.2 x 0.32 m, centred like the old box
    B(p, 0, 0.03, 0.0, 0.05, 0.065, 0.32, 'steel')                       # slide
    B(p, 0, 0.065, 0.0, 0.03, 0.012, 0.28, 'dark')                       # rib
    for z in (-0.06, -0.04, -0.02): B(p, 0.026, 0.03, z, 0.006, 0.05, 0.008, 'dark'); B(p, -0.026, 0.03, z, 0.006, 0.05, 0.008, 'dark')  # serrations
    B(p, 0, -0.01, 0.0, 0.045, 0.04, 0.24, 'dark')                       # frame
    R(p, (0, 0.03, 0.14), (0, 0.03, 0.2), 0.012, 'steel', 8)             # muzzle
    B(p, 0, 0.075, 0.16, 0.01, 0.018, 0.012, 'black'); B(p, 0, 0.075, -0.13, 0.025, 0.014, 0.014, 'black')  # sights
    # grip, slightly raked back, with mag base
    R(p, (0, -0.0, -0.08), (0, -0.17, -0.11), 0.027, 'black', 8); B(p, 0, -0.19, -0.12, 0.05, 0.02, 0.06, 'steel')
    for k in range(12):                                                  # trigger guard
        a0, a1 = math.pi + k * math.pi / 12, math.pi + (k + 1) * math.pi / 12
        R(p, (0, -0.02 + math.sin(a0) * 0.035, 0.03 + math.cos(a0) * 0.04), (0, -0.02 + math.sin(a1) * 0.035, 0.03 + math.cos(a1) * 0.04), 0.006, 'dark', 4)
    return p
@model
def race_gate():
    p = PM('race_gate')  # faces +z, centred on origin, outer radius ~5.35 (replaces the plain torus)
    N = 40
    for k in range(N):
        a0, a1 = k * TAU / N, (k + 1) * TAU / N
        R(p, (math.cos(a0) * 5, math.sin(a0) * 5, 0), (math.cos(a1) * 5, math.sin(a1) * 5, 0), 0.32, 'greenled', 8)       # main glowing ring
        R(p, (math.cos(a0) * 4.4, math.sin(a0) * 4.4, 0), (math.cos(a1) * 4.4, math.sin(a1) * 4.4, 0), 0.07, 'neon', 5)   # inner accent
    for k in range(8):                                                                                                     # structural brackets
        a = k * TAU / 8 + TAU / 16; c, s = math.cos(a), math.sin(a)
        R(p, (c * 4.75, s * 4.75, -0.4), (c * 5.25, s * 5.25, 0.4), 0.2, 'steel', 6); R(p, (c * 5.0, s * 5.0, -0.4), (c * 5.0, s * 5.0, 0.4), 0.12, 'dark', 6)
        R(p, (c * 5.3, s * 5.3, 0.0), (c * 5.7, s * 5.7, 0.0), 0.05, 'steel', 5)
    for k in range(4):                                                                                                     # arrow chevrons on the 4 axes
        a = k * TAU / 4; c, s = math.cos(a), math.sin(a); nx, ny = -s, c
        R(p, (c * 3.9 + nx * 0.4, s * 3.9 + ny * 0.4, 0), (c * 3.5, s * 3.5, 0), 0.06, 'greenled', 5); R(p, (c * 3.9 - nx * 0.4, s * 3.9 - ny * 0.4, 0), (c * 3.5, s * 3.5, 0), 0.06, 'greenled', 5)
    return p
def run():
    for n, f in MODELS.items():
        clear(); p = f(); export([p.done()], os.path.join(OUT, n + '.glb'))
    print('done', len(MODELS))
if __name__ == '__main__': run()
