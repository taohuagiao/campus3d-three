"""Blender background build. Construction axes: portal centre, north positive."""
import bpy as b
from pathlib import Path
from math import sin, cos, pi, atan2, hypot
from mathutils import Vector
import json

OUT = Path(__file__).resolve().parents[1]
D = json.loads((OUT/'dimensions.json').read_text())['dimensions']
W,H,L = D['主体']['value']
EXT = 24
A = (W-EXT)/2
N = L-7.2
DECK = D['平台标高']['value']
LEVELS = [.2,DECK,10.35,16,H]
SLAB = .32
COURT = (15,39,13,22)
BAY = 35.6/6
PORTAL = 29.3
STEPS = 14
RUN = 5.45
REST = 2.8
DOOR = (-50.28996,40.754497)
OFFSET = Vector((EXT/2,-L/2,0))
SIDES = (-1,1)

b.ops.wm.read_factory_settings(use_empty=True)
scene = b.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1
def collection(name,parent):
    c=b.data.collections.new(name)
    parent.children.link(c)
    return c
root=collection('Library',scene.collection)
groups={k:collection(k,root) for k in
        'Structure Floors Walls Columns Beams Entrance Corridors Stairs Roof Openings'.split()}
root['campus_id']='building-25'
root['campus_door_xz']=DOOR
mat=b.data.materials.new('Chalk')
mat.diffuse_color=(.79,.79,.79,1)
mat.roughness=.91
cache={}

def piece(group,name,verts,faces,loc):
    key=tuple(tuple(round(v,5) for v in p) for p in verts)
    if key not in cache:
        m=b.data.meshes.new(name)
        m.from_pydata(verts,[],faces)
        m.update()
        m.materials.append(mat)
        cache[key]=m
    ob=b.data.objects.new(name,cache[key])
    groups[group].objects.link(ob)
    ob.location=Vector(loc)+OFFSET
    return ob

def prism(g,n,x,y,z,pts,h):
    k=len(pts)
    vertices=[(u,v,w) for w in (-h/2,h/2) for u,v in pts]
    faces=[list(reversed(range(k))),list(range(k,2*k))]
    faces.extend((i,(i+1)%k,(i+1)%k+k,i+k) for i in range(k))
    return piece(g,n,vertices,faces,(x,y,z+h/2))

def box(g,n,x,y,z,w,d,h):
    assert min(w,d,h)>0,(n,w,d,h)
    return prism(g,n,x,y,z,[(i*w/2,j*d/2) for i,j in
                 [(-1,-1),(1,-1),(1,1),(-1,1)]],h)

def span(g,n,a,c,y,t,z,h):
    return box(g,n,(a+c)/2,(y+t)/2,z,abs(a-c),abs(t-y),h)

def slope(g,n,x,y1,y2,z1,z2,w,h):
    o=box(g,n,x,(y1+y2)/2,(z1+z2-h)/2,w,hypot(y2-y1,z2-z1),h)
    o.rotation_euler.x=atan2(z2-z1,y2-y1)
    return o

def windows(n,a,c,y,z,h,count,side=False,pier=.56,sill=1,head=.76):
    # Built around clear apertures. Each run is editable without booleans.
    def strip(g,k,u,v,l,height):
        if side: box(g,n+k,y,u,l,.38,v,height)
        else: box(g,n+k,u,y,l,v,.38,height)
    width=abs(c-a)
    strip('Walls',' Sill',(a+c)/2,width,z,sill)
    strip('Beams',' Header',(a+c)/2,width,z+h-head,head)
    for i in range(count+1):
        p=pier/2 if i in (0,count) else pier
        u=min(a,c)+width*i/count+(p/2 if i==0 else -p/2 if i==count else 0)
        strip('Openings',' Reveal',u,p,z+sill,h-sill-head)

def corner(x,y,z,s,t,g):
    # Rounded solid corner intruding into the courtyard void.
    r=1.85
    def arc(rad):
        return [(s*(r-rad*cos(i*pi/24)),t*(r-rad*sin(i*pi/24))) for i in range(13)]
    for name,pts,base,h in [('Fillet',[(0,0)]+arc(r),z-SLAB,SLAB),
                            ('Curved guard',arc(r)+arc(r+.19)[::-1],z,1)]:
        if s*t>0: pts.reverse()
        prism(g,name,x,y,base,pts,h)

