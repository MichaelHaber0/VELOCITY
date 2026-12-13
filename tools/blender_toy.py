# Original articulated brick-toy figure parts, modelled in Blender (bpy) with real bevels and weighted normals.
# usage: python tools/blender_toy.py OUT_DIR   ->  OUT_DIR/toy_figure.glb  (one mesh object per part)
#
# Conventions (game space, metres, y up, +z = front/toe, figure stands on y=0 at a unit scale of ~1.75 m):
#   All meshes use the local frame of their joint in Char.buildToy (src/toy.js). The first-person rig
#   uses the same limb meshes. Hip and head scales are applied at assembly time.
# UV atlas (glTF uv, origin top-left):  face  u 0..0.5 v 0..0.5 | torso front u 0.5..1 v 0..0.5 | torso back u 0.5..1 v 0.5..1
# thigh front/back share the inset lower-left quadrant. Everything else samples a white texel at (0.03, 0.97) and is coloured by vertex colour in the game.
import sys, os, math
import bpy, bmesh
from mathutils import Matrix

OUT = sys.argv[-1] if len(sys.argv) > 1 and not sys.argv[-1].endswith('.py') else '/tmp/toy_out'
os.makedirs(OUT, exist_ok=True)
PARTS = {}
WHITE = (0.03, 0.97)


def tmp():
    return bmesh.new()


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


def prim_box(main, cx, cy, cz, w, h, d, bevel=0.012, seg=2, top=(1, 1), bot=(1, 1), ry=0.0):
    t = tmp()
    r = bmesh.ops.create_cube(t, size=1.0)
    for v in r['verts']:
        k = v.co.y + 0.5
        sx = bot[0] * (1 - k) + top[0] * k
        sz = bot[1] * (1 - k) + top[1] * k
        v.co.x = v.co.x * w * sx
        v.co.z = v.co.z * d * sz
        v.co.y = v.co.y * h
    if ry:
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(ry, 3, 'Y'), verts=t.verts[:])
    bevel_sharp(t, min(bevel, min(w, h, d) * 0.45), seg)
    bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
    merge_into(main, t)


def prim_cyl(main, cx, cy, cz, rb, rt, h, seg=20, axis='y', bevel=0.006, bseg=2, cap=True):
    t = tmp()
    bmesh.ops.create_cone(t, cap_ends=cap, cap_tris=False, segments=seg, radius1=rb, radius2=rt, depth=h, calc_uvs=False)
    if axis == 'y':
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=t.verts[:])
    elif axis == 'x':
        bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'), verts=t.verts[:])
    if bevel > 0:
        bevel_sharp(t, min(bevel, h * 0.4, max(rb, rt) * 0.4), bseg, 0.6)
    bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
    merge_into(main, t)


