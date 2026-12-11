# Original brick-toy trees, modelled in Blender (bpy): stepped-disc "balloon" canopies, stacked cube canopies and tiered pines on beveled trunks.
# usage: python tools/blender_toytrees.py OUT_DIR  ->  OUT_DIR/toy_tree_{a,b,c,jac,pine,pine2}.glb
# Same footprint/height as the old tree models of the same suffix (tree_a ... tree_pine2) so City.initAssets can swap them 1:1.
# Built in game space (y up), rotated to Blender space so the glTF export (y-up) lands back in game space. Materials: trunk, leaf1/leaf2 (alternating bands), stud.
import sys, os, math
import bpy, bmesh
from mathutils import Matrix

OUT = sys.argv[-1] if len(sys.argv) > 1 and not sys.argv[-1].endswith('.py') else '/tmp/toytrees_out'
os.makedirs(OUT, exist_ok=True)


def lin(c):
    return tuple(x ** 2.2 for x in c)  # colours below are written as sRGB; glTF base colour is linear


def mat(name, rgba, rough=0.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgba
    b.inputs['Roughness'].default_value = rough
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


def box(main, cx, cy, cz, w, h, d, bevel=0.18, ry=0.0):
    t = bmesh.new()
    r = bmesh.ops.create_cube(t, size=1.0)
    for v in r['verts']:
        v.co.x *= w
        v.co.y *= h
        v.co.z *= d
    if ry:
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(ry, 3, 'Y'), verts=t.verts[:])
    bevel_sharp(t, min(bevel, min(w, h, d) * 0.45), 2)
    bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
    merge_into(main, t)


def disc(main, cx, cy, cz, rb, rt, h, seg=20, bevel=0.1):
    """vertical (possibly tapered) cylinder with beveled rims"""
    t = bmesh.new()
    bmesh.ops.create_cone(t, cap_ends=True, cap_tris=False, segments=seg, radius1=rb, radius2=rt, depth=h, calc_uvs=False)
    bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=t.verts[:])
    # after the rotation radius1 is at +y?  force rb at the bottom regardless
    ys = sorted(v.co.y for v in t.verts)
    mid = (ys[0] + ys[-1]) / 2
    for v in t.verts:
        rr = math.hypot(v.co.x, v.co.z)
        if rr > 1e-6:
            tgt = rb if v.co.y < mid else rt
            k = tgt / rr
            v.co.x *= k
            v.co.z *= k
    bevel_sharp(t, min(bevel, h * 0.4, max(rb, rt) * 0.4), 2, 0.5)
    bmesh.ops.translate(t, vec=(cx, cy + h / 2, cz), verts=t.verts[:])
    merge_into(main, t)


class Tree:
    def __init__(self):
        self.b = {k: bmesh.new() for k in ('trunk', 'leaf1', 'leaf2', 'stud')}


def trunk(t, h, r, flare=1.25):
    disc(t.b['trunk'], 0, 0, 0, r * flare, r, h, 12, 0.05)


def ball(t, cx, cy, cz, R, plate=0.62, seg=22, a=0):
    """a sphere built from stacked round plates (stepped-sphere), alternating leaf shades per plate pair"""
    n = max(3, int(round(2 * R / plate)))
    ph = 2 * R / n
    for i in range(n):
        y0 = -R + i * ph
        y1 = y0 + ph
        ym = (y0 + y1) / 2
        r = math.sqrt(max(R * R - ym * ym, 0.01)) * 0.98
        key = 'leaf1' if (i + a) % 2 == 0 else 'leaf2'
        disc(t.b[key], cx, cy + y0, cz, r, r, ph, seg, min(0.1, ph * 0.3))


def stack_cubes(t, cx, cy, cz, w, hh, d, a=0, studs=True, bevel=0.22):
    key = 'leaf1' if a % 2 == 0 else 'leaf2'
    box(t.b[key], cx, cy + hh / 2, cz, w, hh, d, bevel)
    if studs:
        for sx in (-0.25, 0.25):
            for sz in (-0.25, 0.25):
                disc(t.b['stud'], cx + sx * w, cy + hh, cz + sz * d, 0.36, 0.36, 0.2, 12, 0.03)


def tree_a():
    t = Tree()
    trunk(t, 4.2, 0.55)
    # three stacked rounded blocks, each a little smaller, offset for a hand-built look
    stack_cubes(t, 0.0, 3.4, 0.0, 7.6, 2.8, 7.2, 0, False)
    stack_cubes(t, 0.35, 6.0, -0.25, 5.8, 2.6, 5.6, 1, False)
    stack_cubes(t, -0.2, 8.5, 0.2, 3.8, 2.4, 3.8, 0, True)
    return t