u,v,p,q=COURT
for i,z in enumerate(LEVELS):
    roof=i==4
    g='Roof' if roof else 'Floors'
    base=max(0,z-SLAB)
    def slab(a,c,y,t,name='Deck',group=g):
        span(group,f'{i} {name}',a,c,y,t,base,z-base)
    # Lobby spans levels 2–4. Rear stair bays are recessed into the north wall.
    if i in (2,3):
        for s in SIDES:
            slab(s*10,s*A,0,10)
            box('Corridors','Atrium gallery',s*10.12,5,z,.24,10,1)
        slab(-A,A,10,p)
        box('Corridors','Atrium return',0,10.12,z,20,.24,1)
    else: slab(-A,A,0,p)
    slab(-u,u,p,q,'Spine')
    slab(-A,A,q,N-3)
    slab(-10,10,N-3,N)
    for s in SIDES:
        slab(s*15,s*A,N-3,N)
        slab(s*v,s*A,p,q)
        if i==0:
            slab(s*u,s*v,p,q,'Court base')
        else:
            cg='Roof' if roof else 'Corridors'
            for x,sign in [(u,1),(v,-1)]:
                for y,t in [(p,1),(q,-1)]: corner(s*x,y,z,s*sign,t,cg)
                box(cg,'Court return',s*(x-sign*.095),(p+q)/2,z,.19,q-p-3.7,1)
            for y,t in [(p,1),(q,-1)]:
                box(cg,'Court guard',s*(u+v)/2,y-t*.095,z,v-u-3.7,.19,1)
        if roof: continue
        h=LEVELS[i+1]-SLAB-z
        for y in (10.1,24.9):
            windows('Reading',s*15,s*39,y,z,h,4)
            for x in (15,21,27,33,39):
                box('Beams','Gallery rib',s*x,(11.65 if y<13 else 23.35),z+h-.46,.34,2.7,.46)
        for x in (12.4,41.6):
            windows('Return',p,q,s*x,z,h,2,True)
        # Deep east recess and three-storey colonnade.
        for j in range(6):
            a=15+j*BAY
            recess=s==1 and j==4 and i<3
            windows('South',s*a,s*(a+BAY),2.6 if recess else .19,z,h,1,
                    head=2.35 if i==3 else .68)
            if recess:
                for xx in (a+.16,a+BAY-.16):
                    box('Walls','Loggia cheek',s*xx,1.2,z,.32,2.4,h)
        for a,c in [(12,15),(15+6*BAY,A)]:
            span('Walls','End panel',s*a,s*c,0,.38,z,h)
        windows('End',.38,N-7,s*(A-.19),z,h,6,True,pier=1.24)
        windows('North',s*15,s*(A-7),N-.19,z,h,6,pier=.85)
        span('Beams','North ledge',s*15,s*(A-7),N,N+.86,z+h-.32,.24)
        for x in (10.18,14.82):
            box('Walls','Stair reveal',s*x,N-1.5,z,.36,3,h)
        for x in (10.92,14.08):
            box('Walls','Rear jamb',s*x,N-3.19,z,1.12,.38,h)
        box('Beams','Rear lintel',s*12.5,N-3.19,z+3,2.04,.38,h-3)
        if i>1:
            slab(s*10.36,s*14.64,N-3,N,'Rear balcony','Corridors')
            box('Corridors','Balcony edge',s*12.5,N-.12,z,4.28,.24,1)
        for x in (15,27,39,51):
            for y in (6,28):
                box('Columns','Stack column',s*x,y,z,.72,.72,h)
        for y in (3,6,9,27,30):
            span('Beams','Reading girder',s*14,s*55,y-.19,y+.19,z+h-.54,.54)
        for j in range(7):
            box('Beams','Reading rib',s*(15+j*BAY),5.32,z+h-.4,.28,9.32,.4)
    if roof: continue
    for s in SIDES:
        span('Walls','Stack room partition',s*14,s*49,26.1,26.35,z,h)
        span('Walls','Library crosswall',s*45,s*45.26,10,23,z,h)
    windows('North centre',-10,10,N-.19,z,h,4)
    for x in (-8,8):
        box('Columns','Lobby pier',x,11,z,1.12,1.12,h)
    box('Beams','Lobby header',0,11,z+h-.68,20,.65,.68)
    if i==1: box('Walls','Lobby screen',0,15,z,11,.4,h)

