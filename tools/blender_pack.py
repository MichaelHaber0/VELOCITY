# Run inside Blender:  blender -b --factory-startup --python tools/blender_pack.py -- SRC_DIR OUT_DIR [id ...]
# Imports each Poly Haven (CC0) glTF, decimates to a triangle budget, shrinks textures, puts the origin at
# bottom-centre and exports a compact GLB for the game.
import bpy, sys, os, json, math
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT, ids = argv[0], argv[1], argv[2:]
os.makedirs(OUT, exist_ok=True)
BUDGET = {'fire_hydrant': 3500, 'street_lamp_01': 3500, 'street_lamp_02': 3500, 'korean_public_payphone_01': 4000, 'concrete_road_barrier': 1800, 'concrete_road_barrier_02': 1800,
          'jacaranda_tree': 6000, 'pine_tree_01': 5500, 'fir_tree_01': 5500, 'island_tree_01': 6000, 'island_tree_02': 6000, 'island_tree_03': 6000, 'tree_small_02': 5000, 'dead_tree_trunk': 3500,
          'potted_plant_01': 2500, 'potted_plant_02': 2500, 'modular_chainlink_fence': 1200, 'WoodenChair_01': 2500, 'dining_chair_02': 2500, 'old_bed_frame': 4000, 'vintage_cabinet_01': 3500}
SPLIT = {'fire_hydrant', 'metal_trash_can'}
TEX = {'jacaranda_tree': 512, 'island_tree_01': 512, 'island_tree_02': 512, 'island_tree_03': 512, 'pine_tree_01': 512, 'fir_tree_01': 512, 'tree_small_02': 512}
for i in ids:
    d = os.path.join(SRC, i); gl = [f for f in os.listdir(d) if f.endswith('.gltf')]
    if not gl: print('SKIP', i); continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(d, gl[0]))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in bpy.context.scene.objects: o.select_set(False)
    # bake every transform into the mesh data and drop parents
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in bpy.context.scene.objects:
        if o.type != 'MESH': bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes: o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1: bpy.ops.object.join()
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
    total = sum(tris(o) for o in meshes); budget = BUDGET.get(i, 3000); ratio = min(1.0, budget / max(total, 1))
    if ratio < 1.0:
        for o in meshes:
            bpy.context.view_layer.objects.active = o
            m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = max(ratio, 0.002); m.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier='dec')
    # shrink textures
    ts = TEX.get(i, 512)
    for im in bpy.data.images:
        if im.size[0] > ts or im.size[1] > ts:
            im.scale(min(im.size[0], ts), min(im.size[1], ts))
    # some Poly Haven files hold a pair of variants side by side: split them into <id>_a / <id>_b
    if i in SPLIT:
        import bmesh
        src = meshes[0]; mn0 = min(v.co.x for v in src.data.vertices); mx0 = max(v.co.x for v in src.data.vertices); cx = (mn0 + mx0) / 2
        for suf, keep_right in (('_a', False), ('_b', True)):
            ob = src.copy(); ob.data = src.data.copy(); bpy.context.scene.collection.objects.link(ob)
            bm = bmesh.new(); bm.from_mesh(ob.data); kill = [f for f in bm.faces if (f.calc_center_median().x > cx) != keep_right]
            bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(ob.data); bm.free()
            vs = ob.data.vertices; mnx = min(v.co.x for v in vs); mxx = max(v.co.x for v in vs); mny = min(v.co.y for v in vs); mxy = max(v.co.y for v in vs); mnz = min(v.co.z for v in vs)
            ob.data.transform(__import__('mathutils').Matrix.Translation((-(mnx + mxx) / 2, -(mny + mxy) / 2, -mnz)))
            bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
            bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, i + suf + '.glb'), export_format='GLB', use_selection=True, export_image_format='AUTO', export_jpeg_quality=78, export_yup=True, export_apply=True)
            print('PACK', i + suf, 'tris', len(ob.data.polygons), flush=True)
        continue
    # origin at bottom centre
    mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
    for o in meshes:
        for v in o.data.vertices:
            for k in range(3): mn[k] = min(mn[k], v.co[k]); mx[k] = max(mx[k], v.co[k])
    off = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    for o in meshes:
        o.data.transform(__import__('mathutils').Matrix.Translation(-off))
    after = sum(tris(o) for o in meshes)
    out = os.path.join(OUT, i + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='AUTO', export_jpeg_quality=78, export_yup=True, export_apply=True, export_cameras=False, export_lights=False, export_animations=False)
    print('PACK', i, 'tris', total, '->', after, 'size_kb', os.path.getsize(out) // 1024, 'dims', [round(v, 2) for v in (mx - mn)], flush=True)
