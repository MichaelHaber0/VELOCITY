# Original brick-toy vehicles, modelled in Blender (bpy): chunky beveled blocks, slope-brick cabins, studs on hood/roof, popped-out wheels.
# usage: python tools/blender_toycars.py OUT_DIR   ->  OUT_DIR/toy_car_sedan.glb, toy_car_hatch, toy_car_suv, toy_car_sport, toy_van, toy_police, toy_truck
# Built in game space (x right, y up, +z front, ground y=0) then rotated into Blender space so the glTF export (y-up) lands back in game space.
# Material "paint" is recoloured per car in the game (src/npc.js); police light bars are objects named bar_red / bar_blue.
# Dimensions follow the old low-poly cars so physics/collision sizes are unchanged.
import sys, os, math
import bpy, bmesh
from mathutils import Vector, Matrix

OUT = sys.argv[-1] if len(sys.argv) > 1 and not sys.argv[-1].endswith('.py') else '/tmp/toycars_out'
os.makedirs(OUT, exist_ok=True)


def mat(name, rgba, rough=0.4, metal=0.0, emit=None, es=3.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgba
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = emit
        b.inputs['Emission Strength'].default_value = es
    return m


def materials():
    return dict(
        paint=mat('paint', (1, 1, 1, 1), 0.3, 0.1),
        glass=mat('glass', (0.05, 0.1, 0.16, 1), 0.08, 0.5),
        dark=mat('dark', (0.04, 0.04, 0.05, 1), 0.6),
        tyre=mat('tyre', (0.03, 0.03, 0.03, 1), 0.85),
        rim=mat('rim', (0.78, 0.8, 0.84, 1), 0.3, 0.4),
        head=mat('head', (1, 0.95, 0.8, 1), 0.2, 0, (1, 0.95, 0.75, 1), 4),
        tail=mat('tail', (0.6, 0, 0, 1), 0.3, 0, (1, 0.05, 0.03, 1), 3),
        white=mat('white', (0.93, 0.93, 0.93, 1), 0.4, 0.05),
        barred=mat('barred', (1, 0.1, 0.1, 1), 0.3, 0, (1, 0.1, 0.1, 1), 6),
        barblue=mat('barblue', (0.1, 0.2, 1, 1), 0.3, 0, (0.2, 0.3, 1, 1), 6),
    )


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


def box(main, cx, cy, cz, w, h, d, bevel=0.05, seg=2):
    t = bmesh.new()
    r = bmesh.ops.create_cube(t, size=1.0)
    for v in r['verts']:
        v.co.x *= w
        v.co.y *= h
        v.co.z *= d
    bevel_sharp(t, min(bevel, min(w, h, d) * 0.45), seg)
    bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
    merge_into(main, t)


def cyl(main, cx, cy, cz, r, length, axis='x', seg=18, bevel=0.02):
    t = bmesh.new()
    bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=length, calc_uvs=False)
    # cone is along z; rotate to the requested axis
    if axis == 'x':
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'), verts=t.verts[:])
    elif axis == 'y':
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=t.verts[:])
    if bevel > 0:
        bevel_sharp(t, min(bevel, length * 0.4, r * 0.4), 2, 0.6)
    bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
    merge_into(main, t)


