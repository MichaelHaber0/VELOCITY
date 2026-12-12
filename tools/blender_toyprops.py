# Original brick-toy street props, modelled in Blender (bpy): beveled blocks, studs, tapered discs in a primary-colour palette.
# usage: python tools/blender_toyprops.py OUT_DIR  ->  OUT_DIR/toy_<name>.glb for each prop in SPECS
# Footprints/heights match the old props of the same name (see the table in City.propMeshes / initAssets) so colliders and placement are unchanged.
# Built in game space (y up, ground y=0), rotated to Blender space so the glTF export (y-up) lands back in game space.
import sys, os, math
import bpy, bmesh
from mathutils import Matrix

OUT = sys.argv[-1] if len(sys.argv) > 1 and not sys.argv[-1].endswith('.py') else '/tmp/toyprops_out'
os.makedirs(OUT, exist_ok=True)

# palette (sRGB, converted to linear for glTF)
PAL = dict(
    dark=((0.13, 0.14, 0.17), 0.55, 0), steel=((0.58, 0.61, 0.66), 0.35, 0), red=((0.82, 0.12, 0.1), 0.35, 0), yellow=((0.98, 0.78, 0.08), 0.35, 0),
    blue=((0.1, 0.34, 0.78), 0.35, 0), green=((0.14, 0.52, 0.2), 0.4, 0), orange=((1.0, 0.45, 0.08), 0.35, 0), white=((0.94, 0.94, 0.94), 0.4, 0),
    wood=((0.55, 0.34, 0.17), 0.6, 0), grey=((0.46, 0.48, 0.52), 0.5, 0), glass=((0.45, 0.68, 0.85), 0.1, 0), lamp=((1.0, 0.86, 0.55), 0.3, 1), leaf=((0.18, 0.6, 0.16), 0.4, 0),
    soil=((0.3, 0.2, 0.12), 0.8, 0), black=((0.05, 0.05, 0.06), 0.6, 0), olive=((0.34, 0.4, 0.2), 0.5, 0), tan=((0.76, 0.56, 0.34), 0.65, 0), cream=((0.93, 0.86, 0.68), 0.6, 0),
    brown=((0.36, 0.22, 0.12), 0.6, 0), screen=((0.35, 0.85, 1.0), 0.2, 1), amber=((1.0, 0.62, 0.12), 0.3, 1), neon=((0.2, 0.95, 0.95), 0.3, 1),
    mint=((0.62, 0.86, 0.76), 0.4, 0), teal=((0.1, 0.55, 0.6), 0.4, 0), rubber=((0.07, 0.07, 0.08), 0.8, 0), rust=((0.55, 0.28, 0.12), 0.7, 0),
    ledg=((0.2, 1.0, 0.3), 0.3, 1), ledr=((1.0, 0.15, 0.1), 0.3, 1),
    greenled=((1.0, 0.82, 0.2), 0.3, 1), violet=((0.62, 0.38, 1.0), 0.3, 1),  # 'greenled' is re-tinted per quest by NPCs.beacon
)


def lin(c):
    return tuple(x ** 2.2 for x in c)


def make_mat(key):
    c, rough, emit = PAL[key]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(c), 1)
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*lin(c), 1)
        b.inputs['Emission Strength'].default_value = 2.5
    return m


def bevel_sharp(bm, w, seg=2, ang=0.45):
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > ang]
    if edges and w > 0:
        bmesh.ops.bevel(bm, geom=edges, offset=w, offset_type='OFFSET', segments=seg, profile=0.5, affect='EDGES')


def merge_into(main, t):
    mp = {}
    for v in t.verts:
        mp[v] = main.verts.new(v.co)
    for f in t.faces:
        try:
            main.faces.new([mp[v] for v in f.verts])
        except ValueError:
            pass
    t.free()


class Prop:
    def __init__(self):
        self.b = {}

    def bm(self, key):
        if key not in self.b:
            self.b[key] = bmesh.new()
        return self.b[key]

    def box(self, key, cx, y0, cz, w, h, d, bevel=0.035, seg=2):
        """box standing on y0 (bottom face), centred in x/z"""
        t = bmesh.new()
        r = bmesh.ops.create_cube(t, size=1.0)
        for v in r['verts']:
            v.co.x *= w
            v.co.y *= h
            v.co.z *= d
        bevel_sharp(t, min(bevel, min(w, h, d) * 0.45), seg)
        bmesh.ops.translate(t, vec=(cx, y0 + h / 2, cz), verts=t.verts[:])
        merge_into(self.bm(key), t)

    def disc(self, key, cx, y0, cz, rb, rt, h, seg=16, bevel=0.025):
        t = bmesh.new()
        bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=seg, radius1=rb, radius2=rt, depth=h, calc_uvs=False)
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=t.verts[:])
        mid = 0.0
        for v in t.verts:
            rr = math.hypot(v.co.x, v.co.z)
            if rr > 1e-6:
                k = (rb if v.co.y < mid else rt) / rr
                v.co.x *= k
                v.co.z *= k
        bevel_sharp(t, min(bevel, h * 0.4, max(rb, rt) * 0.4), 2, 0.5)
        bmesh.ops.translate(t, vec=(cx, y0 + h / 2, cz), verts=t.verts[:])
        merge_into(self.bm(key), t)

    def pipe(self, key, cx, cy, cz, r, length, axis='x', seg=14, bevel=0.02):
        """horizontal cylinder along x or z, centred at (cx,cy,cz)"""
        t = bmesh.new()
        bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=length, calc_uvs=False)
        if axis == 'x':
            bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'), verts=t.verts[:])
        bevel_sharp(t, min(bevel, length * 0.4, r * 0.4), 2, 0.6)
        bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
        merge_into(self.bm(key), t)

    def plate(self, key, cx, cy, cz, r, thick, seg=8, bevel=0.012):
        """vertical flat polygon (stop-sign style) facing +z, centred at (cx,cy,cz)"""
        t = bmesh.new()
        bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=thick, calc_uvs=False)
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / seg, 3, 'Z'), verts=t.verts[:])
        bevel_sharp(t, min(bevel, thick * 0.4, r * 0.3), 2, 0.5)
        bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
        merge_into(self.bm(key), t)

    def scale_z(self, f):
        for bm in self.b.values():
            for v in bm.verts:
                v.co.z *= f

    def stud(self, key, cx, y, cz, r=0.07, h=0.05):
        self.disc(key, cx, y, cz, r, r, h, 12, 0.008)

    def studs(self, key, x0, x1, z0, z1, y, nx, nz, r=0.07, h=0.05):
        for i in range(nx):
            for j in range(nz):
                self.stud(key, x0 + (x1 - x0) * (i + 0.5) / nx, y, z0 + (z1 - z0) * (j + 0.5) / nz, r, h)


def lamp():
    p = Prop()
    p.disc('dark', 0, 0, 0, 0.26, 0.2, 0.34, 16, 0.04)
    p.disc('dark', 0, 0.3, 0, 0.1, 0.085, 3.15, 14, 0.02)
    p.box('dark', 0.34, 3.36, 0, 0.82, 0.12, 0.14, 0.03)
    p.box('dark', 0.66, 3.2, 0, 0.5, 0.2, 0.3, 0.05)
    p.box('lamp', 0.66, 3.16, 0, 0.38, 0.05, 0.22, 0.01, 1)
    p.stud('yellow', 0, 3.44, 0, 0.09, 0.07)
    p.stud('yellow', 0.66, 3.4, 0, 0.08, 0.06)
    return p


def hydrant(body):
    p = Prop()
    p.disc('dark', 0, 0, 0, 0.22, 0.2, 0.12, 14, 0.02)
    p.disc(body, 0, 0.1, 0, 0.15, 0.14, 0.5, 14, 0.03)
    p.disc(body, 0, 0.58, 0, 0.17, 0.1, 0.14, 14, 0.03)
    p.stud('yellow' if body == 'red' else 'red', 0, 0.7, 0, 0.065, 0.1)
    p.pipe(body, 0, 0.38, 0, 0.06, 0.46, 'x', 12)
    p.pipe('steel', 0.24, 0.38, 0, 0.045, 0.05, 'x', 12)
    p.pipe('steel', -0.24, 0.38, 0, 0.045, 0.05, 'x', 12)
    return p


