# Original props modelled in Blender (bpy), replacing the CC0 Poly Haven models. Same asset names/real-world sizes as before.
# usage: python tools/blender_props.py OUT_DIR
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
import blender_city as bc
from blender_city import MB, box_faces, export, clear, save_tex, tn, rng, OUT
from blender_base import bar, flat
TAU = math.pi * 2
# ---------------------------------------------------------------- textures / materials
def _t(fn):
    c = {}
    def w():
        if 'i' not in c: c['i'] = fn()
        return c['i']
    return w
def _mat(name, img, rough, metal=0.0, tint=(1, 1, 1)):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
    if tint != (1, 1, 1):
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1.0; mx.inputs[7].default_value = (*tint, 1)
        nt.links.new(t.outputs['Color'], mx.inputs[6]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    else: nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m
def _wood(n=256):
    g = tn(n, 2.0); y = np.arange(n)[:, None]; grain = 0.5 + 0.5 * np.sin(y / n * TAU * 22 + g * 5); v = 0.55 + 0.25 * grain + 0.1 * g
    return save_tex('p_wood', np.dstack([v * 0.78, v * 0.6, v * 0.4]))
def _fabric(n=256):
    x = np.arange(n); w = (np.sin(x[None, :] * 1.6) * np.sin(x[:, None] * 1.6)) * 0.08 + 0.7 + 0.15 * tn(n, 1.8); return save_tex('p_fabric', np.dstack([w, w, w]))
def _metal(n=256):
    g = tn(n, 1.5); x = np.arange(n); br = 0.5 + 0.5 * np.sin(x[None, :] * 0.7 + g * 4); v = 0.5 + 0.12 * br + 0.12 * g; return save_tex('p_metal', np.dstack([v, v * 1.02, v * 1.05]))
def _card(n=256):
    g = tn(n, 1.4); x = np.arange(n); fl = 0.04 * np.sin(x[None, :] * 0.35); v = 0.62 + 0.18 * g + fl; return save_tex('p_card', np.dstack([v * 0.9, v * 0.72, v * 0.5]))
def _tile(n=256):
    g = tn(n, 2.0); v = 0.82 + 0.1 * g; img = np.dstack([v, v, v]); s = n // 2; img[::s, :] *= 0.7; img[:, ::s] *= 0.7; return save_tex('p_tile', img)
TEX = {'wood': (_t(_wood), 0.7, 0.0), 'fabric': (_t(_fabric), 0.95, 0.0), 'metal': (_t(_metal), 0.45, 0.8), 'card': (_t(_card), 0.9, 0.0), 'tile': (_t(_tile), 0.5, 0.0)}
PAL = {'red': (0.62, 0.07, 0.06), 'yellow': (0.9, 0.7, 0.05), 'orange': (0.95, 0.35, 0.04), 'white': (0.85, 0.85, 0.83), 'black': (0.02, 0.02, 0.025), 'steel': (0.35, 0.37, 0.4), 'dark': (0.08, 0.08, 0.09),
       'green': (0.1, 0.32, 0.12), 'olive': (0.24, 0.27, 0.14), 'blue': (0.08, 0.18, 0.42), 'rubber': (0.03, 0.03, 0.03), 'grey': (0.4, 0.4, 0.42), 'brown': (0.28, 0.16, 0.08), 'cream': (0.78, 0.72, 0.6),
       'teal': (0.1, 0.4, 0.42), 'sofa': (0.22, 0.26, 0.34), 'leather': (0.3, 0.14, 0.08), 'plastic': (0.18, 0.3, 0.5), 'rust': (0.35, 0.16, 0.08), 'glass': (0.1, 0.2, 0.25), 'redp': (0.5, 0.05, 0.04)}
EMIT = {'bulb': ((1.0, 0.86, 0.6), 7.0), 'screen': ((0.3, 0.8, 1.0), 3.0), 'amber': ((1.0, 0.6, 0.1), 3.0), 'greenled': ((0.2, 1.0, 0.4), 4.0), 'neon': ((0.2, 0.85, 1.0), 5.0), 'redled': ((1.0, 0.1, 0.05), 4.0)}
_cache = {}
def M(name):
    if name in _cache: return _cache[name]
    if name in TEX: f, r, mt = TEX[name]; m = _mat('pm_' + name, f(), r, mt)
    elif name in EMIT: c, s = EMIT[name]; m = flat('pm_' + name, c, 0.3, 0, s)
    else: m = flat('pm_' + name, PAL[name], 0.55, 0.5 if name in ('steel', 'metal') else 0.05)
    _cache[name] = m; return m
class PM(MB):
    def __init__(s, name): super().__init__(name); s.names = []
    def m(s, n):
        if n not in s.names: s.names.append(n)
        return s.names.index(n)
    def done(s): return s.build([M(n) for n in s.names])
# ---------------------------------------------------------------- primitives
def B(p, cx, y0, cz, w, h, d, mat, uvs=1.0, skip=()): box_faces(p, (cx - w / 2, y0, cz - d / 2), (cx + w / 2, y0 + h, cz + d / 2), p.m(mat), uvs, None, skip)
def Y(p, cx, y0, cz, r, h, mat, seg=14, r2=None, cap=True, uvs=1.0):
    """vertical cylinder / cone frustum, y0..y0+h, r at bottom, r2 at top."""
    r2 = r if r2 is None else r2; mi = p.m(mat)
    for i in range(seg):
        a0, a1 = i * TAU / seg, (i + 1) * TAU / seg; am = (a0 + a1) / 2; q = [(cx + math.cos(a0) * r, y0, cz + math.sin(a0) * r), (cx + math.cos(a1) * r, y0, cz + math.sin(a1) * r), (cx + math.cos(a1) * r2, y0 + h, cz + math.sin(a1) * r2), (cx + math.cos(a0) * r2, y0 + h, cz + math.sin(a0) * r2)]
        p.quad(q, (math.cos(am), (r - r2) / max(h, 1e-6), math.sin(am)), [(i / seg * TAU * r / uvs, 0), ((i + 1) / seg * TAU * r / uvs, 0), ((i + 1) / seg * TAU * r / uvs, h / uvs), (i / seg * TAU * r / uvs, h / uvs)], None, mi)
    if cap:
        if r2 > 1e-4: p.quad([(cx + math.cos(i * TAU / seg) * r2, y0 + h, cz + math.sin(i * TAU / seg) * r2) for i in range(seg)], (0, 1, 0), [(math.cos(i * TAU / seg) * 0.5 + .5, math.sin(i * TAU / seg) * 0.5 + .5) for i in range(seg)], None, mi)
        if r > 1e-4: p.quad([(cx + math.cos(i * TAU / seg) * r, y0, cz + math.sin(i * TAU / seg) * r) for i in range(seg)], (0, -1, 0), [(math.cos(i * TAU / seg) * 0.5 + .5, math.sin(i * TAU / seg) * 0.5 + .5) for i in range(seg)], None, mi)
def R(p, a, b, r, mat, seg=10):
    """round rod between points a,b."""
    a = np.array(a, float); b = np.array(b, float); d = b - a; L = np.linalg.norm(d); d /= L; up = np.array([0, 1, 0.]) if abs(d[1]) < 0.9 else np.array([1, 0, 0.]); u = np.cross(d, up); u /= np.linalg.norm(u); v = np.cross(d, u); mi = p.m(mat)
    for i in range(seg):
        a0, a1 = i * TAU / seg, (i + 1) * TAU / seg; o0 = u * math.cos(a0) + v * math.sin(a0); o1 = u * math.cos(a1) + v * math.sin(a1)
        p.quad([a + o0 * r, a + o1 * r, b + o1 * r, b + o0 * r], tuple(o0 + o1), None, None, mi)
    p.quad([a + (u * math.cos(i * TAU / seg) + v * math.sin(i * TAU / seg)) * r for i in range(seg)], tuple(-d), None, None, mi)
    p.quad([b + (u * math.cos(i * TAU / seg) + v * math.sin(i * TAU / seg)) * r for i in range(seg)], tuple(d), None, None, mi)
def S(p, cx, cy, cz, rx, ry, rz, mat, seg=12, rings=6):
    """ellipsoid."""
    mi = p.m(mat)
    pt = lambda i, j: (cx + rx * math.sin(math.pi * j / rings) * math.cos(i * TAU / seg), cy + ry * math.cos(math.pi * j / rings), cz + rz * math.sin(math.pi * j / rings) * math.sin(i * TAU / seg))
    for j in range(rings):
        for i in range(seg):
            q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]; q = [x for k, x in enumerate(q) if k == 0 or np.linalg.norm(np.subtract(x, q[k - 1])) > 1e-6]
            if len(q) >= 3: c = np.mean(q, 0); p.quad(q, (c[0] - cx, (c[1] - cy), c[2] - cz), None, None, mi)
