# Generates low-poly-but-textured trees in Blender.  blender -b --factory-startup --python tools/blender_trees.py -- TEXDIR OUTDIR
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, noise
TEX, OUT = sys.argv[sys.argv.index('--') + 1:][:2]; os.makedirs(OUT, exist_ok=True)
def tex_mat(name, img, rough=0.9, tint=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(TEX, img)); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = 0.15; return m
def new_obj(name, bm, mats):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.data.materials.append(m) if hasattr(me, 'data') else me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def tube(bm, pts, radii, seg, mi, uvl, vscale=0.5):
    rings = []; acc = 0.0
    for k, p in enumerate(pts):
        t = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]).normalized(); a = Vector((1, 0, 0)) if abs(t.x) < 0.9 else Vector((0, 1, 0)); u = t.cross(a).normalized(); v = t.cross(u).normalized()
        if k: acc += (p - pts[k - 1]).length
        rings.append(([bm.verts.new(p + (u * math.cos(i / seg * 2 * math.pi) + v * math.sin(i / seg * 2 * math.pi)) * radii[k]) for i in range(seg)], acc))
    for k in range(len(rings) - 1):
        for i in range(seg):
            j = (i + 1) % seg; f = bm.faces.new((rings[k][0][i], rings[k][0][j], rings[k + 1][0][j], rings[k + 1][0][i])); f.material_index = mi; f.smooth = True
            for l, (ii, kk) in zip(f.loops, ((i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1))): l[uvl].uv = (ii / seg * 2.0, rings[kk][1] * vscale)
def clump(bm, c, r, sc, mi, uvl, seed):
    g = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)['verts']
    for v in g:
        n = v.co.normalized(); d = 1 + 0.34 * noise.noise(n * 1.9 + Vector((seed, seed * 0.7, seed * 1.3))) + 0.12 * noise.noise(n * 5.0 + Vector((seed, 0, 0)))
        v.co = Vector((n.x * d * r * sc[0], n.y * d * r * sc[1], n.z * d * r * sc[2])) + c
    faces = {f for v in g for f in v.link_faces}
    for f in faces:
        f.material_index = mi; f.smooth = True
        nrm = f.normal; ax = max(range(3), key=lambda i: abs(nrm[i]))
        for l in f.loops:
            p = l.vert.co - c
            l[uvl].uv = ((p.y, p.z), (p.x, p.z), (p.x, p.y))[ax]
            l[uvl].uv = (l[uvl].uv[0] * 0.5, l[uvl].uv[1] * 0.5)
def broadleaf(name, seed, H, trunk_r, crown_r, crown_h, nclump, leafimgs, lean=0.0, wide=1.0):
    random.seed(seed); noise.seed_set(seed); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
    bark = tex_mat(name + '_bark', 'bark.jpg', 0.95); lm = [tex_mat(name + '_leaf%d' % i, im, 0.85) for i, im in enumerate(leafimgs)]
    th = H - crown_h * 0.55; base = Vector((0, 0, 0)); top = Vector((lean * th * 0.1, 0, th)); pts = []; rad = []
    for k in range(9):
        t = k / 8; p = base.lerp(top, t) + Vector((math.sin(t * 5 + seed) * 0.12 * (1 - t), math.cos(t * 4 + seed) * 0.12 * (1 - t), 0)); pts.append(p); rad.append(trunk_r * (1.45 if k == 0 else 1.0) * (1 - 0.5 * t) + 0.02)
    tube(bm, pts, rad, 9, 0, uvl, 0.35)
    cc = top + Vector((0, 0, crown_h * 0.1)); centers = []
    nb = 5 + int(random.random() * 3)
    for b in range(nb):
        a = b / nb * 2 * math.pi + random.random() * 0.7; st = Vector((top.x, top.y, th * random.uniform(0.62, 0.9))); en = cc + Vector((math.cos(a) * crown_r * 0.62 * wide, math.sin(a) * crown_r * 0.62 * wide, random.uniform(-0.2, 0.45) * crown_h))
        bp = [st.lerp(en, t / 4) + Vector((0, 0, math.sin(t / 4 * math.pi) * 0.3)) for t in range(5)]; tube(bm, bp, [trunk_r * 0.45 * (1 - 0.7 * t / 4) + 0.015 for t in range(5)], 6, 0, uvl, 0.5); centers.append(en)
    for k in range(nclump):
        if k < len(centers): c = centers[k] + Vector((random.uniform(-0.6, 0.6), random.uniform(-0.6, 0.6), random.uniform(0.2, 1.0)))
        else:
            a = random.random() * 2 * math.pi; rr = math.sqrt(random.random()) * crown_r * wide; zz = random.uniform(-0.45, 0.5) * crown_h * (1 - (rr / (crown_r * wide)) ** 2 * 0.7)
            c = cc + Vector((math.cos(a) * rr, math.sin(a) * rr, zz))
        s = random.uniform(0.85, 1.3) * crown_r * 0.52; clump(bm, c, s, (1.0, 1.0, random.uniform(0.7, 0.9)), 1 + random.randrange(len(lm)), uvl, seed + k * 1.7)
    return new_obj(name, bm, [bark] + lm)
