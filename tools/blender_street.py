# Original street furniture modelled in Blender with texture-mapped base colour (procedural PNGs baked with numpy).
# usage: python tools/blender_street.py OUT_DIR   (needs the `bpy` module) or: blender -b --python tools/blender_street.py -- OUT_DIR
import bpy, bmesh, math, sys, os
import numpy as np
OUT = sys.argv[-1]; os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
def noise(n, k):
    a = rng.random((n // k + 2, n // k + 2)); x = np.linspace(0, n // k, n); i = x.astype(int); f = x - i; f = f * f * (3 - 2 * f)
    r0 = a[i][:, i] * (1 - f)[None, :] + a[i][:, i + 1] * f[None, :]; r1 = a[i + 1][:, i] * (1 - f)[None, :] + a[i + 1][:, i + 1] * f[None, :]
    return r0 * (1 - f)[:, None] + r1 * f[:, None]
def tex(name, base, kind='paint', n=256):
    g = sum(noise(n, k) * w for k, w in ((4, .5), (16, .3), (64, .2))); g = (g - g.min()) / (g.max() - g.min())
    img = np.zeros((n, n, 4), np.float32); img[..., 3] = 1; col = np.array(base[:3])
    if kind == 'paint':   # painted steel: fine grain, chipped edges, grime streaks
        v = 0.88 + 0.16 * g + (rng.random((n, n)) - .5) * 0.04; streak = noise(n, 32)[:, :]; v *= 1 - 0.25 * np.clip(streak - 0.55, 0, 1) * np.linspace(0, 1, n)[:, None]
        chips = (noise(n, 8) > 0.78) * (rng.random((n, n)) > 0.55); img[..., :3] = col * v[..., None]; img[chips, :3] = [0.35, 0.33, 0.32]
    elif kind == 'concrete':
        v = 0.8 + 0.3 * g + (rng.random((n, n)) - .5) * 0.08; img[..., :3] = col * v[..., None]
    elif kind == 'metal':
        v = 0.85 + 0.15 * np.sin(np.arange(n)[None, :] * 0.9 + g * 6) * 0.5 + 0.1 * g; img[..., :3] = col * v[..., None]
    else:
        img[..., :3] = col * (0.9 + 0.2 * g)[..., None]
    im = bpy.data.images.new(name, n, n, alpha=False); im.pixels.foreach_set(np.clip(img, 0, 1).ravel()); im.pack(); return im
def mat(name, base, rough=0.6, metal=0.0, kind='paint', emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = tex(name + '_bc', base, kind); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = emit; b.inputs['Emission Strength'].default_value = 2.0
    return m
def box(name, sx, sy, sz, x, y, z, m, bevel=0.0):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co.x = v.co.x * sx + x; v.co.y = v.co.y * sy + y; v.co.z = v.co.z * sz + z
    if bevel > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES')
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(m); return o
def cyl(name, r, h, x, y, z, m, segs=16, rx=0):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=h)
    for v in bm.verts:
        if rx: v.co.y, v.co.z = v.co.y * math.cos(rx) - v.co.z * math.sin(rx), v.co.y * math.sin(rx) + v.co.z * math.cos(rx)
        v.co.x += x; v.co.y += y; v.co.z += z
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    return o
def uv(objs):
    for o in objs:
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=1.0); bpy.ops.object.mode_set(mode='OBJECT')
def export(name, objs):
    uv(objs); bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_apply=True)
    print('MADE', name, sum(len(o.data.polygons) for o in objs), 'faces')
def fresh(): bpy.ops.wm.read_factory_settings(use_empty=True)
BLUE = (0.05, 0.16, 0.45); GREEN = (0.08, 0.28, 0.14); GREY = (0.42, 0.42, 0.44); CON = (0.55, 0.54, 0.5); RED = (0.55, 0.06, 0.05); BLACK = (0.04, 0.04, 0.05)

