# Original articulated brick-toy figure parts, modelled in Blender (bpy) with real bevels and weighted normals.
# usage: python tools/blender_toy.py OUT_DIR   ->  OUT_DIR/toy_figure.glb  (one mesh object per part)
#
# Conventions (game space, metres, y up, +z = front/toe, figure stands on y=0 at a unit scale of ~1.75 m):
#   pelvis joint (0,0.66,0) -> spine joint +0.07 -> neck +0.46 -> head joint +0.04
#   shoulders at spine (+-0.215, 0.40, 0); elbow 0.22 below; wrist 0.20 below elbow;  hips at (+-0.085, 0, 0) of the pelvis, knee 0.33 below.
# Every part is placed in the local frame of the joint it is parented to in the game (see Char.buildToy in src/character.js).
# UV atlas (glTF uv, origin top-left):  face  u 0..0.5 v 0..0.5 | torso front u 0.5..1 v 0..0.5 | torso back u 0.5..1 v 0.5..1
# everything else samples a white texel at (0.03, 0.97) and is coloured by vertex colour in the game.
import sys, os, math
import bpy, bmesh
from mathutils import Vector, Matrix

OUT = sys.argv[-1] if len(sys.argv) > 1 and not sys.argv[-1].endswith('.py') else '/tmp/toy_out'
os.makedirs(OUT, exist_ok=True)
PARTS = {}
WHITE = (0.03, 0.97)


def tmp():
    return bmesh.new()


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


def prim_box(main, cx, cy, cz, w, h, d, bevel=0.012, seg=2, top=(1, 1), bot=(1, 1), ry=0.0):
    t = tmp()
    r = bmesh.ops.create_cube(t, size=1.0)
    for v in r['verts']:
        k = v.co.y + 0.5
        sx = bot[0] * (1 - k) + top[0] * k
        sz = bot[1] * (1 - k) + top[1] * k
        v.co.x = v.co.x * w * sx
        v.co.z = v.co.z * d * sz
        v.co.y = v.co.y * h
    if ry:
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(ry, 3, 'Y'), verts=t.verts[:])
    bevel_sharp(t, min(bevel, min(w, h, d) * 0.45), seg)
    bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
    merge_into(main, t)


def prim_cyl(main, cx, cy, cz, rb, rt, h, seg=20, axis='y', bevel=0.006, bseg=2, cap=True):
    t = tmp()
    bmesh.ops.create_cone(t, cap_ends=cap, cap_tris=False, segments=seg, radius1=rb, radius2=rt, depth=h, calc_uvs=False)
    if axis == 'y':
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=t.verts[:])
    elif axis == 'x':
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'), verts=t.verts[:])
    if bevel > 0:
        bevel_sharp(t, min(bevel, h * 0.4, max(rb, rt) * 0.4), bseg, 0.6)
    bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
    merge_into(main, t)


def prim_sph(main, cx, cy, cz, rx, ry, rz, us=18, vs=10, ycut=None, ycut_hi=None):
    t = tmp()
    bmesh.ops.create_uvsphere(t, u_segments=us, v_segments=vs, radius=1.0)
    for v in t.verts:
        v.co.x *= rx
        v.co.y *= ry
        v.co.z *= rz
    # the uv sphere is generated around Z; make y the pole axis
    bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'), verts=t.verts[:])
    if ycut is not None:
        g = t.verts[:] + t.edges[:] + t.faces[:]
        bmesh.ops.bisect_plane(t, geom=g, plane_co=(0, ycut - cy, 0), plane_no=(0, 1, 0), clear_inner=True)
    if ycut_hi is not None:
        g = t.verts[:] + t.edges[:] + t.faces[:]
        bmesh.ops.bisect_plane(t, geom=g, plane_co=(0, ycut_hi - cy, 0), plane_no=(0, 1, 0), clear_outer=True)
    bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
    merge_into(main, t)


def prim_wedge(main, pts, thick, cz=0.0, bevel=0.006):
    """extruded polygon in the xy plane (pts), thickness along z"""
    t = tmp()
    vs = [t.verts.new((x, y, -thick / 2)) for x, y in pts]
    f = t.faces.new(vs)
    r = bmesh.ops.extrude_face_region(t, geom=[f])
    vv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(t, vec=(0, 0, thick), verts=vv)
    bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
    bevel_sharp(t, bevel, 1, 0.5)
    bmesh.ops.translate(t, vec=(0, 0, cz), verts=t.verts[:])
    merge_into(main, t)