def conifer(name, seed, H, R, tiers, leafimg):
    random.seed(seed); noise.seed_set(seed); bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap'); bark = tex_mat(name + '_bark', 'bark.jpg', 0.95); nm = tex_mat(name + '_needle', leafimg, 0.9)
    tube(bm, [Vector((0, 0, 0)), Vector((0, 0, H * 0.3)), Vector((0, 0, H * 0.7)), Vector((0, 0, H * 0.95))], [R * 0.09, R * 0.065, R * 0.04, R * 0.012], 8, 0, uvl, 0.4)
    for t in range(tiers):
        f = t / (tiers - 1); z0 = H * (0.16 + 0.66 * f); r0 = R * (1.0 - 0.8 * f); hh = H * 0.34 * (1.0 - 0.25 * f); seg = 16; ring = []; ph = random.random() * 6
        lo = [bm.verts.new(Vector((math.cos(i / seg * 2 * math.pi) * r0 * (1 + 0.16 * noise.noise(Vector((i * 0.9, t, seed)))) , math.sin(i / seg * 2 * math.pi) * r0 * (1 + 0.16 * noise.noise(Vector((i * 0.9, t, seed)))), z0 + (0.06 * H if i % 2 else 0)))) for i in range(seg)]
        tip = bm.verts.new(Vector((0, 0, z0 + hh)))
        for i in range(seg):
            j = (i + 1) % seg; fc = bm.faces.new((lo[i], lo[j], tip)); fc.material_index = 1; fc.smooth = True
            for l, uv in zip(fc.loops, ((i % 4 * 0.9, 0), ((i % 4 + 1) * 0.9, 0), (i % 4 * 0.9 + 0.45, 1.6))): l[uvl].uv = uv
        ctr = bm.verts.new(Vector((0, 0, z0 - 0.02 * H)))
        for i in range(seg):
            j = (i + 1) % seg; fc = bm.faces.new((lo[j], lo[i], ctr)); fc.material_index = 1; fc.smooth = True
            for l in fc.loops: l[uvl].uv = (0.3, 0.3)
    return new_obj(name, bm, [bark, nm])
def export(o, fname):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fname + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_image_format='AUTO', export_jpeg_quality=85)
    print('TREE', fname, len(o.data.polygons), 'faces', round(max(v.co.z for v in o.data.vertices), 1), 'm', flush=True)
specs = [
 ('tree_a', lambda: broadleaf('tree_a', 3, 9.0, 0.26, 3.6, 4.6, 17, ['leaf_green_a.jpg', 'leaf_green_b.jpg'], 0.3)),
 ('tree_b', lambda: broadleaf('tree_b', 11, 11.5, 0.3, 3.3, 6.2, 19, ['leaf_green_b.jpg', 'leaf_green_c.jpg', 'leaf_green_a.jpg'], -0.4, 0.9)),
 ('tree_c', lambda: broadleaf('tree_c', 21, 6.2, 0.17, 2.6, 3.4, 13, ['leaf_autumn.jpg', 'leaf_green_c.jpg'], 0.2)),
 ('tree_jac', lambda: broadleaf('tree_jac', 33, 8.4, 0.24, 3.9, 3.6, 18, ['leaf_lilac.jpg', 'leaf_green_b.jpg'], 0.5, 1.1)),
 ('tree_pine', lambda: conifer('tree_pine', 5, 12.5, 3.0, 6, 'leaf_pine.jpg')),
 ('tree_pine2', lambda: conifer('tree_pine2', 9, 8.5, 2.3, 5, 'leaf_pine.jpg')),
]
for n, f in specs:
    bpy.ops.wm.read_factory_settings(use_empty=True); o = f(); export(o, n)
