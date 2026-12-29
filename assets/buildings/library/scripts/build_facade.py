"""Incremental facade pass. Run in Blender with the adjacent blockout present."""
from pathlib import Path
from math import pi
import json
import bpy as b
import bmesh
from mathutils import Vector

out=Path(__file__).resolve().parents[1]
b.ops.wm.open_mainfile(filepath=str(out/'library-blockout.blend'))
scene=b.context.scene
root=b.data.collections['Library']
white=b.data.materials['Chalk']
D=json.loads((out/'dimensions.json').read_text())['dimensions']
W,H,L=D['主体']['value']
A=(W-24)/2
N=L-7.2
levels=[.2,D['平台标高']['value'],10.35,16,H]
origin=Vector((12,-L/2,0))
pitch=35.6/6
params=dict(slab=.32,wall=.46,sill=.12,projection=.21,porticoPitch=pitch,
            porticoDepth=3.23,parapet=.90,coping=.085,bevel=.028,
            towerWidth=7,rearSetback=3,loggiaSetback=2.41)
data=dict(unit='m',axes='Blender X east Y north Z up. XYZ at exterior opening bottom centre.',
          status='model geometry, not survey',levels=levels,parameters=params,
          types={},openings=[],columns=[],runs=[])
def group(name,parent=root):
    c=b.data.collections.new(name)
    parent.children.link(c)
    return c
fac=group('Facade')
sides=('Front','Rear','Left','Right')
groups={s:group(s,fac) for s in sides}
for g in ('WindowOpenings','WindowSills','Cornices'):
    groups[g]=group(g)
for g in ('Columns','Entrance','Roof','Beams','Stairs','Corridors'):
    groups[g]=b.data.collections[g]

# Remove only the coarse exterior window courses. Retain courts, decks and portal.
for o in list(root.all_objects):
    if o.name.startswith(('South Sill','South Reveal','South Header','North Sill',
            'North Reveal','North Header','North centre','End Sill','End Reveal',
            'End Header','Stair light','North ledge','Loggia cheek')):
        b.data.objects.remove(o,do_unlink=True)

# Trim the original transverse caps between the new 400 mm returns.
for obj in b.data.collections['Walls'].objects:
    if obj.name.startswith('Tower front'):
        obj.dimensions.x=6.22
        obj.location.x+=.01 if obj.location.x<12 else -.01

meshes={}
def box(g,name,x,y,z,w,d,h,bevel=None):
    assert min(w,d,h)>0,(name,w,d,h)
    r=min(params['bevel'] if bevel is None else bevel,min(w,d,h)*.14)
    key=tuple(round(a,5) for a in (w,d,h,r))
    if key not in meshes:
        bm=bmesh.new()
        bmesh.ops.create_cube(bm,size=1)
        for vert in bm.verts:
            vert.co=Vector((vert.co.x*w,vert.co.y*d,vert.co.z*h))
        if r:
            bmesh.ops.bevel(bm,geom=list(bm.edges),offset=r,segments=1,affect='EDGES')
        m=b.data.meshes.new(name)
        bm.to_mesh(m)
        bm.free()
        m.materials.append(white)
        meshes[key]=m
    o=b.data.objects.new(name,meshes[key])
    groups[g].objects.link(o)
    o.location=origin+Vector((x,y,z+h/2))
    return o

def xyz(x,y,z):
    return [round(a,5) for a in origin+Vector((x,y,z))]
def aperture(face,kind,x,y,z,w,h,depth):
    key=f'{kind}-{w:.4f}x{h:.4f}-{depth:.3f}'
    data['types'][key]=dict(width=round(w,5),height=round(h,5),depth=depth)
    data['openings'].append(dict(type=key,face=face,xyz=xyz(x,y,z)))