def cone():
    p = Prop()
    p.box('dark', 0, 0, 0, 0.4, 0.06, 0.4, 0.02)
    p.disc('orange', 0, 0.05, 0, 0.17, 0.05, 0.56, 14, 0.02)
    p.disc('white', 0, 0.26, 0, 0.115, 0.1, 0.1, 14, 0.01)
    p.stud('orange', 0, 0.6, 0, 0.04, 0.05)
    return p


def bench():
    p = Prop()
    for sx in (-0.46, 0.46):
        p.box('steel', sx, 0, 0, 0.08, 0.42, 0.45, 0.02)
        p.box('steel', sx, 0.42, -0.2, 0.08, 0.45, 0.06, 0.02)
    p.box('wood', 0, 0.4, 0, 1.1, 0.07, 0.45, 0.025)
    p.box('wood', 0, 0.62, -0.2, 1.1, 0.2, 0.05, 0.02)
    p.box('wood', 0, 0.84, -0.2, 1.1, 0.05, 0.05, 0.02)
    return p


def bin_(body):
    p = Prop()
    p.disc(body, 0, 0, 0, 0.26, 0.3, 0.78, 16, 0.03)
    p.disc('dark', 0, 0.74, 0, 0.33, 0.33, 0.07, 16, 0.02)
    p.disc('dark', 0, 0.8, 0, 0.2, 0.2, 0.1, 14, 0.02)
    p.stud('steel', 0, 0.9, 0, 0.06, 0.07)
    return p


def bollard():
    p = Prop()
    p.disc('yellow', 0, 0, 0, 0.13, 0.12, 0.82, 14, 0.02)
    p.disc('black', 0, 0.45, 0, 0.133, 0.133, 0.1, 14, 0.005)
    p.stud('yellow', 0, 0.82, 0, 0.06, 0.06)
    return p


def meter():
    p = Prop()
    p.disc('steel', 0, 0, 0, 0.07, 0.04, 1.0, 10, 0.015)
    p.box('blue', 0, 1.0, 0, 0.19, 0.3, 0.16, 0.035)
    p.box('glass', 0, 1.18, 0.085, 0.13, 0.09, 0.015, 0.005, 1)
    p.stud('white', 0, 1.3, 0, 0.05, 0.05)
    return p


def newsbox():
    p = Prop()
    p.box('blue', 0, 0.55, 0, 0.5, 0.5, 0.45, 0.04)
    p.box('dark', 0, 0.0, 0, 0.44, 0.6, 0.4, 0.03)
    p.box('glass', 0, 0.72, 0.23, 0.36, 0.3, 0.02, 0.005, 1)
    p.studs('blue', -0.16, 0.16, -0.14, 0.14, 1.05, 2, 2, 0.06, 0.04)
    return p


def mailbox():
    p = Prop()
    p.box('steel', 0, 0, 0, 0.16, 0.85, 0.16, 0.03)
    p.box('blue', 0, 0.82, 0, 0.5, 0.52, 0.46, 0.06)
    p.box('white', 0, 1.06, 0.235, 0.34, 0.05, 0.02, 0.005, 1)
    p.studs('blue', -0.16, 0.16, -0.14, 0.14, 1.34, 2, 2, 0.07, 0.06)
    return p


def dumpster():
    p = Prop()
    p.box('dark', 0, 0.0, 0, 1.7, 0.18, 0.9, 0.03)
    p.box('green', 0, 0.16, 0, 1.86, 0.88, 1.05, 0.07)
    p.box('dark', 0, 1.02, 0, 1.92, 0.1, 1.1, 0.04)
    p.studs('green', -0.8, 0.8, -0.4, 0.4, 1.12, 4, 2, 0.1, 0.07)
    for sx in (-0.7, 0.7):
        p.disc('black', sx, 0.0, 0.55, 0.13, 0.13, 0.12, 10, 0.01)
    return p


def planter():
    p = Prop()
    p.box('grey', 0, 0, 0, 1.29, 0.55, 1.2, 0.07)
    p.box('soil', 0, 0.52, 0, 1.12, 0.06, 1.03, 0.02, 1)
    for i, (x, z, R) in enumerate(((0, 0, 0.5), (0.34, 0.2, 0.34), (-0.36, -0.2, 0.36))):
        n = max(3, int(round(2 * R / 0.18)))
        ph = 2 * R / n
        for k in range(n):
            y0 = 0.62 + 0.45 + R * 0.4 + (-R + k * ph)
            ym = -R + (k + 0.5) * ph
            r = math.sqrt(max(R * R - ym * ym, 0.003))
            p.disc('leaf', x, y0 - 0.35, z, r, r, ph, 14, 0.02)
    return p


def vending():
    p = Prop()
    p.box('red', 0, 0, 0, 1.0, 1.86, 0.86, 0.07)
    p.box('glass', -0.1, 0.8, 0.43, 0.68, 0.84, 0.03, 0.01, 1)
    p.box('dark', 0.34, 0.9, 0.43, 0.2, 0.7, 0.03, 0.01, 1)
    p.box('dark', 0, 0.12, 0.43, 0.6, 0.18, 0.03, 0.01, 1)
    p.studs('red', -0.3, 0.3, -0.25, 0.25, 1.86, 3, 2, 0.1, 0.06)
    return p


def phone():
    p = Prop()
    p.box('dark', 0, 0, 0, 1.08, 0.14, 1.08, 0.03)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.box('red', sx * 0.5, 0.14, sz * 0.5, 0.1, 2.1, 0.1, 0.02)
    p.box('red', 0, 2.2, 0, 1.08, 0.18, 1.08, 0.05)
    for s in (-1, 1):
        p.box('glass', 0, 0.3, s * 0.52, 0.9, 1.75, 0.025, 0.005, 1)
        p.box('glass', s * 0.52, 0.3, 0, 0.025, 1.75, 0.9, 0.005, 1)
    p.studs('red', -0.3, 0.3, -0.3, 0.3, 2.38, 2, 2, 0.09, 0.06)
    return p


def busstop():
    p = Prop()
    p.box('blue', 0, 2.42, 0, 4.0, 0.14, 1.6, 0.05)
    for sx in (-1.85, 1.85):
        p.box('steel', sx, 0, -0.62, 0.1, 2.45, 0.1, 0.02)
        p.box('steel', sx, 0, 0.62, 0.1, 2.45, 0.1, 0.02)
    p.box('glass', 0, 0.5, -0.7, 3.6, 1.8, 0.04, 0.008, 1)
    p.box('wood', 0, 0.42, -0.45, 2.2, 0.08, 0.5, 0.03)
    p.box('steel', -0.9, 0, -0.45, 0.08, 0.42, 0.4, 0.02)
    p.box('steel', 0.9, 0, -0.45, 0.08, 0.42, 0.4, 0.02)
    p.studs('blue', -1.8, 1.8, -0.7, 0.7, 2.56, 7, 3, 0.11, 0.07)
    return p


def barrel(body):
    p = Prop()
    p.disc(body, 0, 0, 0, 0.29, 0.3, 0.92, 18, 0.03)
    for y in (0.14, 0.44, 0.74):
        p.disc('dark', 0, y, 0, 0.312, 0.312, 0.05, 18, 0.01)
    p.disc('dark', 0, 0.9, 0, 0.27, 0.27, 0.06, 18, 0.015)
    p.stud('steel', 0.1, 0.95, 0.05, 0.05, 0.04)
    return p


SPECS = {
    'toy_street_lamp_01': lamp, 'toy_fire_hydrant_a': lambda: hydrant('red'), 'toy_fire_hydrant_b': lambda: hydrant('yellow'), 'toy_traffic_cone': cone,
    'toy_painted_wooden_bench': bench, 'toy_metal_trash_can_a': lambda: bin_('green'), 'toy_metal_trash_can_b': lambda: bin_('blue'), 'toy_bollard': bollard,
    'toy_parking_meter': meter, 'toy_news_box': newsbox, 'toy_mailbox': mailbox, 'toy_dumpster': dumpster, 'toy_planter': planter, 'toy_vending': vending,
    'toy_phone_booth': phone, 'toy_bus_stop': busstop, 'toy_barrel_03': lambda: barrel('blue'), 'toy_Barrel_01': lambda: barrel('red'),
}