for s in SIDES:
    for j in range(7):
        box('Columns','Portico',s*(15+j*BAY),-2.65,0,1 if j in (0,6) else .76,1.16,16)
    box('Beams','Portico crown',s*32.8,-1.65,16,36.62,3.3,2.08)
    for z in LEVELS[:3]:
        box('Corridors','South walkway',s*32.8,-1.035,max(0,z-.28),36,2.07,min(z,.28))
    # Stair towers, blank rear and narrow side lights.
    box('Structure','Tower core',s*(A-2.5),N-3.68,0,.25,6.64,26.8)
    box('Structure','Tower back',s*(A-3.5),N-.18,0,7,.36,26.8)
    box('Structure','Tower spine',s*(A-6.81),N-3.68,0,.38,6.64,26.8)
    for i,z in enumerate(LEVELS):
        windows('Stair light',N-7,N-.36,s*(A-.20),z,([*LEVELS,26.8][i+1]-z),1,True,3.6,.8,.55)
    box('Roof','Tower cap',s*(A-3.5),N-3.5,26.8,7,7,.22)
    for z in LEVELS[:-1]:
        box('Walls','Tower inner',s*(A-3.5),N-6.8,z,6.24,.32,2.9)
    box('Walls','Tower front',s*(A-3.5),N-6.82,H,7,.36,26.8-H)
    box('Roof','Side upstand',s*(A-.14),(N-7)/2,H,.28,N-7,.9)
    span('Roof','North coping',s*15,s*(A-7),N-.25,N,H,.9)
    span('Roof','South coping',s*14.65,s*A,.01,.27,H,.9)
    for x in (10.15,14.85): box('Roof','Notch',s*x,N-1.5,H,.3,3,.9)
    box('Roof','Notch return',s*12.5,N-3.13,H,5,.26,.9)
box('Roof','Raised central bay',0,N-6,H,20,12,2.2)
# Low western volume, separately adjustable pending survey.
span('Structure','West annex',-A-EXT,-A,7.2,L,0,5.6)
for y in (7.33,L-.13): box('Roof','Annex trim',-A-EXT/2,y,5.6,EXT,.26,.65)
for x in (-A-.13,-A-EXT+.13): box('Roof','Annex verge',x,(7.2+L)/2,5.6,.26,L-7.72,.65)

# South portal, high-light openings and a suspended canopy.
for s in SIDES:
    box('Entrance','Portal jamb',s*13.325,-2.65,0,2.65,5.3,25.95)
    for j in range(4):
        d=4.3-.88*j
        box('Entrance','Fan blade',s*(11-j*1.63),-d/2,DECK,.46,d,25.95-DECK)
    for x in (3.15,4.5):
        box('Entrance','Clerestory post',s*x,-.42,10.35,.24,.84,15.6)
        slope('Entrance','Canopy tie',s*x,-5.38,-.78,10.25,14.4,.115,.115)
    box('Entrance','Upper surround',s*4.92,-.65,DECK,.76,1.3,4.94)
    for x in (5.42,10.27):
        prism('Columns','Undercroft round',s*x,-3.48,0,
              [(.43*cos(j*pi/12),.43*sin(j*pi/12)) for j in range(24)],DECK-.32)
    box('Walls','Lower door reveal',s*8.6,.24,.2,6.8,.48,DECK-.52)
    box('Entrance','Atrium pier',s*7.25,.28,DECK,.58,.56,18.9)
    for y in (3,8):
        brace=box('Beams','Atrium brace',s*7,y,H-2.2,6.4,.5,.48)
        brace.rotation_euler.y=s*.54
box('Entrance','Portal cap',0,-2.65,25.95,PORTAL,5.3,3.35)
box('Roof','Hall crown',0,5.5,H,PORTAL,11,2.35)
box('Entrance','Door head',0,-.65,9.64,10.6,1.3,.48)
box('Entrance','Canopy',0,-2.86,10.12,12.3,5.72,.23)
for z in (10.35,16,22.65):
    box('Beams','High window beam',0,.32,z,24,.64,.63)
for y in (3,8):
    box('Beams','Hall crossbeam',0,y,H-1.04,20,.52,.72)
for x in (-4,0,4): box('Beams','Hall rib',x,5,H-.84,.38,10,.52)
box('Entrance','Top landing',0,-2.5,DECK-.32,22.3,5,.32)
box('Entrance','Lower landing',0,-3.7,0,22.3,7.4,.2)
# Short ground-floor approach rising to the undercroft.
for s in SIDES:
    # Triangular section extruded across the approach, flush at grade.
    section=[(0,0),(3,0),(0,.2)]
    ramp=prism('Entrance','Threshold ramp provisional',s*11.15,-6.26,-.93,section,1.86)
    ramp.rotation_euler=(pi/2,0,pi if s<0 else 0)

def flight(name,x,y,run,width,lo,hi,steps,solid=False):
    d=run/steps
    for j in range(steps):
        top=lo+(hi-lo)*(j+1)/steps
        bottom=0 if solid else top-.41
        box('Stairs',name,x,y+(j+.5)*d,bottom,width,abs(d),top-bottom)