def T(p, x, y, z, w, d, mat, rr=0.0):  # table-top style slab
    B(p, x, y, z, w, d, 0.0, mat)
def legs(p, w, d, h, t, mat, y0=0.0, inset=0.04):
    for sx in (-1, 1):
        for sz in (-1, 1): B(p, sx * (w / 2 - inset - t / 2), y0, sz * (d / 2 - inset - t / 2), t, h, t, mat)
MODELS = {}
def model(f): MODELS[f.__name__] = f; return f
# ---------------------------------------------------------------- street props
@model
def traffic_cone():
    p = PM('traffic_cone'); B(p, 0, 0, 0, 0.4, 0.03, 0.4, 'rubber'); Y(p, 0, 0.03, 0, 0.15, 0.2, 'orange', 16, 0.11); Y(p, 0, 0.23, 0, 0.11, 0.1, 'white', 16, 0.085); Y(p, 0, 0.33, 0, 0.085, 0.35, 'orange', 16, 0.03); return p
def hydrant(name, col):
    p = PM(name); Y(p, 0, 0, 0, 0.15, 0.08, col, 14); Y(p, 0, 0.08, 0, 0.115, 0.5, col, 14); Y(p, 0, 0.55, 0, 0.13, 0.06, col, 14); S(p, 0, 0.61, 0, 0.12, 0.1, 0.12, col, 14, 5); Y(p, 0, 0.7, 0, 0.04, 0.1, 'steel', 8)
    for s in (-1, 1): R(p, (s * 0.1, 0.4, 0), (s * 0.2, 0.4, 0), 0.055, col); R(p, (s * 0.2, 0.4, 0), (s * 0.23, 0.4, 0), 0.07, 'steel')
    R(p, (0, 0.34, 0.1), (0, 0.34, 0.17), 0.065, col); R(p, (0, 0.34, 0.17), (0, 0.34, 0.2), 0.08, 'steel'); return p
