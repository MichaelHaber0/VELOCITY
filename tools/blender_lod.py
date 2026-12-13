# Far-distance LOD copies of instanced models, made by decimating the finished GLBs (so it works on whatever the artists/ChatGPT workstreams produce).
# usage: python tools/blender_lod.py IN_DIR OUT_DIR [name ...]
#   IN_DIR   folder with <name>.glb (e.g. from `python3 tools/repack_assets.py --extract DIR`)
#   OUT_DIR  receives <name>_lod.glb ; then `python3 tools/repack_assets.py OUT_DIR && python3 tools/gen_asset_manifest.py && node tools/build.mjs`
#   name ...  model names to process (default: every toy_tree_* in IN_DIR)
# Rules per mesh part (material names are kept, so Assets.plasticize and the colour/tint code treat the LOD exactly like the full model):
#   stud*  -> removed (a 0.3 m stud is a pixel at LOD distance; for toy_tree_a/c the studs are 70 % of the triangles)
#   trunk* -> collapse-decimated to ~45 %
#   others -> collapse-decimated to LEAF_RATIO (default 0.2), UVs and vertex colours are interpolated by Blender
# The game swaps to the LOD per instance beyond Assets.LOD_DIST (see Assets.cull / Assets.build in src/assets.js); a model without a <name>_lod entry simply has no LOD.
import sys, os, glob
import bpy

LEAF_RATIO = float(os.environ.get('LOD_LEAF_RATIO', '0.2'))
TRUNK_RATIO = float(os.environ.get('LOD_TRUNK_RATIO', '0.45'))
args = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else [a for a in sys.argv[1:] if not a.endswith('.py')]
if len(args) < 2:
    sys.exit(__doc__)
IN, OUT, names = args[0], args[1], args[2:]
os.makedirs(OUT, exist_ok=True)
if not names:
    names = sorted(os.path.basename(p)[:-4] for p in glob.glob(os.path.join(IN, 'toy_tree_*.glb')) if not p.endswith('_lod.glb'))


def tris(o):
    me = o.data
    me.calc_loop_triangles()
    return len(me.loop_triangles)


for name in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(IN, name + '.glb'))
    before = after = 0
    for o in list(bpy.context.scene.objects):
        if o.type != 'MESH':
            continue
        mat = (o.active_material.name if o.active_material else o.name).lower()
        n0 = tris(o)
        before += n0
        if mat.startswith('stud') or o.name.lower().startswith('stud'):
            bpy.data.objects.remove(o, do_unlink=True)
            continue
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        md = o.modifiers.new('lod', 'DECIMATE')
        md.decimate_type = 'COLLAPSE'
        md.ratio = TRUNK_RATIO if mat.startswith('trunk') else LEAF_RATIO
        md.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='lod')
        o.select_set(False)
        after += tris(o)
    bpy.ops.object.select_all(action='SELECT')
    dst = os.path.join(OUT, name + '_lod.glb')
    bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_yup=True, export_apply=False)
    print('LOD %-18s %6d -> %5d triangles (%.0f %%)  %s' % (name, before, after, 100.0 * after / max(1, before), os.path.getsize(dst)))