toe=5+RUN*2+REST
mid=(DECK+.2)/2
for y,z,stop,solid in [(-toe,.2,mid,True),(-5-RUN,mid,DECK,False)]:
    flight('Grand flight',0,y,RUN,12,z,stop,STEPS,solid)
    for s in SIDES:
        flight('Outer flight',s*9.8,y,RUN,2.7,z,stop,STEPS,solid)
        slope('Stairs','Planter base',s*7.225,y,y+RUN,z+.48,stop+.48,2.42,.72)
        slope('Stairs','Side cheek',s*11.24,y,y+RUN,z+.78,stop+.78,.18,1.08)
        if solid:
            flight('Bed support',s*7.225,y,RUN,2.45,z,stop,STEPS,True)
box('Stairs','Rest',0,-5-RUN-REST/2,0,22.3,REST,mid)
for s in SIDES:
    box('Stairs','Rest edge',s*11.24,-5-RUN-REST/2,mid-.3,.18,REST,1.08)
    x=s*12.5
    box('Stairs','North landing',x,N-1.5,DECK-.32,4.28,3,.32)
    flight('North flight',x,N+7,-7,4.28,0,DECK,28,True)
    for k in SIDES:
        slope('Stairs','North cheek',x+k*2.08,N,N+7,DECK+.85,.85,.16,.90)


b.context.view_layer.update()
objects=list(root.all_objects)
corners=[o.matrix_world @ Vector(v) for o in objects for v in o.bound_box]
print('Bounds',len(objects),[(min(t),max(t)) for t in zip(*corners)],flush=True)
for o in objects: o.select_set(True)
b.ops.export_scene.gltf(filepath=str(OUT/'library-blockout.glb'),use_selection=True,
                        export_format='GLB',export_yup=True,export_extras=True)
b.ops.object.select_all(action='DESELECT')
rig=collection('Preview',scene.collection)
def rig_obj(data):
    o=b.data.objects.new(data.name,data)
    rig.objects.link(o)
    return o
sun=rig_obj(b.data.lights.new('Daylight','SUN'))
sun.data.energy=3.6
sun.data.angle=.16
scene.world=b.data.worlds.new('Sky')
scene.world.color=(.72,.79,.9)
scene.render.engine='CYCLES'
scene.cycles.samples=3
scene.cycles.max_bounces=2
scene.cycles.use_denoising=True
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
cam=rig_obj(b.data.cameras.new('Survey'))
scene.camera=cam
cam.data.clip_end=800
views={'front':(0,-1,0),'rear':(0,1,0),'left':(-1,0,0),'right':(1,0,0),
       'top':(0,0,1),'perspective':(-.65,-1,.49)}
def frame(name):
    d=Vector(views[name]).normalized()
    sun.rotation_euler=(-Vector((d.x-.58*d.y,d.y+.58*d.x if name!='top' else -.84,1.16))).to_track_quat('-Z','Y').to_euler()
    rot=d.to_track_quat('Z','Y')
    cam.rotation_euler=rot.to_euler()
    cam.data.type='ORTHO'
    projected=[rot.inverted() @ p for p in corners]
    lo,hi=[Vector([fn(t) for t in zip(*projected)]) for fn in (min,max)]
    cam.location=rot @ ((lo+hi)/2)+d*300
    cam.data.ortho_scale=(hi.x-lo.x)*1.11
    scene.render.resolution_x=1440 if name not in ('left','right') else 1056
    scene.render.resolution_y=max(510,int(scene.render.resolution_x*(hi.y-lo.y)/(hi.x-lo.x)*1.1))
    if name=='perspective':
        cam.data.type='PERSP'
        cam.data.lens=52
        cam.location=Vector((0,-5,12))+d*236
        scene.render.resolution_y=810
    scene.render.filepath='//previews/'+name+'.png'

frame('perspective')
for area in b.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_distance=155
        area.spaces.active.region_3d.view_location=(0,0,12)
        area.spaces.active.region_3d.view_rotation=cam.rotation_euler.to_quaternion()
b.context.preferences.filepaths.save_version=0
b.ops.wm.save_as_mainfile(filepath=str(OUT/'library-blockout.blend'),compress=True)
# Studio surfaces are render-only and never exported or saved.
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.43,.5,.59,1)
scene.world.node_tree.nodes.get('Background').inputs[1].default_value=.76
ground=box('Structure','Studio',-12,L/2,-.12,2000,2000,.115)
ground.data.materials[0]=b.data.materials.new('Studio ground')
ground.data.materials[0].diffuse_color=(.29,.32,.36,1)
for name in views:
    frame(name)
    b.ops.render.render(write_still=True)