@model
def fire_hydrant_a(): return hydrant('fire_hydrant_a', 'red')
@model
def fire_hydrant_b(): return hydrant('fire_hydrant_b', 'yellow')
def can(name, dome):
    p = PM(name); Y(p, 0, 0.04, 0, 0.26, 0.8, 'metal', 16, 0.28); Y(p, 0, 0, 0, 0.22, 0.04, 'dark', 16)
    for y in (0.18, 0.45, 0.7): Y(p, 0, y, 0, 0.285, 0.025, 'steel', 16)
    Y(p, 0, 0.84, 0, 0.3, 0.04, 'steel', 16)
    if dome: S(p, 0, 0.88, 0, 0.27, 0.1, 0.27, 'steel', 16, 4); Y(p, 0, 0.84, 0.0, 0.06, 0.0, 'dark', 6)
    else: Y(p, 0, 0.88, 0, 0.27, 0.03, 'dark', 16)
    return p
@model
def metal_trash_can_a(): return can('metal_trash_can_a', False)
@model
def metal_trash_can_b(): return can('metal_trash_can_b', True)
@model
def street_lamp_01():
    p = PM('street_lamp_01'); Y(p, 0, 0, 0, 0.19, 0.25, 'dark', 12, 0.14); Y(p, 0, 0.25, 0, 0.09, 3.2, 'dark', 12, 0.06); Y(p, 0, 0.1, 0, 0.15, 0.5, 'dark', 12, 0.1)
    R(p, (0, 3.35, 0), (0.1, 3.7, 0), 0.05, 'dark'); R(p, (0.1, 3.7, 0), (0.3, 3.78, 0), 0.04, 'dark'); B(p, 0.3, 3.62, 0, 0.55, 0.08, 0.28, 'dark'); B(p, 0.3, 3.7, 0, 0.5, 0.05, 0.26, 'steel'); B(p, 0.3, 3.58, 0, 0.42, 0.04, 0.2, 'bulb'); return p
@model
def painted_wooden_bench():
    p = PM('painted_wooden_bench')
    for sx in (-0.5, 0.5):
        R(p, (sx, 0, -0.2), (sx, 0.45, -0.2), 0.025, 'steel'); R(p, (sx, 0, 0.2), (sx, 0.45, 0.2), 0.025, 'steel'); R(p, (sx, 0.45, -0.22), (sx, 0.45, 0.2), 0.025, 'steel'); R(p, (sx, 0.45, -0.2), (sx, 0.89, -0.24), 0.025, 'steel'); R(p, (sx, 0.65, 0.2), (sx, 0.65, -0.22), 0.025, 'steel')
    for i in range(4): B(p, 0, 0.45, -0.18 + i * 0.12, 1.1, 0.04, 0.1, 'wood', 0.5)
    for i in range(3): B(p, 0, 0.55 + i * 0.12, -0.23 - i * 0.01, 1.1, 0.09, 0.03, 'wood', 0.5)
    return p
def drum(name, r, h, col, ribs, wood=False):
    p = PM(name); Y(p, 0, 0, 0, r * 0.96, h, col, 18, r * 0.96)
    for k in range(ribs): Y(p, 0, h * (k + 1) / (ribs + 1) - 0.015, 0, r * 1.015, 0.03, 'steel' if not wood else 'dark', 18)
    Y(p, 0, h, 0, r, 0.02, 'steel', 18); Y(p, 0, h + 0.02, 0, r * 0.3, 0.015, 'dark', 12); return p
@model
def barrel_03(): return drum('barrel_03', 0.32, 0.93, 'blue', 2)
@model
def Barrel_01(): return drum('Barrel_01', 0.28, 0.88, 'red', 3, True)
@model
def wooden_military_crate():
    p = PM('wooden_military_crate'); w, h, d = 1.24, 0.46, 0.52
    for i in range(4): B(p, 0, i * h / 4, 0, w, h / 4 - 0.01, d, 'olive', 0.8)
    for sx in (-1, 1): B(p, sx * (w / 2 - 0.05), 0, 0, 0.1, h, d + 0.02, 'wood', 0.5); R(p, (sx * 0.3, 0, d / 2 + 0.01), (sx * 0.5, h, d / 2 + 0.01), 0.015, 'dark')
    B(p, 0, h, 0, w + 0.02, 0.02, d + 0.02, 'olive'); return p