def cut_faces(m, pred):
    bmesh.ops.delete(m, geom=[f for f in m.faces if pred(f.calc_center_median())], context='FACES')


def part(name, uv='white'):
    def deco(fn):
        PARTS[name] = (fn, uv)
        return fn
    return deco


# --------------------------------------------------------------------------------------------- body parts
@part('toy_head', 'head')
def _head(m):
    prim_cyl(m, 0, 0.15, 0, 0.142, 0.136, 0.30, seg=28, bevel=0.022, bseg=3)       # molded head
    prim_cyl(m, 0, 0.0, 0, 0.05, 0.05, 0.06, seg=16, bevel=0.0, cap=True)           # neck peg (inside head cup)
    # small ears (molded bumps)
    for s in (-1, 1):
        prim_cyl(m, s * 0.142, 0.15, 0.0, 0.026, 0.026, 0.02, seg=12, axis='x', bevel=0.004, bseg=1)


@part('toy_stud')
def _stud(m):
    prim_cyl(m, 0, 0.322, 0, 0.056, 0.052, 0.05, seg=20, bevel=0.007, bseg=2)       # top stud (only on bald, bare heads)


@part('toy_torso', 'torso')
def _torso(m):
    prim_box(m, 0, 0.23, 0, 0.385, 0.46, 0.215, bevel=0.02, seg=3, top=(1.0, 1.0), bot=(0.86, 0.95))
    prim_cyl(m, 0, 0.462, 0, 0.056, 0.05, 0.035, seg=18, bevel=0.005, bseg=1)       # neck stud
    for s in (-1, 1):                                                                 # shoulder pegs
        prim_cyl(m, s * 0.2, 0.395, 0, 0.034, 0.034, 0.05, seg=14, axis='x', bevel=0.004, bseg=1)
    prim_box(m, 0, 0.012, 0, 0.30, 0.03, 0.18, bevel=0.008, seg=1)                  # lower plate


@part('toy_hips', 'white')
def _hips(m):
    prim_box(m, 0, 0.0, 0, 0.35, 0.15, 0.21, bevel=0.022, seg=3, top=(0.96, 0.97), bot=(0.99, 1.0))
    prim_box(m, 0, -0.06, 0.1, 0.07, 0.05, 0.02, bevel=0.006, seg=1)                # front groove


@part('toy_belt', 'white')
def _belt(m):
    prim_box(m, 0, 0.005, 0, 0.358, 0.034, 0.218, bevel=0.007, seg=1)


@part('toy_buckle', 'white')
def _buckle(m):
    prim_box(m, 0, 0.005, 0.108, 0.07, 0.05, 0.016, bevel=0.005, seg=1)


def arm_upper(m, s):
    prim_sph(m, 0, 0.0, 0, 0.056, 0.056, 0.056)
    prim_box(m, 0, -0.095, 0, 0.098, 0.2, 0.104, bevel=0.016, seg=2, top=(1.0, 1.0), bot=(0.93, 0.93))
    prim_cyl(m, 0, -0.205, 0, 0.044, 0.044, 0.108, seg=16, axis='x', bevel=0.004, bseg=1)   # elbow hinge


def arm_fore(m, s):
    prim_box(m, 0, -0.085, 0, 0.088, 0.17, 0.094, bevel=0.014, seg=2, top=(1.0, 1.0), bot=(0.92, 0.92))
    prim_cyl(m, 0, 0.0, 0, 0.041, 0.041, 0.1, seg=16, axis='x', bevel=0.004, bseg=1)
    prim_cyl(m, 0, -0.18, 0, 0.034, 0.034, 0.03, seg=14, bevel=0.003, bseg=1)               # wrist swivel


def hand(m, s):
    # C-claw: back wall + two fingers, opening toward +z; origin = wrist
    prim_box(m, 0, -0.245, -0.022, 0.084, 0.094, 0.03, bevel=0.012, seg=2)
    prim_box(m, 0, -0.213, 0.012, 0.084, 0.03, 0.07, bevel=0.01, seg=2)
    prim_box(m, 0, -0.277, 0.012, 0.084, 0.03, 0.07, bevel=0.01, seg=2)
    prim_box(m, s * 0.047, -0.245, 0.0, 0.022, 0.07, 0.04, bevel=0.007, seg=1)             # thumb ridge