# ---- second batch: crates, boxes, bag, sign pole, bike rack (footprints = the old props at scale 1, see City.propMeshes) ----
def mil_crate():  # 1.26 x 0.49 x 0.56
    p = Prop()
    p.box('olive', 0, 0, 0, 1.26, 0.44, 0.56, 0.04)
    p.box('wood', 0, 0.40, 0, 1.2, 0.09, 0.5, 0.03)
    for x in (-0.52, 0.52):
        p.box('dark', x, 0, 0, 0.1, 0.46, 0.58, 0.02)
    p.box('dark', 0, 0.2, 0.285, 0.6, 0.06, 0.02, 0.008)
    p.box('yellow', 0, 0.2, -0.285, 0.34, 0.1, 0.02, 0.008)
    p.studs('olive', -0.5, 0.5, -0.2, 0.2, 0.49, 6, 2, 0.06, 0.04)
    return p


def wood_crate():  # 0.82 x 0.35 x 0.40
    p = Prop()
    p.box('wood', 0, 0, 0, 0.82, 0.3, 0.4, 0.035)
    for x in (-0.34, 0.34):
        p.box('dark', x, 0, 0, 0.09, 0.33, 0.42, 0.015)
    p.box('dark', 0, 0.15, 0.205, 0.6, 0.05, 0.015, 0.006)
    p.studs('wood', -0.3, 0.3, -0.12, 0.12, 0.3, 4, 2, 0.055, 0.04)
    return p


def plastic_crate():  # 0.33 x 0.26 x 0.45
    p = Prop()
    p.box('red', 0, 0, 0, 0.33, 0.22, 0.45, 0.025)
    p.box('dark', 0, 0.2, 0, 0.27, 0.03, 0.39, 0.01)
    for z in (-0.12, 0, 0.12):
        p.box('dark', 0, 0.06, z, 0.335, 0.1, 0.05, 0.008)
    p.studs('red', -0.1, 0.1, -0.17, 0.17, 0.22, 2, 4, 0.045, 0.04)
    return p


def card_box():  # 0.38 x 0.34 x 0.52
    p = Prop()
    p.box('tan', 0, 0, 0, 0.38, 0.3, 0.52, 0.03)
    p.box('cream', 0, 0.29, 0, 0.08, 0.02, 0.53, 0.006)
    p.box('cream', 0, 0.12, 0.265, 0.2, 0.1, 0.012, 0.005)
    p.studs('tan', -0.1, 0.1, -0.18, 0.18, 0.31, 2, 3, 0.05, 0.03)
    return p


def trashbag():  # 0.52 x 0.59 x 0.45
    p = Prop()
    p.disc('dark', 0, 0, 0, 0.2, 0.25, 0.14, 10, 0.04)
    p.disc('dark', 0, 0.12, 0, 0.25, 0.26, 0.2, 10, 0.05)
    p.disc('dark', 0, 0.3, 0, 0.26, 0.17, 0.16, 10, 0.04)
    p.disc('dark', 0, 0.44, 0, 0.13, 0.07, 0.1, 10, 0.02)
    p.disc('yellow', 0, 0.49, 0, 0.085, 0.085, 0.045, 10, 0.01)
    p.disc('dark', 0, 0.52, 0, 0.05, 0.1, 0.07, 10, 0.012)
    p.stud('grey', 0, 0.58, 0, 0.04, 0.03)
    p.stud('dark', -0.12, 0.3, 0.19, 0.05, 0.03)
    p.stud('dark', 0.13, 0.22, 0.2, 0.05, 0.03)
    p.scale_z(0.84)
    return p


def signpole():  # 0.92 x 3.2 x 0.10
    p = Prop()
    p.disc('steel', 0, 0, 0, 0.07, 0.06, 0.1, 12, 0.012)
    p.disc('steel', 0, 0.08, 0, 0.045, 0.045, 3.0, 12, 0.012)
    p.stud('steel', 0, 3.08, 0, 0.055, 0.1)
    p.box('green', 0.0, 2.84, 0, 0.92, 0.26, 0.06, 0.02)
    p.box('white', 0.0, 2.91, 0.035, 0.7, 0.08, 0.02, 0.006)
    p.stud('white', -0.32, 2.97, 0.045, 0.03, 0.025)
    p.plate('red', 0, 2.3, 0, 0.27, 0.07, 8, 0.012)
    p.box('white', 0, 2.26, 0.03, 0.34, 0.07, 0.02, 0.006)
    return p


def bikerack():  # 1.25 x 0.81 x 0.40
    p = Prop()
    p.box('steel', 0, 0, 0, 1.2, 0.05, 0.4, 0.015)
    for x in (-0.42, 0, 0.42):
        p.box('steel', x - 0.16, 0.03, 0, 0.06, 0.74, 0.06, 0.012)
        p.box('steel', x + 0.16, 0.03, 0, 0.06, 0.74, 0.06, 0.012)
        p.box('steel', x, 0.71, 0, 0.38, 0.06, 0.06, 0.012)
        p.stud('blue', x, 0.77, 0, 0.04, 0.03)
    return p


SPECS2 = {'toy_wooden_military_crate': mil_crate, 'toy_wooden_crate_01': wood_crate, 'toy_plastic_crate_01': plastic_crate, 'toy_cardboard_box_01': card_box,
          'toy_trashbag': trashbag, 'toy_sign_pole': signpole, 'toy_bike_rack': bikerack}
SPECS.update(SPECS2)


# ---- third batch: interior furniture and base fittings (footprints = the old models at scale 1) ----
def legs4(p, key, x, z, h, r=0.04, y0=0.0):
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.box(key, sx * x, y0, sz * z, 2 * r, h, 2 * r, 0.012)


def seating(w, h, d, fab, n=1, armw=0.16, seat_h=None):
    p = Prop()
    sh = seat_h or min(0.42, h * 0.45)
    legs4(p, 'wood', w / 2 - 0.07, d / 2 - 0.07, 0.1)
    p.box(fab, 0, 0.1, 0, w, sh - 0.18, d, 0.03)
    iw = (w - 2 * armw) / n
    for i in range(n):
        p.box(fab, -w / 2 + armw + iw * (i + 0.5), sh - 0.08, 0.06, iw - 0.012, 0.14, d - 0.2, 0.03)
    p.box(fab, 0, sh - 0.08, -d / 2 + 0.11, w, h - sh + 0.08, 0.22, 0.04)
    for sx in (-1, 1):
        p.box(fab, sx * (w / 2 - armw / 2), sh - 0.08, 0, armw, 0.34, d, 0.04)
        p.studs(fab, sx * (w / 2 - armw / 2) - armw * 0.3, sx * (w / 2 - armw / 2) + armw * 0.3, -d / 2 + 0.3, d / 2 - 0.1, sh + 0.26, 1, 3, 0.045, 0.035)
    p.studs(fab, -w / 2 + armw + 0.1, w / 2 - armw - 0.1, -d / 2 + 0.05, -d / 2 + 0.17, h, max(2, int(w * 3)), 1, 0.045, 0.035)
    return p


def coffee_table():  # 1.3 x 0.49 x 1.3
    p = Prop()
    p.disc('dark', 0, 0, 0, 0.45, 0.4, 0.05, 16, 0.015)
    p.disc('steel', 0, 0.05, 0, 0.09, 0.09, 0.34, 12, 0.012)
    p.disc('wood', 0, 0.39, 0, 0.65, 0.65, 0.1, 18, 0.025)
    for i in range(8):
        a = i * math.pi / 4
        p.stud('wood', 0.45 * math.cos(a), 0.49, 0.45 * math.sin(a), 0.07, 0.03)
    p.stud('wood', 0, 0.49, 0, 0.07, 0.03)
    return p


def dining_chair():  # 0.44 x 0.97 x 0.43
    p = Prop()
    legs4(p, 'wood', 0.17, 0.16, 0.42, 0.025)
    p.box('wood', 0, 0.42, 0, 0.44, 0.06, 0.43, 0.015)
    for sx in (-1, 1):
        p.box('wood', sx * 0.185, 0.46, -0.185, 0.05, 0.51, 0.05, 0.012)
    p.box('wood', 0, 0.78, -0.185, 0.4, 0.07, 0.045, 0.01)
    p.box('wood', 0, 0.62, -0.185, 0.4, 0.06, 0.045, 0.01)
    p.studs('wood', -0.1, 0.1, -0.1, 0.1, 0.48, 2, 2, 0.05, 0.03)
    return p


def dining_table():  # 2.26 x 0.88 x 1.4
    p = Prop()
    legs4(p, 'wood', 1.03, 0.58, 0.78, 0.06)
    p.box('wood', 0, 0.78, 0, 2.26, 0.1, 1.4, 0.03)
    p.box('dark', 0, 0.68, 0, 1.9, 0.1, 1.0, 0.01)
    p.studs('wood', -1.0, 1.0, -0.55, 0.55, 0.88, 8, 4, 0.075, 0.035)
    return p


