# Meridian City kit modelled in Blender (bpy): road tiles + 9-slice building trim kits + gable roof.
# usage: python tools/blender_city.py OUT_DIR      (needs the `bpy` module, e.g. pip install bpy)
# Output GLBs (all geometry authored here with bmesh/from_pydata, base-colour textures baked with numpy):
#   road_straight.glb  road_cross.glb               -> road/sidewalk/curb/markings, draped on terrain at load
#   bk_*.glb                                        -> building shells + architectural trim (plinth, cornice, pilasters, fins, parapet ...)
#   roof_gable.glb                                  -> house roof with overhang, fascia, ridge cap
# Building kits are "9-slice": each vertex carries anchor fractions in COLOR_0 (r=a.x+.5, g=a.y, b=a.z+.5, a=trim flag)
# and is stored at a reference size SREF. The game moves it to  pos + a*(size - SREF), so cornices, plinths and fins keep
# their real-world size on any building footprint/height.
import bpy, bmesh, math, sys, os, json
import numpy as np
OUT = sys.argv[-1]; os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(11)
SREF = (30.0, 30.0, 30.0)

# ---------------------------------------------------------------- textures (tileable)
def tn(n, beta=2.0):
    w = rng.standard_normal((n, n)); fx = np.fft.fftfreq(n); f = np.sqrt(fx[:, None] ** 2 + fx[None, :] ** 2); f[0, 0] = 1.0
    a = np.real(np.fft.ifft2(np.fft.fft2(w) / f ** (beta / 2))); a = (a - a.min()) / (a.max() - a.min()); return a
def save_tex(name, img):
    n = img.shape[0]; im = bpy.data.images.new(name, n, n, alpha=False)
    rgba = np.ones((n, n, 4), np.float32); rgba[..., :3] = np.clip(img, 0, 1); im.pixels.foreach_set(rgba.ravel()); im.pack(); return im
PBR = {}  # base image name -> (normal image, roughness/metal image)
def save_data(name, img):
    n = img.shape[0]; im = bpy.data.images.new(name, n, n, alpha=False); im.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((n, n, 4), np.float32); rgba[..., :3] = np.clip(img, 0, 1); im.pixels.foreach_set(rgba.ravel()); im.pack(); return im
def register_pbr(base, height, rough, strength=6.0):
    """height / rough: float arrays in 0..1 (same size as the base colour map). Builds a tangent-space normal map and a roughness(G) map."""
    n = height.shape[0]; dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5 * n * 0.004 * strength; dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5 * n * 0.004 * strength
    nz = np.ones_like(height); l = np.sqrt(dx * dx + dy * dy + nz * nz); nm = np.stack([-dx / l * 0.5 + 0.5, -dy / l * 0.5 + 0.5, nz / l * 0.5 + 0.5], -1)
    orm = np.stack([np.ones_like(height), np.clip(rough, 0.05, 1), np.zeros_like(height)], -1)
    PBR[base.name] = (save_data(base.name + '_n', nm), save_data(base.name + '_orm', orm))
def _crack(h, rough, n, count, length):
    for _ in range(count):
        x, y = rng.integers(0, n), rng.integers(0, n); a = rng.uniform(0, 6.28)
        for _s in range(length):
            a += rng.normal(0, 0.35); x = (x + math.cos(a) * 1.5) % n; y = (y + math.sin(a) * 1.5) % n; xi, yi = int(x), int(y)
            for dx in (-1, 0, 1):
                h[(yi + dx) % n, xi] -= 0.35; rough[(yi + dx) % n, xi] = 0.95