@model
def wooden_crate_01():
    p = PM('wooden_crate_01'); w, h, d = 0.82, 0.35, 0.4
    for i in range(5): B(p, 0, 0.005 + i * 0.07, 0, w, 0.055, d, 'wood', 0.4)
    for sx in (-1, 1):
        for sz in (-1, 1): B(p, sx * (w / 2 - 0.025), 0, sz * (d / 2 - 0.025), 0.05, h, 0.05, 'wood', 0.4)
    return p
@model
def plastic_crate_01():
    p = PM('plastic_crate_01'); w, h, d = 0.3, 0.26, 0.42; t = 0.02; B(p, 0, 0, 0, w, 0.02, d, 'plastic')
    for sx in (-1, 1): B(p, sx * (w / 2 - t / 2), 0, 0, t, h, d, 'plastic')
    for sz in (-1, 1): B(p, 0, 0, sz * (d / 2 - t / 2), w, h, t, 'plastic')
    B(p, 0, h - 0.03, 0, w + 0.03, 0.03, d + 0.03, 'plastic', 1, ('+y',)); return p
@model
def cardboard_box_01():
    p = PM('cardboard_box_01'); w, h, d = 0.38, 0.34, 0.52; B(p, 0, 0, 0, w, h - 0.02, d, 'card', 0.5); B(p, -w / 4, h - 0.02, 0, w / 2 - 0.01, 0.02, d, 'card', 0.5); B(p, w / 4, h - 0.02, 0, w / 2 - 0.01, 0.02, d, 'card', 0.5); B(p, 0, h - 0.019, 0, 0.06, 0.004, d + 0.002, 'cream'); return p
@model
def bollard():
    p = PM('bollard'); Y(p, 0, 0, 0, 0.11, 0.9, 'steel', 14); S(p, 0, 0.9, 0, 0.11, 0.07, 0.11, 'steel', 14, 4); Y(p, 0, 0.62, 0, 0.113, 0.1, 'yellow', 14); Y(p, 0, 0.0, 0, 0.13, 0.04, 'dark', 14); return p
@model
def parking_meter():
    p = PM('parking_meter'); Y(p, 0, 0, 0, 0.045, 1.05, 'steel', 10); B(p, 0, 0.0, 0, 0.18, 0.04, 0.18, 'dark'); B(p, 0, 1.0, 0, 0.19, 0.3, 0.13, 'steel'); S(p, 0, 1.3, 0, 0.095, 0.06, 0.065, 'steel', 12, 4); B(p, 0, 1.15, 0.067, 0.12, 0.08, 0.01, 'screen'); B(p, 0, 1.07, 0.067, 0.03, 0.05, 0.015, 'dark'); return p
@model
def news_box():
    p = PM('news_box'); B(p, 0, 0, 0, 0.44, 0.1, 0.4, 'dark'); B(p, 0, 0.1, 0, 0.5, 0.75, 0.45, 'blue', 0.6); B(p, 0, 0.85, 0, 0.52, 0.2, 0.46, 'blue'); B(p, 0, 0.5, 0.226, 0.34, 0.28, 0.01, 'glass'); B(p, 0, 0.3, 0.228, 0.1, 0.06, 0.02, 'steel'); B(p, 0, 0.9, 0.235, 0.3, 0.08, 0.01, 'white'); return p
@model
def trashbag():
    p = PM('trashbag'); S(p, 0, 0.27, 0, 0.26, 0.27, 0.23, 'black', 14, 8); S(p, 0.06, 0.52, 0, 0.1, 0.07, 0.09, 'black', 8, 4); Y(p, 0.02, 0.5, 0, 0.03, 0.08, 'black', 6, 0.015); return p
# ---------------------------------------------------------------- furniture
def sofa(name, w, h, d, col, arm=0.18, back=0.2, seats=2, seat_h=0.4):
    p = PM(name); B(p, 0, 0.08, 0, w, seat_h - 0.08, d, col, 0.5)
    for sx in (-1, 1): B(p, sx * (w / 2 - arm / 2), 0.08, 0, arm, h * 0.62, d, col, 0.5)
    B(p, 0, 0.08, -d / 2 + back / 2, w, h - 0.08, back, col, 0.5)
    sw = (w - 2 * arm) / seats
    for i in range(seats): B(p, -w / 2 + arm + sw * (i + 0.5), seat_h, 0.06, sw - 0.02, 0.12, d - back - 0.04, col, 0.5); B(p, -w / 2 + arm + sw * (i + 0.5), seat_h + 0.04, -d / 2 + back + 0.06, sw - 0.04, h - seat_h - 0.12, 0.12, col, 0.5)
    for sx in (-1, 1):
        for sz in (-1, 1): B(p, sx * (w / 2 - 0.08), 0, sz * (d / 2 - 0.08), 0.06, 0.08, 0.06, 'wood')
    return p
