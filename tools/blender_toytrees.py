# Original brick-toy trees, modelled in Blender (bpy): layered branching crowns, broadleaf plates and tiered pines on beveled trunks.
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
    bevel_sharp(t, min(bevel, min(w, h, d) * 0.45), 1)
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
    bevel_sharp(t, min(bevel, h * 0.4, max(rb, rt) * 0.4), 1, 0.5)
    bmesh.ops.translate(t, vec=(cx, cy + h / 2, cz), verts=t.verts[:])
    merge_into(main, t)


class Tree:
    def __init__(self):
        self.b = {k: bmesh.new() for k in ('trunk', 'leaf1', 'leaf2', 'stud')}


def trunk(t, h, r, flare=1.25):
    disc(t.b['trunk'], 0, 0, 0, r * flare, r, h, 12, 0.05)


def crown(h, w, variant):
    """Exposed branch elbows, overlapping leaf plates and studded crown tips."""
    t = Tree()
    trunk(t, h * 0.71, w * 0.12)
    disc(t.b['trunk'], 0, 0.12, 0, w * 0.18, w * 0.18, 0.38, 10, 0.03)
    for j in range(5):
        angle = j * 2.4 + variant
        c, s = math.cos(angle), math.sin(angle)
        y = h * (0.39 + 0.1 * j)
        reach = w * (0.65 - j * 0.06)
        # Keep the joints square like socketed pieces.
        box(t.b['trunk'], c * reach * 0.5, y - 0.36, s * reach * 0.5,
            reach + 0.36, 0.46, 0.46, 0.05, -angle)
        disc(t.b['trunk'], c * reach, y - 0.46, s * reach, 0.24, 0.24, 0.74, 8, 0.03)
        for k in (0, 1):
            key = 'leaf1' if (k + j) % 2 else 'leaf2'
            width = w * (1.23 - k * 0.33)
            x, z = c * reach, s * reach
            box(t.b[key], x, y + (k + 0.5) * h * 0.083, z, width, h * 0.084, width * 0.91,
                0.12, math.pi * 0.5 * (j % 2))
            if k:
                for sign in (-1, 1):
                    disc(t.b['stud'], x + sign * width * 0.24, y + h * 0.166, z,
                         w * 0.072, w * 0.072, 0.2, 8, 0.024)
    box(t.b['leaf1'], 0, h * 0.93, 0, w * 0.98, h * 0.12, w * 0.87, 0.14)
    for x in (-0.23, 0.23):
        for z in (-0.21, 0.21):
            disc(t.b['stud'], w * x, h * 0.99, w * z, w * 0.076, w * 0.076, 0.2, 8, 0.025)
    return t


def tree_a():
    return crown(10.9, 3.55, 0.4)


def tree_b():
    return crown(12.7, 3.68, 1.7)


def tree_c():
    return crown(7.5, 3.05, 2.3)


def tree_jac():
    return crown(10.6, 4.25, 0.1)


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
    'toy_tree_a': (tree_a, (0.36, 0.22, 0.1), (0.32, 0.64, 0.27), (0.13, 0.45, 0.26), (0.58, 0.76, 0.25)),
    'toy_tree_b': (tree_b, (0.38, 0.24, 0.12), (0.10, 0.48, 0.38), (0.08, 0.35, 0.30), (0.28, 0.64, 0.42)),
    'toy_tree_c': (tree_c, (0.34, 0.2, 0.09), (0.34, 0.68, 0.16), (0.26, 0.58, 0.12), (0.5, 0.8, 0.25)),
    'toy_tree_jac': (tree_jac, (0.32, 0.2, 0.12), (0.90, 0.47, 0.59), (0.68, 0.22, 0.40), (1.0, 0.71, 0.69)),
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
