"""Original VELOCITY title art. No imported models, images or fonts.
blender -b -t 4 -P tools/blender_ws5_poster.py -- /tmp/title.png 100 32
Encode as WebP (quality 91) in the --keyart property in src/index.html.
This is a static illustration, independent of the playable character rig.
"""
import bpy, math, random, sys
from mathutils import Vector
from math import radians as rad, sin, cos, pi
args = sys.argv[sys.argv.index('--')+1:]
random.seed(95)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(args[2])
scene.cycles.max_bounces = 4
scene.cycles.adaptive_threshold = .017
scene.cycles.sample_clamp_indirect=3
scene.cycles.use_denoising = False
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
scene.render.resolution_percentage = int(args[1])
scene.render.filepath = args[0]
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Blue hour')
scene.world.color = (.032,.056,.15)

def mat(name, c, rough=.23, metal=.05, emit=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*c,1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = .36
    p.inputs['Coat Roughness'].default_value = .14
    if emit:
        p.inputs['Emission Color'].default_value = (*c,1)
        p.inputs['Emission Strength'].default_value = emit
    return m

ruby = mat('Candy apple', (.62,.008,.018))
red = mat('Scarlet', (.88,.012,.012))
wine = mat('Garnet', (.18,.003,.012))
night = mat('Midnight', (.006,.011,.037))
ink = mat('Ceramic', (.002,.006,.012),.18,.36)
gold = mat('Saffron', (1,.39,.006),.21,.38)
brass = mat('Honey', (.54,.13,.002),.23,.45)
cyan = mat('Arc', (.04,.51,1),.16,.2,4)
white = mat('Core', (.49,.85,1),.16,.3,3.3)
hot = mat('Sparks', (1,.34,.025),.2,.2,8)
skin = mat('Face', (.78,.34,.14),.35)
cream = mat('Smile', (1,.93,.84))
steel = mat('Steel', (.25,.35,.45),.22,.74)
def part(name, data, p, loc, rot=(0,0,0)):
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.parent, o.location, o.rotation_euler = p, loc, tuple(map(rad,rot))
    return o

def obj(p, m, loc, verts, faces, bevel=.018, rot=(0,0,0)):
    data = bpy.data.meshes.new(m.name)
    data.from_pydata(verts, [], faces)
    data.materials.append(m)
    o = part(m.name, data, p, loc, rot)
    if bevel:
        b = o.modifiers.new('Mould radius','BEVEL')
        b.width, b.segments, b.harden_normals = bevel, 4, True
        o.modifiers.new('Flats','WEIGHTED_NORMAL')
    return o

def box(p,m,loc,d,b=.035,rot=(0,0,0),t=1):
    x,y,z = (v/2 for v in d)
    v = [(i*x*r,j*y,h*z) for h,r in [(-1,1),(1,t)] for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    return obj(p,m,loc,v,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],b,rot)

def cyl(p,m,loc,r,h,b=.012,rot=(0,0,0),n=64):
    v = [(r*cos(i*2*pi/n),r*sin(i*2*pi/n),s*h/2) for s in (-1,1) for i in range(n)]
    f = [tuple(reversed(range(n))),tuple(range(n,2*n))]
    f.extend((i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n))
    return obj(p,m,loc,v,f,b,rot)

def printmark(p,m,y,points,curve=0):
    v = [(x,y+curve*x*x,z) for x,z in points]
    return obj(p,m,(0,0,0),v,[tuple(range(len(v)))],0)

def arc(p,m,pts,width):
    cv = bpy.data.curves.new('Filament','CURVE')
    cv.dimensions, cv.bevel_depth, cv.bevel_resolution = '3D',width,2
    cv.materials.append(m)
    sp = cv.splines.new('POLY')
    sp.points.add(len(pts)-1)
    for pt,co in zip(sp.points,pts): pt.co = (*co,1)
    return part('Arc',cv,p,(0,0,0))

# A forward leap. The face and chest have separate yaw to look into the lens.
root = part('Hip',None,None,(.22,0,-.66),(4,-14,-9))
spine = part('Spine',None,root,(0,0,.1),(18,-7,-8))
box(spine,wine,(0,0,.53),(1.03,.69,1.08),.09,t=1.18)
box(spine,ruby,(0,-.036,.565),(1.01,.68,1.01),.086,t=1.19)
box(spine,night,(0,0,1.05),(.85,.54,.11),.034)
for s in [-1,1]:
    def stripe(m, y, pts): printmark(spine,m,y,[(s*x,z) for x,z in pts])
    stripe(wine,-.378,[(.24,.13),(.48,.14),(.496,.54),(.34,.43)])
    stripe(night,-.379,[(.5,.83),(.50,.61),(.21,.45),(.12,.21),(.18,.53)])
    stripe(gold,-.381,[(.51,.94),(.515,.78),(.23,.58),(.16,.49),(.23,.67)])
    stripe(gold,-.381,[(.47,.41),(.46,.34),(.23,.22),(.26,.29)])
    stripe(cyan,-.382,[(.51,.75),(.51,.724),(.35,.622)])
printmark(spine,white,-.388,[(.071,.974),(-.19,.549),(-.04,.549),(-.115,.235),(.17,.674),(.02,.674)])
box(root,night,(0,0,.02),(1.09,.7,.29),.079)
box(root,gold,(0,-.023,.119),(1.105,.705,.131),.032)
box(root,brass,(0,-.36,.13),(.37,.106,.203),.04)
box(root,gold,(0,-.395,.14),(.334,.08,.186),.028)
for s in (-1,1): cyl(root,gold,(s*.082,-.446,.14),.058,.05,.007,(90,0,0))

head = part('Helmet',None,spine,(0,-.01,1.622),(-12,3,14))
cyl(head,night,(0,0,-.506),.29,.18,.02)
cyl(head,ruby,(0,0,0),.521,1.012,.105)
cyl(head,red,(0,0,.48),.317,.09,.021)
cyl(head,ruby,(0,0,.552),.254,.115,.023)
cyl(head,wine,(0,0,.612),.185,.01,.005)
box(head,skin,(0,-.455,-.235),(.707,.28,.395),.113)
box(head,wine,(0,-.405,.065),(.99,.39,.476),.143)
box(head,gold,(0,-.441,.068),(.962,.371,.433),.14)
box(head,ink,(0,-.465,.071),(.941,.361,.395),.129)
# Printed eyes and a crooked grin, inlaid gold ear discs, paired speed stripes.
for s in [-1,1]:
    printmark(head,cyan,-.647,[(s*x,z) for x,z in [(.025,.104),(.341,.177),(.283,-.015),(.108,-.029),(.048,.012)]])
    printmark(head,white,-.649,[(s*x,z) for x,z in [(.043,.095),(.31,.155),(.273,.01),(.113,-.01),(.065,.024)]])
    cyl(head,night,(s*.507,-.034,.015),.213,.127,.022,(0,90,0))
    cyl(head,brass,(s*.573,-.034,.015),.185,.055,.012,(0,90,0))
    cyl(head,gold,(s*.61,-.034,.015),.139,.071,.014,(0,90,0))
    cyl(head,cyan,(s*.65,-.034,.015),.069,.02,.007,(0,90,0))
    for i in (0,1):
        box(head,gold,(s*.469,.176,.098-i*.132),(.06,.38,.079),.027,(18,0,0))
    box(head,red,(s*.402,-.345,-.286),(.118,.282,.29),.05)
printmark(head,ink,-.596,[(-.157,-.231),(.026,-.225),(.176,-.185),(.117,-.291),(.018,-.32),(-.099,-.301)])
printmark(head,cream,-.598,[(-.131,-.24),(.03,-.239),(.145,-.21),(.107,-.264),(-.082,-.275)])

def claw(p):
    # Open gripping hand with an injection-moulded rim.
    n=48
    pts=[rad(-51+283*i/n) for i in range(n+1)]
    v=[(r*cos(a),y,r*sin(a)) for a in pts for y,r in [(-.145,.28),(.145,.28),(.145,.141),(-.145,.141)]]
    f=[(4*i+j,4*i+(j+1)%4,4*i+(j+1)%4+4,4*i+j+4) for i in range(n) for j in range(4)]
    f.extend([(0,3,2,1),tuple(range(4*n,4*n+4))])
    obj(p,gold,(0,0,-.235),v,f,.025,(0,-14,0))

for s in (-1,1):
    front = s==1
    a=part('Shoulder',None,spine,(s*.774,0,.843),(-63 if front else 46,-s*24,9 if front else -20))
    cyl(a,night,(-s*.17,0,0),.253,.19,.027,(0,90,0))
    box(a,ruby,(0,0,-.143),(.43,.53,.749),.134)
    cyl(a,red,(s*.207,0,-.027),.176,.068,.02,(0,90,0))
    cyl(a,wine,(s*.247,0,-.027),.105,.019,.009,(0,90,0))
    cyl(a,red,(s*.264,0,-.027),.083,.04,.008,(0,90,0))
    arm=part('Elbow',None,a,(0,0,-.47),(-62 if front else -36,23 if front else 12,0))
    cyl(arm,night,(0,0,-.09),.206,.355,.05)
    cyl(arm,wine,(0,0,-.293),.242,.32,.035)
    cyl(arm,red,(0,0,-.326),.247,.246,.021)
    cyl(arm,gold,(0,0,-.433),.253,.108,.019)
    cyl(arm,cyan,(0,0,-.368),.248,.022,.008)
    cyl(arm,ink,(0,0,-.51),.14,.154,.012)
    claw(part('Glove',None,arm,(0,0,-.556),(66 if front else 0,4,19)))
    leg=part('Leg',None,root,(s*.277,0,-.123),(62 if front else -42,-s*22,0))
    box(leg,ruby,(0,0,-.37),(.511,.649,.95),.07)
    box(leg,wine,(0,-.319,-.392),(.404,.056,.458),.026)
    box(leg,red,(0,-.351,-.386),(.322,.052,.361),.019)
    box(leg,night,(0,0,-.946),(.519,.651,.544),.056)
    box(leg,gold,(0,0,-.758),(.54,.67,.13),.024)
    box(leg,ruby,(0,-.107,-1.133),(.537,.865,.321),.055)
    box(leg,ink,(0,-.109,-1.29),(.54,.863,.093),.029)

def lamp(loc,target,col,power,size,sy):
    d=bpy.data.lights.new('Softbox','AREA')
    d.energy,d.color,d.shape,d.size,d.size_y=power,col,'RECTANGLE',size,sy
    l=part('Softbox',d,None,loc)
    l.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
lamp((-3,-4,5),(0,0,0),(1,.86,.73),430,3,4)
lamp((3.5,-.5,2),(.2,0,0),(.19,.65,1),340,.9,4)
lamp((.3,3,2),(0,0,0),(.14,.57,1),1050,3,2)
lamp((-3,1,-.7),(0,0,0),(1,.24,.02),480,.63,4)
lamp((0,-3,-2),(0,0,0),(.45,.56,1),74,3,.5)
camera=bpy.data.cameras.new('Poster')
scene.camera=part('Camera',camera,None,(-1.56,-6.94,.115),(90,0,0))
camera.lens=36
camera.dof.use_dof=True
camera.dof.focus_distance=6.05
camera.dof.aperture_fstop=.32
# Blue hour skyline. The miniature city, moving arcs and flying loose pieces
# are part of the same 3D shot, so they catch and cast coloured light.
world=scene.world
world.use_nodes=True
nodes,links=world.node_tree.nodes, world.node_tree.links
bg=nodes['Background']
tc=nodes.new('ShaderNodeTexCoord')
sep=nodes.new('ShaderNodeSeparateXYZ')
grad=nodes.new('ShaderNodeValToRGB')
links.new(tc.outputs['Window'],sep.inputs[0])
links.new(sep.outputs['Y'],grad.inputs[0])
gr=grad.color_ramp
gr.elements[0].color=(.015,.027,.09,1)
for v,c in [(.16,(.06,.08,.32)),(.39,(1.95,.33,.082)),(.53,(.095,.52,1.6)),(.68,(.018,.18,.84))]:
    gr.elements.new(v).color=(*c,1)
gr.elements[-1].color=(.002,.008,.054,1)
mix=nodes.new('ShaderNodeMixRGB')
mix.inputs[1].default_value=(.058,.1,.238,1)
links.new(nodes.new('ShaderNodeLightPath').outputs['Is Camera Ray'],mix.inputs[0])
links.new(grad.outputs[0],mix.inputs[2])
links.new(mix.outputs[0],bg.inputs[0])
bg.inputs['Strength'].default_value=1.12
twilight=[mat('Tower',c,.37,.1,.48) for c in [(.007,.02,.07),(.012,.048,.14),(.003,.009,.03),(.008,.015,.05)]]
windows=[mat('Window',c,.45,0,k) for c,k in [((.08,.52,1),2),((1,.42,.04),2),((.75,.92,1),3),((.12,.3,1),.74)]]
def lights(verts,faces,x,y,z,w,h):
    n=len(verts)
    verts.extend((x+i*w,y,z+j*h) for i,j in [(0,0),(1,0),(1,1),(0,1)])
    faces.append((n,n+1,n+2,n+3))
city=part('Skyline',None,None,(0,0,0),(0,11,0))
for j in range(3):
    X=-29
    while X<23:
        w=random.uniform(1.08,3.22)
        y=22-j*7.35
        z=random.uniform(-2,2.5) + abs(X+.9)*.38-3.2*j/2
        if X>0 and j==2: z+=3
        r=random.choice(twilight)
        box(city,r,(X,y,z-10),(w,1.16,20),.025)
        box(city,r,(X,y,z+.12),(w*.74,1,.24),.02)
        if random.random()<.4:
            box(city,night,(X,y,z+.64),(.08,.1,1.2),0)
            box(city,hot,(X,y,z+1.28),(.077,.084,.083),0)
            box(city,random.choice([cyan,hot]),(X,y-.61,z-.22),(w*.92,.02,.045),0)
        for mode in range(2):
            verts=[]; faces=[]
            for i in range(int(w/.32)):
                for k in range(38):
                    if random.random() < .22:
                        lights(verts,faces,X-w*.5+.09+.315*i,y-.587,z-.48-.36*k,.19,.153)
            obj(city,random.choice(windows), (0,0,0),verts,faces,0)
        X+=w+random.uniform(.05,.7)
for i in range(30):
    s=random.choice([-1,1])
    x=s*random.uniform(1.6,5)
    y=random.uniform(-1.4,2.2)
    z=random.uniform(-2.5,2.5)
    if s<0 and -.4<z<1.8 and x>-2: continue
    a=part('Loose piece',None,None,(x,y,z),[random.uniform(-90,90) for j in range(3)])
    col=random.choice([night,ruby,red,gold,steel])
    w=random.uniform(.08,.37)
    box(a,col,(0,0,0),(w*1.9,w,w*.68),w*.055)
    for side in [-.47,.47]: cyl(a,col,(side*w,0,w*.394),w*.294,w*.174,w*.026,n=24)
for s in (-1,1):
    for i in range(26):
        u=random.uniform(-.2,.78)
        d=random.uniform(0,2)
        y=random.uniform(.62,4)
        x=random.uniform(.66,3.5)
        k=random.uniform(.003,.019)
        arc(None,random.choice([cyan,hot,white,windows[3]]),[(s*x,y,u-.45-d),(s*(x+random.uniform(.16,3)),y+.5,u+.2-d)],k)
for i in range(7):
    pts=[]
    for a in range(59):
        t=a/58
        x=5-t*9
        y=1.36-2.7*sin(t*pi)+i*.08
        z=2.15-4.34*t-1.52*sin(t*pi)+.22*i
        if i>3: y+=2.38; z+=3.1-.5*i
        if i in (1,4,5): z+=random.uniform(-.09,.09)
        pts.append((x,y,z))
    arc(None,[cyan,white,cyan,windows[0],cyan,white,cyan][i],pts,[.027,.009,.012,.035,.011,.006,.021][i])
for i in range(105):
    x=random.uniform(-3.4,3.7); z=random.uniform(-2.2,2.1); y=random.uniform(-1.7,.5)
    if abs(x)<1.06 and z>-.94: continue
    r=random.uniform(.002,.016)
    arc(None,random.choice([white,hot,hot,cyan]),[(x,y,z),(x+.04*random.random(),y,z+r)],r)
scene.use_nodes=True
n,l=scene.node_tree.nodes,scene.node_tree.links
gl=n.new('CompositorNodeGlare')
gl.glare_type='FOG_GLOW'
gl.quality='HIGH'
gl.threshold=2.4
gl.size=8
l.new(n['Render Layers'].outputs['Image'],gl.inputs['Image'])
l.new(gl.outputs['Image'],n['Composite'].inputs[0])
bpy.ops.render.render(write_still=True)