for _s, _n in ((-1, 'L'), (1, 'R')):
    PARTS['toy_arm_u_' + _n] = ((lambda s: (lambda m: arm_upper(m, s)))(_s), 'white')
    PARTS['toy_arm_f_' + _n] = ((lambda s: (lambda m: arm_fore(m, s)))(_s), 'white')
    PARTS['toy_hand_' + _n] = ((lambda s: (lambda m: hand(m, s)))(_s), 'white')


def thigh(m, s):
    prim_box(m, 0, -0.15, 0, 0.158, 0.31, 0.172, bevel=0.02, seg=3, top=(1.0, 1.0), bot=(0.93, 0.95))
    prim_cyl(m, 0, 0.02, 0, 0.056, 0.056, 0.14, seg=16, axis='x', bevel=0.004, bseg=1)       # hip hinge


def shin(m, s):
    prim_cyl(m, 0, 0.0, 0, 0.056, 0.056, 0.15, seg=16, axis='x', bevel=0.004, bseg=1)         # knee hinge at the knee joint
    prim_box(m, 0, -0.11, 0, 0.145, 0.19, 0.16, bevel=0.017, seg=2, top=(1.0, 1.0), bot=(0.95, 0.97))


def boot(m, s):
    prim_box(m, 0, -0.265, 0.06, 0.158, 0.1, 0.3, bevel=0.024, seg=3, top=(0.92, 0.7), bot=(1.0, 1.0))
    prim_box(m, 0, -0.215, -0.02, 0.15, 0.04, 0.15, bevel=0.012, seg=2)


def sole(m, s):
    prim_box(m, 0, -0.332, 0.065, 0.166, 0.016, 0.312, bevel=0.007, seg=1)


for _s, _n in ((-1, 'L'), (1, 'R')):
    PARTS['toy_thigh_' + _n] = ((lambda s: (lambda m: thigh(m, s)))(_s), 'white')
    PARTS['toy_shin_' + _n] = ((lambda s: (lambda m: shin(m, s)))(_s), 'white')
    PARTS['toy_boot_' + _n] = ((lambda s: (lambda m: boot(m, s)))(_s), 'white')
    PARTS['toy_sole_' + _n] = ((lambda s: (lambda m: sole(m, s)))(_s), 'white')


# --------------------------------------------------------------------------------------------- hair / headgear (head joint space)
def hair_cap(m, rb, rt, y0, y1, hairline=0.244, bevel=0.032, rows=4, front=0.125):
    """Head-shaped hair cap: a short cylinder shell (like the head itself) with a rounded crown, so it covers the flat head top.
    The old spherical domes were sized for a rounder head and left the crown of the cylinder head poking through as a hole.
    Rows are subdivided so the front hairline can be cut at a given height; the open underside sits over the head."""
    h = y1 - y0
    t = tmp()
    bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=32, radius1=1.0, radius2=1.0, depth=h, calc_uvs=False)
    bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=t.verts[:])
    ve = [e for e in t.edges if abs(e.verts[0].co.y - e.verts[1].co.y) > h * 0.5]
    bmesh.ops.subdivide_edges(t, edges=ve, cuts=rows - 1, use_grid_fill=True)
    for v in t.verts:
        k = (v.co.y + h / 2) / h
        r = rb * (1 - k) + rt * k
        v.co.x *= r
        v.co.z *= r
        v.co.y = y0 + k * h
    bevel_sharp(t, bevel, 4, 0.6)
    bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
    kill = [f for f in t.faces if (f.calc_center_median().z > 0.06 and abs(f.calc_center_median().x) < front and f.calc_center_median().y < hairline)
            or (f.normal.y < -0.9 and f.calc_center_median().y < y0 + 0.01)]
    bmesh.ops.delete(t, geom=kill, context='FACES')
    merge_into(m, t)


@part('toy_hair_buzz')
def _hb(m):
    hair_cap(m, 0.1465, 0.1405, 0.20, 0.309, hairline=0.262, bevel=0.03, rows=3)


@part('toy_hair_short')
def _hs(m):
    hair_cap(m, 0.153, 0.147, 0.17, 0.318)
    prim_box(m, 0, 0.253, 0.143, 0.2, 0.034, 0.03, bevel=0.01, seg=2)                       # fringe