@model
def Sofa_01(): return sofa('Sofa_01', 1.58, 0.8, 0.66, 'fabric', 0.16, 0.16, 2)
@model
def sofa_02(): return sofa('sofa_02', 1.8, 0.71, 0.82, 'leather', 0.14, 0.2, 2, 0.36)
@model
def sofa_03(): return sofa('sofa_03', 2.72, 1.12, 0.92, 'sofa', 0.2, 0.24, 3, 0.44)
@model
def ArmChair_01():
    p = sofa('ArmChair_01', 0.84, 1.07, 0.76, 'fabric', 0.14, 0.2, 1, 0.42); return p
@model
def coffee_table_round_01():
    p = PM('coffee_table_round_01'); Y(p, 0, 0.44, 0, 0.65, 0.05, 'wood', 24); Y(p, 0, 0.42, 0, 0.6, 0.03, 'dark', 24)
    for i in range(3): a = i * TAU / 3 + 0.5; R(p, (math.cos(a) * 0.4, 0.0, math.sin(a) * 0.4), (math.cos(a) * 0.46, 0.43, math.sin(a) * 0.46), 0.03, 'steel')
    return p
@model
def dining_table():
    p = PM('dining_table'); B(p, 0, 0.82, 0, 2.26, 0.06, 1.4, 'wood', 0.8); B(p, 0, 0.74, 0, 2.1, 0.08, 1.24, 'wood', 0.8)
    for sx in (-1, 1):
        for sz in (-1, 1): B(p, sx * 1.0, 0, sz * 0.55, 0.1, 0.74, 0.1, 'wood', 0.5)
    return p
@model
def dining_chair_02():
    p = PM('dining_chair_02'); B(p, 0, 0.44, 0, 0.44, 0.05, 0.42, 'wood', 0.5)
    for sx in (-1, 1):
        B(p, sx * 0.19, 0, 0.17, 0.04, 0.44, 0.04, 'wood'); B(p, sx * 0.19, 0, -0.2, 0.04, 0.97, 0.04, 'wood')
    for i in range(3): B(p, 0, 0.62 + i * 0.12, -0.2, 0.36, 0.07, 0.03, 'wood', 0.4)
    B(p, 0, 0.2, 0.0, 0.36, 0.03, 0.03, 'wood'); return p
@model
def wooden_bookshelf_worn():
    p = PM('wooden_bookshelf_worn'); w, h, d = 1.38, 2.06, 0.58; B(p, 0, 0, 0, w, h, 0.03, 'wood', 0.8) if False else None
    for sx in (-1, 1): B(p, sx * (w / 2 - 0.02), 0, 0, 0.04, h, d, 'wood', 0.8)
    B(p, 0, 0, -d / 2 + 0.01, w, h, 0.02, 'wood', 0.8)
    for i in range(6): B(p, 0, 0.02 + i * 0.4, 0, w - 0.06, 0.03, d, 'wood', 0.8)
    B(p, 0, h - 0.03, 0, w + 0.04, 0.04, d + 0.04, 'wood', 0.8)
    cols = ['red', 'blue', 'green', 'brown', 'cream', 'orange', 'teal']
    for s in range(5):
        x = -w / 2 + 0.08
        k = 0
        while x < w / 2 - 0.14:
            bw = 0.04 + ((k * 7 + s * 3) % 5) * 0.012; bh = 0.24 + ((k * 3 + s) % 4) * 0.035
            if (k + s) % 7 != 3: B(p, x + bw / 2, 0.05 + s * 0.4, 0.02, bw, bh, 0.22, cols[(k + s * 2) % 7])
            x += bw + 0.004; k += 1
    return p
@model
def drawer_cabinet():
    p = PM('drawer_cabinet'); w, h, d = 1.14, 1.88, 0.5; B(p, 0, 0.1, 0, w, h - 0.1, d, 'wood', 0.8); B(p, 0, 0, 0, w - 0.1, 0.1, d - 0.08, 'dark')
    for i in range(5): y = 0.16 + i * 0.34; B(p, 0, y, d / 2 + 0.005, w - 0.08, 0.3, 0.02, 'wood', 0.8); B(p, 0, y + 0.13, d / 2 + 0.03, 0.22, 0.03, 0.03, 'steel')
    return p
@model
def metal_office_desk():
    p = PM('metal_office_desk'); w, h, d = 2.0, 0.79, 0.94; B(p, 0, h - 0.04, 0, w, 0.04, d, 'grey', 0.8)
    for sx in (-1, 1):
        B(p, sx * (w / 2 - 0.25), 0.04, 0, 0.5, h - 0.08, d - 0.06, 'steel', 0.8)
        for i in range(3): B(p, sx * (w / 2 - 0.25), 0.1 + i * 0.22, d / 2 - 0.02, 0.44, 0.19, 0.02, 'grey'); B(p, sx * (w / 2 - 0.25), 0.2 + i * 0.22, d / 2, 0.14, 0.02, 0.02, 'dark')
        B(p, sx * (w / 2 - 0.25), 0, 0, 0.5, 0.04, d - 0.1, 'dark')
    B(p, 0, 0.3, -d / 2 + 0.03, w - 1.0, 0.45, 0.02, 'grey'); return p
