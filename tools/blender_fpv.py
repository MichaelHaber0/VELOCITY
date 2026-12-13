# First-person arm and leg meshes modelled in Blender (bpy): lofted anatomical sections, subdivision-smoothed.
# Each part is exported with named materials (sleeve, cuff, skin, pant, boot, sole, pad); the game tints them to the character.
# usage: python tools/blender_fpv.py OUT_DIR
import sys, os, math
import numpy as np, bpy, bmesh
OUT = sys.argv[-1]
N = 20
def B(p): return (p[0], -p[2], p[1])        # glTF/game (x,y,z) -> Blender
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
MATS = {}
def mat(n, rgb):
    if n not in MATS or MATS[n].name not in bpy.data.materials:
        m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = 0.6; MATS[n] = m
    return MATS[n]
COL = {'sleeve': (0.5, 0.1, 0.1), 'cuff': (0.8, 0.7, 0.1), 'skin': (0.8, 0.6, 0.5), 'pant': (0.1, 0.12, 0.2), 'boot': (0.1, 0.1, 0.1), 'sole': (0.03, 0.03, 0.03), 'pad': (0.8, 0.7, 0.1)}
class Part:
    def __init__(s, name): s.name = name; s.bm = bmesh.new(); s.mn = []; s.mi = {}
    def mid(s, n):
        if n not in s.mn: s.mn.append(n)
        return s.mn.index(n)
    def tube(s, rings, mats, cap0=True, cap1=True):
        """rings: list of point-lists (equal length, game coords); mats: material per band (len = rings-1)."""
        vs = [[s.bm.verts.new(B(p)) for p in r] for r in rings]; n = len(rings[0])
        for k in range(len(rings) - 1):
            mi = s.mid(mats[k] if isinstance(mats, list) else mats)
            for i in range(n):
                f = s.bm.faces.new((vs[k][i], vs[k][(i + 1) % n], vs[k + 1][(i + 1) % n], vs[k + 1][i])); f.material_index = mi; f.smooth = True
        mi = s.mid(mats[0] if isinstance(mats, list) else mats)
        if cap0: f = s.bm.faces.new(vs[0][::-1]); f.material_index = mi; f.smooth = True
        mi = s.mid(mats[-1] if isinstance(mats, list) else mats)
        if cap1: f = s.bm.faces.new(vs[-1]); f.material_index = mi; f.smooth = True
    def build(s, levels=1):
        me = bpy.data.meshes.new(s.name); s.bm.normal_update(); bmesh.ops.recalc_face_normals(s.bm, faces=s.bm.faces); s.bm.to_mesh(me)
        for n in s.mn: me.materials.append(mat(n, COL[n]))
        o = bpy.data.objects.new(s.name, me); bpy.context.scene.collection.objects.link(o)
        if levels: m = o.modifiers.new('s', 'SUBSURF'); m.levels = levels; m.render_levels = levels
        return o
def ell_y(y, rx, rz, cx=0.0, cz=0.0): return [(cx + rx * math.cos(i * 2 * math.pi / N), y, cz + rz * math.sin(i * 2 * math.pi / N)) for i in range(N)]
def ell_z(z, rx, ry, cx=0.0, cy=0.0): return [(cx + rx * math.cos(i * 2 * math.pi / N), cy + ry * math.sin(i * 2 * math.pi / N), z) for i in range(N)]
def path_tube(p, pts, radii, mat_name, tip=True):
    """tube through a polyline with parallel-transported frames; radii per point."""
    pts = [np.array(q, float) for q in pts]; rings = []; ref = np.array([0.0, 0.0, 1.0])
    for k, q in enumerate(pts):
        t = (pts[min(k + 1, len(pts) - 1)] - pts[max(k - 1, 0)]); t /= np.linalg.norm(t)
        if abs(np.dot(t, ref)) > 0.95: ref = np.array([1.0, 0, 0])
        u = np.cross(t, ref); u /= np.linalg.norm(u); v = np.cross(t, u); ref = v if False else ref
        rings.append([tuple(q + radii[k] * (math.cos(i * 2 * math.pi / 8) * u + math.sin(i * 2 * math.pi / 8) * v)) for i in range(8)])
    # rounded tip
    if tip:
        q = pts[-1]; t = pts[-1] - pts[-2]; t /= np.linalg.norm(t); u = np.cross(t, ref); u /= np.linalg.norm(u); v = np.cross(t, u)
        for sc, off in ((0.75, 0.35), (0.35, 0.75)):
            rings.append([tuple(q + t * radii[-1] * off + radii[-1] * sc * (math.cos(i * 2 * math.pi / 8) * u + math.sin(i * 2 * math.pi / 8) * v)) for i in range(8)])
    p.tube(rings, mat_name)