def side_table():  # 0.56 x 0.54 x 0.46
    p = Prop()
    legs4(p, 'wood', 0.22, 0.17, 0.44, 0.03)
    p.box('wood', 0, 0.44, 0, 0.56, 0.1, 0.46, 0.02)
    p.studs('wood', -0.15, 0.15, -0.1, 0.1, 0.54, 2, 2, 0.055, 0.03)
    return p


def bookshelf():  # 1.42 x 2.07 x 0.62
    p = Prop()
    for sx in (-1, 1):
        p.box('wood', sx * 0.685, 0, 0, 0.05, 2.07, 0.62, 0.012)
    p.box('wood', 0, 0, -0.29, 1.4, 2.07, 0.04, 0.01)
    for i in range(6):
        p.box('wood', 0, 0.0 + i * 0.4, 0, 1.4, 0.04, 0.62, 0.01) if i < 5 else p.box('wood', 0, 2.03, 0, 1.42, 0.04, 0.62, 0.012)
    cols = ['red', 'blue', 'green', 'yellow', 'orange', 'white', 'teal']
    for r in range(4):
        x = -0.62
        k = r * 3
        while x < 0.6:
            bw = 0.05 + 0.02 * ((k * 7) % 3)
            bh = 0.26 + 0.03 * ((k * 5) % 4)
            p.box(cols[k % len(cols)], x + bw / 2, 0.04 + r * 0.4 + 0.0, 0.05, bw, bh, 0.24, 0.008)
            x += bw + 0.006
            k += 1
    return p


def modern_cabinet():  # 2.44 x 0.68 x 0.56
    p = Prop()
    legs4(p, 'dark', 1.15, 0.22, 0.1, 0.035)
    p.box('wood', 0, 0.1, 0, 2.44, 0.58, 0.56, 0.03)
    for i in range(3):
        x = (i - 1) * 0.8
        p.box('dark', x, 0.15, 0.285, 0.76, 0.48, 0.02, 0.008)
        p.box('steel', x + 0.3, 0.3, 0.3, 0.04, 0.18, 0.025, 0.006)
    p.studs('wood', -1.05, 1.05, -0.18, 0.18, 0.68, 9, 2, 0.07, 0.03)
    return p


def drawer_cabinet():  # 1.14 x 1.88 x 0.54
    p = Prop()
    p.box('wood', 0, 0, 0, 1.14, 1.82, 0.54, 0.03)
    for i in range(5):
        y = 0.08 + i * 0.35
        p.box('dark', 0, y, 0.275, 1.0, 0.3, 0.02, 0.008)
        p.box('steel', 0, y + 0.13, 0.295, 0.3, 0.035, 0.025, 0.006)
    p.studs('wood', -0.4, 0.4, -0.12, 0.12, 1.82, 4, 2, 0.07, 0.04)
    return p


def metal_desk():  # 2 x 0.79 x 0.95
    p = Prop()
    p.box('grey', 0, 0.72, 0, 2.0, 0.07, 0.95, 0.02)
    p.box('steel', -0.85, 0, 0, 0.3, 0.72, 0.9, 0.02)
    p.box('steel', 0.85, 0, 0, 0.3, 0.72, 0.9, 0.02)
    p.box('steel', 0, 0.2, -0.42, 1.4, 0.5, 0.04, 0.01)
    for i in range(3):
        p.box('dark', 0.85, 0.05 + i * 0.22, 0.455, 0.26, 0.18, 0.02, 0.006)
    p.studs('grey', -0.8, 0.8, -0.3, 0.3, 0.79, 7, 3, 0.07, 0.03)
    return p


def monobloc_chair():  # 0.56 x 0.88 x 0.53
    p = Prop()
    legs4(p, 'grey', 0.22, 0.21, 0.44, 0.025)
    p.box('white', 0, 0.44, 0, 0.56, 0.06, 0.52, 0.02)
    p.box('white', 0, 0.49, -0.235, 0.52, 0.39, 0.05, 0.02)
    for sx in (-1, 1):
        p.box('white', sx * 0.26, 0.44, -0.04, 0.05, 0.2, 0.4, 0.015)
    p.studs('white', -0.15, 0.15, -0.1, 0.15, 0.5, 2, 2, 0.05, 0.03)
    return p


def desk_lamp():  # 0.2 x 0.87 x 0.49
    p = Prop()
    p.disc('dark', 0, 0, -0.16, 0.1, 0.09, 0.05, 12, 0.012)
    p.disc('steel', 0, 0.05, -0.16, 0.022, 0.022, 0.5, 8, 0.006)
    p.pipe('steel', 0, 0.55, -0.0, 0.02, 0.36, 'z', 8, 0.006)
    p.disc('dark', 0, 0.52, 0.2, 0.05, 0.12, 0.13, 12, 0.012)
    p.stud('lamp', 0, 0.52, 0.2, 0.04, 0.02)
    return p


def apt_bed():  # 4.09 x 1.2 x 2.2
    p = Prop()
    p.box('wood', 0, 0.12, 0, 4.09, 0.3, 2.2, 0.04)
    legs4(p, 'wood', 1.95, 1.0, 0.12, 0.07)
    p.box('white', -0.05, 0.42, 0, 3.8, 0.26, 2.05, 0.06)
    p.box('blue', 0.55, 0.66, 0, 2.5, 0.06, 2.1, 0.03)
    p.box('wood', -1.98, 0.12, 0, 0.12, 1.08, 2.2, 0.03)
    for z in (-0.5, 0.5):
        p.box('white', -1.55, 0.66, z, 0.55, 0.15, 0.8, 0.05)
    p.studs('blue', -0.5, 1.7, -0.9, 0.9, 0.72, 6, 4, 0.08, 0.04)
    return p


def apt_desk():  # 2.4 x 1.13 x 1.2
    p = Prop()
    p.box('wood', 0, 0.72, 0, 2.4, 0.08, 1.2, 0.025)
    for sx in (-1, 1):
        p.box('cream', sx * 1.1, 0, 0, 0.1, 0.72, 1.1, 0.02)
    p.box('cream', 0, 0.3, -0.5, 2.1, 0.42, 0.04, 0.01)
    p.box('black', 0.2, 0.8, -0.35, 0.18, 0.05, 0.2, 0.01)
    p.box('black', 0.2, 0.85, -0.38, 0.86, 0.28, 0.05, 0.015)
    p.box('screen', 0.2, 0.89, -0.345, 0.76, 0.2, 0.02, 0.006)
    p.box('steel', 0.2, 0.8, 0.12, 0.6, 0.03, 0.2, 0.01)
    p.studs('wood', -1.0, -0.4, -0.4, 0.4, 0.8, 4, 4, 0.07, 0.035)
    return p


def apt_tv():  # 5 x 1.7 x 1.83 (wall unit: low cabinet, big screen, speaker towers)
    p = Prop()
    p.box('dark', 0, 0.0, 0.5, 4.2, 0.55, 1.0, 0.04)
    p.box('black', 0, 0.55, -0.3, 3.6, 1.1, 0.12, 0.04)
    p.box('screen', 0, 0.62, -0.235, 3.4, 0.96, 0.02, 0.01)
    for sx in (-1, 1):
        p.box('dark', sx * 2.3, 0, -0.5, 0.45, 1.7, 0.6, 0.04)
        p.box('steel', sx * 2.3, 0.4, -0.19, 0.3, 0.3, 0.02, 0.01)
    p.box('dark', 0, 0.0, 0.9, 3.0, 0.25, 0.93, 0.04)
    p.studs('dark', -1.8, 1.8, 0.1, 0.9, 0.55, 8, 2, 0.08, 0.035)
    return p


def wardrobe():  # 2.2 x 2.6 x 0.94
    p = Prop()
    p.box('wood', 0, 0, 0, 2.2, 2.55, 0.94, 0.04)
    for sx in (-1, 1):
        p.box('cream', sx * 0.52, 0.1, 0.475, 1.0, 2.3, 0.025, 0.012)
        p.box('steel', sx * 0.1, 1.1, 0.5, 0.04, 0.3, 0.03, 0.008)
    p.studs('wood', -0.9, 0.9, -0.3, 0.3, 2.55, 6, 2, 0.08, 0.04)
    return p