# u runs east on long faces and north on ends. offset is outward from wall.
def course(face,label,a,c,line,i,count,gap,base,head,shade=0,depth=None,top=None):
    sign=-1 if face in ('Front','Left') else 1
    end=face in ('Left','Right')
    z=levels[i]
    height=(top if top is not None else levels[i+1]-params['slab'])-z
    depth=depth or params['wall']
    width=c-a
    step=width/count
    clear=height-base-head
    data['runs'].append(dict(face=face,zone=label,level=i+1,count=count,pitch=step))
    def place(g,n,u,offset,bottom,w,d,h):
        axis=line+sign*offset
        x,y,dx,dy=(axis,u,d,w) if end else (u,axis,w,d)
        return box(g,face+' '+label+' '+n,x,y,bottom,dx,dy,h)
    mid=(a+c)/2
    place(face,'apron',mid,-depth/2,z,width,depth,base-params['sill'])
    place('Beams','lintel',mid,-depth/2,z+base+clear,width,depth,head)
    if shade:
        place('Cornices','sun shelf',mid,shade/2,z+base+clear+.04,width,shade,.17)
        place('Cornices','drip',mid,shade-.045,z+base+clear-.038,width,.09,.078)
    for j in range(count+1):
        edge=j in (0,count)
        w=gap/2 if edge else gap
        u=a+j*step+(w/2 if j==0 else -w/2 if j==count else 0)
        place('WindowOpenings','jamb',u,-depth/2,z+base-.12,w,depth,clear+.12)
        if j==count: break
        u=a+(j+.5)*step
        proj=params['projection']
        place('WindowSills','sill',u,(proj-depth)/2,z+base-.12,step-gap,depth+proj,.12)
        x,y=(line,u) if end else (u,line)
        aperture(face,label,x,y,z+base,step-gap,clear,depth)

for i,z in enumerate(levels[:-1]):
    for s in (-1,1):
        for j in range(6):
            a=15+j*pitch
            inset=s==1 and j==4 and i<3
            line=params['loggiaSetback'] if inset else 0
            course('Front','Loggia' if inset else 'Wing',*sorted((s*a,s*(a+pitch))),
                   line,i,1,.76,1.04 if i<3 else 2.24,.68 if i<3 else 2.12,.48 if i==3 else 0)
            if inset:
                for x in (a+.18,a+pitch-.18):
                    box('Right','Loggia return',x,line/2,z,.36,line,levels[i+1]-z-.32)
                if i:
                    box('Front','Loggia parapet',a+pitch/2,.14,z,pitch-.72,.28,.96)
        course('Rear','Reading',*sorted((15*s,(A-7)*s)),N,i,5,1.04,1.06,
               [.68,1.16,1.16,2.46][i],.96)
        if i:
            box('Cornices','Rear floor band',s*(A+8)/2,N+.084,z-.32,A-22,.168,.32)
    course('Rear','Central',-10,10,N,i,3,.82,1.06,[.68,1.16,1.16,2.46][i],.96)
    # L1/L2 show broad horizontal lights. N2 shows tall pairs above small basement lights.
    course('Left','West ribbon',.38,N-7,-A,i,4,.64,1.12,[.8,1.14,1.14,2.5][i],.83)
    course('Right','East return',.38,15,A,i,3,1.12,1.03,[1.25,.92,.92,2.28][i],.36)
    course('Right','East paired',15,N-7,A,i,4,1.31,1.34 if i==0 else .98,
           [1.43,1.03,1.03,2.36][i])
    box('Cornices','Central floor band',0,N+.084,levels[i+1]-.32,20,.168,.32)
    if i:
        box('Right','Return fascia',A+.13,(N-7+.38)/2,z-.32,.26,N-7-.38,.38)
    for s in (-1,1):
        # Short walls behind the terminal window bays.
        box('Rear','Recessed balcony fascia',s*12.5,N+.06,levels[i+1]-.32,4.28,.12,.32)
        if i:
            aperture('Rear','Landing door',s*12.5,N-3,z,2.04,3,.38)
        else:
            box('Rear','Stair base closure',s*12.5,N-3.19,z,2.04,.38,3)