def tex_asphalt(n=1024):
    g = 0.5 * tn(n, 2.6) + 0.3 * tn(n, 1.4) + 0.2 * tn(n, 0.5); v = 0.165 + 0.09 * g
    sp = rng.random((n, n)); v = v + (sp > 0.985) * 0.14 * rng.random((n, n)) - (sp < 0.012) * 0.03          # bright / dark aggregate
    h = 0.5 * g + 0.5 * (sp > 0.97) * rng.random((n, n)); rough = 0.78 + 0.16 * tn(n, 1.2) - 0.1
    # patched repairs: soft-edged darker, smoother areas (blurred masks so there are no hard rectangles)
    mk = np.zeros((n, n), np.float32)
    for _ in range(5):
        w, hh = rng.integers(n // 7, n // 3), rng.integers(n // 7, n // 3); x0, y0 = rng.integers(0, n - w), rng.integers(0, n - hh); mk[y0:y0 + hh, x0:x0 + w] = 1.0
    for _ in range(14): mk = (mk + np.roll(mk, 3, 0) + np.roll(mk, -3, 0) + np.roll(mk, 3, 1) + np.roll(mk, -3, 1)) / 5.0
    v *= 1 - 0.22 * mk; rough -= 0.1 * mk; h += 0.1 * mk
    # cracks
    hc = h.copy(); rc = rough.copy(); _crack(hc, rc, n, 7, 260); v = v * (1 - 0.5 * np.clip(h - hc, 0, 1)); h, rough = hc, rc
    # oil / stain drips: very dark and glossy
    st = np.clip(tn(n, 3.2) - 0.62, 0, 1) * 4.0; v = v - np.clip(st, 0, 1) * 0.07; rough = rough - np.clip(st, 0, 1) * 0.35
    # low-frequency wear / grime variation so the tile never reads as repeating
    v = v * (0.88 + 0.24 * tn(n, 3.6))
    img = save_tex('asphalt_bc', np.stack([v * 1.0, v * 1.01, v * 1.05], -1)); register_pbr(img, np.clip(h, 0, 1), rough, 5.0); return img
def tex_paver(n=512):
    img = np.zeros((n, n, 3), np.float32); s = n // 4; g = 0.6 * tn(n, 2.2) + 0.4 * tn(n, 0.8); h = np.zeros((n, n), np.float32); rough = 0.8 + 0.15 * tn(n, 1.0)
    for j in range(4):
        for i in range(4):
            t = 0.50 + 0.14 * rng.random(); img[j * s:(j + 1) * s, i * s:(i + 1) * s] = t; h[j * s:(j + 1) * s, i * s:(i + 1) * s] = 0.7 + 0.1 * rng.random()
    img *= (0.84 + 0.28 * g)[..., None]; img[..., 0] *= 1.0; img[..., 2] *= 0.96
    for k in range(4):
        img[k * s:k * s + 5, :] *= 0.45; img[:, k * s:k * s + 5] *= 0.45; h[k * s:k * s + 5, :] = 0.0; h[:, k * s:k * s + 5] = 0.0; rough[k * s:k * s + 5, :] = 1.0; rough[:, k * s:k * s + 5] = 1.0
    h += 0.12 * tn(n, 1.4); st = np.clip(tn(n, 3.0) - 0.6, 0, 1); img *= (1 - st * 0.35)[..., None]
    b = save_tex('paver_bc', img); register_pbr(b, np.clip(h, 0, 1), rough, 7.0); return b
def tex_concrete(n=1024):
    g = 0.6 * tn(n, 2.4) + 0.4 * tn(n, 0.9); v = 0.6 + 0.22 * g; v -= np.clip(tn(n, 3.0) - 0.6, 0, 1) * 0.16
    pit = rng.random((n, n)) > 0.992; v -= pit * 0.12; h = 0.45 * g + 0.4 * tn(n, 0.6) - pit * 0.5; rough = 0.86 + 0.1 * tn(n, 1.1) - np.clip(tn(n, 3.0) - 0.65, 0, 1) * 0.25
    s2 = n // 2; v[:3, :] *= 0.7; v[:, :3] *= 0.7; v[s2:s2 + 3, :] *= 0.8; v[:, s2:s2 + 3] *= 0.8; h[:3, :] -= 0.4; h[:, :3] -= 0.4; h[s2:s2 + 3, :] -= 0.3; h[:, s2:s2 + 3] -= 0.3  # expansion joints
    hc = np.clip(h, 0, 1).copy(); rc = rough.copy(); _crack(hc, rc, n, 3, 180); v = v * (1 - 0.35 * np.clip(np.clip(h, 0, 1) - hc, 0, 1))
    v = v * (0.9 + 0.2 * tn(n, 3.4))
    img = save_tex('concrete_bc', np.stack([v, v * 0.99, v * 0.96], -1)); register_pbr(img, hc, rc, 5.0); return img
def tex_shingle(n=256):
    img = np.zeros((n, n, 3), np.float32); row = n // 16; g = tn(n, 1.8)
    for r in range(16):
        off = (r % 2) * (n // 16)
        for c in range(8):
            x0 = (c * (n // 8) + off) % n; t = 0.72 + 0.2 * rng.random()
            xs = (np.arange(n // 8) + x0) % n; img[r * row:(r + 1) * row, xs] = t
        img[r * row + row - 3:(r + 1) * row, :] *= 0.55
    img *= (0.85 + 0.25 * g)[..., None]; return save_tex('shingle_bc', img)
TEX = {}
def material(name, texfn, rough, metal=0.0, vcol=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = texfn(); src = t.outputs['Color']
    if vcol:
        vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1.0
        nt.links.new(t.outputs['Color'], mx.inputs[6]); nt.links.new(vc.outputs['Color'], mx.inputs[7]); src = mx.outputs[2]
    nt.links.new(src, b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    pb = PBR.get(t.image.name)
    if pb:
        nm = nt.nodes.new('ShaderNodeNormalMap'); ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = pb[0]; nm.inputs['Strength'].default_value = 1.0; nt.links.new(ti.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
        ro = nt.nodes.new('ShaderNodeTexImage'); ro.image = pb[1]; sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(ro.outputs['Color'], sp.inputs['Color']); nt.links.new(sp.outputs['Green'], b.inputs['Roughness'])
    return m

# ---------------------------------------------------------------- mesh builder (game coords: x east, y up, z south)
def G(p): return (p[0], -p[2], p[1])  # game -> blender (Z up); glTF exporter maps back to y-up
class MB:
    def __init__(self, name): self.name = name; self.v = []; self.f = []; self.uv = []; self.col = []; self.mat = []; self.mats = []
    def quad(self, p, out, uv=None, col=None, mi=0, tri=False):
        p = [tuple(map(float, q)) for q in p]; n = np.cross(np.subtract(p[1], p[0]), np.subtract(p[2], p[0]))
        idx = list(range(len(p)))
        if np.dot(n, out) < 0: idx = idx[::-1]
        uv = uv or [(0, 0)] * len(p); col = col or [(1, 1, 1, 1)] * len(p)
        b = len(self.v)
        for i in idx: self.v.append(p[i]); self.uv.append(uv[i]); self.col.append(col[i])
        self.f.append(tuple(range(b, b + len(p)))); self.mat.append(mi)
    def build(self, mats):
        me = bpy.data.meshes.new(self.name); me.from_pydata([G(p) for p in self.v], [], self.f); me.update()
        for m in mats: me.materials.append(m)
        for pi, mi in zip(me.polygons, self.mat): pi.material_index = mi
        uvl = me.uv_layers.new(name='UVMap'); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        k = 0
        for poly in me.polygons:
            for li in poly.loop_indices:
                uvl.data[li].uv = self.uv[li]; ca.data[li].color = self.col[li]
        me.color_attributes.active_color = ca; me.update()
        o = bpy.data.objects.new(self.name, me); bpy.context.scene.collection.objects.link(o); return o
def export(objs, path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_image_format='JPEG', export_jpeg_quality=88)
    for extra in (dict(export_vertex_color='ACTIVE'), dict(export_active_vertex_color_when_no_material=True), dict(export_draco_mesh_compression_enable=False)):
        try: bpy.ops.export_scene.gltf(**{**kw, **extra}); kw.update(extra)
        except TypeError: pass
    bpy.ops.export_scene.gltf(**kw)
def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for me in list(bpy.data.meshes): bpy.data.meshes.remove(me)

def box_faces(mb, mn, mx, mi=0, uvs=1.0, col=None, skip=(), uvo=(0, 0)):
    x0, y0, z0 = mn; x1, y1, z1 = mx; c = col or (1, 1, 1, 1)
    def U(a, b): return ((a + uvo[0]) / uvs, (b + uvo[1]) / uvs)
    F = {'+y': ([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0), lambda p: U(p[0], p[2])),
         '-y': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0), lambda p: U(p[0], p[2])),
         '+z': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1), lambda p: U(p[0], p[1])),
         '-z': ([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1), lambda p: U(p[0], p[1])),
         '+x': ([(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], (1, 0, 0), lambda p: U(p[2], p[1])),
         '-x': ([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0), lambda p: U(p[2], p[1]))}
    for k, (pts, out, uf) in F.items():
        if k in skip: continue
        mb.quad(pts, out, [uf(p) for p in pts], [c] * 4, mi)

# ---------------------------------------------------------------- ROADS
ROAD_Y, CURB_Y, SW_Y = 0.04, 0.09, 0.09
def road_straight(mats):
    """Tile along +X: u=0..96 (grid line + 12 m .. next line - 12 m), z=-15.6..15.6. Origin at tile start, centred in z."""
    A, P, C = 0, 1, 2; mb = MB('road_straight'); L = 96.0
    wh = (1, 1, 1, 1)
    # asphalt: 12 slices x 4 strips
    for i in range(12):
        for j in range(4):
            x0, x1 = i * 8.0, i * 8.0 + 8; z0, z1 = -12 + j * 6.0, -12 + j * 6.0 + 6
            mb.quad([(x0, ROAD_Y, z0), (x1, ROAD_Y, z0), (x1, ROAD_Y, z1), (x0, ROAD_Y, z1)], (0, 1, 0), [((x0 + 12) / 4, z0 / 4), ((x1 + 12) / 4, z0 / 4), ((x1 + 12) / 4, z1 / 4), ((x0 + 12) / 4, z1 / 4)], [wh] * 4, A)
    for s in (-1, 1):
        # curb face (toward road), curb top strip, sidewalk top, outer face
        for i in range(12):
            x0, x1 = i * 8.0, i * 8.0 + 8
            zc = s * 12.0; zc2 = s * 12.2; zs = s * 15.6
            mb.quad([(x0, ROAD_Y, zc), (x1, ROAD_Y, zc), (x1, CURB_Y, zc), (x0, CURB_Y, zc)], (0, 0, -s), [(x0 / 3, 0), (x1 / 3, 0), (x1 / 3, 0.03), (x0 / 3, 0.03)], [(0.72, 0.72, 0.72, 1)] * 4, C)
            mb.quad([(x0, CURB_Y, zc), (x1, CURB_Y, zc), (x1, CURB_Y, zc2), (x0, CURB_Y, zc2)], (0, 1, 0), [(x0 / 3, zc / 3), (x1 / 3, zc / 3), (x1 / 3, zc2 / 3), (x0 / 3, zc2 / 3)], [(0.78, 0.78, 0.78, 1)] * 4, C)
            xa, xb = max(x0, 3.6), min(x1, L - 3.6)
            if xb > xa:
                mb.quad([(xa, SW_Y, zc2), (xb, SW_Y, zc2), (xb, SW_Y, zs), (xa, SW_Y, zs)], (0, 1, 0), [((xa + 12) / 2.4, zc2 / 2.4), ((xb + 12) / 2.4, zc2 / 2.4), ((xb + 12) / 2.4, zs / 2.4), ((xa + 12) / 2.4, zs / 2.4)], [wh] * 4, P)
                mb.quad([(xa, 0.0, zs), (xb, 0.0, zs), (xb, SW_Y, zs), (xa, SW_Y, zs)], (0, 0, s), [(xa / 3, 0), (xb / 3, 0), (xb / 3, 0.03), (xa / 3, 0.03)], [(0.6, 0.6, 0.6, 1)] * 4, C)
    # markings (paint on concrete texture tinted by vertex colour)
    PY = ROAD_Y + 0.012; white = (0.86, 0.86, 0.84, 1); yel = (0.9, 0.68, 0.1, 1)
    def strip(x0, x1, z0, z1, col):
        mb.quad([(x0, PY, z0), (x1, PY, z0), (x1, PY, z1), (x0, PY, z1)], (0, 1, 0), [(x0 / 3, z0 / 3), (x1 / 3, z0 / 3), (x1 / 3, z1 / 3), (x0 / 3, z1 / 3)], [col] * 4, C)
    for zc in (-0.22, 0.22): strip(0, L, zc - 0.06, zc + 0.06, yel)                  # double yellow
    for zc in (-11.3, 11.3): strip(0, L, zc - 0.075, zc + 0.075, white)               # edge lines
    for zc in (-6.0, 6.0):                                                            # dashed lane lines
        u = 9.0
        while u + 3.0 < L - 9: strip(u, u + 3.0, zc - 0.07, zc + 0.07, white); u += 7.0
    for end in (0.5, L - 3.5):                                                        # zebra crossings
        z = -10.5
        while z < 10.0: strip(end, end + 3.0, z, z + 0.7, white); z += 1.4
    for x0, zs0, zs1 in ((4.3, 0.5, 11.0), (L - 4.8, -11.0, -0.5)): strip(x0, x0 + 0.5, zs0, zs1, white)   # stop lines
    o = mb.build(mats); return o

def road_cross(mats):
    A, P, C = 0, 1, 2; mb = MB('road_cross'); wh = (1, 1, 1, 1)
    for i in range(4):
        for j in range(4):
            x0, x1 = -12 + i * 6.0, -6 + i * 6.0; z0, z1 = -12 + j * 6.0, -6 + j * 6.0
            mb.quad([(x0, ROAD_Y, z0), (x1, ROAD_Y, z0), (x1, ROAD_Y, z1), (x0, ROAD_Y, z1)], (0, 1, 0), [(x0 / 4, z0 / 4), (x1 / 4, z0 / 4), (x1 / 4, z1 / 4), (x0 / 4, z1 / 4)], [wh] * 4, A)
    for sx in (-1, 1):
        for sz in (-1, 1):   # corner sidewalk block [12,15.6]^2 with a lowered kerb
            x0, x1 = sorted((sx * 12.0, sx * 15.6)); z0, z1 = sorted((sz * 12.0, sz * 15.6))
            mb.quad([(x0, SW_Y, z0), (x1, SW_Y, z0), (x1, SW_Y, z1), (x0, SW_Y, z1)], (0, 1, 0), [(x0 / 2.4, z0 / 2.4), (x1 / 2.4, z0 / 2.4), (x1 / 2.4, z1 / 2.4), (x0 / 2.4, z1 / 2.4)], [wh] * 4, P)
            mb.quad([(sx * 15.6, 0, z0), (sx * 15.6, 0, z1), (sx * 15.6, SW_Y, z1), (sx * 15.6, SW_Y, z0)], (sx, 0, 0), None, [(0.6, 0.6, 0.6, 1)] * 4, C)
            mb.quad([(x0, 0, sz * 15.6), (x1, 0, sz * 15.6), (x1, SW_Y, sz * 15.6), (x0, SW_Y, sz * 15.6)], (0, 0, sz), None, [(0.6, 0.6, 0.6, 1)] * 4, C)
    return mb.build(mats)

# ---------------------------------------------------------------- BUILDING KITS (9-slice)
class Kit:
    def __init__(self, name): self.mb = MB(name); self.name = name
    def box(self, x, y, z, trim=1.0, skip=None, mi=0):
        """x=(a0,o0,a1,o1): edge = a*size+o. x/z anchors in [-.5,.5], y in [0,1]."""
        if skip is None: skip = ('-y',) if (y[0] == 0 and y[1] == 0) else ()
        corners = {}
        for ix in (0, 1):
            for iy in (0, 1):
                for iz in (0, 1):
                    a = (x[2 * ix], y[2 * iy], z[2 * iz]); o = (x[2 * ix + 1], y[2 * iy + 1], z[2 * iz + 1])
                    corners[(ix, iy, iz)] = ((a[0] * SREF[0] + o[0], a[1] * SREF[1] + o[1], a[2] * SREF[2] + o[2]), (a[0] + .5, a[1], a[2] + .5, trim))
        P = lambda i, j, k: corners[(i, j, k)][0]; C = lambda i, j, k: corners[(i, j, k)][1]
        assert P(1, 1, 1)[0] > P(0, 0, 0)[0] and P(1, 1, 1)[1] > P(0, 0, 0)[1] and P(1, 1, 1)[2] > P(0, 0, 0)[2], (self.name, x, y, z)
        faces = {'+y': [(0, 1, 0), (1, 1, 0), (1, 1, 1), (0, 1, 1)], '-y': [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)], '+z': [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)],
                 '-z': [(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)], '+x': [(1, 0, 0), (1, 0, 1), (1, 1, 1), (1, 1, 0)], '-x': [(0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)]}
        outs = {'+y': (0, 1, 0), '-y': (0, -1, 0), '+z': (0, 0, 1), '-z': (0, 0, -1), '+x': (1, 0, 0), '-x': (-1, 0, 0)}
        for k, idx in faces.items():
            if k in skip: continue
            self.mb.quad([P(*i) for i in idx], outs[k], [(0, 0)] * 4, [C(*i) for i in idx], mi)
    def tri_prism(self, pts, z, trim=1.0):
        """cross-section polygon in x/y (list of ((ax,ox),(ay,oy))) extruded along z=(a0,o0,a1,o1)."""
        def corner(pt, zi):
            (ax, ox), (ay, oy) = pt; za, zo = z[2 * zi], z[2 * zi + 1]
            return ((ax * SREF[0] + ox, ay * SREF[1] + oy, za * SREF[2] + zo), (ax + .5, ay, za + .5, trim))
        for zi, out in ((0, (0, 0, -1)), (1, (0, 0, 1))):
            cs = [corner(p, zi) for p in pts]; self.mb.quad([c[0] for c in cs], out, [(0, 0)] * len(cs), [c[1] for c in cs], 0)
        n = len(pts)
        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]; c = [corner(a, 0), corner(b, 0), corner(b, 1), corner(a, 1)]
            pa, pb = c[0][0], c[1][0]; e = np.subtract(pb, pa); out = np.cross(e, (0, 0, 1))   # outward guess: polygon given CCW in x/y
            self.mb.quad([q[0] for q in c], tuple(out), [(0, 0)] * 4, [q[1] for q in c], 0)
    def finish(self, mats):
        o = self.mb.build(mats); return o
H = 0.5
def shell(k, trim=0.0): k.box((-H, 0, H, 0), (0, 0, 1, 0), (-H, 0, H, 0), trim)
def plinth(k, h=1.0, out=0.2): k.box((-H, -out, H, out), (0, 0, 0, h), (-H, -out, H, out))
def cornice(k, out=0.55, h=1.4, bead=True):
    k.box((-H, -out, H, out), (1, -h, 1, 0.3), (-H, -out, H, out))
    if bead: k.box((-H, -out * 0.5, H, out * 0.5), (1, -h - 0.3, 1, -h), (-H, -out * 0.5, H, out * 0.5))
def parapet(k, hgt=0.9, t=0.4, coping=True):
    k.box((-H, 0, H, 0), (1, 0, 1, hgt), (H, -t, H, 0)); k.box((-H, 0, H, 0), (1, 0, 1, hgt), (-H, 0, -H, t))
    k.box((-H, 0, -H, t), (1, 0, 1, hgt), (-H, t, H, -t)); k.box((H, -t, H, 0), (1, 0, 1, hgt), (-H, t, H, -t))
    if coping: k.box((-H, -0.12, H, 0.12), (1, hgt, 1, hgt + 0.14), (-H, -0.12, H, 0.12))
def corner_pilasters(k, w=1.1, d=0.28, y0=1.0, ytop=-1.4):
    for sx in (-1, 1):
        for sz in (-1, 1):
            xa = (sx * H, -d if sx < 0 else -w); xb = (sx * H, w if sx < 0 else d)
            za = (sz * H, -d if sz < 0 else -w); zb = (sz * H, w if sz < 0 else d)
            k.box((xa[0], xa[1], xb[0], xb[1]), (0, y0, 1, ytop), (za[0], za[1], zb[0], zb[1]))
def fins(k, fr, d=0.45, w=0.5, y0=1.2, ytop=-1.5):
    for f in fr:
        k.box((f, -w / 2, f, w / 2), (0, y0, 1, ytop), (H, 0, H, d)); k.box((f, -w / 2, f, w / 2), (0, y0, 1, ytop), (-H, -d, -H, 0))
        k.box((H, 0, H, d), (0, y0, 1, ytop), (f, -w / 2, f, w / 2)); k.box((-H, -d, -H, 0), (0, y0, 1, ytop), (f, -w / 2, f, w / 2))
def band(k, ay, out=0.25, h=0.5):
    k.box((-H, -out, H, out), (ay, -h / 2, ay, h / 2), (-H, -out, H, out))
def kits(mats):
    K = {}
    k = Kit('bk_plain'); shell(k); K['plain'] = k
    k = Kit('bk_mid_stone'); shell(k); plinth(k, 1.3, 0.35); cornice(k, 0.9, 1.8); corner_pilasters(k, 1.6, 0.45); band(k, 0.5, 0.35, 0.7); parapet(k, 0.9, 0.4); K['mid_stone'] = k
    k = Kit('bk_mid_brick'); shell(k); plinth(k, 0.9, 0.15); cornice(k, 0.65, 1.3, True); fins(k, (-0.5, -0.25, 0, 0.25, 0.5), 0.4, 0.8, 1.1, -1.4); parapet(k, 0.8, 0.35); K['mid_brick'] = k
    k = Kit('bk_tower_glass'); shell(k); plinth(k, 1.4, 0.3); fins(k, (-0.5, -0.25, 0, 0.25, 0.5), 0.7, 0.6, 1.4, -0.5)
    band(k, 0.33, 0.35, 0.7); band(k, 0.66, 0.35, 0.7); cornice(k, 0.45, 1.6, False); parapet(k, 1.6, 0.6, True)
    k.box((-0.2, 0, 0.2, 0), (1, 0, 1, 4.6), (-0.16, 0, 0.16, 0)); k.box((-0.1, 0, 0.1, 0), (1, 4.6, 1, 5.4), (-0.1, 0, 0.1, 0)); K['tower_glass'] = k
    k = Kit('bk_tower_slab'); shell(k); plinth(k, 1.2, 0.25); cornice(k, 0.5, 1.4); band(k, 0.5, 0.3, 0.6)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.box((sx * H, -0.9 if sx < 0 else -1.0, sx * H, 1.0 if sx < 0 else 0.9), (0, 1.0, 1, 2.6), (sz * H, -0.9 if sz < 0 else -1.0, sz * H, 1.0 if sz < 0 else 0.9))
    fins(k, (-0.5, -0.17, 0.17, 0.5), 0.5, 1.2, 1.2, -1.4); parapet(k, 1.0, 0.5); K['tower_slab'] = k
    k = Kit('bk_ind_hall'); shell(k); plinth(k, 0.7, 0.18); fins(k, (-0.5, -0.333, -0.167, 0, 0.167, 0.333, 0.5), 0.28, 0.6, 0.7, -0.8)
    k.box((-H, -0.1, H, 0.1), (1, -0.9, 1, 0.0), (-H, -0.1, H, 0.1)); parapet(k, 0.7, 0.3, False)
    for f in (-0.3, 0.1, 0.3):                      # roll-up door surrounds + canopies on the +z side
        k.box((f, -2.2, f, 2.2), (0, 0.0, 0, 0.3), (H, 0, H, 2.4)); k.box((f, -2.4, f, 2.4), (0, 4.5, 0, 4.85), (H, 0, H, 2.6))
    for f in (-0.18, 0.0, 0.18):                    # roof monitors (skylight hoods)
        k.box((f, -1.4, f, 1.4), (1, 0, 1, 1.5), (-0.3, 0, 0.3, 0))
    K['ind_hall'] = k
    k = Kit('bk_house'); shell(k); plinth(k, 0.55, 0.1); cornice(k, 0.35, 0.5, False)
    for sx in (-1, 1):
        for sz in (-1, 1): k.box((sx * H, -0.1 if sx < 0 else -0.35, sx * H, 0.35 if sx < 0 else 0.1), (0, 0.55, 1, -0.4), (sz * H, -0.1 if sz < 0 else -0.35, sz * H, 0.35 if sz < 0 else 0.1))
    k.box((-0.18, 0, 0.18, 0), (0, 0, 0, 0.35), (H, 0, H, 2.8))              # porch slab + steps on +z
    k.box((-0.2, 0, 0.2, 0), (0, 2.7, 0, 3.0), (H, 0, H, 3.0))
    for sx in (-1, 1): k.box((sx * 0.18, -0.12 if sx < 0 else -0.12, sx * 0.18, 0.12 if sx < 0 else 0.12), (0, 0.35, 0, 2.7), (H, 2.6, H, 2.9))
    K['house'] = k
    return K
def roof(mats):
    """gable roof, ridge along z. x anchors: span; y: 0 at eaves, a_y=1 at ridge; thickness 0.22 slab, fascia, ridge cap, gable plates."""
    k = Kit('roof_gable'); th = 0.22
    L = lambda a, o: (a, o)
    # top slab: pentagon section (eave outer, ridge, eave outer, eave underside...) as prism along z
    k.tri_prism([((-H, 0), (0, -th)), ((H, 0), (0, -th)), ((H, 0), (0, 0)), ((0, 0), (1, 0)), ((-H, 0), (0, 0))], (-H, 0, H, 0), 0.0)
    k.box((-0.08, 0, 0.08, 0), (1, -0.02, 1, 0.16), (-H, 0, H, 0), 0.0, skip=('-y',))                 # ridge cap
    k.box((-H, -0.04, -H, 0.0), (0, -0.28, 0, 0.12), (-H, 0, H, 0), 0.0)                                # eave fascia
    k.box((H, 0.0, H, 0.04), (0, -0.28, 0, 0.12), (-H, 0, H, 0), 0.0)
    return k
def window_module():
    """one window: frame bars, mullions, sill, lintel (mi 0) + glass pane (mi 1). Faces +z, sits on the wall plane; 9-slice so bars keep real thickness."""
    k = Kit('win_module'); t = 0.08; Z = (0, 0, 0, 0.14)
    k.box((-H, 0, -H, t), (0, 0, 1, 0), Z, skip=('-z',)); k.box((H, -t, H, 0), (0, 0, 1, 0), Z, skip=('-z',))
    k.box((-H, t, H, -t), (0, 0, 0, t), Z, skip=('-z',)); k.box((-H, t, H, -t), (1, -t, 1, 0), Z, skip=('-z',))
    k.box((0, -0.03, 0, 0.03), (0, t, 1, -t), (0, 0, 0, 0.1), skip=('-z',)); k.box((-H, t, H, -t), (0.5, -0.03, 0.5, 0.03), (0, 0, 0, 0.1), skip=('-z',))
    k.box((-H, -0.08, H, 0.08), (0, -0.1, 0, 0.04), (0, 0, 0, 0.26), skip=('-z',)); k.box((-H, -0.06, H, 0.06), (1, 0, 1, 0.1), (0, 0, 0, 0.18), skip=('-z',))
    k.box((-H, t, H, -t), (0, t, 1, -t), (0, 0.02, 0, 0.04), skip=('+y', '-y', '+x', '-x', '-z'), mi=1)
    return k
def build_all():
    clear()
    mats = [material('asphalt', tex_asphalt, 0.62), material('paver', tex_paver, 0.82), material('concrete', tex_concrete, 0.85, vcol=True)]
    a = road_straight(mats); export([a], os.path.join(OUT, 'road_straight.glb')); clear()
    mats = [material('asphalt', tex_asphalt, 0.62), material('paver', tex_paver, 0.82), material('concrete', tex_concrete, 0.85, vcol=True)]
    a = road_cross(mats); export([a], os.path.join(OUT, 'road_cross.glb')); clear()
    kmat = material('trim', lambda: tex_concrete(512), 0.85, vcol=True)
    K = kits([kmat]);
    for n, k in K.items(): export([k.finish([kmat])], os.path.join(OUT, 'bk_%s.glb' % n));
    clear()
    rmat = material('roof', tex_shingle, 0.9); kr = roof([rmat]); export([kr.finish([rmat])], os.path.join(OUT, 'roof_gable.glb'))
    gm = material('wglass', lambda: save_tex('wglass_bc', np.dstack([np.full((64, 64), 0.05), np.full((64, 64), 0.09), np.full((64, 64), 0.13)])), 0.06, 0.6)
    fm = material('wframe', lambda: tex_concrete(256), 0.6, 0.3); kw = window_module(); export([kw.finish([fm, gm])], os.path.join(OUT, 'win_module.glb')); clear()
    json.dump({'sref': SREF}, open(os.path.join(OUT, 'kit.json'), 'w'))
if __name__ == '__main__':
    build_all()
    print('done', sorted(os.listdir(OUT)))