@model
def electric_stove():
    p = PM('electric_stove'); w, h, d = 0.5, 0.86, 0.64; B(p, 0, 0, 0, w, h - 0.04, d, 'white'); B(p, 0, h - 0.04, 0, w, 0.04, d, 'black')
    for sx in (-1, 1):
        for sz in (-1, 1): Y(p, sx * 0.12, h, sz * 0.15, 0.085, 0.012, 'dark', 14); Y(p, sx * 0.12, h + 0.012, sz * 0.15, 0.06, 0.006, 'redp', 14)
    B(p, 0, 0.12, d / 2 + 0.005, w - 0.08, 0.5, 0.02, 'glass'); R(p, (-0.2, 0.62, d / 2 + 0.04), (0.2, 0.62, d / 2 + 0.04), 0.012, 'steel')
    for i in range(4): Y(p, -0.16 + i * 0.107, 0.76, d / 2 + 0.01, 0.022, 0.02, 'steel', 8); return p
@model
def side_table_01():
    p = PM('side_table_01'); B(p, 0, 0.5, 0, 0.56, 0.04, 0.46, 'wood', 0.6); B(p, 0, 0.42, 0, 0.5, 0.08, 0.4, 'wood', 0.6)
    for sx in (-1, 1):
        for sz in (-1, 1): B(p, sx * 0.23, 0, sz * 0.18, 0.04, 0.44, 0.04, 'wood')
    return p
@model
def industrial_storage_cart():
    p = PM('industrial_storage_cart'); w, h, d = 1.6, 1.38, 1.1
    for sx in (-1, 1):
        for sz in (-1, 1): B(p, sx * (w / 2 - 0.03), 0.14, sz * (d / 2 - 0.03), 0.05, h - 0.14, 0.05, 'steel')
    for y in (0.2, 0.62, 1.04, 1.36): B(p, 0, y, 0, w, 0.03, d, 'steel', 0.6)
    for sx in (-1, 1):
        for sz in (-1, 1): Y(p, sx * 0.7, 0, sz * 0.45, 0.07, 0.07, 'rubber', 10); R(p, (sx * 0.7, 0.14, sz * 0.45), (sx * 0.7, 0.2, sz * 0.45), 0.02, 'dark')
    R(p, (-w / 2, 1.0, d / 2 - 0.05), (-w / 2, 1.3, d / 2 - 0.05), 0.02, 'steel'); R(p, (-w / 2, 1.3, d / 2 - 0.05), (-w / 2, 1.3, -d / 2 + 0.05), 0.02, 'steel'); R(p, (-w / 2, 1.3, -d / 2 + 0.05), (-w / 2, 1.0, -d / 2 + 0.05), 0.02, 'steel'); return p
@model
def tool_cart():
    p = PM('tool_cart'); w, h, d = 1.28, 0.97, 0.76; B(p, 0, 0.12, 0, w, h - 0.17, d, 'red'); B(p, 0, h - 0.05, 0, w + 0.04, 0.05, d + 0.04, 'steel')
    for i in range(5): B(p, 0, 0.16 + i * 0.15, d / 2 + 0.005, w - 0.1, 0.13, 0.02, 'redp'); B(p, 0, 0.2 + i * 0.15, d / 2 + 0.03, 0.5, 0.025, 0.03, 'steel')
    for sx in (-1, 1):
        for sz in (-1, 1): Y(p, sx * 0.55, 0, sz * 0.3, 0.06, 0.07, 'rubber', 10)
    R(p, (-0.5, 0.5, -d / 2 - 0.05), (0.5, 0.5, -d / 2 - 0.05), 0.02, 'steel'); return p
@model
def portable_welding_cart():
    p = PM('portable_welding_cart'); w, h, d = 0.84, 1.56, 0.66; B(p, 0, 0.1, 0.0, w, 0.04, d, 'steel'); B(p, 0, 0.14, 0.12, 0.7, 0.55, 0.38, 'red'); B(p, 0, 0.5, 0.15, 0.5, 0.05, 0.2, 'screen') if False else None
    Y(p, -0.2, 0.14, -0.18, 0.1, 1.2, 'steel', 12); Y(p, 0.15, 0.14, -0.18, 0.09, 1.1, 'green', 12); S(p, -0.2, 1.34, -0.18, 0.1, 0.07, 0.1, 'steel', 12, 4); S(p, 0.15, 1.24, -0.18, 0.09, 0.06, 0.09, 'green', 12, 4)
    R(p, (-0.35, 0.12, -0.3), (-0.35, 1.2, -0.3), 0.015, 'steel'); R(p, (-0.35, 1.2, -0.3), (-0.35, 1.2, 0.1), 0.015, 'steel')
    Y(p, 0.38, 0, 0.25, 0.1, 0.05, 'rubber', 10); Y(p, -0.38, 0, 0.25, 0.1, 0.05, 'rubber', 10); B(p, 0, 0.7, 0.33, 0.5, 0.2, 0.02, 'dark'); B(p, 0, 0.78, 0.35, 0.12, 0.06, 0.02, 'amber'); return p
