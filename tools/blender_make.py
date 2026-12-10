# Models original simple city props in Blender (headless) and exports GLBs.  blender -b --factory-startup --python tools/blender_make.py -- OUT_DIR
import bpy, bmesh, math, sys, os
OUT = sys.argv[sys.argv.index('--') + 1]; os.makedirs(OUT, exist_ok=True)
def mat(name, rgba, rough=0.6, metal=0.0, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgba; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = emit; b.inputs['Emission Strength'].default_value = 1.5
    return m
def lathe(name, prof, segs=24, mats=None):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); rings = []
    for r, z in prof:
        rings.append([bm.verts.new((r * math.cos(a * 2 * math.pi / segs), r * math.sin(a * 2 * math.pi / segs), z)) for a in range(segs)])
    for k in range(len(rings) - 1):
        for a in range(segs):
            f = bm.faces.new((rings[k][a], rings[k][(a + 1) % segs], rings[k + 1][(a + 1) % segs], rings[k + 1][a]))
            f.material_index = (mats[k] if mats else 0); f.smooth = True
    for ring in (rings[0], rings[-1]):
        if abs(ring[0].co.x) > 1e-4 or abs(ring[0].co.y) > 1e-4:
            f = bm.faces.new(ring if ring is rings[-1] else ring[::-1]); f.material_index = 0
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def box(name, sx, sy, sz, x, y, z, m):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co.x = v.co.x * sx + x; v.co.y = v.co.y * sy + y; v.co.z = v.co.z * sz + z
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(m); return o
def export(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=True)
    print('MADE', name)
def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)
# --- traffic cone: orange body, 2 white reflective bands, black square base
fresh(); org = mat('cone_orange', (1.0, 0.27, 0.03, 1), 0.5); wht = mat('cone_white', (0.92, 0.92, 0.9, 1), 0.35); blk = mat('cone_base', (0.03, 0.03, 0.03, 1), 0.8)
c = lathe('cone', [(0.135, 0.035), (0.125, 0.12), (0.105, 0.26), (0.092, 0.34), (0.078, 0.46), (0.07, 0.52), (0.06, 0.64), (0.05, 0.7)], 28, [0, 0, 1, 0, 1, 0, 0])
c.data.materials.append(org); c.data.materials.append(wht)
base = box('base', 0.4, 0.4, 0.035, 0, 0, 0.0175, blk)
export('traffic_cone', [c, base])
# --- steel bollard with yellow reflective band
fresh(); st = mat('steel', (0.55, 0.57, 0.6, 1), 0.35, 0.9); yel = mat('yellow', (1.0, 0.8, 0.0, 1), 0.4)
b = lathe('bollard', [(0.11, 0.0), (0.11, 0.55), (0.11, 0.62), (0.11, 0.75), (0.11, 0.88), (0.0, 0.9)], 24, [0, 0, 1, 0, 0]); b.data.materials.append(st); b.data.materials.append(yel)
export('bollard', [b])
# --- parking meter
fresh(); gr = mat('meter_grey', (0.2, 0.22, 0.25, 1), 0.5, 0.6); gl = mat('meter_glass', (0.1, 0.25, 0.3, 1), 0.1, 0.0, (0.1, 0.5, 0.6, 1))
pole = lathe('pole', [(0.04, 0.0), (0.035, 0.5), (0.035, 1.0), (0.0, 1.0)], 12); pole.data.materials.append(gr)
head = box('head', 0.22, 0.14, 0.3, 0, 0, 1.15, gr); disp = box('disp', 0.16, 0.01, 0.1, 0, -0.075, 1.2, gl)
export('parking_meter', [pole, head, disp])
# --- newspaper vending box
fresh(); bl = mat('news_blue', (0.1, 0.25, 0.6, 1), 0.45, 0.3); ng = mat('news_glass', (0.6, 0.7, 0.75, 1), 0.1)
body = box('body', 0.5, 0.45, 1.0, 0, 0, 0.55, bl); win = box('win', 0.34, 0.01, 0.34, 0, -0.226, 0.75, ng); leg = box('leg', 0.3, 0.3, 0.1, 0, 0, 0.05, bl)
export('news_box', [body, win, leg])