for s,face in ((-1,'Left'),(1,'Right')):
    for i,z in enumerate(levels):
        course(face,'Tower',N-7,N-.36,s*A,i,1,4.10 if s==1 else 3.65,
               .72,.58,depth=.4,top=levels[i+1]-.32 if i<4 else 26.8)
    box(face,'Shaft plinth',s*(A+.045),N-3.68,0,.09,6.64,.2)
    for j in range(7):
        x=s*(15+j*pitch)
        width=1 if j in (0,6) else .76
        box('Columns','Portico foot',x,-2.65,0,width+.13,1.29,.24)
        box('Columns','Portico head',x,-2.65,15.72,width+.08,1.24,.28)
    for z in levels[1:3]:
        for j in range(6):
            box('Beams','Gallery edge',s*(15+(j+.5)*pitch),-2.16,z-.46,
                pitch-(.88 if j in (0,5) else .76),.18,.46)
    box('Cornices','Portico coping',s*32.8,-1.69,18.08,36.72,3.38,.13)
    box('Cornices','Wing verge',s*32.8,-3.36,17.94,36.62,.12,.14)
    # Exposed ends of the high frame and the vertical fan.
    for j in range(4):
        depth=4.3-.88*j
        box('Front','Fin nose',s*(11-j*1.63),-depth-.062,4.7,.525,.124,21.25)
    box('Entrance','Upper door return',s*3.87,-.21,4.7,1.34,.42,4.94)
    box('Entrance','Portal base',s*13.325,-5.37,0,2.65,.14,.34)
    box('Entrance','Canopy edge',s*6.19,-2.86,10.08,.08,5.72,.27)
    # Recessed landing canopy bears directly against both stair cheeks.
    box('Rear','Landing return',s*12.5,N-1.25,7.93,4.28,3.5,.18)
    box('Entrance','Planter landing curb',s*7.225,-11.85,2.45,2.42,2.8,.48)
    box('Entrance','Upper planter end',s*7.225,-4.92,4.7,2.42,.16,.48)
    for z in levels[1:]:
        box(face,'Shaft band',s*(A+.045),N-3.68,z-.32,.09,6.64,.32)
    # N1 tower parapets and roof steps.
    box('Roof','Tower verge',s*(A-3.5),N-3.5,27.02,7.16,7.16,.11)
    for y in (N-6.68,N-.32):
        box('Roof','Tower upstand',s*(A-3.5),y,27.13,6.56,.20,.43)
    for x in (A-.32,A-6.68):
        box('Roof','Tower return',s*x,N-3.5,27.13,.20,6.16,.43)
    # The roof edge at the stair notch needs a continuous return.
    box('Roof','Stair roof',s*12.5,N-1.5,H-.32,4.28,3,.32)
    box('Rear','Stairwell head',s*12.5,N-.14,21.86,4.28,.28,H-.32-21.86)
    for j in range(2):
        box('Stairs','North cheek base',s*12.5+(j-.5)*4.04,N+.44,0,.19,.88,4.46)

aperture('Front','Grand door',0,-.42,4.7,6.4,4.94,.42)
aperture('Front','Undercroft',0,0,.2,10.4,4.18,.48)
for z,h in ((10.98,5.02),(16.63,6.02)):
    for a,c in [(-6.96,-4.62),(-4.38,-3.27),(-3.03,3.03),(3.27,4.38),(4.62,6.96)]:
        aperture('Front','Clerestory',.5*(a+c),0,z,c-a,h,.64)
box('Entrance','Canopy fascia',0,-5.78,10.06,12.46,.12,.29)
for j in range(-4,5):
    box('Entrance','Canopy rib',j*1.5,-3.55,9.97,.105,4.3,.15)