@part('toy_hair_swept')
def _hw(m):
    hair_cap(m, 0.153, 0.147, 0.17, 0.318)
    prim_box(m, 0.03, 0.335, 0.03, 0.2, 0.05, 0.2, bevel=0.022, seg=3, top=(0.8, 0.9), ry=-0.2)   # quiff
    prim_box(m, -0.05, 0.262, 0.14, 0.14, 0.036, 0.03, bevel=0.01, seg=2)


@part('toy_hair_long')
def _hl(m):
    hair_cap(m, 0.156, 0.15, 0.15, 0.318, rows=5, hairline=0.246)
    prim_box(m, 0, 0.0, -0.135, 0.31, 0.34, 0.06, bevel=0.02, seg=2, bot=(0.92, 1.0))         # back curtain
    for s in (-1, 1):
        prim_box(m, s * 0.152, 0.06, 0.0, 0.04, 0.26, 0.22, bevel=0.012, seg=2)              # side locks
    prim_box(m, 0, 0.255, 0.143, 0.22, 0.036, 0.03, bevel=0.01, seg=2)


@part('toy_hair_mohawk')
def _hm(m):
    hair_cap(m, 0.1445, 0.1385, 0.235, 0.309, hairline=0.262, bevel=0.028, rows=2)
    prim_box(m, 0, 0.318, -0.005, 0.045, 0.085, 0.27, bevel=0.012, seg=2, top=(0.8, 1.0))


@part('toy_hair_curly')
def _hc(m):
    hair_cap(m, 0.15, 0.144, 0.19, 0.31, hairline=0.255, bevel=0.03, rows=3)
    import random
    rr = random.Random(7)
    for i in range(14):
        a = i / 14 * math.tau
        r = 0.115 + 0.02 * rr.random()
        prim_sph(m, math.cos(a) * r, 0.285 + 0.02 * rr.random(), math.sin(a) * r, 0.05, 0.05, 0.05, 10, 6)
    for i in range(4):
        a = i / 4 * math.tau + 0.4
        prim_sph(m, math.cos(a) * 0.04, 0.33, math.sin(a) * 0.04, 0.055, 0.05, 0.055, 10, 6)


@part('toy_hair_pony')
def _hp(m):
    hair_cap(m, 0.153, 0.147, 0.17, 0.318)
    prim_box(m, 0, 0.253, 0.143, 0.2, 0.034, 0.03, bevel=0.01, seg=2)
    prim_sph(m, 0, 0.2, -0.17, 0.06, 0.06, 0.06, 12, 8)
    prim_box(m, 0, 0.04, -0.2, 0.08, 0.26, 0.06, bevel=0.02, seg=2, bot=(0.6, 0.8))


@part('toy_cowl')
def _cowl(m):
    prim_cyl(m, 0, 0.15, 0, 0.155, 0.148, 0.30, seg=32, bevel=0.05, bseg=4)           # head-shaped hood, rounded crown
    prim_cyl(m, 0, 0.33, 0, 0.062, 0.058, 0.06, seg=20, bevel=0.008, bseg=2)          # stud under the hood
    for s in (-1, 1):
        prim_wedge(m, [(s * 0.065, 0.0), (s * 0.12, 0.0), (s * 0.1, 0.12)], 0.04, cz=-0.01)
        PARTS_ADJ = None
    # ears: simple pointed pieces on top
    for s in (-1, 1):
        t = tmp()
        bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=4, radius1=0.045, radius2=0.004, depth=0.11, calc_uvs=False)
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=t.verts[:])
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(-s * 0.22, 3, 'Z'), verts=t.verts[:])
        bmesh.ops.translate(t, vec=(s * 0.085, 0.36, -0.02), verts=t.verts[:])
        merge_into(m, t)
    cut_faces(m, lambda c: c.z > 0.05 and abs(c.x) < 0.108 and 0.07 < c.y < 0.262)


@part('toy_helmet')
def _helmet(m):
    prim_cyl(m, 0, 0.16, 0, 0.168, 0.16, 0.32, seg=32, bevel=0.055, bseg=4)           # helmet shell
    prim_box(m, 0, 0.065, -0.05, 0.34, 0.06, 0.28, bevel=0.012, seg=1)
    prim_box(m, 0, 0.36, 0.0, 0.04, 0.03, 0.3, bevel=0.01, seg=1)                            # crest rail
    cut_faces(m, lambda c: c.z > 0.05 and abs(c.x) < 0.108 and 0.07 < c.y < 0.26 and c.y < 0.3)