def export(o, name):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_materials='EXPORT')
def upper():
    p = Part('fp_upper')
    prof = [(0.055, 0.060, 0.062, 0), (0.0, 0.075, 0.07, 0.003), (-0.08, 0.071, 0.066, 0.004), (-0.17, 0.064, 0.06, 0.003), (-0.26, 0.054, 0.052, 0.0), (-0.33, 0.047, 0.047, 0.0)]
    p.tube([ell_y(y, rx, rz, 0, cz) for y, rx, rz, cz in prof], 'sleeve')
    return p
def fore():
    p = Part('fp_fore')
    # forearm sleeve (elbow at y=0) + cuff + wrist
    prof = [(0.0, 0.047, 0.047, 'sleeve'), (-0.06, 0.05, 0.05, 'sleeve'), (-0.14, 0.043, 0.04, 'sleeve'), (-0.215, 0.034, 0.031, 'sleeve'), (-0.235, 0.0375, 0.034, 'cuff'), (-0.275, 0.0375, 0.034, 'cuff')]
    rings = [ell_y(y, rx, rz) for y, rx, rz, m in prof]; p.tube(rings, [prof[k + 1][3] for k in range(len(prof) - 1)])
    # wrist + palm (skin): palm normal faces -x, thumb side -z
    pal = [(-0.27, 0.017, 0.029, 0.0), (-0.30, 0.0185, 0.037, -0.002), (-0.335, 0.0165, 0.042, 0.0), (-0.36, 0.0135, 0.041, 0.0)]
    p.tube([ell_y(y, rx, rz, -0.002, cz) for y, rx, rz, cz in pal], 'skin')
    # fingers (index nearest the thumb at -z), relaxed semi-curl toward the palm (-x)
    spec = [(-0.0285, 0.075, 0.0100, 1.0), (-0.0095, 0.083, 0.0105, 1.15), (0.0095, 0.077, 0.0100, 1.3), (0.0285, 0.062, 0.0085, 1.45)]
    for z, L, r, curl in spec:
        pts = [(-0.004, -0.355, z)]; x, y = pts[0][0], pts[0][1]; phi = 0.15
        for seg, c in ((0.46, 0.35), (0.31, 0.75), (0.23, 0.55)):
            phi += c * curl * 0.5; step = L * seg; x += -math.sin(phi) * step; y += -math.cos(phi) * step; pts.append((x, y, z))
        path_tube(p, pts, [r * 1.05, r, r * 0.92, r * 0.8], 'skin')
    # thumb
    path_tube(p, [(-0.004, -0.292, -0.030), (-0.010, -0.322, -0.049), (-0.026, -0.348, -0.055), (-0.04, -0.368, -0.046)], [0.0125, 0.0115, 0.0100, 0.0088], 'skin')
    return p
def thigh():
    p = Part('fp_thigh')
    prof = [(0.03, 0.098, 0.1, 0), (-0.04, 0.108, 0.112, 0.004), (-0.16, 0.098, 0.102, 0.004), (-0.3, 0.082, 0.086, 0.004), (-0.42, 0.066, 0.068, 0.0), (-0.47, 0.062, 0.064, 0.0)]
    p.tube([ell_y(y, rx, rz, 0, cz) for y, rx, rz, cz in prof], 'pant')
    return p
def shin():
    p = Part('fp_shin')
    prof = [(0.03, 0.062, 0.064, 0.0, 'pant'), (-0.02, 0.066, 0.068, 0.004, 'pad'), (-0.07, 0.067, 0.07, 0.008, 'pant'), (-0.17, 0.062, 0.068, 0.014, 'pant'), (-0.29, 0.05, 0.05, 0.004, 'pant'), (-0.35, 0.052, 0.052, 0.0, 'boot'), (-0.43, 0.058, 0.06, 0.0, 'boot')]
    rings = [ell_y(y, rx, rz, 0, cz) for y, rx, rz, cz, m in prof]; p.tube(rings, [prof[k + 1][4] for k in range(len(prof) - 1)])
    # foot (boot) lofted along -z: heel at +z
    fz = [(0.085, 0.040, 0.034, -0.505), (0.06, 0.051, 0.05, -0.495), (0.0, 0.054, 0.052, -0.498), (-0.07, 0.055, 0.046, -0.5), (-0.14, 0.052, 0.036, -0.506), (-0.2, 0.040, 0.026, -0.512), (-0.23, 0.026, 0.018, -0.516)]
    p.tube([ell_z(z, rx, ry, 0, cy) for z, rx, ry, cy in fz], 'boot')
    sz = [(0.09, 0.044, -0.545), (0.0, 0.058, -0.55), (-0.12, 0.057, -0.552), (-0.215, 0.034, -0.548)]
    p.tube([ell_z(z, rx, 0.012, 0, cy) for z, rx, cy in sz], 'sole')
    return p
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for f in (upper, fore, thigh, shin):
        clear(); MATS.clear(); p = f(); o = p.build(1); export(o, p.name); print('ok', p.name, len(o.data.polygons))