box('Cornices','Portal drip',0,-5.36,25.95,29.30,.12,.19)
box('Cornices','Portal crown',0,-2.65,29.3,29.44,5.46,.085)
for o in list(root.all_objects):
    if o.name.startswith(('South coping','Side upstand','North coping','Annex trim',
                          'Annex verge','Court guard','Court return','Notch')):
        w,d,h=o.dimensions
        x,y,z=o.location-origin
        box('Cornices','Coping '+o.name,x,y,z+h/2,w+(.08 if w<d else 0),
            d+(.08 if d<w else 0),params['coping'])
    if o.name.startswith(('Portico.','Portal jamb','Fan blade','High window beam',
                          'Upper surround','Door head','Portal cap')) or o.name=='Portico':
        mod=o.modifiers.new('Edge radius','BEVEL')
        mod.width=.035
        mod.segments=2
        mod.harden_normals=True
    if o.users_collection[0]==groups['Columns'] and not o.name.startswith('Portico '):
        data['columns'].append(dict(name=o.name,base=list(o.location.xy)+[round(o.location.z-o.dimensions.z/2,4)],
                                    size=list(o.dimensions)))

# F2 shows three raised characters, no material or decal.
font=b.data.fonts.load('/usr/share/fonts/google-droid-sans-fonts/DroidSansFallbackFull.ttf')
b.ops.object.select_all(action='DESELECT')
for j,ch in enumerate('图书馆'):
    curve=b.data.curves.new(ch,'FONT')
    curve.font=font
    curve.body=ch
    curve.align_x='CENTER'
    curve.align_y='CENTER'
    curve.size=2.36
    curve.resolution_u=3
    curve.extrude=.083
    curve.materials.append(white)
    obj=b.data.objects.new('Inscription '+ch,curve)
    groups['Front'].objects.link(obj)
    obj.location=origin+Vector(((j-1)*4.12,-5.38,27.6))
    obj.rotation_euler.x=pi/2
    obj.select_set(True)
    b.context.view_layer.objects.active=obj
b.ops.object.convert(target='MESH')
b.context.view_layer.update()
(out/'facade-data.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
for obj in root.all_objects: obj.select_set(True)
b.ops.export_scene.gltf(filepath=str(out/'library-facade.glb'),use_selection=True,
                       export_format='GLB',export_yup=True,export_apply=True)
b.ops.object.select_all(action='DESELECT')
b.context.preferences.filepaths.save_version=0
cam=scene.camera
sun=b.data.objects['Daylight']
scene.cycles.samples=4
scene.render.filepath='//previews/facade/perspective.png'
b.ops.wm.save_as_mainfile(filepath=str(out/'library-facade.blend'),compress=True)

# Preview rig is excluded from both deliverables.
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.43,.51,.64,1)
scene.world.node_tree.nodes.get('Background').inputs[1].default_value=.62
b.ops.mesh.primitive_plane_add(size=1500,location=(0,0,-.008))
floor=b.data.materials.new('Studio')
floor.diffuse_color=(.28,.32,.37,1)
b.context.object.data.materials.append(floor)
sun.data.angle=.115
sun.data.energy=4
views={'front':(0,-1,0),'rear':(0,1,0),'left':(-1,0,0),'right':(1,0,0),
       'perspective':(-1,-1,.54),'closeup':(.34,-1,.16)}
for name,vec in views.items():
    d=Vector(vec).normalized()
    sun.rotation_euler=(-Vector((d.x-.76*d.y,d.y+.76*d.x,1.04))).to_track_quat('-Z','Y').to_euler()
    cam.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    cam.data.type='ORTHO'
    side=name in ('left','right')
    cam.data.ortho_scale=70 if side else 154
    cam.location=Vector((0,-9.4,14.5))+d*280
    scene.render.resolution_x=1440 if side else 1800
    scene.render.resolution_y=804 if side else 570
    if name in ('perspective','closeup'):
        close=name=='closeup'
        cam.data.type='PERSP'
        cam.data.lens=50
        cam.location=(Vector((12,-25,13))+d*85 if close else Vector((0,-6,12))+d*245)
        scene.render.resolution_y=1130 if close else 980
    scene.render.filepath='//previews/facade/'+name+'.png'
    b.ops.render.render(write_still=True)
