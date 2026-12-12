# Original world/gameplay objects modelled in Blender (bpy): Field platforms, generators, anomaly orbs, shards, reactor cores/ring, creator stage, mountains.
# usage: python tools/blender_world.py OUT_DIR
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import blender_gear as bg
import blender_props as bp
from blender_props import PM, B, Y, R, S, TAU, clear, export, OUT
from blender_gear import ring
bp.PAL.update({'rockd': (0.12, 0.15, 0.14), 'rockl': (0.2, 0.24, 0.22), 'snow': (0.85, 0.88, 0.92), 'foot': (0.1, 0.18, 0.12)})
bp.EMIT.update({'e_orb': ((0.7, 0.5, 1.0), 4.0), 'e_orange2': ((1.0, 0.4, 0.15), 4.0)})
MODELS = {}
def model(f): MODELS[f.__name__] = f; return f
def plat(n, w):
    p = PM(n)  # centred on origin, slab 0.8 thick (y -0.4..0.4); top glow panels + edge trim + hanging pylon
    B(p, 0, -0.4, 0, w, 0.8, w, 'dark'); B(p, 0, 0.4, 0, w - 1.4, 0.03, w - 1.4, 'neon')
    for s in (-1, 1):
        B(p, s * (w / 2 - 0.15), 0.4, 0, 0.3, 0.05, w, 'neon'); B(p, 0, 0.4, s * (w / 2 - 0.15), w, 0.05, 0.3, 'neon')
        for t in (-1, 1): B(p, s * (w / 2 - 0.6), 0.45, t * (w / 2 - 0.6), 0.5, 0.15, 0.5, 'steel')
    k = max(1, int(w // 5))
    for i in range(k):
        x = (i - (k - 1) / 2) * (w - 3) / max(k - 1, 1) if k > 1 else 0
        B(p, x, 0.43, 0, 0.12, 0.02, w - 3, 'steel')
    Y(p, 0, -4.2, 0, 0.3, 3.4, 'steel', 8, w * 0.22); ring(p, (0, -0.45, 0), w * 0.36, 'neon', 'xz', 0.05, 24)
    return p
@model
def field_plat_8(): return plat('field_plat_8', 8)
@model
def field_plat_14(): return plat('field_plat_14', 14)
@model
def field_plat_22(): return plat('field_plat_22', 22)
@model
def field_plat_30(): return plat('field_plat_30', 30)
@model
def energy_generator():  # origin at base, 4 m tall, ~3 m wide
    p = PM('energy_generator')
    Y(p, 0, 0, 0, 1.6, 0.5, 'dark', 16); Y(p, 0, 0.5, 0, 1.35, 0.25, 'steel', 16)
    Y(p, 0, 0.75, 0, 0.95, 2.6, 'e_amber', 14, 0.8)
    for k in range(4): ring(p, (0, 1.0 + k * 0.6, 0), 1.05 - k * 0.04, 'steel', 'xz', 0.06, 20)
    for k in range(6): a = k * TAU / 6; R(p, (math.cos(a) * 1.15, 0.75, math.sin(a) * 1.15), (math.cos(a) * 1.0, 3.3, math.sin(a) * 1.0), 0.07, 'dark', 6)
    Y(p, 0, 3.35, 0, 0.9, 0.2, 'steel', 14); S(p, 0, 3.75, 0, 0.5, 0.45, 0.5, 'e_amber', 12, 6)
    for k in range(3): a = k * TAU / 3; R(p, (math.cos(a) * 0.9, 3.4, math.sin(a) * 0.9), (math.cos(a) * 0.35, 3.95, math.sin(a) * 0.35), 0.04, 'steel', 5)
    for s in (-1, 1): B(p, s * 1.3, 0.2, 0.9, 0.3, 0.3, 0.6, 'dark'); R(p, (s * 1.3, 0.35, 0.9), (s * 0.9, 1.0, 0.4), 0.06, 'dark', 5)
    return p
@model
def anomaly_orb():  # 0.8 radius, single emissive material
    p = PM('anomaly_orb')
    S(p, 0, 0, 0, 0.45, 0.45, 0.45, 'e_orb', 5, 3)
    for pl in ('xy', 'xz', 'yz'): ring(p, (0, 0, 0), 0.8, 'e_orb', pl, 0.035, 20)
    for k in range(6): a = k * TAU / 6; S(p, math.cos(a) * 0.8, 0, math.sin(a) * 0.8, 0.07, 0.07, 0.07, 'e_orb', 4, 2)
    return p
@model
def collect_shard():  # single emissive material (hundreds are placed)
    p = PM('collect_shard')
    S(p, 0, 0, 0, 0.26, 0.5, 0.26, 'neon', 6, 2)
    for s in (-1, 1): S(p, s * 0.42, 0.0, 0.0, 0.07, 0.15, 0.07, 'neon', 4, 2); S(p, 0, 0.0, s * 0.42, 0.07, 0.15, 0.07, 'neon', 4, 2)
    ring(p, (0, 0, 0), 0.42, 'neon', 'xz', 0.012, 16); return p
def core(n, glow):
    p = PM(n)
    S(p, 0, 0, 0, 1.2, 1.2, 1.2, glow, 5, 3); S(p, 0, 0, 0, 1.6, 1.6, 1.6, 'steel', 5, 3) if False else None
    for pl in ('xy', 'yz'): ring(p, (0, 0, 0), 1.65, 'steel', pl, 0.05, 28)
    for k in range(6): a = k * TAU / 6; S(p, math.cos(a) * 1.65, 0, math.sin(a) * 1.65, 0.1, 0.1, 0.1, glow, 4, 2)
    return p
@model
def reactor_core_blue(): return core('reactor_core_blue', 'neon')
@model
def reactor_core_orange(): return core('reactor_core_orange', 'e_orange2')
@model
def reactor_ring():  # radius 3.4 (replaces the plain torus), faces +z
    p = PM('reactor_ring'); N = 40
    for k in range(N):
        a0, a1 = k * TAU / N, (k + 1) * TAU / N
        R(p, (math.cos(a0) * 3.4, math.sin(a0) * 3.4, 0), (math.cos(a1) * 3.4, math.sin(a1) * 3.4, 0), 0.3, 'neon', 8)
    for k in range(12):
        a = k * TAU / 12; c, s = math.cos(a), math.sin(a); R(p, (c * 3.1, s * 3.1, -0.3), (c * 3.7, s * 3.7, 0.3), 0.14, 'steel', 6)
    return p
@model
def creator_stage():  # radius 1.6 stage, top at y=0
    p = PM('creator_stage')
    Y(p, 0, -0.18, 0, 1.7, 0.18, 'dark', 40); Y(p, 0, -0.04, 0, 1.55, 0.04, 'steel', 40)
    ring(p, (0, 0.01, 0), 1.52, 'neon', 'xz', 0.025, 48); ring(p, (0, 0.01, 0), 1.2, 'steel', 'xz', 0.012, 40)
    for k in range(8): a = k * TAU / 8; R(p, (math.cos(a) * 0.5, 0.005, math.sin(a) * 0.5), (math.cos(a) * 1.4, 0.005, math.sin(a) * 1.4), 0.008, 'steel', 4)
    for k in range(4): a = k * TAU / 4 + TAU / 8; B(p, math.cos(a) * 1.75, -0.18, math.sin(a) * 1.75, 0.2, 0.3, 0.2, 'steel'); S(p, math.cos(a) * 1.75, 0.15, math.sin(a) * 1.75, 0.06, 0.06, 0.06, 'neon', 6, 3)
    return p
@model
def mountain_ring():  # ring r 1750..3300 around the origin, ridged noise, rock bands + snow caps
    p = PM('mountain_ring'); rng = np.random.default_rng(11)
    NA, NR = 480, 14; ph = rng.uniform(0, TAU, 9)
    def H(a, f):
        base = math.sin(a * 7 + ph[0]) * 90 + math.sin(a * 17 + ph[1]) * 50 + math.sin(a * 3 + ph[2]) * 120 + 170
        ridge = (1 - abs(math.sin(a * 41 + ph[3] + f * 5))) ** 2 * 70 + (1 - abs(math.sin(a * 83 + ph[4] - f * 7))) ** 2 * 25
        env = math.sin(min(1.0, f * 2.2) * math.pi * 0.5) * (1.0 if f < 0.75 else max(0.0, 1 - (f - 0.75) * 3.0) ** 0.7)
        return (base + ridge) * env
    mats = ['foot', 'rockd', 'rockl', 'snow']
    P = np.zeros((NA + 1, NR + 1, 3))
    for i in range(NA + 1):
        a = i * TAU / NA
        for j in range(NR + 1):
            f = j / NR; r = 1750 + f * 1550; P[i, j] = (math.cos(a) * r, H(a, f), math.sin(a) * r)
    for i in range(NA):
        for j in range(NR):
            q = [P[i, j], P[i + 1, j], P[i + 1, j + 1], P[i, j + 1]]; y = sum(v[1] for v in q) / 4
            nrm = np.cross(q[1] - q[0], q[3] - q[0]); nrm = nrm / (np.linalg.norm(nrm) + 1e-9)
            if nrm[1] < 0: nrm = -nrm; q = q[::-1]
            m = 'snow' if y > 260 and nrm[1] > 0.55 else ('rockl' if y > 150 else ('rockd' if y > 50 else 'foot'))
            p.quad(q, tuple(nrm), None, None, p.m(m))
    return p
def run():
    for n, f in MODELS.items():
        clear(); p = f(); export([p.done()], os.path.join(OUT, n + '.glb'))
    print('done', len(MODELS))
if __name__ == '__main__': run()
