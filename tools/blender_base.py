# The player's base: a converted warehouse, modelled in Blender (bpy). Exterior + interior shell + furniture.
# usage: python tools/blender_base.py OUT_DIR   -> warehouse_ext.glb wh_shell.glb wh_console.glb wh_chair.glb wh_bench.glb wh_lockers.glb wh_lamp.glb wh_suitstand.glb
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
import blender_city as bc
from blender_city import MB, box_faces, export, clear, material, save_tex, tn, tex_concrete, rng, OUT
def tex_corrugated(n=512):
    g = tn(n, 2.0); x = np.arange(n); stripe = 0.5 + 0.5 * np.sin(x / n * 2 * np.pi * 16)[None, :]
    v = 0.42 + 0.14 * stripe + 0.1 * g; rust = np.clip(tn(n, 3.0) - 0.62, 0, 1) * 0.5
    img = np.dstack([v * 0.82 + rust * 0.35, v * 0.88 + rust * 0.12, v * 0.95 - rust * 0.1]); return save_tex('corrugated_bc', img)
def tex_steel(n=256):
    g = tn(n, 1.6); v = 0.18 + 0.14 * g; return save_tex('steel_bc', np.dstack([v, v * 1.02, v * 1.06]))
def tex_floor(n=512):
    g = tn(n, 2.4); v = 0.34 + 0.12 * g; img = np.dstack([v, v, v * 0.97]); s = n // 4
    for k in range(4): img[k * s:k * s + 2, :] *= 0.6; img[:, k * s:k * s + 2] *= 0.6
    return save_tex('wfloor_bc', img)
