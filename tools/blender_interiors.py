# Original interior models (furniture, floors, wall dressing) modelled in Blender via bpy.
# usage: python tools/blender_interiors.py OUT_DIR
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
import blender_props as bp
from blender_props import PM, B, Y, R, S, M, TEX, PAL, EMIT, TAU
from blender_city import tn, save_tex, export, clear, OUT
def _planks(n=256):
    g = tn(n, 2.0); y = np.arange(n)[:, None]; row = (y // (n // 8)) % 8; sh = ((row * 0.31) % 1.0) * 0.12; x = np.arange(n)[None, :]
    seam = ((y % (n // 8)) < 2) * 0.35 + (((x + row * 53) % (n // 2)) < 2) * 0.35; v = 0.5 + 0.22 * g + sh - seam * 0.5
    return save_tex('i_planks', np.dstack([v * 0.82, v * 0.6, v * 0.4]))
def _brick(n=256):
    g = tn(n, 1.6); y = np.arange(n)[:, None]; x = np.arange(n)[None, :]; h = n // 8; r = y // h; mort = ((y % h) < 3) | (((x + (r % 2) * (n // 8)) % (n // 4)) < 3); v = 0.45 + 0.25 * g
    img = np.dstack([v * 0.95, v * 0.45, v * 0.35]); img[mort] = (0.45, 0.44, 0.42); return save_tex('i_brick', img)
def _grate(n=256):
    g = tn(n, 1.4); x = np.arange(n)[None, :]; y = np.arange(n)[:, None]; hole = (((x % 32) > 8) & ((y % 32) > 8)); v = 0.28 + 0.1 * g; img = np.dstack([v, v * 1.02, v * 1.06]); img[hole] *= 0.25; return save_tex('i_grate', img)
def _plaster(n=256):
    g = tn(n, 2.4); v = 0.82 + 0.1 * g; return save_tex('i_plaster', np.dstack([v, v * 0.98, v * 0.93]))
def _conc(n=256):
    g = tn(n, 2.0) * 0.6 + tn(n, 0.8) * 0.4; v = 0.35 + 0.25 * g; return save_tex('i_conc', np.dstack([v, v, v * 1.03]))
def _lab(n=256):
    g = tn(n, 2.2); v = 0.86 + 0.06 * g; img = np.dstack([v, v * 1.01, v * 1.03]); s = n // 4; img[::s, :] *= 0.78; img[:, ::s] *= 0.78; return save_tex('i_lab', img)
for k, f in (('planks', _planks), ('brick', _brick), ('grate', _grate), ('plaster', _plaster), ('conc', _conc), ('lab', _lab)): TEX[k] = (bp._t(f), 0.75 if k != 'grate' else 0.5, 0.3 if k == 'grate' else 0.0)
PAL.update({'hazard': (0.9, 0.7, 0.04), 'teal2': (0.12, 0.45, 0.5), 'pipe': (0.28, 0.3, 0.33), 'cream2': (0.85, 0.82, 0.72), 'sheet': (0.88, 0.9, 0.92), 'mint': (0.35, 0.75, 0.65), 'panel': (0.2, 0.22, 0.26)})
def tint_tex(key, base, tint, rough=0.8, metal=0.0):
    def mk():
        im = TEX[base][0](); n = im.size[0]; arr = np.array(im.pixels[:], np.float32).reshape(n, n, 4)[..., :3] * np.array(tint, np.float32)
        return save_tex('t_' + key, arr)
    TEX[key] = (bp._t(mk), rough, metal)
tint_tex('apt_wall', 'plaster', (0.62, 0.58, 0.5)); tint_tex('apt_floor', 'planks', (0.8, 0.8, 0.8)); tint_tex('apt_ceil', 'plaster', (0.9, 0.9, 0.9))
tint_tex('hos_wall', 'plaster', (0.92, 0.97, 0.97)); tint_tex('hos_floor', 'tile', (0.8, 0.86, 0.88), 0.4); tint_tex('hos_ceil', 'tile', (0.95, 0.95, 0.95))
tint_tex('lab_wall', 'lab', (0.95, 0.97, 1.0)); tint_tex('lab_floor', 'lab', (0.85, 0.88, 0.92), 0.35); tint_tex('lab_ceil', 'lab', (0.8, 0.82, 0.86))
tint_tex('ug_wall', 'conc', (0.8, 0.8, 0.85)); tint_tex('ug_floor', 'conc', (0.55, 0.55, 0.6)); tint_tex('ug_ceil', 'conc', (0.5, 0.5, 0.55))
tint_tex('bs_wall', 'metal', (0.45, 0.5, 0.55), 0.5, 0.6); tint_tex('bs_floor', 'grate', (0.6, 0.65, 0.7), 0.5, 0.3); tint_tex('bs_ceil', 'conc', (0.3, 0.32, 0.36))
tint_tex('rn_wall', 'conc', (0.45, 0.45, 0.5)); tint_tex('rn_floor', 'conc', (0.4, 0.4, 0.42)); tint_tex('rn_ceil', 'conc', (0.35, 0.35, 0.38))
tint_tex('wh_wall', 'metal', (0.55, 0.6, 0.65), 0.55, 0.5); tint_tex('wh_floor', 'conc', (0.6, 0.62, 0.65)); tint_tex('wh_ceil', 'metal', (0.4, 0.42, 0.46), 0.6, 0.5)
MODELS = {}
def model(f): MODELS[f.__name__] = f; return f
def room(p, W, D, H, floor, wall_tex=None, skirt='dark', t=0.04):
    B(p, 0, 0.004, 0, W, 0.01, D, floor, 1.2); 
    for sx in (-1, 1): B(p, sx * (W / 2 - t / 2), 0.0, 0, t, 0.14, D, skirt)
    for sz in (-1, 1): B(p, 0, 0.0, sz * (D / 2 - t / 2), W, 0.14, t, skirt)
# ---------------------------------------------------------------- apartment
@model
def int_apartment():
    p = PM('int_apartment'); W, D, H = 18, 12, 4; room(p, W, D, H, 'planks', skirt='cream2')
    B(p, 0, 0.0, -D / 2 + 0.03, W, 1.0, 0.04, 'plaster'); B(p, 0, 1.0, -D / 2 + 0.03, W, 0.05, 0.05, 'cream2')
    B(p, 0, H - 0.1, 0, W, 0.1, D, 'plaster') if False else None
    for x in (-3, 3.5): B(p, x, 1.5, -D / 2 + 0.04, 1.1, 0.8, 0.03, 'dark'); B(p, x, 1.54, -D / 2 + 0.06, 1.0, 0.72, 0.02, 'teal')
    B(p, -W / 2 + 0.02, 0.0, 1, 0.06, 2.4 + 0.2, 6.3, 'cream2'); B(p, -W / 2 + 0.05, 0.9, 1, 0.02, 2.2, 6.0, 'glass'); R(p, (-W / 2 + 0.08, 0.9, 1), (-W / 2 + 0.08, 3.1, 1), 0.03, 'cream2')
    B(p, 0, 0.002, 0.5, 5, 0.012, 3.4, 'sofa', 0.5)  # rug
    B(p, 0, 0.002, 0.5, 4.8, 0.016, 3.2, 'brown', 0.5)
    return p
@model
def apt_bed():
    p = PM('apt_bed'); B(p, 0, 0.12, 0, 4, 0.3, 2.2, 'wood', 0.6); B(p, 0, 0.0, 0, 3.9, 0.12, 2.1, 'dark'); B(p, 0.1, 0.42, 0, 3.7, 0.26, 2.0, 'sheet', 0.5); B(p, 0.35, 0.6, 0, 3.3, 0.1, 2.06, 'blue', 0.5)
    B(p, -2.04, 0.0, 0, 0.1, 1.2, 2.2, 'wood', 0.6); S(p, -1.6, 0.74, -0.5, 0.35, 0.12, 0.28, 'white', 12, 5); S(p, -1.6, 0.74, 0.5, 0.35, 0.12, 0.28, 'white', 12, 5)
    return p
@model
def apt_wardrobe():
    p = PM('apt_wardrobe'); B(p, 0, 0.1, 0, 2.2, 2.5, 0.9, 'wood', 0.8); B(p, 0, 0.0, 0, 2.1, 0.1, 0.8, 'dark')
    for sx in (-0.55, 0.55): B(p, sx, 0.2, 0.455, 1.0, 2.3, 0.02, 'wood', 0.8); B(p, sx * 0.2 + sx * 0.0, 1.2, 0.48, 0.03, 0.3, 0.03, 'steel')
    return p
@model
def apt_tv():
    p = PM('apt_tv'); B(p, 0, 0.0, 0, 5, 0.9, 1.8, 'dark'); B(p, 0, 0.0, -0.9, 5, 0.9, 0.02, 'wood') if False else None
    for i in range(3): B(p, -1.6 + i * 1.6, 0.1, -0.905, 1.4, 0.7, 0.02, 'panel'); B(p, -1.6 + i * 1.6, 0.4, -0.92, 0.3, 0.03, 0.02, 'steel')
    B(p, 0, 0.9, 0.1, 3.6, 0.05, 0.4, 'dark'); B(p, 0, 1.0, 0.15, 3.6, 0.7, 0.1, 'black'); B(p, 0, 1.03, 0.095, 3.45, 0.64, 0.02, 'screen'); return p
@model
def apt_desk():
    p = PM('apt_desk'); B(p, 0, 0.74, 0, 2.4, 0.06, 1.2, 'wood', 0.8)
    for sx in (-1, 1):
        for sz in (-1, 1): B(p, sx * 1.1, 0.0, sz * 0.5, 0.08, 0.74, 0.08, 'wood')
    B(p, 0.8, 0.12, 0.0, 0.7, 0.58, 1.0, 'wood', 0.8)
    for i in range(3): B(p, 0.8, 0.16 + i * 0.18, 0.505, 0.62, 0.15, 0.02, 'cream2'); B(p, 0.8, 0.2 + i * 0.18, 0.525, 0.14, 0.02, 0.02, 'steel')
    B(p, -0.4, 0.8, 0, 0.5, 0.025, 0.36, 'black'); B(p, -0.4, 0.83, -0.18, 0.5, 0.3, 0.02, 'screen'); return p
# ---------------------------------------------------------------- hospital
@model
def int_hospital():
    p = PM('int_hospital'); W, D, H = 34, 22, 4; room(p, W, D, H, 'tile', skirt='teal2')
    for sz in (-1, 1): B(p, 0, 0.14, sz * (D / 2 - 0.03), W, 0.9, 0.03, 'teal2'); B(p, 0, 1.04, sz * (D / 2 - 0.04), W, 0.05, 0.05, 'white')
    for sx in (-1, 1): B(p, sx * (W / 2 - 0.03), 0.14, 0, 0.03, 0.9, D, 'teal2'); B(p, sx * (W / 2 - 0.04), 1.04, 0, 0.05, 0.05, D, 'white')
    for sz in (-1, 1): R(p, (-W / 2 + 1, 1.0, sz * (D / 2 - 0.2)), (W / 2 - 1, 1.0, sz * (D / 2 - 0.2)), 0.03, 'steel')
    for i in range(-3, 4):
        for j in (-1, 1): B(p, i * 4.5, 3.94, j * 6, 1.2, 0.05, 0.6, 'white')
    B(p, 12, 1.6, -D / 2 + 0.04, 2.4, 0.08, 0.02, 'greenled'); B(p, 0, 2.2, -D / 2 + 0.04, 6, 0.9, 0.02, 'white'); B(p, 0, 2.3, -D / 2 + 0.06, 5.6, 0.7, 0.02, 'teal2')
    return p
@model
def hosp_bed():
    p = PM('hosp_bed'); B(p, 0, 0.3, 0, 2.2, 0.15, 1.1, 'steel'); B(p, 0, 0.45, 0, 2.1, 0.25, 1.0, 'sheet', 0.5); B(p, 0.2, 0.62, 0, 1.6, 0.08, 1.04, 'mint', 0.5); S(p, -0.8, 0.74, 0, 0.3, 0.09, 0.26, 'white', 10, 4)
    for sx in (-1, 1):
        for sz in (-1, 1): R(p, (sx * 1.0, 0.04, sz * 0.45), (sx * 1.0, 0.3, sz * 0.45), 0.03, 'steel'); Y(p, sx * 1.0, 0.0, sz * 0.45, 0.05, 0.04, 'rubber', 8)
    for sx in (-1, 1): B(p, sx * 1.1, 0.5, 0, 0.05, 0.6, 1.06, 'steel'); R(p, (-0.9, 0.9, -0.52), (0.5, 0.9, -0.52), 0.015, 'steel')
    R(p, (1.4, 0.0, 0.0), (1.4, 1.4, 0), 0.02, 'steel'); R(p, (1.4, 1.4, 0), (1.15, 1.4, 0), 0.02, 'steel'); S(p, 1.15, 1.25, 0, 0.05, 0.12, 0.05, 'glass', 8, 4); return p
@model
def hosp_desk():
    p = PM('hosp_desk'); B(p, 0, 0.0, 0, 6, 1.0, 1.4, 'white'); B(p, 0, 1.0, 0, 6.1, 0.06, 1.5, 'steel'); B(p, 0, 0.1, 0.705, 5.8, 0.85, 0.02, 'teal2'); B(p, 0, 1.06, -0.5, 6, 0.4, 0.08, 'white')
    B(p, 1.5, 1.06, 0.3, 0.6, 0.02, 0.4, 'black'); B(p, 1.5, 1.2, 0.15, 0.6, 0.38, 0.02, 'screen'); B(p, -1.5, 1.06, 0.3, 0.6, 0.02, 0.4, 'black'); B(p, -1.5, 1.2, 0.15, 0.6, 0.38, 0.02, 'screen'); return p
@model
def hosp_partition():
    p = PM('hosp_partition'); B(p, 0, 0.0, 0, 0.15, 0.1, 12, 'steel'); B(p, 0, 0.1, 0, 0.04, 2.9, 12, 'glass'); 
    for i in range(7): B(p, 0, 0.0, -6 + i * 2, 0.15, 3.0, 0.08, 'steel')
    B(p, 0, 1.0, 0, 0.06, 0.8, 12, 'white'); return p
# ---------------------------------------------------------------- lab
@model
def int_lab():
    p = PM('int_lab'); W, D, H = 40, 30, 9; room(p, W, D, H, 'lab', skirt='steel')
    for sz in (-1, 1): B(p, 0, 0.14, sz * (D / 2 - 0.03), W, 2.0, 0.04, 'white'); B(p, 0, 2.14, sz * (D / 2 - 0.04), W, 0.05, 0.05, 'blue')
    for sx in (-1, 1): B(p, sx * (W / 2 - 0.03), 0.14, 0, 0.04, 2.0, D, 'white'); B(p, sx * (W / 2 - 0.04), 2.14, 0, 0.05, 0.05, D, 'blue')
    for x in range(-18, 19, 6):
        for sz in (-1, 1): B(p, x, 0.0, sz * (D / 2 - 0.2), 0.3, H, 0.2, 'steel')
    for sz in (-1, 1): B(p, 0, H - 0.5, sz * (D / 2 - 0.3), W, 0.15, 0.3, 'steel')
    for z in (-12, 0, 12): R(p, (-W / 2, H - 0.8, z), (W / 2, H - 0.8, z), 0.1, 'pipe')
    for r in (3.9, 4.0, 4.1): pass
    for i in range(48): a = i * TAU / 48; B(p, math.cos(a) * 6.2, 0.012, -2 + math.sin(a) * 6.2, 0.45, 0.01, 0.2, 'hazard' if i % 2 else 'black')
    return p
@model
def lab_console():
    p = PM('lab_console'); B(p, 0, 0.0, 0, 2.4, 0.9, 1.4, 'steel'); B(p, 0, 0.9, 0, 2.4, 0.06, 1.4, 'panel'); B(p, 0, 0.96, 0.2, 2.2, 0.02, 0.8, 'screen')
    B(p, 0, 1.0, -0.5, 2.3, 0.7, 0.06, 'dark'); B(p, 0, 1.05, -0.47, 2.1, 0.6, 0.02, 'screen')
    for i in range(6): B(p, -0.9 + i * 0.36, 0.97, 0.1, 0.2, 0.03, 0.1, 'greenled' if i % 2 else 'amber'); return p
@model
def lab_platform():
    p = PM('lab_platform'); B(p, 0, 0.0, 0, 10, 1.0, 10, 'white'); B(p, 0, 1.0, 0, 10.2, 0.05, 10.2, 'steel')
    for i in range(24): a = i * TAU / 24; B(p, math.cos(a) * 4.6, 1.056, math.sin(a) * 4.6, 0.5, 0.012, 0.25, 'neon' if i % 2 == 0 else 'steel')
    Y(p, 0, 1.05, 0, 1.6, 0.4, 'panel', 20, 1.4); return p
# ---------------------------------------------------------------- base / underground / ruin
@model
def int_base():
    p = PM('int_base'); W, D, H = 46, 34, 9; B(p, 0, 0.004, 0, W, 0.01, D, 'grate', 1.5)
    for sx in (-1, 1): B(p, sx * (W / 2 - 0.03), 0.0, 0, 0.06, 1.2, D, 'panel')
    for sz in (-1, 1): B(p, 0, 0.0, sz * (D / 2 - 0.03), W, 1.2, 0.06, 'panel')
    for i in range(0, 46, 2): B(p, -W / 2 + i + 1, 1.2, D / 2 - 0.04, 1.0, 0.18, 0.04, 'hazard' if (i // 2) % 2 else 'black'); B(p, -W / 2 + i + 1, 1.2, -D / 2 + 0.04, 1.0, 0.18, 0.04, 'hazard' if (i // 2) % 2 else 'black')
    for z in (-10, 0, 10): R(p, (-W / 2, H - 0.7, z), (W / 2, H - 0.7, z), 0.12, 'pipe')
    for i in range(36): a = i * TAU / 36; B(p, math.cos(a) * 12, 0.012, -2 + math.sin(a) * 9.6, 0.6, 0.01, 0.3, 'hazard' if i % 2 else 'black')
    return p
@model
def base_pillar():
    p = PM('base_pillar'); B(p, 0, 0.0, 0, 1.2, 4, 1.2, 'panel'); B(p, 0, 0.0, 0, 1.35, 0.3, 1.35, 'dark'); B(p, 0, 3.7, 0, 1.35, 0.3, 1.35, 'dark'); B(p, 0, 0.3, 0.605, 0.2, 3.4, 0.02, 'neon')
    for k in (0.9, 2.2): B(p, 0, k, 0, 1.28, 0.08, 1.28, 'hazard'); return p
@model
def int_underground():
    p = PM('int_underground'); W, D, H = 64, 20, 6; B(p, 0, 0.004, 0, W, 0.01, D, 'conc', 2.0)
    for sz in (-1, 1): B(p, 0, 0.0, sz * (D / 2 - 0.04), W, H, 0.06, 'brick', 1.0)
    for i in range(0, 64, 7):
        for sz in (-1, 1): B(p, -W / 2 + 3.5 + i, 0.0, sz * (D / 2 - 0.1), 0.6, H, 0.18, 'conc')
    for z in (-3, 5): R(p, (-W / 2, H - 0.5, z), (W / 2, H - 0.5, z), 0.1, 'pipe')
    for i in range(0, 64, 4): B(p, -W / 2 + 2 + i, H - 0.7, -D / 2 + 0.1, 0.5, 0.1, 0.12, 'amber')
    return p
@model
def ug_track():
    p = PM('ug_track'); L = 62
    for z in (-2, 2):
        B(p, 0, 0.0, z, L, 0.15, 0.2, 'rust')
    for i in range(int(L / 0.8)): B(p, -L / 2 + 0.4 + i * 0.8, 0.0, 0, 0.25, 0.06, 4.6, 'wood', 0.5)
    return p
@model
def ug_pillar():
    p = PM('ug_pillar'); B(p, 0, 0.0, 0, 0.8, 5.6, 0.8, 'conc'); B(p, 0, 0.0, 0, 0.95, 0.25, 0.95, 'dark'); B(p, 0, 5.2, 0, 0.95, 0.4, 0.95, 'dark'); B(p, 0, 1.2, 0, 0.84, 0.15, 0.84, 'hazard'); return p
@model
def int_ruinlab():
    p = PM('int_ruinlab'); W, D, H = 54, 34, 10; B(p, 0, 0.004, 0, W, 0.01, D, 'conc', 2.5)
    for sz in (-1, 1): B(p, 0, 0.0, sz * (D / 2 - 0.04), W, 3, 0.06, 'dark')
    for z in (-10, 2): R(p, (-W / 2, H - 1.2, z), (W / 2, H - 0.4, z), 0.12, 'pipe')
    for i in range(30):
        a = (i * 2.399) % TAU; r = 4 + (i * 1.7) % 18; x, zz = math.cos(a) * r, math.sin(a) * r * 0.6 - 3
        R(p, (x, 0.02, zz), (x + math.cos(a * 3) * 2.2, 0.02, zz + math.sin(a * 3) * 2.2), 0.04, 'black')
    for i in range(10): R(p, (-W / 2 + 4 + i * 5.2, H - 0.3, 5), (-W / 2 + 4 + i * 5.2 + 0.4, H - 3 - (i % 3), 5), 0.03, 'dark')
    return p
# ---------------------------------------------------------------- nexus stations (warehouse)
@model
def wh_station():
    p = PM('wh_station'); B(p, 0, 0.0, 0, 3.2, 1.0, 1.6, 'panel'); B(p, 0, 1.0, 0, 3.3, 0.06, 1.7, 'steel'); B(p, 0, 1.06, 0.2, 3.0, 0.02, 0.8, 'screen')
    B(p, 0, 1.0, -0.6, 3.0, 1.8, 0.1, 'dark'); B(p, 0, 1.15, -0.54, 2.8, 1.5, 0.02, 'neon'); B(p, 0, 0.0, 0.8, 3.2, 0.1, 0.1, 'steel'); return p
@model
def wh_corepod():
    p = PM('wh_corepod'); Y(p, 0, 0.0, 0, 2.6, 0.4, 'dark', 20, 2.4); Y(p, 0, 0.4, 0, 2.2, 3.8, 'panel', 20, 1.7); Y(p, 0, 4.2, 0, 1.9, 0.5, 'steel', 20, 2.1); Y(p, 0, 4.7, 0, 1.2, 0.3, 'dark', 20, 1.0)
    for i in range(8): a = i * TAU / 8; B(p, math.cos(a) * 2.0, 0.6, math.sin(a) * 2.0, 0.12, 3.0, 0.12, 'neon')
    return p
SHELLS = {'apartment': (18, 12, 4, 'apt', 5.0, 0), 'hospital': (34, 22, 4, 'hos', 6.0, 1), 'lab': (40, 30, 9, 'lab', 8.0, 1), 'ruinlab': (54, 34, 10, 'rn', 9.0, 1),
          'underground': (64, 20, 6, 'ug', 7.0, 0), 'base': (46, 34, 9, 'bs', 6.0, 1), 'nexus': (44, 34, 8, 'wh', 5.5, 0)}
def make_shell(name):
    W, D, H, k, pit, beams = SHELLS[name]; p = PM('shell_' + name); T = 0.6
    B(p, 0, -0.4, 0, W + 2 * T, 0.4, D + 2 * T, k + '_floor', 2.0)
    B(p, 0, H, 0, W + 2 * T, 0.5, D + 2 * T, k + '_ceil', 2.0)
    B(p, 0, 0.0, -D / 2 - T / 2, W + 2 * T, H, T, k + '_wall', 2.0, ('+y', '-y')); B(p, 0, 0.0, D / 2 + T / 2, W + 2 * T, H, T, k + '_wall', 2.0, ('+y', '-y'))
    B(p, -W / 2 - T / 2, 0.0, 0, T, H, D, k + '_wall', 2.0); B(p, W / 2 + T / 2, 0.0, 0, T, H, D, k + '_wall', 2.0)
    # wall ribs / pilasters
    n = max(2, int(W / pit))
    for i in range(n + 1):
        x = -W / 2 + i * W / n
        for sz in (-1, 1): B(p, x, 0.0, sz * (D / 2 - 0.1), 0.4, H, 0.2, k + '_wall', 1.0)
    m = max(2, int(D / pit))
    for i in range(m + 1):
        z = -D / 2 + i * D / m
        for sx in (-1, 1): B(p, sx * (W / 2 - 0.1), 0.0, z, 0.2, H, 0.4, k + '_wall', 1.0)
    # cornice
    for sz in (-1, 1): B(p, 0, H - 0.25, sz * (D / 2 - 0.08), W, 0.25, 0.16, k + '_ceil')
    for sx in (-1, 1): B(p, sx * (W / 2 - 0.08), H - 0.25, 0, 0.16, 0.25, D, k + '_ceil')
    # ceiling beams
    if beams:
        for i in range(m + 1): B(p, 0, H - 0.5, -D / 2 + i * D / m, W, 0.5, 0.35, k + '_ceil')
    else:
        for i in range(n + 1): B(p, -W / 2 + i * W / n, H - 0.3, 0, 0.3, 0.3, D, k + '_ceil')
    return p
for _n in SHELLS:
    MODELS['shell_' + _n] = (lambda n: (lambda: make_shell(n)))(_n)
def run():
    for n, f in MODELS.items():
        clear(); p = f(); export([p.done()], os.path.join(OUT, n + '.glb'))
    print('done', len(MODELS))
if __name__ == '__main__': run()