fresh(); b = mat('mb_body', BLUE, .45, .3); k = mat('mb_dark', BLACK, .5, .4, 'metal')   # US-style mailbox
export('mailbox', [box('post', .1, .1, 1.0, 0, 0, .5, k), box('body', .5, .38, .3, 0, 0, 1.12, b, .03), cyl('top', .19, .5, 0, 0, 1.27, b, 16, math.pi / 2), box('slot', .3, .02, .03, 0, .19, 1.2, k)])
fresh(); b = mat('pb_frame', RED, .4, .35); g = mat('pb_glass', (.6, .75, .8), .08, .0, 'plain'); k = mat('pb_dark', BLACK, .5, .5, 'metal')   # phone booth
ob = [box('base', 1.0, 1.0, .12, 0, 0, .06, k), box('roof', 1.08, 1.08, .12, 0, 0, 2.36, b, .02)]
for sx, sy in ((-.48, -.48), (.48, -.48), (-.48, .48), (.48, .48)): ob.append(box('post', .07, .07, 2.3, sx, sy, 1.2, b))
for s in (-.47, .47): ob += [box('gl', .02, .86, 1.9, s, 0, 1.25, g), box('gl2', .86, .02, 1.9, 0, s, 1.25, g)]
ob += [box('phone', .28, .1, .36, 0, .43, 1.3, k), box('sign', .6, .04, .18, 0, .5, 2.22, mat('pb_sign', (.9, .85, .2), .4, 0, 'plain', emit=(.9, .8, .2, 1)))]
export('phone_booth', ob)
fresh(); gr = mat('dm_green', GREEN, .6, .25); k = mat('dm_dark', BLACK, .6, .3, 'metal')   # dumpster
export('dumpster', [box('body', 1.8, 1.0, 1.0, 0, 0, .75, gr, .02), box('lid', 1.84, 1.05, .08, 0, 0, 1.28, k, .02), box('skidL', .1, 1.0, .12, -.7, 0, .12, k), box('skidR', .1, 1.0, .12, .7, 0, .12, k), box('rim', 1.86, .05, .06, 0, .5, 1.2, k)])
fresh(); c = mat('bs_conc', CON, .9, 0, 'concrete'); r = mat('bs_roof', (.2, .22, .26), .4, .4); g = mat('bs_glass', (.55, .7, .78), .08, 0, 'plain'); k = mat('bs_steel', GREY, .45, .6, 'metal'); ad = mat('bs_ad', (.95, .95, .9), .5, 0, 'plain', emit=(.9, .95, 1, 1))   # bus stop
ob = [box('floor', 3.4, 1.4, .1, 0, 0, .05, c), box('roof', 3.5, 1.6, .1, 0, 0, 2.55, r, .02), box('back', 3.2, .05, 1.9, 0, -.6, 1.5, g), box('sideL', .05, 1.2, 1.9, -1.6, 0, 1.5, g), box('ad', .9, .08, 1.5, 1.8, 0, 1.3, ad)]
for x in (-1.6, 0, 1.6): ob.append(box('post', .07, .07, 2.5, x, -.6, 1.3, k))
ob += [box('benchseat', 1.8, .4, .06, 0, -.35, .5, k), box('benchleg1', .06, .35, .5, -.8, -.35, .25, k), box('benchleg2', .06, .35, .5, .8, -.35, .25, k)]
export('bus_stop', ob)
fresh(); p = mat('pl_conc', CON, .9, 0, 'concrete'); s = mat('pl_leaf', (.1, .35, .12), .85, 0, 'plain')   # planter
ob = [box('tub', 1.2, 1.2, .7, 0, 0, .35, p, .03), box('soil', 1.1, 1.1, .05, 0, 0, .72, mat('pl_soil', (.15, .1, .06), 1, 0, 'plain'))]
for i, (x, y, rr) in enumerate(((0, 0, .5), (.3, .2, .35), (-.3, -.2, .38), (.2, -.3, .3))): 
    me = bpy.data.meshes.new('b%d' % i); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=rr); [setattr(v, 'co', (v.co.x + x, v.co.y + y, v.co.z * .8 + .95 + rr * .3)) for v in bm.verts]; bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('b%d' % i, me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(s); [setattr(f, 'use_smooth', True) for f in me.polygons]; ob.append(o)
export('planter', ob)
fresh(); k = mat('sp_pole', GREY, .5, .6, 'metal'); gr = mat('sp_green', (.05, .35, .2), .4, .1); w = mat('sp_white', (.9, .9, .88), .4, .1, 'plain')   # street sign pole
export('sign_pole', [cyl('pole', .04, 3.2, 0, 0, 1.6, k, 10), box('name1', .9, .03, .2, .2, 0, 3.05, gr), box('name2', .2, .03, .9, 0, .0, 2.55, w), box('stop', .55, .03, .55, 0, .05, 2.0, mat('sp_stop', RED, .4, .1, 'plain'))])
fresh(); k = mat('br_steel', GREY, .35, .8, 'metal')   # bike rack
ob = []
for i in range(4):
    x = (i - 1.5) * .35; ob += [cyl('u%da' % i, .02, .8, x, 0, .4, k, 8), box('u%dt' % i, .02, .02, .02, x, 0, .8, k)]
ob += [box('rail', 1.2, .05, .05, 0, 0, .15, k), box('f1', .05, .4, .04, -.6, 0, .02, k), box('f2', .05, .4, .04, .6, 0, .02, k)]
export('bike_rack', ob)
fresh(); b = mat('vm_body', (.7, .05, .08), .35, .25); k = mat('vm_dark', BLACK, .4, .4, 'metal'); l = mat('vm_glow', (.3, .5, .8), .2, 0, 'plain', emit=(.4, .7, 1, 1))   # vending machine
export('vending', [box('body', .95, .8, 1.85, 0, 0, .93, b, .03), box('glass', .62, .02, 1.2, -.12, .41, 1.05, l), box('panel', .18, .02, 1.1, .35, .41, 1.05, k), box('tray', .5, .05, .2, -.1, .41, .25, k), box('base', 1.0, .85, .06, 0, 0, .03, k)])