def tex_screen(n=256):
    img = np.zeros((n, n, 3), np.float32); img[:] = (0.02, 0.07, 0.1)
    for i in range(14):
        y = int(rng.integers(8, n - 8)); x0 = int(rng.integers(6, n // 2)); w = int(rng.integers(30, n - x0 - 6)); img[y:y + 4, x0:x0 + w] = (0.1, 0.75, 0.95) if i % 3 else (0.9, 0.6, 0.15)
    xs = np.arange(n); ys = 0.5 + 0.35 * np.sin(xs / 14.0) * np.cos(xs / 37.0); img[(ys * 60 + 170).astype(int).clip(0, n - 1), xs] = (0.3, 1, 0.8); img[160:166, :] += 0.1
    return save_tex('screen_bc', img)
def emat(name, texfn, strength=1.6):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; t = nt.nodes.new('ShaderNodeTexImage'); t.image = texfn()
    nt.links.new(t.outputs['Color'], b.inputs['Base Color']); nt.links.new(t.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = strength; b.inputs['Roughness'].default_value = 0.3; return m
def flat(name, rgb, rough=0.6, metal=0.0, emit=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*rgb, 1); b.inputs['Emission Strength'].default_value = emit
    return m
def bar(mb, p0, p1, t, mi=0):
    """rectangular bar between two points (any orientation)."""
    p0 = np.array(p0, float); p1 = np.array(p1, float); d = p1 - p0; d /= np.linalg.norm(d); up = np.array([0, 1, 0.]) if abs(d[1]) < 0.9 else np.array([1, 0, 0.])
    a = np.cross(d, up); a /= np.linalg.norm(a); b = np.cross(d, a); h = t / 2; c = [p0 + a * h + b * h, p0 - a * h + b * h, p0 - a * h - b * h, p0 + a * h - b * h]; e = [q + (p1 - p0) for q in c]
    for i in range(4):
        j = (i + 1) % 4; mid = (c[i] + c[j]) / 2 - p0; mb.quad([c[i], c[j], e[j], e[i]], tuple(mid), None, None, mi)
    mb.quad(c, tuple(-d), None, None, mi); mb.quad(e, tuple(d), None, None, mi)
def bx(mb, cx, y0, cz, w, h, d, mi=0, uvs=2.0, skip=(), col=None): box_faces(mb, (cx - w / 2, y0, cz - d / 2), (cx + w / 2, y0 + h, cz + d / 2), mi, uvs, col, skip)
def new_scene(): clear()

def warehouse_ext():
    mb = MB('warehouse_ext'); W, D, H = 40.0, 34.0, 11.0; hx, hz = W / 2, D / 2
    # materials: 0 corrugated, 1 concrete, 2 dark steel, 3 glass(emissive), 4 yellow, 5 neon cyan
    # walls (0.3 thick) + vertical ribs
    for (cx, cz, w, d) in ((0, -hz + .15, W, .3), (0, hz - .15, W, .3), (-hx + .15, 0, .3, D), (hx - .15, 0, .3, D)): bx(mb, cx, 1.0, cz, w, H - 1.0, d, 0, 3.0, skip=('-y',))
    for i in range(16):
        x = -hx + 1.25 + i * 2.5
        for sz in (-1, 1): bx(mb, x, 1.0, sz * (hz + 0.06), 0.25, H - 1.6, 0.12, 0, 3.0, skip=('-y', '+y'))
    for i in range(14):
        z = -hz + 1.2 + i * 2.4
        for sx in (-1, 1): bx(mb, sx * (hx + 0.06), 1.0, z, 0.12, H - 1.6, 0.25, 0, 3.0, skip=('-y', '+y'))
    bx(mb, 0, 0, 0, W + 0.4, 1.0, D + 0.4, 1, 3.0, skip=('-y', '+y'))                      # concrete plinth ring (hollow look via thin walls above)
    bx(mb, 0, H, 0, W + 0.5, 0.25, D + 0.5, 1, 3.0); bx(mb, 0, H - 0.6, 0, W + 0.9, 0.6, D + 0.9, 1, 3.0, skip=('+y',))   # roof slab + eave band
    for sx in (-1, 1): bx(mb, sx * (hx + 0.2), H + 0.25, 0, 0.4, 0.9, D + 0.5, 1, 3.0)
    for sz in (-1, 1): bx(mb, 0, H + 0.25, sz * (hz + 0.2), W + 0.5, 0.9, 0.4, 1, 3.0)   # parapet
    # front (z = -hz): roller door 7x5.5 at x=-8, slats, frame bumpers, canopy, personnel door at +6, sign
    fz = -hz - 0.15
    bx(mb, -8, 0, fz, 7.8, 6.0, 0.35, 4, 3.0, skip=('-y',)); bx(mb, -8, 0, fz - 0.05, 7.0, 5.5, 0.3, 2, 2.0, skip=('-y',))
    for i in range(11): bx(mb, -8, 0.25 + i * 0.5, fz - 0.24, 7.0, 0.08, 0.06, 2, 2.0)
    for sx in (-4.2, 4.2): bx(mb, -8 + sx, 0, fz - 0.4, 0.4, 1.2, 0.4, 4, 2.0)
    bx(mb, -8, 6.0, fz - 1.3, 9.0, 0.22, 3.0, 2, 2.0)
    for sx in (-4.2, 4.2): bar(mb, (-8 + sx, 6.0, fz - 2.6), (-8 + sx, 0, fz - 2.6), 0.22, 2)
    bx(mb, 6, 0, fz - 0.15, 1.9, 2.6, 0.4, 2, 2.0, skip=('-y',)); bx(mb, 6, 0, fz - 0.36, 1.3, 2.3, 0.1, 2, 2.0)
    bx(mb, 6, 2.75, fz - 0.3, 1.6, 0.25, 0.3, 5, 2.0)                                   # neon over door
    for lx in (-14, -2, 6): bx(mb, lx, 6.4, fz - 0.35, 0.5, 0.3, 0.5, 5, 2.0)            # wall lamps
    sg = H - 2.6; bx(mb, 8.5, sg, fz - 0.12, 13.0, 2.2, 0.25, 2, 2.0)                    # sign board
    bx(mb, 8.5, sg + 0.15, fz - 0.28, 12.4, 0.12, 0.08, 5, 2.0); bx(mb, 8.5, sg + 1.93, fz - 0.28, 12.4, 0.12, 0.08, 5, 2.0)
    bolt = [(-0.9, 0.0), (0.3, 0.0), (-0.1, 0.85), (0.9, 0.85), (-0.5, 2.0), (-0.1, 1.15), (-0.9, 1.15)]  # lightning bolt (x,y) outline CCW-ish
    for i in range(len(bolt) - 1): pass
    pts = [(-0.6, 0.0), (0.45, 0.95), (0.0, 0.95), (0.75, 1.95), (-0.55, 0.85), (-0.05, 0.85)]
    z0, z1 = fz - 0.4, fz - 0.28; cx0, cy0 = 8.5, sg + 0.15
    for a, b in ((pts[0], pts[1]), (pts[1], pts[2]), (pts[2], pts[3]), (pts[3], pts[4]), (pts[4], pts[5]), (pts[5], pts[0])):
        bar(mb, (cx0 + a[0] * 0.9, cy0 + a[1] * 0.95, z0), (cx0 + b[0] * 0.9, cy0 + b[1] * 0.95, z0), 0.16, 5)
    for i in range(5): bx(mb, 3.4 + i * 1.0 + 0.0, sg + 0.55, fz - 0.4, 0.16, 1.1, 0.08, 5, 2.0); bx(mb, 12.5 - i * 1.0, sg + 0.55, fz - 0.4, 0.16, 1.1, 0.08, 5, 2.0)
    # clerestory windows on long sides + back, glass emissive
    for i in range(8):
        z = -hz + 3.2 + i * 4.0
        for sx in (-1, 1): bx(mb, sx * (hx + 0.1), 7.6, z, 0.12, 1.7, 2.6, 3, 1.0); bx(mb, sx * (hx + 0.14), 7.55, z, 0.08, 1.8, 2.8, 2, 2.0, skip=('-x', '+x'))
    # roof: skylights, hvac, vents, ladder
    for i in range(6): bx(mb, -15 + i * 6, H + 0.25, -4, 3.2, 0.5, 6, 3, 1.0)
    for x in (-12, 4, 16): bx(mb, x, H + 0.25, 9, 3, 1.5, 2.2, 2, 2.0)
    for x in (-16, 17): bx(mb, x, H + 0.25, 12, 0.9, 3.2, 0.9, 2, 2.0)
    bar(mb, (hx + 0.35, 0, hz - 4), (hx + 0.35, H + 1.1, hz - 4), 0.12, 2)
    # floodlight poles at both front corners
    for sx in (-1, 1): bar(mb, (sx * (hx + 1.5), 0, -hz - 1.5), (sx * (hx + 1.5), 8.5, -hz - 1.5), 0.25, 2); bx(mb, sx * (hx + 1.5), 8.4, -hz - 1.9, 1.2, 0.5, 0.5, 5, 1.0)
    return mb.build([material('wh_corr', tex_corrugated, 0.6, 0.4), material('wh_conc', tex_concrete, 0.9), material('wh_steel', tex_steel, 0.45, 0.7), emat('wh_glass', tex_screen, 0.9), flat('wh_yellow', (0.9, 0.7, 0.05), 0.5), flat('wh_neon', (0.2, 0.85, 1.0), 0.3, 0, 6.0)])

def wh_shell():
    """interior shell: concrete floor with painted lanes, corrugated walls, roof trusses and purlins. Interior size 44x34x8 (centered)."""
    mb = MB('wh_shell'); W, D, H = 43.4, 33.4, 8.0; hx, hz = W / 2, D / 2
    bx(mb, 0, 0.0, 0, W, 0.05, D, 0, 3.0, skip=('-y',))
    for z in (-6, 6): bx(mb, 0, 0.06, z, W - 4, 0.02, 0.2, 4, 2.0, skip=('-y',))
    for x in (-10, 10): bx(mb, x, 0.06, 0, 0.2, 0.02, D - 4, 4, 2.0, skip=('-y',))
    for (cx, cz, w, d, o) in ((0, -hz, W, .1, (0, 0, 1)), (0, hz, W, .1, (0, 0, -1)), (-hx, 0, .1, D, (1, 0, 0)), (hx, 0, .1, D, (-1, 0, 0))): bx(mb, cx, 0, cz, w, H, d, 1, 3.0, skip=('-y', '+y'))
    for i in range(18):
        x = -hx + 1.2 + i * 2.5
        for sz in (-1, 1): bx(mb, x, 0.3, sz * (hz - 0.2), 0.3, H - 0.4, 0.25, 2, 3.0, skip=('-y', '+y'))
    for i in range(14):
        z = -hz + 1.2 + i * 2.4
        for sx in (-1, 1): bx(mb, sx * (hx - 0.2), 0.3, z, 0.25, H - 0.4, 0.3, 2, 3.0, skip=('-y', '+y'))
    for k in range(5):   # trusses along x at y~6.4..8 (low chord at 6.3)
        z = -hz + 2 + k * 7.2; yb = 6.2
        bar(mb, (-hx, yb, z), (hx, yb, z), 0.22, 2); bar(mb, (-hx, yb + 1.6, z), (0, H + 0.0, z), 0.2, 2); bar(mb, (0, H + 0.0, z), (hx, yb + 1.6, z), 0.2, 2)
        for i in range(8):
            x0 = -hx + i * (W / 8); x1 = x0 + W / 16; x2 = x0 + W / 8; bar(mb, (x0, yb, z), (x1, yb + 0.9 + 0.01 * i, z), 0.12, 2); bar(mb, (x1, yb + 0.9 + 0.01 * i, z), (x2, yb, z), 0.12, 2)
    for i in range(9): bar(mb, (-hx + 2 + i * 4.8, 7.0, -hz), (-hx + 2 + i * 4.8, 7.0, hz), 0.14, 2)
    return mb.build([material('wh_floor', tex_floor, 0.7), material('wh_corr', tex_corrugated, 0.6, 0.4), material('wh_steel', tex_steel, 0.45, 0.7), flat('wh_x', (1, 1, 1)), flat('wh_yellow', (0.9, 0.7, 0.05), 0.5)])

def wh_console():
    """monitor wall (6 screens), desk with 3 front monitors, keyboard, mug. Screens face +z; desk toward +z."""
    mb = MB('wh_console'); sm, steel, dark, neon = 0, 1, 2, 3
    for r in range(2):
        for c in range(3): bx(mb, -3.2 + c * 3.2, 1.5 + r * 1.75, 0.15, 3.0, 1.6, 0.12, sm, 1.0, skip=('-z',)); bx(mb, -3.2 + c * 3.2, 1.5 + r * 1.75 - 0.05, 0.08, 3.12, 1.7, 0.1, dark, 2.0)
    bx(mb, 0, 3.4, 0.1, 9.8, 0.1, 0.3, neon, 1.0); bx(mb, 0, 0.0, 0.1, 9.8, 1.4, 0.35, steel, 2.0)
    bx(mb, 0, 0.75, 1.5, 7.2, 0.08, 1.5, dark, 2.0)
    for sx in (-3.4, 3.4): bx(mb, sx, 0, 1.5, 0.12, 0.75, 1.3, steel, 2.0)
    for i in range(3): bx(mb, -2.2 + i * 2.2, 1.12, 1.05, 1.6, 0.9, 0.06, sm, 1.0, skip=('-z',)); bx(mb, -2.2 + i * 2.2, 0.83, 1.05, 0.5, 0.3, 0.2, dark, 2.0)
    bx(mb, 0, 0.83, 1.95, 1.2, 0.03, 0.4, dark, 2.0); bx(mb, 1.8, 0.83, 1.9, 0.5, 0.03, 0.4, steel, 2.0)
    mb2 = mb; bx(mb2, -2.9, 0.83, 1.7, 0.18, 0.2, 0.18, steel, 2.0)
    return mb.build([emat('wh_screen', tex_screen, 1.4), material('wh_steel', tex_steel, 0.45, 0.7), flat('wh_dark', (0.03, 0.03, 0.04), 0.5, 0.3), flat('wh_neon', (0.2, 0.85, 1.0), 0.3, 0, 5.0)])
def wh_chair():
    mb = MB('wh_chair'); m = 0
    for i in range(5):
        a = i * 2 * math.pi / 5; x, z = math.cos(a) * 0.32, math.sin(a) * 0.32; bar(mb, (0, 0.11, 0), (x, 0.09, z), 0.05, m); bx(mb, x, 0, z, 0.07, 0.08, 0.07, 1, 1.0)
    bar(mb, (0, 0.1, 0), (0, 0.45, 0), 0.07, 1); bx(mb, 0, 0.45, 0, 0.52, 0.09, 0.5, 2, 1.0); bx(mb, 0, 0.53, 0.02, 0.46, 0.05, 0.44, 2, 1.0)
    bx(mb, 0, 0.56, -0.25, 0.5, 0.62, 0.08, 2, 1.0); bx(mb, 0, 1.12, -0.26, 0.28, 0.16, 0.1, 2, 1.0)
    for sx in (-1, 1): bx(mb, sx * 0.29, 0.55, 0.0, 0.05, 0.05, 0.4, 0, 1.0); bar(mb, (sx * 0.29, 0.5, -0.05), (sx * 0.29, 0.62, -0.05), 0.04, 0)
    return mb.build([material('wh_steel', tex_steel, 0.45, 0.7), flat('wh_blk', (0.02, 0.02, 0.02), 0.8), flat('wh_chair_fab', (0.08, 0.1, 0.14), 0.9)])
def wh_bench():
    mb = MB('wh_bench'); bx(mb, 0, 0.85, 0, 3.2, 0.08, 0.9, 0, 1.0); bx(mb, 0, 0.12, 0, 3.0, 0.06, 0.8, 1, 1.0)
    for sx in (-1.4, 1.4):
        for sz in (-0.38, 0.38): bx(mb, sx, 0, sz, 0.08, 0.85, 0.08, 1, 1.0)
    bx(mb, 0, 1.2, -0.46, 3.2, 1.2, 0.05, 2, 1.0)
    for i in range(7): bar(mb, (-1.3 + i * 0.42, 1.0, -0.4), (-1.3 + i * 0.42, 1.6 + (i % 3) * 0.1, -0.4), 0.05, 1)
    bx(mb, 1.2, 0.93, 0.1, 0.25, 0.25, 0.2, 1, 1.0); bx(mb, -0.6, 0.93, 0.0, 0.6, 0.1, 0.35, 1, 1.0)
    return mb.build([material('wh_steel', tex_steel, 0.5, 0.6), flat('wh_red', (0.55, 0.08, 0.06), 0.5, 0.4), flat('wh_pegboard', (0.12, 0.12, 0.13), 0.8)])
def wh_lockers():
    mb = MB('wh_lockers')
    for i in range(6):
        x = -1.35 + i * 0.54; bx(mb, x, 0.1, 0, 0.5, 1.9, 0.5, 0, 1.0, skip=('-y',)); bx(mb, x, 1.6, 0.26, 0.38, 0.14, 0.02, 1, 1.0)
        for k in range(3): bx(mb, x, 1.62 + k * 0.03, 0.27, 0.3, 0.012, 0.01, 1, 1.0)
        bx(mb, x + 0.17, 1.0, 0.26, 0.03, 0.12, 0.04, 1, 1.0)
    bx(mb, 0, 0, 0, 3.4, 0.1, 0.55, 1, 1.0)
    return mb.build([material('wh_locker', tex_steel, 0.5, 0.6), flat('wh_dk', (0.02, 0.02, 0.025), 0.6)])
def wh_lamp():
    mb = MB('wh_lamp'); bar(mb, (0, 0, 0), (0, -1.6, 0), 0.04, 0)
    mb.quad([(-0.55, -1.6, -0.55), (0.55, -1.6, -0.55), (0.18, -1.2, -0.18), (-0.18, -1.2, -0.18)], (0, -1, -1), None, None, 0)
    bx(mb, 0, -1.9, 0, 0.5, 0.25, 0.5, 1, 1.0)
    bx(mb, 0, -1.62, 0, 0.5, 0.06, 0.5, 1, 1.0)
    return mb.build([material('wh_steel', tex_steel, 0.4, 0.7), flat('wh_bulb', (1.0, 0.85, 0.6), 0.2, 0, 8.0)])
def wh_suitstand():
    mb = MB('wh_suitstand'); bx(mb, 0, 0, 0, 1.0, 0.08, 1.0, 0, 1.0); bar(mb, (0, 0.08, 0), (0, 1.2, 0), 0.07, 0)
    bx(mb, 0, 1.2, 0, 0.5, 0.65, 0.28, 1, 1.0); bx(mb, 0, 1.85, 0, 0.14, 0.12, 0.14, 1, 1.0); bx(mb, 0, 1.97, 0, 0.2, 0.22, 0.22, 1, 1.0)
    for sx in (-1, 1): bar(mb, (sx * 0.3, 1.8, 0), (sx * 0.5, 1.35, 0.05), 0.1, 1)
    bx(mb, 0, 0.5, 0, 0.36, 0.7, 0.22, 1, 1.0); bx(mb, 0, 1.55, 0.15, 0.18, 0.18, 0.02, 2, 1.0)
    return mb.build([material('wh_steel', tex_steel, 0.4, 0.7), flat('wh_suit', (0.07, 0.09, 0.14), 0.5, 0.3), flat('wh_neon', (0.2, 0.85, 1.0), 0.3, 0, 6.0)])
FUN = [warehouse_ext, wh_shell, wh_console, wh_chair, wh_bench, wh_lockers, wh_lamp, wh_suitstand]
if __name__ == '__main__':
    for f in FUN:
        new_scene(); o = f(); export([o], os.path.join(OUT, f.__name__ + '.glb'))
    print('done', sorted(os.listdir(OUT)))
