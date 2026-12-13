# Models original low-poly cars in Blender (headless).  blender -b --factory-startup --python tools/blender_cars.py -- OUT_DIR
# Front of the car points to Blender -Y, which exports as +Z (the game's forward). Material "paint" is recoloured per car in game.
import bpy, bmesh, math, sys, os
from mathutils import Vector
OUT = sys.argv[sys.argv.index('--') + 1]; os.makedirs(OUT, exist_ok=True)
def mat(name, rgba, rough=0.5, metal=0.0, emit=None, es=3.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgba; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = emit; b.inputs['Emission Strength'].default_value = es
    return m
def M():
    return dict(paint=mat('paint', (1, 1, 1, 1), 0.28, 0.55), glass=mat('glass', (0.03, 0.06, 0.09, 1), 0.06, 0.8), dark=mat('dark', (0.025, 0.025, 0.03, 1), 0.7), tyre=mat('tyre', (0.02, 0.02, 0.02, 1), 0.95),
                rim=mat('rim', (0.7, 0.72, 0.75, 1), 0.25, 0.9), head=mat('head', (1, 0.95, 0.8, 1), 0.2, 0, (1, 0.95, 0.75, 1), 4), tail=mat('tail', (0.5, 0, 0, 1), 0.3, 0, (1, 0.05, 0.03, 1), 3),
                white=mat('white', (0.92, 0.92, 0.92, 1), 0.4, 0.2), red=mat('barred', (1, 0.1, 0.1, 1), 0.3, 0, (1, 0.1, 0.1, 1), 6), blue=mat('barblue', (0.1, 0.2, 1, 1), 0.3, 0, (0.2, 0.3, 1, 1), 6), yellow=mat('yellow', (1, 0.78, 0.05, 1), 0.4, 0.2))
def interp(keys, t):
    for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
        if t0 <= t <= t1: u = (t - t0) / max(t1 - t0, 1e-6); return v0 + (v1 - v0) * (u * u * (3 - 2 * u) * 0.35 + u * 0.65)
    return keys[-1][1] if t > keys[-1][0] else keys[0][1]
def squircle(hw, zb, zt, y, n=16, p=0.42):
    pts = []
    for i in range(n):
        a = i / n * 2 * math.pi; c, s = math.cos(a), math.sin(a)
        pts.append(Vector((hw * math.copysign(abs(c) ** p, c), y, (zb + zt) / 2 + (zt - zb) / 2 * math.copysign(abs(s) ** p, s))))
    return pts
def loft(bm, rings, mi_fn):
    vr = [[bm.verts.new(p) for p in r] for r in rings]; n = len(rings[0])
    for k in range(len(vr) - 1):
        for i in range(n):
            f = bm.faces.new((vr[k][i], vr[k][(i + 1) % n], vr[k + 1][(i + 1) % n], vr[k + 1][i])); f.smooth = True; f.material_index = mi_fn(f)
    for r in (vr[0], vr[-1]):
        try: f = bm.faces.new(r if r is vr[0] else r[::-1]); f.material_index = 0
        except ValueError: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
def obj_from(name, bm, mats):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def box(name, sx, sy, sz, x, y, z, m):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co.x = v.co.x * sx + x; v.co.y = v.co.y * sy + y; v.co.z = v.co.z * sz + z
    return obj_from(name, bm, [m])
def cyl(name, r, w, x, y, z, m, seg=18):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=w)
    for v in bm.verts: v.co = Vector((v.co.z + x, v.co.y + y, v.co.x + z))  # axis along X
    return obj_from(name, bm, [m])