@part('toy_visor')
def _visor(m):
    prim_box(m, 0, 0.175, 0.04, 0.29, 0.07, 0.19, bevel=0.016, seg=2)


@part('toy_visor_glow')
def _visorg(m):
    prim_box(m, 0, 0.175, 0.138, 0.24, 0.032, 0.012, bevel=0.004, seg=1)


@part('toy_fullmask')
def _fm(m):
    prim_cyl(m, 0, 0.15, 0.0, 0.158, 0.15, 0.3, seg=28, bevel=0.024, bseg=3)
    prim_cyl(m, 0, 0.322, 0, 0.056, 0.052, 0.05, seg=20, bevel=0.007)


@part('toy_hood')
def _hood(m):
    prim_sph(m, 0, 0.14, -0.04, 0.19, 0.2, 0.19, 24, 12, ycut=0.0, ycut_hi=0.26)
    cut_faces(m, lambda c: c.z > 0.03)


@part('toy_coat', 'white')
def _coat(m):
    prim_box(m, 0, -0.15, 0, 0.4, 0.5, 0.235, bevel=0.02, seg=2, bot=(1.08, 1.12))
    prim_box(m, 0, -0.15, 0.115, 0.012, 0.5, 0.006, bevel=0.0, seg=1)


@part('toy_shield_pad', 'white')
def _pad(m):
    for s in (-1, 1):
        prim_sph(m, s * 0.21, 0.4, 0, 0.09, 0.05, 0.1, 14, 8)


@part('toy_pack', 'white')
def _pack(m):
    prim_box(m, 0, 0.22, -0.16, 0.26, 0.34, 0.1, bevel=0.02, seg=2)


# --------------------------------------------------------------------------------------------- UV assignment
def assign_uv(bm, mode):
    uvl = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        n = f.normal
        c = f.calc_center_median()
        for l in f.loops:
            u, v = WHITE
            p = l.vert.co
            if mode == 'head':
                if n.z > 0.2 and abs(c.x) < 0.128 and 0.02 < c.y < 0.29 and c.z > 0.03:
                    u = (p.x + 0.125) / 0.25 * 0.5
                    v = (0.285 - p.y) / 0.265 * 0.5
                    u = min(0.5, max(0.0, u)); v = min(0.5, max(0.0, v))
            elif mode == 'torso':
                if n.z > 0.6 and abs(c.x) < 0.2 and 0.0 < c.y < 0.46:
                    u = 0.5 + (p.x + 0.2) / 0.4 * 0.5
                    v = (0.46 - p.y) / 0.46 * 0.5
                    u = min(1.0, max(0.5, u)); v = min(0.5, max(0.0, v))
                elif n.z < -0.6 and abs(c.x) < 0.2 and 0.0 < c.y < 0.46:
                    u = 0.5 + (0.2 - p.x) / 0.4 * 0.5
                    v = 0.5 + (0.46 - p.y) / 0.46 * 0.5
                    u = min(1.0, max(0.5, u)); v = min(1.0, max(0.5, v))
            l[uvl].uv = (u, 1.0 - v)          # blender v is up; glTF v is down


def build_all():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    objs = []
    R = Matrix.Rotation(math.pi / 2, 4, 'X')    # game (x,y,z) -> blender (x,-z,y) so glTF export (y-up) lands back in game space
    stats = {}
    for name, (fn, uv) in PARTS.items():
        bm = bmesh.new()
        fn(bm)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        assign_uv(bm, uv if isinstance(uv, str) else 'white')
        for f in bm.faces:
            f.smooth = True
        bmesh.ops.transform(bm, matrix=R, verts=bm.verts[:])
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        stats[name] = (len(bm.verts), len(bm.faces))
        bm.free()
        ob = bpy.data.objects.new(name, me)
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
    return objs, stats


def export(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    path = os.path.join(OUT, 'toy_figure.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_materials='NONE', export_normals=True, export_texcoords=True, export_cameras=False, export_lights=False)
    return path


if __name__ == '__main__':
    objs, stats = build_all()
    p = export(objs)
    tv = sum(v for v, f in stats.values()); tf = sum(f for v, f in stats.values())
    print('parts', len(stats), 'verts', tv, 'faces', tf, 'size', os.path.getsize(p) // 1024, 'KB ->', p)
    for k, (v, f) in sorted(stats.items(), key=lambda x: -x[1][1])[:6]:
        print('  ', k, v, f)