def prism(main, pts_zy, x0, x1, bevel=0.0):
    """convex polygon in the (z,y) plane extruded along x"""
    t = bmesh.new()
    vs = [t.verts.new((x0, y, z)) for (z, y) in pts_zy]
    f = t.faces.new(vs)
    ex = bmesh.ops.extrude_face_region(t, geom=[f])
    nv = [e for e in ex['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(t, vec=(x1 - x0, 0, 0), verts=nv)
    bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
    if bevel > 0:
        bevel_sharp(t, bevel, 2)
    merge_into(main, t)


def slab(main, a, b, width, thick=0.04, trim=0.1):
    """thin plate laid on the slanted edge a->b (both (z,y)) of a cabin prism, offset outward"""
    az, ay = a
    bz, by = b
    ez, ey = bz - az, by - ay
    ln = math.hypot(ez, ey)
    ez, ey = ez / ln, ey / ln
    # outward normal of a slanted cabin edge: the perpendicular that points up (front edge -> +z, rear edge -> -z)
    nz, ny = -ey, ez
    if ny < 0:
        nz, ny = -nz, -ny
    a2 = (az + ez * trim, ay + ey * trim)
    b2 = (bz - ez * trim, by - ey * trim)
    pts = [a2, b2, (b2[0] + nz * thick, b2[1] + ny * thick), (a2[0] + nz * thick, a2[1] + ny * thick)]
    prism(main, pts, -width / 2, width / 2)


class Car:
    def __init__(self):
        self.b = {k: bmesh.new() for k in ('paint', 'glass', 'dark', 'tyre', 'rim', 'head', 'tail', 'white', 'barred', 'barblue')}


def wheels(c, L, W, wr, zs, wid=0.3):
    for z in zs:
        for sx in (-1, 1):
            x = sx * (W / 2 - 0.02)
            cyl(c.b['tyre'], x, wr, z, wr, wid, 'x', 20, 0.05)
            cyl(c.b['rim'], x + sx * 0.01, wr, z, wr * 0.58, wid + 0.01, 'x', 14, 0.015)
            cyl(c.b['rim'], x + sx * (wid / 2 + 0.005), wr, z, wr * 0.2, 0.05, 'x', 10, 0.01)
            cyl(c.b['dark'], sx * (W / 2 + 0.004), wr, z, wr * 1.2, 0.05, 'x', 20, 0.0)


def studs(c, key, pts_xz, y, r=0.115, h=0.07):
    for (x, z) in pts_xz:
        cyl(c.b[key], x, y + h / 2, z, r, h, 'y', 14, 0.012)


def car(L, W, B, R, Hh, c0, c1, cw, wr=0.34, sf=0.2, sr=0.22, police=False, wheelz=0.31, split_win=True):
    c = Car()
    zc_f = L / 2 - c0 * L
    zc_r = L / 2 - c1 * L
    cl = zc_f - zc_r
    s_f, s_r = cl * sf, cl * sr
    pb = c.b['paint']
    # chassis + lower body in blocks (the seams between them read as brick joints)
    box(c.b['dark'], 0, 0.34, 0, W * 0.92, 0.12, L * 0.96, 0.02, 1)
    box(pb, 0, (0.30 + Hh) / 2, (L / 2 + zc_f - 0.05) / 2 + 0.0, W, Hh - 0.30, L / 2 - zc_f + 0.05 + 0.0, 0.07)
    box(pb, 0, (0.30 + B) / 2, (zc_f + 0.05 + zc_r - 0.05) / 2, W, B - 0.30, zc_f - zc_r + 0.1, 0.07)
    box(pb, 0, (0.30 + B - 0.03) / 2, (zc_r + 0.05 - L / 2) / 2, W, B - 0.33, zc_r + 0.05 + L / 2, 0.07)
    # cabin: slope-brick profile
    cwid = W * cw * 2 if cw < 0.5 else W * cw
    prof = [(zc_f, B - 0.04), (zc_f - s_f, R), (zc_r + s_r, R), (zc_r, B - 0.04)]
    prism(pb, prof, -cwid / 2, cwid / 2, 0.06)
    # side glass (two windows separated by a pillar) with paint pillars around them
    def zf_at(y):
        return zc_f - s_f * (y - B) / (R - B)

    def zr_at(y):
        return zc_r + s_r * (y - B) / (R - B)
    y1, y2 = B + 0.07, R - 0.1
    zA1, zA2 = zf_at(y1) - 0.1, zf_at(y2) - 0.1
    zB1, zB2 = zr_at(y1) + 0.1, zr_at(y2) + 0.1
    gw = cwid + 0.03
    if split_win:
        zm = (zA1 + zB1) / 2
        zm2 = (zA2 + zB2) / 2
        prism(c.b['glass'], [(zA1, y1), (zA2, y2), (zm2 - 0.06, y2), (zm - 0.06, y1)], -gw / 2, gw / 2)
        prism(c.b['glass'], [(zm + 0.06, y1), (zm2 + 0.06, y2), (zB2, y2), (zB1, y1)], -gw / 2, gw / 2)
    else:
        prism(c.b['glass'], [(zA1, y1), (zA2, y2), (zB2, y2), (zB1, y1)], -gw / 2, gw / 2)
    # windscreen + rear window on the slopes
    slab(c.b['glass'], (zc_f, B - 0.04), (zc_f - s_f, R), cwid - 0.16)
    slab(c.b['glass'], (zc_r, B - 0.04), (zc_r + s_r, R), cwid - 0.16, 0.04, 0.1)
    # studs: roof 2x2, hood 2x2, boot 2x1 (brick-toy signature)
    rz = (zc_f - s_f + zc_r + s_r) / 2
    rl = (zc_f - s_f) - (zc_r + s_r)
    if rl > 0.9:
        studs(c, 'paint', [(x, rz + dz) for x in (-0.3, 0.3) for dz in (-rl * 0.22, rl * 0.22)], R)
    hz = (L / 2 + zc_f) / 2
    studs(c, 'paint', [(x, hz + dz) for x in (-W * 0.22, W * 0.22) for dz in (-0.22, 0.22)], Hh)
    bz = (-L / 2 + zc_r) / 2
    if (zc_r + L / 2) > 0.7:
        studs(c, 'paint', [(x, bz) for x in (-W * 0.22, W * 0.22)], B - 0.03)
    wheels(c, L, W, wr, (L * 0.5 - L * 0.19, -(L * 0.5 - L * 0.19)), 0.3)
    # lights, grille, bumpers, plate, mirrors
    for s in (-1, 1):
        cyl(c.b['head'], s * W * 0.3, Hh - 0.15, L / 2 + 0.005, 0.12, 0.06, 'z', 14, 0.0)
        box(c.b['tail'], s * W * 0.32, B - 0.17, -L / 2 - 0.005, 0.36, 0.14, 0.05, 0.012, 1)
        box(pb, s * (cwid / 2 + 0.09), B + 0.14, zc_f - 0.22, 0.12, 0.13, 0.2, 0.02, 1)
    box(c.b['dark'], 0, Hh - 0.24, L / 2 + 0.005, W * 0.4, 0.14, 0.05, 0.012, 1)
    box(c.b['dark'], 0, 0.46, L / 2 - 0.02, W * 0.97, 0.16, 0.16, 0.04)
    box(c.b['dark'], 0, 0.46, -L / 2 + 0.02, W * 0.97, 0.16, 0.16, 0.04)
    box(c.b['white'], 0, 0.62, -L / 2 - 0.005, 0.5, 0.12, 0.03, 0.01, 1)
    out = {'bar_red': None, 'bar_blue': None}
    if police:
        for s in (-1, 1):
            box(c.b['white'], s * (W / 2 + 0.006), B - 0.2, (zc_f + zc_r) / 2, 0.03, 0.34, cl * 0.85, 0.01, 1)
        for k, x in (('barred', -0.24), ('barblue', 0.24)):
            t = bmesh.new()
            box(t, x, R + 0.1, rz, 0.4, 0.14, 0.3, 0.025)
            out['bar_red' if k == 'barred' else 'bar_blue'] = (t, k)
    return c, out


def truck():
    c = Car()
    L, W = 7.5, 2.1
    pb = c.b['paint']
    zf = L / 2
    box(c.b['dark'], 0, 0.62, 0, W * 0.9, 0.26, L * 0.97, 0.03, 1)
    # cab: slope-brick profile
    cz0, cz1 = zf, zf - 2.15
    prism(pb, [(cz0, 0.5), (cz0, 1.55), (cz0 - 0.5, 2.6), (cz1, 2.6), (cz1, 0.5)], -W * 0.47, W * 0.47, 0.07)
    slab(c.b['glass'], (cz0, 1.55), (cz0 - 0.5, 2.6), W * 0.8, 0.04, 0.12)
    for s in (-1, 1):
        prism(c.b['glass'], [(cz0 - 0.55, 1.62), (cz0 - 0.85, 2.42), (cz1 + 0.35, 2.42), (cz1 + 0.35, 1.62)], s * W * 0.47 - 0.03, s * W * 0.47 + 0.03)
    box(pb, 0, 1.0, zf - 0.55, W * 0.94, 1.0, 1.1, 0.06)  # hood block under the windscreen
    studs(c, 'paint', [(x, cz1 + 0.6) for x in (-0.5, 0.5)] + [(x, cz1 + 1.3) for x in (-0.5, 0.5)], 2.6)
    # cargo box (white) with dark ribs and studs
    cl = L - 2.5
    cz = -L / 2 + cl / 2
    box(c.b['white'], 0, 1.75 + 0.0, cz, W * 0.98, 2.2, cl, 0.07)
    for i in range(6):
        box(c.b['dark'], 0, 1.75, -L / 2 + 0.3 + i * (cl - 0.6) / 5, W * 1.0, 2.25, 0.07, 0.015, 1)
    for ix in (-0.55, 0, 0.55):
        for iz in range(4):
            cyl(c.b['white'], ix, 2.85 + 0.035, -L / 2 + 0.8 + iz * (cl - 1.6) / 3, 0.15, 0.07, 'y', 14, 0.012)
    wheels(c, L, W, 0.5, (zf - 1.1, -L / 2 + 1.35, -L / 2 + 0.55), 0.34)
    for s in (-1, 1):
        cyl(c.b['head'], s * W * 0.32, 1.0, zf + 0.005, 0.14, 0.06, 'z', 14, 0.0)
        box(c.b['tail'], s * W * 0.36, 0.9, -L / 2 - 0.005, 0.3, 0.2, 0.05, 0.012, 1)
    box(c.b['dark'], 0, 0.6, zf - 0.08, W, 0.25, 0.2, 0.04)
    return c, {'bar_red': None, 'bar_blue': None}


SPECS = {
    'toy_car_sedan': lambda: car(4.5, 1.88, 0.98, 1.42, 0.9, 0.30, 0.80, 0.4),
    'toy_car_hatch': lambda: car(3.9, 1.76, 0.95, 1.46, 0.88, 0.28, 0.97, 0.4, 0.32, 0.2, 0.08),
    'toy_car_suv': lambda: car(4.7, 1.96, 1.1, 1.72, 1.04, 0.27, 0.96, 0.42, 0.38, 0.12, 0.05),
    'toy_car_sport': lambda: car(4.3, 1.9, 0.86, 1.22, 0.74, 0.38, 0.78, 0.38, 0.34, 0.45, 0.4),
    'toy_van': lambda: car(5.2, 1.98, 1.2, 2.2, 1.12, 0.22, 0.98, 0.45, 0.36, 0.08, 0.03, False, split_win=False),
    'toy_police': lambda: car(4.6, 1.9, 0.98, 1.42, 0.9, 0.30, 0.80, 0.4, 0.34, 0.2, 0.22, True),
    'toy_truck': truck,
}


def finish(name, c, extra, ms):
    R = Matrix.Rotation(math.pi / 2, 4, 'X')
    objs = []

    def mk(oname, bm, m):
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        if not bm.faces:
            bm.free()
            return
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        for f in bm.faces:
            f.smooth = True
        bmesh.ops.transform(bm, matrix=R, verts=bm.verts[:])
        me = bpy.data.meshes.new(oname)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(m)
        ob = bpy.data.objects.new(oname, me)
        bpy.context.scene.collection.objects.link(ob)
        objs.append(ob)
    for k, bm in c.b.items():
        mk(k if k != 'paint' else 'body', bm, ms[k])
    for oname, v in extra.items():
        if v:
            mk(oname, v[0], ms[v[1]])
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
    print('TOYCAR', name, sum(len(o.data.polygons) for o in objs), 'faces', len(objs), 'objects', os.path.getsize(path) // 1024, 'KB', flush=True)


if __name__ == '__main__':
    for n, fn in SPECS.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        ms = materials()
        c, extra = fn()
        finish(n, c, extra, ms)