def car(name, L, W, belt, roof, hood, cab0, cab1, cabw, wheelr=0.34, kind='sedan', bar=False, wheelbase=0.62, n=22):
    ms = M(); objs = []; zb = 0.3
    # lower body: keyframes along t (0 front .. 1 rear)
    top = [(0, belt - 0.32), (0.03, belt - 0.14), (0.1, hood), (0.3, hood + 0.03), (0.62, belt), (0.92, belt + 0.02), (0.98, belt - 0.1), (1, belt - 0.26)]
    hw = [(0, W * 0.38), (0.03, W * 0.46), (0.1, W * 0.5), (0.5, W * 0.5), (0.9, W * 0.49), (0.98, W * 0.44), (1, W * 0.38)]
    bot = [(0, zb + 0.08), (0.04, zb), (0.96, zb), (1, zb + 0.08)]
    bm = bmesh.new(); rings = []
    for k in range(n):
        t = k / (n - 1); rings.append(squircle(interp(hw, t), interp(bot, t), interp(top, t), -L / 2 + t * L, 18, 0.4))
    loft(bm, rings, lambda f: 0); objs.append(obj_from('body', bm, [ms['paint']]))
    # cabin (glass sides, paint roof)
    ck = [(cab0, belt - 0.02), (cab0 + 0.05, belt + (roof - belt) * 0.6), (cab0 + 0.12, roof - 0.03), ((cab0 + cab1) / 2, roof), (cab1 - 0.12, roof - 0.03), (cab1 - 0.04, belt + (roof - belt) * 0.5), (cab1, belt - 0.02)]
    cw = [(cab0, W * cabw + 0.08), (cab0 + 0.05, W * cabw), (cab1 - 0.05, W * cabw), (cab1, W * cabw + 0.08)]
    bm = bmesh.new(); rings = []
    for k in range(12):
        t = cab0 + (cab1 - cab0) * k / 11; rings.append(squircle(interp(cw, t), belt - 0.06, interp(ck, t), -L / 2 + t * L, 16, 0.5))
    loft(bm, rings, lambda f: 0 if f.normal.z > 0.55 else 1); objs.append(obj_from('cabin', bm, [ms['paint'], ms['glass']]))
    # wheels
    wy = L * wheelbase / 2 * 1.0
    for sx in (-1, 1):
        for sy in (-1, 1):
            x = sx * (W * 0.5 - 0.1); y = sy * (L * 0.5 - L * 0.5 * (1 - wheelbase) - 0.0) * 1.0
            y = sy * L * (0.5 - 0.19) ; objs.append(cyl('tyre', wheelr, 0.26, x, y, wheelr, ms['tyre'])); objs.append(cyl('rim', wheelr * 0.62, 0.27, x + sx * 0.012, y, wheelr, ms['rim'], 12))
            objs.append(cyl('arch', wheelr * 1.2, 0.05, sx * (W * 0.5 - 0.01), y, wheelr + 0.03, ms['dark'], 18))
    # lights, grille, bumpers, plate
    for s in (-1, 1):
        objs.append(box('hl', 0.38, 0.06, 0.15, s * W * 0.31, -L / 2 + 0.03, hood - 0.12, ms['head'])); objs.append(box('tl', 0.42, 0.06, 0.14, s * W * 0.3, L / 2 - 0.03, belt - 0.12, ms['tail']))
        objs.append(box('mir', 0.1, 0.14, 0.09, s * (W * cabw + 0.12), -L / 2 + L * (cab0 + 0.06), belt + 0.1, ms['paint']))
    objs.append(box('grille', W * 0.4, 0.05, 0.12, 0, -L / 2 + 0.02, hood - 0.14, ms['dark'])); objs.append(box('fbump', W * 0.9, 0.1, 0.16, 0, -L / 2 + 0.03, zb + 0.16, ms['dark'])); objs.append(box('rbump', W * 0.9, 0.1, 0.16, 0, L / 2 - 0.03, zb + 0.16, ms['dark']))
    objs.append(box('plate', 0.5, 0.02, 0.12, 0, L / 2 + 0.01, zb + 0.3, ms['white']))
    if bar:
        o1 = box('bar_red', 0.34, 0.26, 0.12, -0.2, -0.1, roof + 0.06, ms['red']); o2 = box('bar_blue', 0.34, 0.26, 0.12, 0.2, -0.1, roof + 0.06, ms['blue']); objs += [o1, o2]
        for s in (-1, 1): objs.append(box('door', 0.03, L * 0.26, 0.38, s * (W * 0.5 + 0.005), -L * 0.04, belt - 0.2, ms['white']))
    return objs