@model
def plastic_monobloc_chair_01():
    p = PM('plastic_monobloc_chair_01'); B(p, 0, 0.44, 0.0, 0.52, 0.04, 0.5, 'white'); B(p, 0, 0.46, -0.24, 0.5, 0.42, 0.04, 'white')
    for sx in (-1, 1): B(p, sx * 0.26, 0.44, -0.0, 0.04, 0.1, 0.5, 'white'); R(p, (sx * 0.22, 0, 0.22), (sx * 0.22, 0.44, 0.2), 0.022, 'white'); R(p, (sx * 0.22, 0, -0.26), (sx * 0.22, 0.46, -0.24), 0.022, 'white')
    for i in range(3): B(p, -0.12 + i * 0.12, 0.6, -0.26, 0.05, 0.2, 0.01, 'grey'); return p
@model
def modern_wooden_cabinet():
    p = PM('modern_wooden_cabinet'); w, h, d = 2.44, 0.68, 0.52; B(p, 0, 0.12, 0, w, h - 0.12, d, 'wood', 1.0)
    for sx in (-1, 1): B(p, sx * (w / 2 - 0.1), 0, 0, 0.05, 0.12, d - 0.1, 'dark')
    for i in range(4): B(p, -w * 0.375 + i * w / 4, 0.14, d / 2 + 0.005, w / 4 - 0.03, h - 0.18, 0.02, 'wood', 0.5); B(p, -w * 0.375 + i * w / 4 + 0.08, 0.34, d / 2 + 0.03, 0.02, 0.18, 0.02, 'steel')
    return p
@model
def hand_truck():
    p = PM('hand_truck')
    for sx in (-1, 1): R(p, (sx * 0.22, 0.12, -0.1), (sx * 0.22, 1.4, -0.22), 0.016, 'steel')
    for y in (0.35, 0.7, 1.05, 1.38): R(p, (-0.22, y, -0.1 - (y - 0.12) * 0.09), (0.22, y, -0.1 - (y - 0.12) * 0.09), 0.014, 'steel')
    B(p, 0, 0.02, 0.1, 0.5, 0.02, 0.3, 'steel'); R(p, (-0.3, 1.3, -0.22), (0.3, 1.3, -0.22), 0.025, 'rubber')
    for sx in (-1, 1): Y(p, sx * 0.3, 0.0, -0.18, 0.12, 0.05, 'rubber', 14); R(p, (sx * 0.22, 0.12, -0.15), (sx * 0.3, 0.12, -0.18), 0.015, 'steel')
    return p
@model
def portable_searchlight():
    p = PM('portable_searchlight'); B(p, 0, 0, 0, 0.14, 0.04, 0.2, 'dark'); R(p, (0, 0.04, 0), (0, 0.12, 0), 0.015, 'steel'); Y(p, 0, 0.1, 0.0, 0.07, 0.07, 'dark', 12); R(p, (0, 0.14, 0.0), (0, 0.14, 0.12), 0.06, 'dark'); Y(p, 0, 0.12, 0, 0.0, 0.0, 'dark', 3) if False else None; B(p, 0, 0.11, 0.115, 0.1, 0.1, 0.02, 'bulb'); return p
@model
def barrel_stove():
    p = PM('barrel_stove'); Y(p, 0, 0.12, 0, 0.29, 0.6, 'rust', 16, 0.29)
    for k in (0.2, 0.5, 0.7): Y(p, 0, k, 0, 0.3, 0.03, 'dark', 16)
    for sx in (-1, 1):
        for sz in (-1, 1): R(p, (sx * 0.2, 0, sz * 0.2), (sx * 0.25, 0.14, sz * 0.25), 0.02, 'steel')
    B(p, 0, 0.28, 0.285, 0.18, 0.18, 0.02, 'dark'); B(p, 0, 0.3, 0.3, 0.1, 0.1, 0.01, 'amber'); R(p, (0.1, 0.72, 0), (0.1, 0.86, 0), 0.04, 'steel'); Y(p, 0, 0.72, 0, 0.27, 0.02, 'steel', 16); return p