def hosp_bed():  # 2.54 x 1.42 x 1.1
    p = Prop()
    p.box('steel', 0, 0.28, 0, 2.3, 0.08, 0.9, 0.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.box('rubber', sx * 1.0, 0, sz * 0.4, 0.16, 0.28, 0.16, 0.03)
    p.box('white', 0.1, 0.36, 0, 2.1, 0.2, 0.86, 0.05)
    p.box('mint', 0.3, 0.56, 0, 1.6, 0.06, 0.9, 0.03)
    p.box('white', -0.8, 0.56, 0, 0.5, 0.12, 0.6, 0.05)
    p.box('mint', -1.2, 0.2, 0, 0.12, 1.22, 1.1, 0.03)
    p.box('mint', 1.2, 0.2, 0, 0.1, 0.8, 1.1, 0.03)
    for sz in (-1, 1):
        p.pipe('steel', 0.2, 0.9, sz * 0.52, 0.025, 1.6, 'x', 8, 0.006)
    p.studs('mint', -0.1, 1.0, -0.3, 0.3, 0.62, 4, 2, 0.065, 0.035)
    return p


def hosp_desk():  # 6.1 x 1.58 x 1.5
    p = Prop()
    p.box('white', 0, 0, 0.1, 6.0, 1.05, 1.1, 0.04)
    p.box('teal', 0, 1.05, 0.1, 6.1, 0.08, 1.3, 0.03)
    p.box('steel', 0, 0.0, 0.67, 5.6, 0.12, 0.02, 0.006)
    for x in (-1.9, 0.4, 2.2):
        p.box('black', x, 1.13, -0.1, 0.7, 0.38, 0.05, 0.015)
        p.box('screen', x, 1.18, -0.07, 0.6, 0.28, 0.02, 0.006)
        p.box('black', x, 1.13, -0.08, 0.14, 0.1, 0.12, 0.01)
    p.box('red', 2.8, 1.13, 0.4, 0.5, 0.45, 0.04, 0.012)
    p.studs('teal', -2.8, 2.8, 0.3, 0.7, 1.13, 14, 1, 0.07, 0.035)
    return p


def wh_bench():  # 3.2 x 2.4 x 0.94
    p = Prop()
    p.box('steel', 0, 0.82, 0.05, 3.2, 0.1, 0.8, 0.02)
    legs4(p, 'steel', 1.5, 0.3, 0.82, 0.05)
    p.box('steel', 0, 0.3, 0.05, 3.0, 0.06, 0.7, 0.01)
    p.box('red', 0, 1.15, -0.42, 3.2, 1.25, 0.06, 0.02)
    for i in range(6):
        p.box('dark', -1.2 + i * 0.5, 1.5 + (i % 2) * 0.35, -0.36, 0.08, 0.4, 0.04, 0.01)
    p.box('steel', 0, 1.0, -0.3, 3.0, 0.05, 0.2, 0.01)
    p.studs('steel', -1.3, 1.3, -0.2, 0.3, 0.92, 9, 2, 0.065, 0.03)
    return p


def wh_chair():  # 0.67 x 1.28 x 0.68
    p = Prop()
    p.disc('dark', 0, 0, 0, 0.3, 0.3, 0.06, 5, 0.012)
    p.disc('steel', 0, 0.06, 0, 0.04, 0.04, 0.4, 8, 0.006)
    p.box('dark', 0, 0.46, 0.0, 0.58, 0.12, 0.56, 0.04)
    p.box('blue', 0, 0.56, 0.0, 0.54, 0.06, 0.5, 0.03)
    p.box('blue', 0, 0.62, -0.28, 0.52, 0.62, 0.1, 0.04)
    p.box('dark', 0, 1.2, -0.28, 0.3, 0.08, 0.1, 0.02)
    for sx in (-1, 1):
        p.box('dark', sx * 0.32, 0.64, 0, 0.05, 0.05, 0.4, 0.01)
    p.studs('blue', -0.14, 0.14, -0.1, 0.1, 0.62, 2, 2, 0.05, 0.03)
    return p


def wh_lockers():  # 3.4 x 2 x 0.56
    p = Prop()
    p.box('dark', 0, 0, 0, 3.4, 0.1, 0.56, 0.02)
    cols = ['blue', 'red', 'blue', 'red', 'blue', 'red']
    for i in range(6):
        x = -1.42 + i * 0.57
        p.box(cols[i], x, 0.1, 0, 0.55, 1.88, 0.56, 0.03)
        p.box('dark', x, 1.55, 0.285, 0.34, 0.2, 0.02, 0.006)
        p.box('steel', x + 0.18, 1.0, 0.3, 0.03, 0.2, 0.025, 0.006)
        p.studs(cols[i], x - 0.12, x + 0.12, -0.1, 0.1, 1.98, 2, 2, 0.05, 0.03)
    return p


def wh_suitstand():  # 1.09 x 2.19 x 1.0
    p = Prop()
    p.disc('steel', 0, 0, 0, 0.5, 0.45, 0.1, 14, 0.02)
    p.disc('steel', 0, 0.1, -0.1, 0.04, 0.04, 0.7, 8, 0.006)
    p.box('blue', 0, 0.75, -0.1, 0.5, 0.15, 0.28, 0.05)
    p.box('red', 0, 0.9, -0.1, 0.54, 0.7, 0.3, 0.06)
    p.box('yellow', 0, 1.2, -0.1, 0.2, 0.2, 0.31, 0.02)
    for sx in (-1, 1):
        p.box('blue', sx * 0.36, 1.0, -0.1, 0.14, 0.6, 0.18, 0.05)
        p.box('blue', sx * 0.14, 0.3, -0.1, 0.18, 0.5, 0.2, 0.05)
    p.box('red', 0, 1.6, -0.1, 0.34, 0.3, 0.3, 0.07)
    p.stud('red', 0, 1.9, -0.1, 0.08, 0.05)
    p.box('neon', 0, 2.1, -0.1, 0.9, 0.05, 0.05, 0.012)
    return p


def wh_lamp():  # 1.1 x 1.9 x 0.8
    p = Prop()
    p.disc('dark', 0, 0, 0, 0.4, 0.36, 0.08, 12, 0.02)
    p.disc('steel', 0, 0.08, 0, 0.05, 0.05, 1.6, 8, 0.008)
    p.pipe('steel', 0.3, 1.7, 0, 0.04, 0.6, 'x', 8, 0.008)
    p.disc('steel', 0.55, 1.4, 0, 0.35, 0.12, 0.3, 12, 0.02)
    p.stud('lamp', 0.55, 1.4, 0, 0.2, 0.03)
    return p


def wheelchair():  # 0.82 x 1.07 x 1.1
    p = Prop()
    for sx in (-1, 1):
        p.pipe('rubber', sx * 0.38, 0.3, 0.0, 0.3, 0.06, 'x', 14, 0.012)
        p.pipe('rubber', sx * 0.3, 0.09, 0.45, 0.09, 0.05, 'x', 10, 0.01)
        p.box('steel', sx * 0.3, 0.35, -0.1, 0.04, 0.04, 0.9, 0.01)
        p.box('steel', sx * 0.3, 0.4, -0.4, 0.04, 0.67, 0.04, 0.01)
        p.box('dark', sx * 0.3, 0.7, -0.5, 0.06, 0.06, 0.16, 0.012)
    p.box('blue', 0, 0.42, -0.05, 0.52, 0.08, 0.5, 0.03)
    p.box('blue', 0, 0.5, -0.32, 0.52, 0.5, 0.07, 0.03)
    p.studs('blue', -0.12, 0.12, -0.15, 0.1, 0.5, 2, 2, 0.05, 0.03)
    return p


def stove():  # 0.5 x 0.88 x 0.69
    p = Prop()
    p.box('white', 0, 0, 0, 0.5, 0.82, 0.69, 0.03)
    p.box('black', 0, 0.82, 0, 0.5, 0.06, 0.69, 0.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.disc('dark', sx * 0.12, 0.88, sz * 0.16, 0.07, 0.07, 0.015, 12, 0.004)
    p.box('black', 0, 0.12, 0.35, 0.4, 0.44, 0.02, 0.008)
    p.box('steel', 0, 0.6, 0.36, 0.4, 0.03, 0.03, 0.008)
    for i in range(4):
        p.box('red', -0.15 + i * 0.1, 0.7, 0.355, 0.05, 0.05, 0.03, 0.01)
    return p


def lab_console():  # 2.4 x 1.7 x 1.4
    p = Prop()
    p.box('steel', 0, 0, 0.05, 2.4, 0.9, 1.2, 0.05)
    p.box('white', 0, 0.9, 0.05, 2.4, 0.06, 1.2, 0.03)
    p.box('screen', 0, 0.96, 0.25, 2.1, 0.03, 0.7, 0.01)
    p.box('dark', 0, 0.9, -0.55, 2.3, 0.8, 0.12, 0.04)
    p.box('screen', 0, 1.05, -0.485, 2.0, 0.5, 0.02, 0.008)
    p.box('dark', 0, 0.1, 0.66, 2.0, 0.2, 0.03, 0.008)
    p.studs('white', -1.0, 1.0, 0.5, 0.58, 0.96, 6, 1, 0.06, 0.03)
    return p


def wh_station():  # 3.3 x 2.8 x 1.7
    p = Prop()
    p.box('steel', 0, 0, 0.1, 3.3, 1.0, 1.4, 0.05)
    p.box('dark', 0, 1.0, 0.1, 3.3, 0.07, 1.4, 0.03)
    p.box('screen', 0, 1.07, 0.35, 2.9, 0.03, 0.8, 0.01)
    p.box('dark', 0, 1.0, -0.62, 3.2, 1.8, 0.1, 0.04)
    p.box('screen', -0.8, 1.3, -0.55, 1.4, 1.2, 0.02, 0.01)
    p.box('neon', 0.9, 1.3, -0.55, 1.2, 1.2, 0.02, 0.01)
    p.box('neon', 0, 0.12, 0.81, 3.0, 0.05, 0.03, 0.01)
    return p


def wh_console():  # 9.8 x 4.9 x 2.33
    p = Prop()
    p.box('white', 0, 0, 0.3, 9.8, 1.1, 2.0, 0.06)
    p.box('dark', 0, 1.1, 0.3, 9.8, 0.1, 2.0, 0.04)
    p.box('screen', 0, 1.2, 0.6, 9.0, 0.03, 1.2, 0.01)
    p.box('dark', 0, 1.1, -0.95, 9.8, 3.8, 0.14, 0.05)
    for i, k in enumerate(['screen', 'neon', 'screen', 'amber', 'screen']):
        p.box(k, -3.8 + i * 1.9, 1.5, -0.86, 1.7, 2.9, 0.02, 0.01)
    p.studs('white', -4.4, 4.4, 0.5, 1.1, 1.2, 22, 2, 0.07, 0.03)
    return p


def tool_cart():  # 1.32 x 0.97 x 0.88
    p = Prop()
    legs4(p, 'rubber', 0.55, 0.32, 0.1, 0.07)
    p.box('red', 0, 0.1, 0, 1.3, 0.72, 0.8, 0.04)
    for i in range(3):
        p.box('dark', 0, 0.16 + i * 0.22, 0.405, 1.1, 0.17, 0.02, 0.008)
        p.box('steel', 0, 0.24 + i * 0.22, 0.425, 0.5, 0.03, 0.025, 0.006)
    p.box('steel', 0, 0.82, 0, 1.32, 0.05, 0.88, 0.02)
    p.studs('steel', -0.55, 0.55, -0.3, 0.3, 0.87, 6, 3, 0.06, 0.03)
    return p


def hand_truck():  # 0.84 x 1.4 x 0.55
    p = Prop()
    for sx in (-1, 1):
        p.box('steel', sx * 0.17, 0.1, -0.2, 0.05, 1.3, 0.05, 0.01)
        p.pipe('rubber', sx * 0.38, 0.17, -0.1, 0.17, 0.08, 'x', 12, 0.012)
        p.box('steel', sx * 0.17, 0.08, 0.0, 0.05, 0.05, 0.4, 0.01)
    for y in (0.5, 0.9, 1.3):
        p.box('steel', 0, y, -0.2, 0.4, 0.04, 0.05, 0.01)
    p.box('steel', 0, 0.06, 0.1, 0.42, 0.04, 0.4, 0.012)
    p.box('red', 0, 1.35, -0.2, 0.4, 0.05, 0.05, 0.015)
    return p


def storage_cart():  # 1.62 x 1.39 x 1.1
    p = Prop()
    for sx in (-1, 1):
        for sz in (-1, 1):
            p.box('steel', sx * 0.76, 0.12, sz * 0.5, 0.06, 1.25, 0.06, 0.012)
            p.pipe('rubber', sx * 0.76, 0.09, sz * 0.5, 0.09, 0.06, 'x', 10, 0.01)
    for y in (0.2, 0.62, 1.04):
        p.box('steel', 0, y, 0, 1.58, 0.06, 1.06, 0.02)
        p.studs('steel', -0.6, 0.6, -0.3, 0.3, y + 0.06, 5, 2, 0.06, 0.03)
    p.box('dark', 0, 1.1, -0.53, 1.5, 0.3, 0.03, 0.01)
    return p


def generator():  # 0.8 x 0.57 x 0.61
    p = Prop()
    p.box('steel', 0, 0, 0, 0.8, 0.06, 0.6, 0.015)
    p.box('red', 0, 0.06, 0.0, 0.7, 0.42, 0.5, 0.05)
    p.box('dark', 0.2, 0.2, 0.255, 0.3, 0.2, 0.02, 0.006)
    p.stud('ledg', 0.12, 0.34, 0.27, 0.025, 0.02)
    p.stud('ledr', 0.28, 0.34, 0.27, 0.025, 0.02)
    p.box('steel', 0, 0.48, 0, 0.74, 0.04, 0.04, 0.01)
    for sx in (-1, 1):
        p.box('steel', sx * 0.36, 0.06, 0, 0.04, 0.46, 0.04, 0.01)
    p.studs('red', -0.2, 0.2, -0.12, 0.12, 0.48, 3, 2, 0.05, 0.03)
    return p


def searchlight():  # 0.14 x 0.21 x 0.23 (lamp head points along +z)
    p = Prop()
    p.box('dark', 0, 0, 0, 0.14, 0.04, 0.14, 0.01)
    p.disc('steel', 0, 0.04, 0, 0.03, 0.03, 0.07, 8, 0.006)
    p.pipe('steel', 0, 0.155, 0, 0.055, 0.23, 'z', 10, 0.01)
    p.box('lamp', 0, 0.12, 0.105, 0.085, 0.07, 0.022, 0.006)
    p.stud('steel', 0, 0.21, -0.04, 0.025, 0.012)
    return p


def welding_cart():  # 0.96 x 1.41 x 0.69
    p = Prop()
    p.box('red', 0, 0.1, 0, 0.9, 0.12, 0.6, 0.03)
    for sx in (-1, 1):
        p.pipe('rubber', sx * 0.4, 0.1, 0.25, 0.1, 0.05, 'x', 10, 0.01)
        p.pipe('rubber', sx * 0.4, 0.1, -0.25, 0.1, 0.05, 'x', 10, 0.01)
    p.disc('green', -0.2, 0.22, 0.0, 0.14, 0.14, 1.05, 12, 0.02)
    p.disc('steel', 0.2, 0.22, 0.0, 0.14, 0.14, 1.15, 12, 0.02)
    p.stud('steel', -0.2, 1.27, 0, 0.05, 0.04)
    p.stud('steel', 0.2, 1.37, 0, 0.05, 0.04)
    p.box('dark', 0, 0.8, 0.28, 0.6, 0.04, 0.04, 0.01)
    p.box('amber', 0.3, 0.5, 0.3, 0.1, 0.1, 0.02, 0.006)
    return p


def barrel_stove():  # 0.6 x 0.87 x 0.61
    p = Prop()
    p.disc('rust', 0, 0.0, 0, 0.28, 0.3, 0.6, 14, 0.03)
    p.disc('dark', 0, 0.6, 0, 0.3, 0.3, 0.05, 14, 0.015)
    p.disc('dark', 0.05, 0.65, -0.05, 0.07, 0.06, 0.22, 10, 0.01)
    p.box('dark', 0, 0.18, 0.28, 0.24, 0.22, 0.06, 0.02)
    p.box('amber', 0, 0.22, 0.31, 0.14, 0.12, 0.02, 0.006)
    for sx in (-1, 1):
        p.box('dark', sx * 0.2, 0, 0.0, 0.08, 0.06, 0.4, 0.015)
    p.stud('rust', 0, 0.6, 0.15, 0.06, 0.03)
    return p


SPECS3 = {
    'toy_ArmChair_01': lambda: seating(0.84, 1.07, 0.76, 'orange'), 'toy_Sofa_01': lambda: seating(1.58, 0.8, 0.66, 'blue', 2),
    'toy_sofa_02': lambda: seating(1.8, 0.71, 0.82, 'brown', 2), 'toy_sofa_03': lambda: seating(2.72, 1.12, 0.92, 'red', 3, 0.2),
    'toy_coffee_table_round_01': coffee_table, 'toy_dining_chair_02': dining_chair, 'toy_dining_table': dining_table, 'toy_side_table_01': side_table,
    'toy_wooden_bookshelf_worn': bookshelf, 'toy_modern_wooden_cabinet': modern_cabinet, 'toy_drawer_cabinet': drawer_cabinet,
    'toy_metal_office_desk': metal_desk, 'toy_plastic_monobloc_chair_01': monobloc_chair, 'toy_desk_lamp_arm_01': desk_lamp,
    'toy_apt_bed': apt_bed, 'toy_apt_desk': apt_desk, 'toy_apt_tv': apt_tv, 'toy_apt_wardrobe': wardrobe, 'toy_hosp_bed': hosp_bed, 'toy_hosp_desk': hosp_desk,
    'toy_wh_bench': wh_bench, 'toy_wh_chair': wh_chair, 'toy_wh_lockers': wh_lockers, 'toy_wh_suitstand': wh_suitstand, 'toy_wh_lamp': wh_lamp,
    'toy_wheelchair_01': wheelchair, 'toy_electric_stove': stove, 'toy_lab_console': lab_console, 'toy_wh_station': wh_station, 'toy_wh_console': wh_console,
    'toy_tool_cart': tool_cart, 'toy_hand_truck': hand_truck, 'toy_industrial_storage_cart': storage_cart, 'toy_portable_generator': generator,
    'toy_portable_searchlight': searchlight, 'toy_portable_welding_cart': welding_cart, 'toy_barrel_stove': barrel_stove,
}
SPECS.update(SPECS3)


# ---- gameplay props (4th batch): centred models keep the original model's bbox and origin --------------------------------------------
def rbox(p, key, cx, cy, cz, w, h, d, ang, bevel=0.04):
    """box w (tangential x) h (radial y) d (z) rotated about z by ang, centred at (cx,cy,cz) - used for the ring segments"""
    t = bmesh.new()
    r = bmesh.ops.create_cube(t, size=1.0)
    for v in r['verts']:
        v.co.x *= w
        v.co.y *= h
        v.co.z *= d
    bevel_sharp(t, min(bevel, min(w, h, d) * 0.4), 2)
    bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(ang, 3, 'Z'), verts=t.verts[:])
    bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
    merge_into(p.bm(key), t)


def shard():  # 0.98 x 1.0 x 0.98 centred on the origin: glowing hex gem on a stud
    p = Prop()
    p.disc('neon', 0, -0.5, 0, 0.06, 0.45, 0.42, 6, 0.03)
    p.disc('neon', 0, -0.08, 0, 0.45, 0.34, 0.3, 6, 0.03)
    p.disc('white', 0, 0.22, 0, 0.3, 0.3, 0.1, 6, 0.02)
    p.stud('white', 0, 0.32, 0, 0.17, 0.18)
    return p


def race_gate():  # faces +z, centred, ring outer radius ~5.3, depth ~1.0 (orig bbox 10.64 x 10.64 x 1.01)
    p = Prop()
    n, R = 24, 4.95
    L = 2 * R * math.tan(math.pi / n) * 0.96
    for i in range(n):
        a = 2 * math.pi * i / n
        cx, cy = R * math.cos(a), R * math.sin(a)
        key = 'green' if i % 2 == 0 else 'ledg'
        rbox(p, key, cx, cy, 0, L, 0.7, 0.9, a - math.pi / 2)
    for i in range(0, n, 2):  # round studs facing the viewer on the solid bricks
        a = 2 * math.pi * i / n
        p.plate('white', R * math.cos(a), R * math.sin(a), 0.49, 0.2, 0.14, 12)
    return p


def beacon():  # ~1.09 x 1.12 x 1.03 floating marker diamond; the 'greenled' material is re-tinted per objective
    p = Prop()
    p.disc('greenled', 0, -0.56, 0, 0.03, 0.5, 0.5, 4, 0.02)
    p.disc('greenled', 0, -0.06, 0, 0.5, 0.03, 0.5, 4, 0.02)
    p.disc('white', 0, -0.13, 0, 0.55, 0.55, 0.12, 4, 0.02)
    p.stud('white', 0, 0.44, 0, 0.07, 0.12)
    return p


def drone():  # 1.78 x 1.19 x 1.78 centred ~y 0.07: plus-shaped frame, four rotors, red eye at +z
    p = Prop()
    p.box('dark', 0, -0.2, 0, 0.62, 0.46, 0.62, 0.07)
    p.box('dark', 0, -0.05, 0, 1.2, 0.1, 0.16, 0.03)
    p.box('dark', 0, -0.05, 0, 0.16, 0.1, 1.2, 0.03)
    for sx, sz in ((0.6, 0), (-0.6, 0), (0, 0.6), (0, -0.6)):
        p.box('dark', sx, -0.12, sz, 0.12, 0.2, 0.12, 0.02)
        p.disc('steel', sx, 0.08, sz, 0.29, 0.29, 0.05, 16, 0.02)
        p.stud('yellow', sx, 0.13, sz, 0.06, 0.07)
    p.box('yellow', 0, -0.2, 0, 0.66, 0.1, 0.66, 0.03)
    p.disc('dark', 0, 0.26, 0, 0.2, 0.14, 0.4, 10, 0.03)
    p.stud('red', 0, 0.62, 0, 0.05, 0.05)
    p.box('ledr', 0, -0.13, 0.31, 0.3, 0.14, 0.05, 0.02)
    for sx in (-0.22, 0.22):
        p.box('steel', sx, -0.525, 0, 0.07, 0.07, 0.62, 0.02)
        p.box('steel', sx, -0.46, 0.22, 0.05, 0.28, 0.05, 0.01)
        p.box('steel', sx, -0.46, -0.22, 0.05, 0.28, 0.05, 0.01)
    return p


def metro():  # 3.56 x 3.75 x 14.18, centred ~y 1.48 (bottom at about -0.39), long axis z
    p = Prop()
    p.box('dark', 0, -0.39, 0, 2.6, 0.74, 12.4, 0.05)
    for z in (-4.6, 4.6):
        for sx in (-1.3, 1.3):
            p.disc('rubber', sx, -0.39, z, 0.42, 0.42, 0.3, 14, 0.03)
    p.box('red', 0, 0.35, 0, 3.4, 1.55, 14.1, 0.1)
    p.box('white', 0, 0.85, 0, 3.46, 0.14, 14.16, 0.04)
    for sx in (-1.745, 1.745):
        p.box('glass', sx, 1.45, 0, 0.06, 1.0, 12.8, 0.02)
    for z in (-6.8, -2.3, 2.3, 6.8):
        p.box('white', 0, 1.4, z, 3.5, 1.1, 0.16, 0.03)
    p.box('white', 0, 2.5, 0, 3.4, 0.55, 14.1, 0.1)
    p.box('dark', 0, 2.95, 0, 3.0, 0.3, 13.6, 0.08)
    p.studs('yellow', -1.25, 1.25, -6.4, 6.4, 3.1, 3, 10, 0.2, 0.11)
    p.box('ledr', 0, 1.75, -7.06, 1.6, 0.3, 0.05, 0.02)
    p.box('ledg', 0, 1.75, 7.06, 1.6, 0.3, 0.05, 0.02)
    return p


def orb():  # 1.74 x 1.67 x 1.67 centred: glowing studded sphere
    p = Prop()
    p.disc('violet', 0, -0.83, 0, 0.25, 0.8, 0.45, 12, 0.03)
    p.disc('violet', 0, -0.38, 0, 0.8, 0.8, 0.76, 12, 0.03)
    p.disc('violet', 0, 0.38, 0, 0.8, 0.28, 0.45, 12, 0.03)
    for a in range(0, 360, 60):
        r = math.radians(a)
        p.stud('white', 0.8 * math.cos(r), -0.05, 0.8 * math.sin(r), 0.12, 0.1)
    p.stud('white', 0, 0.8, 0, 0.14, 0.04)
    return p


SPECS4 = {'toy_collect_shard': shard, 'toy_race_gate': race_gate, 'toy_quest_beacon': beacon, 'toy_drone_unit': drone, 'toy_metro_car': metro, 'toy_anomaly_orb': orb}
SPECS.update(SPECS4)


# ---- interior structure pieces (5th batch) -----------------------------------------------------------------------------------------------
def ug_pillar():  # 0.95 x 5.6 x 0.95: brick-course support column with a hazard band
    p = Prop()
    p.box('dark', 0, 0, 0, 0.95, 0.22, 0.95, 0.04)
    for i in range(5):
        p.box('grey' if i % 2 == 0 else 'steel', 0, 0.22 + i * 1.0, 0, 0.8, 0.98, 0.8, 0.05)
    p.box('yellow', 0, 0.45, 0, 0.84, 0.28, 0.84, 0.03)
    p.box('black', 0, 0.73, 0, 0.84, 0.1, 0.84, 0.02)
    p.box('yellow', 0, 1.35, 0, 0.84, 0.28, 0.84, 0.03)
    p.box('dark', 0, 5.22, 0, 0.95, 0.38, 0.95, 0.05)
    return p


def base_pillar():  # 1.35 x 4.0 x 1.35 with glowing light strips
    p = Prop()
    p.box('steel', 0, 0, 0, 1.35, 0.2, 1.35, 0.04)
    p.box('white', 0, 0.2, 0, 1.0, 3.5, 1.0, 0.06)
    for sx, sz, w, d in ((0.505, 0, 0.04, 0.22), (-0.505, 0, 0.04, 0.22), (0, 0.505, 0.22, 0.04), (0, -0.505, 0.22, 0.04)):
        p.box('neon', sx, 0.5, sz, w, 2.9, d, 0.01)
    p.box('steel', 0, 3.7, 0, 1.35, 0.3, 1.35, 0.04)
    return p


def hosp_partition():  # 0.15 x 3.0 x 12.08, long axis z: mint panels with a window band
    p = Prop()
    L, n = 12.08, 6
    seg = L / n
    for i in range(n):
        z = -L / 2 + seg * (i + 0.5)
        p.box('mint', 0, 0, z, 0.15, 1.05, seg - 0.06, 0.02)
        p.box('glass', 0, 1.05, z, 0.08, 1.4, seg - 0.2, 0.01)
        p.box('mint', 0, 2.45, z, 0.15, 0.55, seg - 0.06, 0.02)
    for i in range(1, n):
        p.box('white', 0, 0, -L / 2 + seg * i, 0.15, 3.0, 0.12, 0.02)
    p.studs('white', -0.0, 0.0, -L / 2 + 0.4, L / 2 - 0.4, 3.0, 1, 12, 0.045, 0.04)
    return p


def wh_corepod():  # 5.2 x 5.0 x 5.2 open frame around the reactor core
    p = Prop()
    p.box('dark', 0, 0, 0, 5.2, 0.3, 5.2, 0.05)
    p.box('steel', 0, 0.3, 0, 4.4, 0.12, 4.4, 0.03)
    for sx in (-2.2, 2.2):
        for sz in (-2.2, 2.2):
            p.box('steel', sx, 0.3, sz, 0.4, 4.3, 0.4, 0.05)
            p.box('yellow', sx, 0.7, sz, 0.44, 0.3, 0.44, 0.03)
    p.box('dark', 0, 4.6, 0, 5.2, 0.4, 0.4, 0.05)
    p.box('dark', 0, 4.6, 2.4, 5.2, 0.4, 0.4, 0.05)
    p.box('dark', 0, 4.6, -2.4, 5.2, 0.4, 0.4, 0.05)
    p.box('dark', 2.4, 4.6, 0, 0.4, 0.4, 5.2, 0.05)
    p.box('dark', -2.4, 4.6, 0, 0.4, 0.4, 5.2, 0.05)
    p.studs('neon', -1.8, 1.8, -1.8, 1.8, 0.42, 4, 4, 0.18, 0.08)
    return p


def ug_track():  # 62 x 0.15 x 4.6 sleepers and two rails
    p = Prop()
    n = 66
    for i in range(n):
        p.box('brown', -31 + 62 * (i + 0.5) / n, 0, 0, 0.34, 0.09, 4.6, 0.015, 1)
    for sz in (-1.0, 1.0):
        p.box('steel', 0, 0.09, sz, 62, 0.06, 0.12, 0.01, 1)
    return p


def lab_platform():  # 10.2 x 1.45 x 10.2 raised studded platform with a hazard edge
    p = Prop()
    p.box('grey', 0, 0, 0, 10.2, 1.2, 10.2, 0.08)
    p.box('dark', 0, 1.2, 0, 10.2, 0.2, 10.2, 0.05)
    p.box('yellow', 0, 1.2, 5.0, 10.2, 0.2, 0.2, 0.02)
    p.box('yellow', 0, 1.2, -5.0, 10.2, 0.2, 0.2, 0.02)
    p.box('yellow', 5.0, 1.2, 0, 0.2, 0.2, 10.2, 0.02)
    p.box('yellow', -5.0, 1.2, 0, 0.2, 0.2, 10.2, 0.02)
    for i in range(7):  # 7 x 7 low-poly studs
        for j in range(7):
            p.disc('steel', -4.2 + i * 1.4, 1.4, -4.2 + j * 1.4, 0.2, 0.2, 0.05, 8, 0.008)
    return p


def reactor_core(key):  # 3.5 x 3.39 x 3.4 centred: glowing studded gem
    def build():
        p = Prop()
        p.disc(key, 0, -1.69, 0, 0.3, 1.5, 0.9, 8, 0.04)
        p.disc(key, 0, -0.79, 0, 1.5, 1.7, 1.2, 8, 0.04)
        p.disc(key, 0, 0.41, 0, 1.7, 0.9, 0.9, 8, 0.04)
        p.disc(key, 0, 1.31, 0, 0.9, 0.25, 0.38, 8, 0.03)
        for a in range(0, 360, 60):
            r = math.radians(a)
            p.stud('white', 1.7 * math.cos(r), -0.2, 1.7 * math.sin(r), 0.2, 0.14)
        return p
    return build


def reactor_ring():  # 7.6 x 7.57 x 0.8 centred, faces +z
    p = Prop()
    n, R = 20, 3.3
    L = 2 * R * math.tan(math.pi / n) * 0.97
    for i in range(n):
        a = 2 * math.pi * i / n
        rbox(p, 'steel' if i % 2 == 0 else 'neon', R * math.cos(a), R * math.sin(a), 0, L, 0.8, 0.8, a - math.pi / 2, 0.05)
    return p


SPECS5 = {'toy_ug_pillar': ug_pillar, 'toy_base_pillar': base_pillar, 'toy_hosp_partition': hosp_partition, 'toy_wh_corepod': wh_corepod, 'toy_ug_track': ug_track,
          'toy_lab_platform': lab_platform, 'toy_reactor_core_blue': reactor_core('neon'), 'toy_reactor_core_orange': reactor_core('amber'), 'toy_reactor_ring': reactor_ring}
SPECS.update(SPECS5)


def finish(name, p):
    R = Matrix.Rotation(math.pi / 2, 4, 'X')
    objs = []
    for key, bm in p.b.items():
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        if not bm.faces:
            bm.free()
            continue
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        for f in bm.faces:
            f.smooth = True
        bmesh.ops.transform(bm, matrix=R, verts=bm.verts[:])
        me = bpy.data.meshes.new(key)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(make_mat(key))
        ob = bpy.data.objects.new(key, me)
        bpy.context.scene.collection.objects.link(ob)
        objs.append(ob)
    bpy.context.view_layer.update()
    for ob in objs:
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        wn = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        wn.mode = 'FACE_AREA'
        wn.weight = 60
        wn.keep_sharp = False
        try:
            bpy.ops.object.modifier_apply(modifier='wn')
        except Exception as e:
            print('weighted normal failed', ob.name, e)
        ob.select_set(False)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False, export_cameras=False, export_lights=False)
    print('TOYPROP', name, sum(len(o.data.polygons) for o in objs), 'faces', len(objs), 'objects', os.path.getsize(path) // 1024, 'KB', flush=True)


if __name__ == '__main__':
    ONLY = os.environ.get('ONLY')  # optional: comma-separated names to build just a few
    for n, fn in SPECS.items():
        if ONLY and n not in ONLY.split(','):
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        finish(n, fn())