def tree_b():
    t = Tree()
    trunk(t, 6.0, 0.5)
    ball(t, 0, 8.8, 0, 4.1, 0.66, 22, 0)
    ball(t, 1.3, 6.6, 0.8, 2.3, 0.6, 18, 1)
    return t


def tree_c():
    t = Tree()
    trunk(t, 2.6, 0.5)
    stack_cubes(t, 0.0, 2.2, 0.0, 6.2, 3.0, 6.0, 0, False)
    stack_cubes(t, 0.0, 5.0, 0.0, 4.2, 2.5, 4.2, 1, True)
    return t


def tree_jac():
    t = Tree()
    trunk(t, 4.4, 0.6, 1.3)
    ball(t, 0, 7.4, 0, 3.4, 0.6, 20, 0)
    ball(t, -3.4, 6.2, 1.2, 2.3, 0.55, 18, 1)
    ball(t, 3.2, 6.6, -1.0, 2.5, 0.55, 18, 0)
    ball(t, 0.8, 8.8, 2.4, 1.9, 0.55, 16, 1)
    return t


def pine(h, r0, tiers, tr, th):
    t = Tree()
    trunk(t, th, tr)
    step = (h - th * 0.6) / tiers
    for i in range(tiers):
        rb = r0 * (1 - i / (tiers + 0.6))
        rt = rb * 0.55
        key = 'leaf1' if i % 2 == 0 else 'leaf2'
        disc(t.b[key], 0, th * 0.6 + i * step * 0.92, 0, rb, rt, step * 1.1, 20, 0.12)
    disc(t.b['stud'], 0, h - 0.15, 0, 0.3, 0.3, 0.25, 12, 0.03)
    return t


def tree_pine():
    return pine(13.4, 3.0, 6, 0.5, 2.4)


def tree_pine2():
    return pine(9.1, 2.35, 5, 0.38, 1.9)


SPECS = {
    # name: (builder, trunk rgb, leaf1 rgb, leaf2 rgb, stud rgb)
    'toy_tree_a': (tree_a, (0.36, 0.22, 0.1), (0.20, 0.62, 0.16), (0.14, 0.52, 0.12), (0.32, 0.74, 0.22)),
    'toy_tree_b': (tree_b, (0.38, 0.24, 0.12), (0.18, 0.58, 0.18), (0.12, 0.47, 0.14), (0.3, 0.7, 0.2)),
    'toy_tree_c': (tree_c, (0.34, 0.2, 0.09), (0.34, 0.68, 0.16), (0.26, 0.58, 0.12), (0.5, 0.8, 0.25)),
    'toy_tree_jac': (tree_jac, (0.32, 0.2, 0.12), (0.62, 0.34, 0.78), (0.5, 0.26, 0.68), (0.78, 0.5, 0.9)),
    'toy_tree_pine': (tree_pine, (0.3, 0.18, 0.09), (0.08, 0.42, 0.22), (0.05, 0.34, 0.17), (0.2, 0.58, 0.3)),
    'toy_tree_pine2': (tree_pine2, (0.3, 0.18, 0.09), (0.1, 0.46, 0.2), (0.06, 0.36, 0.15), (0.22, 0.6, 0.28)),
}


def finish(name, t, cols):
    R = Matrix.Rotation(math.pi / 2, 4, 'X')
    ms = {'trunk': mat('trunk', (*lin(cols[0]), 1), 0.7), 'leaf1': mat('leaf1', (*lin(cols[1]), 1), 0.4), 'leaf2': mat('leaf2', (*lin(cols[2]), 1), 0.4), 'stud': mat('stud', (*lin(cols[3]), 1), 0.35)}
    objs = []
    for k, bm in t.b.items():
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        if not bm.faces:
            bm.free()
            continue
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        for f in bm.faces:
            f.smooth = True
        bmesh.ops.transform(bm, matrix=R, verts=bm.verts[:])
        me = bpy.data.meshes.new(k)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(ms[k])
        ob = bpy.data.objects.new(k, me)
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
    print('TOYTREE', name, sum(len(o.data.polygons) for o in objs), 'faces', len(objs), 'objects', os.path.getsize(path) // 1024, 'KB', flush=True)


if __name__ == '__main__':
    for n, (fn, *cols) in SPECS.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        finish(n, fn(), cols)