@model
def portable_generator():
    p = PM('portable_generator'); w, h, d = 0.82, 0.58, 0.56
    for sx in (-1, 1):
        R(p, (sx * 0.38, 0.1, d / 2 - 0.04), (sx * 0.38, 0.5, d / 2 - 0.04), 0.018, 'steel'); R(p, (sx * 0.38, 0.1, -d / 2 + 0.04), (sx * 0.38, 0.5, -d / 2 + 0.04), 0.018, 'steel'); R(p, (sx * 0.38, 0.5, d / 2 - 0.04), (sx * 0.38, 0.5, -d / 2 + 0.04), 0.018, 'steel'); R(p, (sx * 0.38, 0.1, d / 2 - 0.04), (sx * 0.38, 0.1, -d / 2 + 0.04), 0.018, 'steel')
    B(p, -0.06, 0.12, 0, 0.58, 0.32, 0.46, 'red'); B(p, 0.3, 0.12, 0, 0.18, 0.3, 0.44, 'dark'); B(p, -0.06, 0.44, 0.0, 0.5, 0.1, 0.36, 'red'); Y(p, -0.2, 0.54, 0, 0.05, 0.03, 'black', 10)
    B(p, 0.3, 0.2, d / 2 + 0.01, 0.14, 0.12, 0.02, 'steel'); Y(p, 0.28, 0.22, d / 2 + 0.03, 0.02, 0.02, 'greenled', 8); Y(p, 0.33, 0.22, d / 2 + 0.03, 0.02, 0.02, 'redled', 8); Y(p, 0, 0, 0.3, 0.05, 0.05, 'rubber', 8); return p
@model
def wheelchair_01():
    p = PM('wheelchair_01')
    for sx in (-1, 1):
        x = sx * 0.4; R(p, (x, 0.3, 0.15), (x, 0.3, 1.0 - 0.45), 0.015, 'steel') if False else None
        R(p, (sx * 0.22, 0.46, -0.3), (sx * 0.22, 0.46, 0.3), 0.015, 'steel'); R(p, (sx * 0.22, 0.46, -0.3), (sx * 0.22, 1.0, -0.4), 0.015, 'steel'); R(p, (sx * 0.22, 1.0, -0.4), (sx * 0.22, 1.05, -0.5), 0.02, 'rubber'); R(p, (sx * 0.22, 0.65, -0.05), (sx * 0.22, 0.65, 0.2), 0.012, 'steel'); B(p, sx * 0.22, 0.65, 0.0, 0.05, 0.02, 0.3, 'dark')
        for a in range(0, 16, 1): pass
        R(p, (sx * 0.4, 0.3, -0.2), (sx * 0.22, 0.4, -0.2), 0.015, 'steel'); R(p, (sx * 0.22, 0.46, 0.3), (sx * 0.22, 0.1, 0.45), 0.015, 'steel'); R(p, (sx * 0.22, 0.1, 0.45), (sx * 0.22, 0.1, 0.52), 0.015, 'steel'); B(p, sx * 0.22, 0.04, 0.5, 0.12, 0.03, 0.14, 'dark')
        # big wheel as ring
        for i in range(18): a0, a1 = i * TAU / 18, (i + 1) * TAU / 18; R(p, (sx * 0.4, 0.3 + math.sin(a0) * 0.3, -0.2 + math.cos(a0) * 0.3), (sx * 0.4, 0.3 + math.sin(a1) * 0.3, -0.2 + math.cos(a1) * 0.3), 0.012, 'rubber', 6)
        for i in range(6): a = i * TAU / 12; R(p, (sx * 0.4, 0.3, -0.2), (sx * 0.4, 0.3 + math.sin(a) * 0.3, -0.2 + math.cos(a) * 0.3), 0.004, 'steel', 4)
        Y(p, sx * 0.4, 0.3, -0.2, 0.0, 0.0, 'steel', 3) if False else None
        # small front caster wheel
        for i in range(10): a0, a1 = i * TAU / 10, (i + 1) * TAU / 10; R(p, (sx * 0.22, 0.1 + math.sin(a0) * 0.08, 0.5 + math.cos(a0) * 0.08), (sx * 0.22, 0.1 + math.sin(a1) * 0.08, 0.5 + math.cos(a1) * 0.08), 0.015, 'rubber', 5)
    B(p, 0, 0.44, 0.0, 0.42, 0.04, 0.5, 'dark'); B(p, 0, 0.5, -0.38, 0.42, 0.5, 0.03, 'dark'); return p
@model
def desk_lamp_arm_01():
    p = PM('desk_lamp_arm_01'); Y(p, 0, 0, 0, 0.1, 0.03, 'dark', 14); R(p, (0, 0.03, 0), (0, 0.4, 0.05), 0.012, 'steel'); R(p, (0, 0.4, 0.05), (0, 0.75, -0.2), 0.012, 'steel'); Y(p, 0, 0.5, 0.0, 0.0, 0.0, 'steel', 3) if False else None
    S(p, 0, 0.8, -0.28, 0.1, 0.07, 0.12, 'dark', 12, 5); S(p, 0, 0.77, -0.3, 0.06, 0.03, 0.08, 'bulb', 10, 3); return p
def run():
    for n, f in MODELS.items():
        clear(); p = f(); export([p.done()], os.path.join(OUT, n + '.glb'))
    print('done', len(MODELS))
if __name__ == '__main__': run()
