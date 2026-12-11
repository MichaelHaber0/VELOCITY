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