def export(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=True)
    print('CAR', name, sum(len(o.data.polygons) for o in objs), 'faces', flush=True)
def truck():
    ms = M(); objs = []; L, W = 7.5, 2.1
    # chassis, cab, cargo box
    objs.append(box('chassis', W * 0.9, L * 0.95, 0.25, 0, 0, 0.55, ms['dark']))
    bm = bmesh.new(); rings = []
    for k in range(10):
        t = k / 9; hwv = W * 0.5 * (0.88 + 0.12 * min(1, t * 6)); zt = 1.2 + 1.35 * (1 - (1 - min(1, t * 2.2)) ** 2) * (1 if t < 0.8 else 0.96)
        rings.append(squircle(hwv, 0.5, 1.4 + (zt - 1.2) * 0.9 + (0.5 if t > 0.12 else 0), -L / 2 + t * 2.1, 14, 0.38))
    loft(bm, rings, lambda f: 0); objs.append(obj_from('cab', bm, [ms['paint']]))
    objs.append(box('windshield', W * 0.8, 0.05, 0.55, 0, -L / 2 + 0.32, 2.0, ms['glass'])); 
    for s in (-1, 1): objs.append(box('sidewin', 0.04, 0.9, 0.55, s * (W * 0.5 - 0.01), -L / 2 + 1.0, 2.0, ms['glass']))
    objs.append(box('cargo', W * 0.98, L - 2.5, 2.2, 0, 1.25, 1.75, ms['white']))
    for i in range(7): objs.append(box('rib', W * 1.0, 0.07, 2.25, 0, 0.0 + i * 0.62 - 0.0 + 0.0 - 0.0 + 0.0, 1.75, ms['dark']))
    for s in (-1, 1):
        for y in (-2.5, 1.8, 2.7):
            objs.append(cyl('tyre', 0.5, 0.3, s * (W * 0.5 - 0.08), y, 0.5, ms['tyre'], 20)); objs.append(cyl('rim', 0.3, 0.31, s * (W * 0.5 - 0.08) + s * 0.01, y, 0.5, ms['rim'], 12))
        objs.append(box('hl', 0.4, 0.06, 0.18, s * W * 0.32, -L / 2 + 0.02, 1.0, ms['head'])); objs.append(box('tl', 0.3, 0.06, 0.2, s * W * 0.38, L / 2 - 0.02, 0.9, ms['tail']))
    objs.append(box('fbump', W, 0.2, 0.25, 0, -L / 2 + 0.1, 0.55, ms['dark']))
    return objs
specs = [
 ('car_sedan', lambda: car('sedan', 4.5, 1.88, 0.98, 1.42, 0.9, 0.30, 0.80, 0.4)),
 ('car_hatch', lambda: car('hatch', 3.9, 1.76, 0.95, 1.46, 0.88, 0.28, 0.97, 0.4, 0.32)),
 ('car_suv', lambda: car('suv', 4.7, 1.96, 1.1, 1.72, 1.04, 0.27, 0.96, 0.42, 0.38)),
 ('car_sport', lambda: car('sport', 4.3, 1.9, 0.86, 1.22, 0.74, 0.38, 0.78, 0.38, 0.34)),
 ('van', lambda: car('van', 5.2, 1.98, 1.2, 2.2, 1.12, 0.22, 0.98, 0.45, 0.36)),
 ('police', lambda: car('police', 4.6, 1.9, 0.98, 1.42, 0.9, 0.30, 0.80, 0.4, 0.34, bar=True)),
 ('truck', truck),
]
for n, f in specs:
    bpy.ops.wm.read_factory_settings(use_empty=True); export(n, f())