def prim_sph(main, cx, cy, cz, rx, ry, rz, us=18, vs=10, ycut=None, ycut_hi=None):
    t = tmp()
    bmesh.ops.create_uvsphere(t, u_segments=us, v_segments=vs, radius=1.0)
    for v in t.verts:
        v.co.x *= rx
        v.co.y *= ry
        v.co.z *= rz
    # the uv sphere is generated around Z; make y the pole axis
    bmesh.ops.rotate(t, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'), verts=t.verts[:])
    if ycut is not None:
        g = t.verts[:] + t.edges[:] + t.faces[:]
        bmesh.ops.bisect_plane(t, geom=g, plane_co=(0, ycut - cy, 0), plane_no=(0, 1, 0), clear_inner=True)
    if ycut_hi is not None:
        g = t.verts[:] + t.edges[:] + t.faces[:]
        bmesh.ops.bisect_plane(t, geom=g, plane_co=(0, ycut_hi - cy, 0), plane_no=(0, 1, 0), clear_outer=True)
    bmesh.ops.translate(t, vec=(cx, cy, cz), verts=t.verts[:])
    merge_into(main, t)


def prim_wedge(main, pts, thick, cz=0.0, bevel=0.006):
    """extruded polygon in the xy plane (pts), thickness along z"""
    t = tmp()
    vs = [t.verts.new((x, y, -thick / 2)) for x, y in pts]
    f = t.faces.new(vs)
    r = bmesh.ops.extrude_face_region(t, geom=[f])
    vv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(t, vec=(0, 0, thick), verts=vv)
    bmesh.ops.recalc_face_normals(t, faces=t.faces[:])
    bevel_sharp(t, bevel, 1, 0.5)
    bmesh.ops.translate(t, vec=(0, 0, cz), verts=t.verts[:])
    merge_into(main, t)


def part(name, uv='white'):
    def deco(fn):
        PARTS[name] = (fn, uv)
        return fn
    return deco


# Closed lofts. The ring order is shared by head shells, wrist clips, and swept hair locks.
def loft(m, rows):
    rings = [[m.verts.new(pt) for pt in row] for row in rows]
    for a, b in zip(rings, rings[1:]):
        for i in range(len(a)):
            m.faces.new((a[i-1], a[i], b[i], b[i-1]))
    m.faces.new(rings[0][::-1])
    m.faces.new(rings[-1])


def arc(m, r, a0, a1, y, h, depth, steps=16, lift=0, inset=0):
    """Curved, radiused trim. Angles around the head are measured from the face."""
    rows = []
    edge = min(h, depth) * .26
    for j in range(steps+1):
        t = j / steps
        a = a0 + (a1 - a0) * t
        cy = y + lift * abs(2*t-1)
        cr = r + inset * math.sin(t*math.pi)
        rows.append([((cr + dr) * math.sin(a), cy + dy, (cr + dr) * math.cos(a))
                     for dr, dy in rounded_section(depth/2, h/2, edge)])
    loft(m, rows)


def rounded_section(x, y, b):
    return [(-x+b, -y), (x-b, -y), (x, -y+b), (x, y-b),
            (x-b, y), (-x+b, y), (-x, y-b), (-x, -y+b)]


def lock(m, path, n=8):
    # Each lock crosses the cap from front to back with its own taper and curl.
    loft(m, [[(x + w*math.cos(i*math.tau/n), y + h*math.sin(i*math.tau/n), z)
              for i in range(n)] for x, y, z, w, h in path])


# Local Y is measured up from each joint. Keep the arm and leg lengths that FPV also uses.
@part('toy_head', 'head')
def _head(m):
    prim_cyl(m, 0, .15, 0, .141, .141, .30, seg=36, bevel=.026, bseg=3)
    prim_cyl(m, 0, -.006, 0, .079, .079, .065, seg=18, bevel=.004, bseg=1)


@part('toy_stud')
def _stud(m):
    # Lip and hollow centre catch two highlights on the bald option.
    angles = [i*math.tau/24 for i in range(24)]
    rows = [[(r*math.sin(a), y, r*math.cos(a)) for a in angles] for y, r in
            [(.294,.061), (.334,.061), (.341,.057), (.341,.045), (.336,.041), (.310,.041)]]
    loft(m, rows)


@part('toy_torso', 'torso')
def _torso(m):
    prim_box(m, 0, .23, 0, .496, .46, .312, bevel=.029, seg=3, top=(.91, .96))
    prim_cyl(m, 0, .46, 0, .131, .131, .027, seg=22, bevel=.005, bseg=1)
    for s in (-1, 1):
        prim_cyl(m, s*.227, .373, 0, .072, .072, .055, seg=14, axis='x', bevel=.006, bseg=1)


@part('toy_hips')
def _hips(m):
    prim_box(m, 0, .002, 0, .49, .122, .303, bevel=.023, seg=2)
    prim_box(m, 0, -.041, 0, .062, .102, .288, bevel=.012, seg=1, bot=(.66, .92))


@part('toy_belt')
def _belt(m):
    prim_box(m, 0, .033, 0, .504, .072, .319, bevel=.012, seg=2)
    for x in (-.157, .157):
        prim_box(m, x, .033, -.16, .038, .072, .016, bevel=.005, seg=1)


@part('toy_buckle')
def _buckle(m):
    prim_box(m, 0, .032, .163, .112, .072, .024, bevel=.009, seg=2)
    for x in (-.089, .089):
        prim_box(m, x, .032, .16, .019, .064, .012, bevel=.004, seg=1)


@part('toy_buckle_inlay')
def _inlay(m):
    prim_box(m, 0, .032, .176, .075, .037, .006, bevel=.002, seg=1)


@part('toy_pouch')
def _pouch(m):
    prim_box(m, -.177, .016, .171, .113, .107, .066, bevel=.012)
    prim_box(m, -.177, .043, .203, .115, .051, .016, bevel=.006, seg=1)


@part('toy_snap')
def _snap(m):
    prim_cyl(m, -.177, .035, .212, .012, .012, .006, seg=10, axis='z', bevel=.002, bseg=1)


@part('toy_watch')
def _watch(m):
    prim_cyl(m, 0, -.148, 0, .078, .078, .057, seg=16, bevel=.006, bseg=1)
    prim_cyl(m, -.079, -.148, 0, .042, .042, .026, seg=16, axis='x', bevel=.006, bseg=1)


@part('toy_dial')
def _dial(m):
    prim_cyl(m, -.092, -.148, 0, .031, .031, .008, seg=16, axis='x', bevel=.002, bseg=1)


@part('toy_arm_u')
def _upper(m):
    # Single-piece curved shoulder, rounded sleeve and working elbow pin.
    profile = [(.083,.035),(.074,.065),(.052,.086),(.022,.096),(-.012,.098),
               (-.132,.087),(-.156,.083),(-.166,.072)]
    loft(m, [[(r*math.cos(i*math.tau/18), y, 1.09*r*math.sin(i*math.tau/18))
              for i in range(18)] for y, r in profile])
    prim_cyl(m, 0, -.186, 0, .063, .063, .127, seg=14, axis='x', bevel=.007, bseg=1)


@part('toy_sleeve')
def _sleeve(m):
    prim_cyl(m, 0, -.133, 0, .099, .098, .054, seg=18, bevel=.005, bseg=1)


@part('toy_pipe')
def _pipe(m):
    prim_cyl(m, 0, -.092, 0, .101, .101, .011, seg=18, bevel=.002, bseg=1)


@part('toy_arm_f')
def _fore(m):
    prim_cyl(m, 0, -.091, 0, .081, .069, .165, seg=16, bevel=.012, bseg=1)
    prim_cyl(m, 0, -.004, 0, .071, .071, .162, seg=14, axis='x', bevel=.006, bseg=1)
    prim_cyl(m, 0, -.173, 0, .048, .048, .051, seg=12, bevel=.004, bseg=1)


@part('toy_cuff')
def _cuff(m):
    prim_cyl(m, 0, -.154, 0, .082, .082, .05, seg=16, bevel=.007, bseg=1)


@part('toy_gauntlet')
def _gauntlet(m):
    prim_cyl(m, 0, -.118, 0, .089, .079, .105, seg=16, bevel=.008, bseg=1)
    prim_box(m, 0, -.108, .075, .102, .079, .034, bevel=.01, seg=1, bot=(.66,1))


@part('toy_gauntlet_band')
def _gauntlet_band(m):
    prim_cyl(m, 0, -.155, 0, .084, .084, .019, seg=16, bevel=.004, bseg=1)
    prim_box(m, 0, -.105, .092, .055, .021, .009, bevel=.003, seg=1)


def hand(m, s):
    # Oval-section open clip. Ease both tips so the negative space survives at game distance.
    rings = []
    for i in range(21):
        t = i / 20
        a = math.radians(49 + 262*t)
        u = .77 if i in (0,20) else 1
        sec = rounded_section(.056*u, .027*u, .010)
        rings.append([(x, -.253 + (.067+r)*math.sin(a), .009 + (.067+r)*math.cos(a)) for x, r in sec])
    loft(m, rings)
    # Offset thumb opposite the jaw, on the inner side of the palm.
    lock(m, [(-s*.039,-.245,-.052,.019,.023),(-s*.054,-.220,-.022,.024,.032),
             (-s*.058,-.201,.013,.021,.025),(-s*.058,-.196,.033,.014,.016),
             (-s*.058,-.196,.04,.007,.008)])


@part('toy_thigh')
def _thigh(m):
    prim_box(m, 0, -.158, 0, .224, .304, .269, bevel=.025, seg=2, bot=(.97, .94))
    prim_cyl(m, 0, -.042, 0, .099, .099, .232, seg=16, axis='x', bevel=.006, bseg=1)


@part('toy_knee')
def _knee(m):
    prim_box(m, 0, -.019, .122, .179, .113, .048, bevel=.017, seg=2, bot=(.8,1))


@part('toy_knee_bar')
def _knee_bar(m):
    prim_box(m, 0, -.007, .147, .103, .019, .009, bevel=.004, seg=1)


@part('toy_shin')
def _shin(m):
    prim_cyl(m, 0, 0, 0, .094, .094, .21, seg=16, axis='x', bevel=.008, bseg=1)
    prim_box(m, 0, -.111, 0, .211, .179, .248, bevel=.017, seg=2, bot=(.96,.95))


@part('toy_boot')
def _boot(m):
    prim_box(m, 0, -.242, .053, .233, .137, .38, bevel=.028, seg=2, top=(.96, .91))
    prim_box(m, 0, -.176, -.004, .225, .086, .259, bevel=.015, seg=2)


@part('toy_boot_trim')
def _boot_trim(m):
    prim_box(m, 0, -.153, -.003, .232, .027, .267, bevel=.008, seg=1)
    for z in (.147, .187):
        prim_box(m, 0, -.174, z, .118, .014, .015, bevel=.005, seg=1)
    prim_box(m, 0, -.238, -.131, .066, .069, .014, bevel=.004, seg=1)


@part('toy_sole')
def _sole(m):
    prim_box(m, 0, -.32, .054, .236, .04, .382, bevel=.012, seg=2)


def wing(m, s):
    for y, k in ((-.154, .027), (-.198, .012)):
        t = tmp()
        prim_wedge(t, [(-.025,y-.025),(.11,y+k),(.081,y-.015),(.0,y-.042)], .022, bevel=.004)
        bmesh.ops.rotate(t, cent=(0,0,0), matrix=Matrix.Rotation(math.pi/2, 3, 'Y'), verts=t.verts[:])
        bmesh.ops.translate(t, vec=(s*.119,0,-.06), verts=t.verts[:])
        merge_into(m, t)


# Both aliases are consumed by the first-person viewmodel.
for side, sign in [('L', -1), ('R', 1)]:
    for name in ('arm_u', 'arm_f', 'thigh', 'shin', 'boot', 'sole'):
        PARTS['toy_' + name + '_' + side] = PARTS['toy_' + name]
    PARTS['toy_thigh_' + side] = (_thigh, 'thigh_' + side)
    PARTS['toy_hand_' + side] = (lambda m, s=sign: hand(m, s), 'white')
    PARTS['toy_wing_' + side] = (lambda m, s=sign: wing(m, s), 'white')
for name in ('arm_u', 'arm_f', 'thigh', 'shin', 'boot', 'sole'):
    del PARTS['toy_' + name]


# Head pieces are closed, including the underside of each hairline. A shallow return slips
# inside the head cylinder rather than ending on an open edge. The crest is never cut away.
def cap(m, rim=.154, top=.333, front=.245, back=.144, wave=0, parting=0):
    rows = [[] for _ in range(8)]
    for i in range(36):
        a = math.tau*i/36
        f = max(0, min(1, (math.cos(a)-.23)*2.95))
        f = f*f*(3-2*f)
        low = back + (front-back)*f + parting*math.sin(a*3+.45)*f
        r = rim + wave*math.sin(11*a)
        for row, (y, radius, twist) in zip(rows, [
                (low+.005,.124,0), (low,r-.008,0), (low+.007,r,0),
                (top-.041,r,.13), (top-.023,r-.004,.17),
                (top-.009,r-.016,.19), (top-.002,r-.034,.24), (top,.061,.33)]):
            row.append((radius*math.sin(a+twist),y,radius*math.cos(a+twist)))
    loft(m, rows)


@part('toy_hair_buzz')
def _buzz(m):
    cap(m,.147,.311,.252,.174,.0008,.002)


def fringe(m, lift=.0):
    # Tapered, interlocking locks with a directional part at the right temple.
    for i, (x, w, y, side) in enumerate([(-.104,.035,.235,1),(-.063,.047,.246,1),
                                        (-.009,.05,.262,1),(.049,.046,.269,1),
                                        (.102,.033,.244,-1)]):
        z = math.sqrt(.161**2-x*x)
        h = lift*(1-abs(x)*4.7)
        lock(m, [(x-.017*side,y,z,.007,.006), (x-.015*side,y+.016+h*.4,z+.005,w*.56,.019),
                 (x,y+.038+h,z-.003,w,.04), (x+.027*side,.326+h,z*.67,w,.04),
                 (x+.042*side,.336+h*.8,0,w*.86,.024), (x*.71,.309,-.098,w*.45,.008)], 10)


@part('toy_hair_short')
def _short(m):
    cap(m,.155,.334,.258,.124,.003,.009)
    fringe(m)
    # Overlapping rear locks break up the otherwise straight hairline during traversal.
    for i in range(-2,3):
        a = i*.49
        x,z = .15*math.sin(a), -.15*math.cos(a)
        loft(m, [[(x*k + .046*r*math.cos(j*math.tau/8), y, z*k + .027*r*math.sin(j*math.tau/8))
                  for j in range(8)] for y,k,r in [(.108+abs(x)*.13,.94,.22),(.14,.97,.8),
                  (.217,.938,1),(.28,.91,.75),(.316,.77,.52)]])


@part('toy_hair_swept')
def _swept(m):
    cap(m,.154,.34,.26,.116,.003,.008)
    fringe(m,.054)
    for s in (-1,1):
        lock(m, [(s*.115,.207,.087,.01,.025),(s*.137,.219,.055,.023,.053),
                 (s*.148,.239,-.033,.019,.06),(s*.109,.243,-.112,.013,.032)])


@part('toy_hair_long')
def _long(m):
    cap(m,.16,.341,.25,.071,.004,.017)
    for i in range(-4,5):
        a = i*.48
        x, z = math.sin(a)*.156, -math.cos(a)*.153
        end = -.018 + .015*math.cos(i*2)
        loft(m, [[(x*scale+w*math.cos(j*math.tau/9), y, z*scale+w*math.sin(j*math.tau/9))
                  for j in range(9)] for y, scale, w in
                 [(end,1.11,.021),(end+.014,1.095,.042),(.073,1.01,.047),
                  (.196,.94,.038),(.278,.92,.021)]])
    fringe(m,.006)


@part('toy_hair_mohawk')
def _mohawk(m):
    cap(m,.146,.312,.255,.198)
    for i in range(3):
        x=(i-1)*.031
        y=.421-abs(x)*.92
        lock(m, [(x,.244,.14,.012,.01),(x,.308,.146,.021,.043),(x,y-.054,.08,.023,.058),
                 (x,y-.04,-.048,.022,.044),(x,.318,-.134,.021,.034),(x,.197,-.149,.01,.012)])


@part('toy_hair_curly')
def _curly(m):
    cap(m,.154,.336,.26,.145,.003)
    for n, r, y, size in [(12,.132,.283,.054),(7,.083,.33,.061),(1,0,.349,.063)]:
        for i in range(n):
            a = math.tau*i/n + .27
            prim_sph(m, r*math.sin(a), y+.011*math.cos(5*a), r*math.cos(a),
                     size, size, size, 8, 5)


@part('toy_hair_pony')
def _pony(m):
    cap(m,.156,.343,.259,.148,.003,.01)
    fringe(m)
    prim_cyl(m,0,.276,-.166,.053,.052,.075,seg=16,axis='z',bevel=.009)
    for i in (-1,0,1):
        lock(m, [(i*.014,.279,-.177,.023,.029),(i*.033,.26,-.213,.046,.064),
                 (i*.029,.179,-.239,.041,.095),(i*.026,.08,-.249,.029,.067),
                 (i*.02,.037,-.28,.009,.019)])


@part('toy_cowl')
def _cowl(m):
    cap(m,.161,.338,.228,.02)
    for s in (-1,1):
        prim_cyl(m,s*.159,.158,0,.062,.062,.029,seg=18,axis='x',bevel=.007,bseg=1)


@part('toy_nape')
def _nape(m):
    arc(m,.162,2.02,math.tau-2.02,.123,.061,.014,14,.037)
    arc(m,.161,2.36,math.tau-2.36,.059,.012,.012,12,.02)


@part('toy_nape_trim')
def _nape_trim(m):
    arc(m,.169,2.144,math.tau-2.144,.122,.018,.008,14,.034)


@part('toy_helmet')
def _helmet(m):
    cap(m,.17,.362,.227,.014)
    arc(m,.172,-1.37,1.37,.238,.033,.036,18,.025)
    arc(m,.155,-1.3,1.3,.027,.046,.037,16,.023)


@part('toy_fullmask')
def _fullmask(m):
    prim_cyl(m,0,.15,0,.157,.157,.329,seg=28,bevel=.042,bseg=3)
    arc(m,.16,-.65,.65,.064,.058,.018,12,.023)


@part('toy_visor')
def _visor(m):
    arc(m,.157,-1.54,1.54,.168,.093,.024,16,.016)
    for s in (-1,1):
        prim_cyl(m,s*.159,.168,0,.045,.045,.031,seg=16,axis='x',bevel=.008,bseg=1)


@part('toy_lens')
def _lens(m):
    arc(m,.171,-1.19,1.19,.169,.079,.018,16,.016)


@part('toy_visor_glow')
def _visorg(m):
    arc(m,.181,-1.064,1.064,.167,.031,.008,16,.02)


@part('toy_relay')
def _relay(m):
    # Twin concentric transducers and two backward-swept speed lines.
    for s in (-1,1):
        prim_cyl(m,s*.169,.16,0,.049,.049,.031,seg=18,axis='x',bevel=.005,bseg=1)
        for y, z, k in [(.181,-.034,.067),(.142,-.032,.033)]:
            lock(m, [(s*.17,y,.005,.009,.015),(s*.173,y,z,.012,.017),
                     (s*.172,y+k,-.155,.009,.012),(s*.168,y+k+.012,-.176,.006,.005)])


@part('toy_relay_core')
def _core(m):
    for s in (-1,1):
        prim_cyl(m,s*.184,.16,0,.028,.028,.007,seg=16,axis='x',bevel=.002,bseg=1)


@part('toy_ridge')
def _ridge(m):
    for s in (-1, 1):
        lock(m, [(s*.011,.243,.153,.008,.014),(s*.018,.285,.153,.014,.019),
                 (s*.033,.325,.129,.016,.016),(s*.048,.339,.082,.017,.009),
                 (s*.058,.34,-.06,.013,.007),(s*.043,.316,-.13,.009,.013)])


@part('toy_hood')
def _hood(m):
    # Folded hood rests on the shoulders, below every hairline.
    arc(m,.168,1.03,math.tau-1.03,.406,.104,.112,24,.021)


@part('toy_coat')
def _coat(m):
    prim_box(m,0,-.064,-.146,.507,.215,.046,bevel=.015,bot=(1.07,1))
    for s in (-1,1):
        prim_box(m,s*.241,-.064,0,.034,.215,.307,bevel=.011,seg=1)
        prim_box(m,s*.191,-.064,.152,.131,.215,.03,bevel=.009,seg=1,bot=(.77,1))


@part('toy_shield_pad')
def _pad(m):
    prim_box(m,0,.025,0,.206,.14,.247,bevel=.039,seg=2,top=(.84,.86))


@part('toy_pack')
def _pack(m):
    prim_box(m,0,.23,-.229,.39,.388,.158,bevel=.039)
    prim_box(m,0,.167,-.31,.324,.166,.071,bevel=.022)
    prim_box(m,0,.341,-.31,.346,.107,.038,bevel=.015)


@part('toy_straps')
def _straps(m):
    for s in (-1,1):
        prim_box(m,s*.121,.34,-.331,.042,.091,.017,bevel=.006,seg=1)
        prim_box(m,s*.148,.452,-.031,.063,.036,.271,bevel=.01,seg=1)
    prim_box(m,0,.176,-.346,.203,.027,.011,bevel=.005,seg=1)


@part('toy_cape')
def _cape(m):
    loft(m, [[(x,y,z-.044*math.cos(3*math.pi*x/w)+d) for d, direction in
              [(-.014,1),(.014,-1)] for x in [direction*w*i/12 for i in range(-12,13)]]
             for y,z,w in [(-.37,-.398,.365),(-.329,-.402,.358),(.16,-.29,.316),
                           (.368,-.212,.268),(.459,-.132,.205)]])


# --------------------------------------------------------------------------------------------- UV assignment
def assign_uv(bm, mode):
    uvl = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        n = f.normal
        c = f.calc_center_median()
        for l in f.loops:
            u, v = WHITE
            p = l.vert.co
            if mode == 'head':
                if n.z > 0.2 and abs(c.x) < 0.128 and 0.02 < c.y < 0.29 and c.z > 0.03:
                    u = (p.x + 0.125) / 0.25 * 0.5
                    v = (0.285 - p.y) / 0.265 * 0.5
                    u = min(0.492, max(0.008, u)); v = min(0.492, max(0.008, v))
            elif mode.startswith('thigh_') and abs(n.z) > .79 and abs(c.z) > .109:
                # Mirror outer trouser seams to the outside of each leg. Reuse one print front/back.
                s = -1 if mode == 'thigh_L' else 1
                u = .25 + s*p.x/.224*.38
                v = .54 + max(0, min(1, -p.y/.312))*.39
            elif mode == 'torso':
                if n.z > 0.6 and abs(c.x) < 0.25 and abs(c.z) > .133 and 0.0 < c.y < 0.46:
                    u = 0.5 + (p.x + 0.25) / 0.5 * 0.5
                    v = (0.46 - p.y) / 0.46 * 0.5
                    u = min(0.992, max(0.508, u)); v = min(0.492, max(0.008, v))
                elif n.z < -0.6 and abs(c.x) < 0.25 and abs(c.z) > .133 and 0.0 < c.y < 0.46:
                    u = 0.5 + (0.25 - p.x) / 0.5 * 0.5
                    v = 0.5 + (0.46 - p.y) / 0.46 * 0.5
                    u = min(0.992, max(0.508, u)); v = min(0.992, max(0.508, v))
            l[uvl].uv = (u, 1.0 - v)          # blender v is up; glTF v is down


def build_all(parts=PARTS):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    objs = []
    R = Matrix.Rotation(math.pi / 2, 4, 'X')    # game (x,y,z) -> blender (x,-z,y) so glTF export (y-up) lands back in game space
    stats = {}
    for name, (fn, uv) in parts.items():
        bm = bmesh.new()
        fn(bm)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        bm.normal_update()
        assign_uv(bm, uv if isinstance(uv, str) else 'white')
        for f in bm.faces:
            f.smooth = True
        bmesh.ops.transform(bm, matrix=R, verts=bm.verts[:])
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        stats[name] = (len(bm.verts), len(bm.faces))
        bm.free()
        ob = bpy.data.objects.new(name, me)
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
    return objs, stats


def export(objs, asset='toy_figure'):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    path = os.path.join(OUT, asset + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_materials='NONE', export_normals=True, export_texcoords=True, export_cameras=False, export_lights=False)
    return path


if __name__ == '__main__':
    objs, stats = build_all()
    p = export(objs)
    tv = sum(v for v, f in stats.values()); tf = sum(f for v, f in stats.values())
    print('parts', len(stats), 'verts', tv, 'faces', tf, 'size', os.path.getsize(p) // 1024, 'KB ->', p)
    for k, (v, f) in sorted(stats.items(), key=lambda x: -x[1][1])[:6]:
        print('  ', k, v, f)
