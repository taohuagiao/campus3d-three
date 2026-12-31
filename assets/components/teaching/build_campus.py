"""Blender batch, local X east, Y into the wing before north-facing reflection."""
import bpy as b
import json, math, sys
from pathlib import Path
from mathutils import Matrix, Vector
here=Path(__file__).resolve().parent
assets=here.parents[1]/'buildings'
sys.path[:0]=[str(here),str(assets/'library/scripts')]
from parts import Kit
from classroom import classroom, gallery, railing, rear, window
from service import stairs, parapet, drain
from export_glb import export

defaults=json.loads((assets/'teaching-01/teaching-01-config.json').read_text())
pitch=defaults['stair'] | {'steps':12}
flight=2*pitch['flightWidth']
halfpi=math.pi/2

def slab(box,x,r,y,d,z):
    if r-x>.01 and d-y>.01:
        box('Deck.Slab','floor',(x+r)/2,(y+d)/2,z-.24,r-x,d-y,.24,r=0)

def bridge(k,c):
    w=c['right']-c['left']
    start=c['spans'][0][0]
    box=k.box
    for a,e,n in c['spans']:
        run=e-a
        y=start-e
        for f in range(c['levels']):
            z=c['base']+f*c['H']
            box('Bridge.Deck','tile' if f==4 else 'floor',w/2,y+run/2,z+c['H']-.29,w,run,.29)
            for j in range(n):
                v=y+(j+.5)*run/n
                box('Bridge.Light','lamp',w/2,v,z+c['H']-.38,.4,.4,.09,sides=12)
                for x in (.26,w-.26):
                    if f:railing(k,x,v,z,run/n-.52,defaults,halfpi)
            for j in range(n+1):
                v=y+min(run-.26,max(.26,j*run/n))
                for x in (.26,w-.26):
                    box('Bridge.Column','tile',x,v,z-.05 if not f else z,.52,.52,c['H']-.29+(.05 if not f else 0))
                box('Bridge.Beam','tile',w/2,v,z+c['H']-.64,w-1.04,.38,.35)
        for x in (.26,w-.26):
            parapet(k,x,y+run/2,z+c['H'],.23,run,.65)

def bow(k,x,y,z,h,w):
    # Preserve the existing segmented lake-facing projection.
    for i in range(8):
        def point(j):return Vector((x+w*j/8,y+3.35*math.sin(math.pi*j/8)))
        a,d=point(i),point(i+1)
        u,v=(a+d)/2
        angle=math.atan2(d.y-a.y,d.x-a.x)
        length=(d-a).length
        for low,height,mat in [(0,.88,'tile'),(.88,2.33,'glass'),(3.21,h-3.21,'tile')]:
            k.box('Bow.Panel',mat,u,v,z+low,length+.032,.15 if mat=='tile' else .033,height,angle)
        k.box('Bow.Post','frame',a.x,a.y,z+.88,.105,.105,2.33)
        k.box('Bow.Rail','frame',u,v,z+2.61,length,.086,.064,angle)
        # Quadrilateral floor infill at each segment, with a matching roof.
        for level in ([z,z+4.2] if z>16 else [z]):
            ob=k.box('Bow.Deck','tile',u,y,level-.24,w/8,1,.24,r=0)
            ob.data=ob.data.copy()
            for pt in ob.data.vertices:
                pt.co.y=((a if pt.co.x<0 else d).y-y+.05) if pt.co.y>0 else 0
            ob.data.update()

def facade(k,c,z,f,h):
    W,D=c['width'],c['depth']
    kind=c['type']
    box=k.box
    for i,(lo,hi) in enumerate(c['rooms']):
        if kind=='bow' and not i:
            bow(k,lo,D,z,4.2,hi-lo)
            continue
        count=5 if kind=='gallery' else 3
        if kind=='wisdom' and i==2:
            count=4
        white=(kind=='wisdom' and i==2) or (kind=='open' and i==0)
        rear(k,lo,D-.135,z,h,hi-lo,count,'tile' if white else 'brick')
        box('Rear.Pier','tile' if kind=='gallery' else 'brick',lo+.17,D+.108,z,.36,.215,4.2)
        if kind=='wisdom' and i<2 and f:
            width=(hi-lo)/count
            for j in range(count):
                box('Rear.Inlay','sand',lo+width*(j+.5),D+.012,z+.09,width-.72,.024,.67)
    for l,r in [(0,c['a']),(c['b'],W)]:
        if r-l<.1:continue
        if l==c['b'] and kind not in ('gallery','bow'):r=c['stairs'][0][0]+flight

        width=r-l
        box('Rear.Base','tile',(l+r)/2,D-.14,z,width,.28,.48)
        box('Rear.Strip','tile',(l+r)/2,D-.14,z+h-.32,width,.28,.32)
        for side in (l+.18,r-.18):
            box('Rear.Edge','tile',side,D-.14,z+.48,.36,.28,h-.8)
        window(k,(l+r)/2,D-.14,z+.56,width-.72,h-.88,6,-1)

def wing(k,c):
    W,D,H,B,N=[c[i] for i in ('width','depth','H','base','levels')]
    box=k.box
    h=H-.24
    kind=c['type']
    x1=c['stairs'][0][0]+flight
    g=defaults['room']['gallery']
    L,R=(c['right'],W) if kind=='bow' else (0,x1)
    # Keep the two-sided corridor aligned with the surveyed clear passage.
    gate=c['door']
    sections=[(L,gate-1.55),(gate-1.55,gate+1.55),(gate+1.55,R)]
    if kind=='bow':sections.append((0,x1))
    if kind=='open':sections=[(c['a'],c['b']),(c['b'],R)]
    T=B+N*H
    for f in range(N):
        z=B+f*H
        cursor=0
        for x,y in sorted(c['stairs']):
            slab(box,cursor,x,0,D,z)
            slab(box,x,x+flight,0,y,z)
            slab(box,x,x+flight,y+6.34,D,z)
            if not f:slab(box,x,x+flight,y,y+6.34,z)
            if f<N-1:stairs(k,x,y,z,H,pitch)
            # Open landing and floor cutout. Keep the original exterior walls.
            def guard(u,v,level,length,angle=0):
                railing(k,u,v,level,length,defaults | {'railWall':0},angle)
            if f in (0,N-1):
                guard(x+flight*(.75 if not f else .25),y-.03,z,flight/2)
            if f:
                for side in (x-.04,x+flight+.04):
                    guard(side,y+3.17,z,6.34,halfpi)
                guard(x+flight/2,y+6.34,z,flight)
            if f<N-1:
                for side in (x+.08,x+flight-.08):
                    guard(side,y+5.09,z+H/2,2.5,halfpi)
                guard(x+flight/2,y+6.28,z+H/2,flight)
            cursor=x+flight
        slab(box,cursor,W,0,D,z)
        for j,(lo,hi) in enumerate(c['rooms']):
            w=hi-lo
            doors=[3.15,w-1.65]
            n=4 if w>18 else 3
            step=(doors[1]-doors[0]-2.7)/n
            room=defaults['room'] | dict(number=c['id'],width=w,doors=doors,
                windows=[doors[0]+1.35+(i+.5)*step for i in range(n)],windowWidth=step-.5)
            classroom(k,lo,z,h,room,f,j)
            box('Rooms.Partition','tile',lo,(D+g)/2,z,.18,D-g-.26,h)
            box('Rooms.Stage','stone',lo+1.07,(D+g-.35)/2,z,1.96,D-g-.35,.16)
            box('Rooms.Girder','tile',(hi+lo)/2,(D+g)/2,z+h-.33,.34,D-g-.3,.33)
        box('Rooms.End','tile',c['b'],(D+g)/2,z,.18,D-g-.26,h)
        facade(k,c,z,f,h)
        for x in (.13,W-.13):
            solid=(x<1 and kind!='bow') or (x>1 and kind=='bow')
            if solid:
                box('End.Brick','brick',x,(D+g)/2,z,.26,D-g,h)
                box('End.Band','tile',x,(D+g)/2,z+h,.29,D-g,.24)
                if f:railing(k,x,g/2,z,g,defaults,halfpi)
            else:
                for j in range(4):
                    v=D*j/4
                    box('End.Post','tile',x,v+.16,z,.31,.32,h)
                    box('End.Header','tile',x,v+D/8,z+h-.43,.28,D/4,.43)
                    railing(k,x,v+D/8+.16,z,D/4-.32,defaults,halfpi)
        if kind=='open':
            box('Frame.End','tile',c['a']/2,.11,z,c['a'],.22,h)
        for left,right in sections:
            n=max(1,round((right-left)/4.4))
            step=(right-left)/n
            for i in range(n):
                x=left+i*step
                if kind=='open' and abs(x-gate)<1.5:x=gate+math.copysign(1.55,x-gate or 1)
                box('Frame.Pier','tile',x,.11,z,.38,.5,H)
                gallery(k,left+(i+.5)*step,.11,z,step,g,h,defaults,f,
                        kind in ('open','bow') or left==gate-1.55)
                if not f and kind=='bow' and left!=gate-1.55:
                    railing(k,left+(i+.5)*step,.11,z,step-.38,defaults)
        box('Frame.EndPost','tile',R,.11,z,.38,.5,H)
        box('Frame.Band','tile',(L+R)/2,-.024,z+h,R-L,.16,.24)
        box('Safety.Cabinet','fire',c['a']+1.3,g-.22,z+1,.47,.2,.65)
        box('Safety.Cover','tile',c['a']+1.3,g-.331,z+1.03,.42,.025,.59)
        box('Safety.Bottle','fire',c['a']+1.3,g-.23,z,.18,.18,.55,sides=12)
    for x in (L+.28,R-.28):drain(k,x,-.01,B,N*H)
    k.sign(c['name'],gate,-.14,B+3.59,2.18)
    if kind=='wisdom':
        box('Roof.Eaves','tile',c['b']/2,D+.6,T-.24,c['b'],1.2,.24)
    if kind=='bow':
        box('Entry.Canopy','tile',gate,-.86,B+3.08,4.45,1.72,.16)
    box('Roof.Deck','roof',W/2,D/2,T-.24,W,D,.24)
    for x,y,w,d in [(W/2,.11,W,.22),(W/2,D-.11,W,.22),(.11,D/2,.22,D-.44),(W-.11,D/2,.22,D-.44)]:
        parapet(k,x,y,T,w,d,.88)

def sign_atlas(k):
    # Group rows without touching editable, linked door meshes.
    import subprocess
    labels=sorted(name for name in k.mat if name.startswith('Sign'))
    atlas=k.out/'textures/plates.png'
    subprocess.run(['magick',*[str(k.out/'textures'/(name+'.png')) for name in labels],
                    '-append',str(atlas)],check=True)
    m=k.mat[labels[0]].copy()
    m.name='RoomPlates'
    next(n for n in m.node_tree.nodes if n.type=='TEX_IMAGE').image=b.data.images.load(str(atlas))
    k.scale[m.name]=1
    for mesh in {o.data for o in k.root.all_objects if o.name.startswith('Signs.')}:
        row=labels.index(mesh.materials[0].name)
        for loop in mesh.uv_layers.active.data:
            loop.uv.y=1-(row+.99-.98*loop.uv.y)/len(labels)
        mesh.materials[0]=m
    for name in labels:
        b.data.materials.remove(k.mat[name])
    for image in list(b.data.images):
        if not image.users:b.data.images.remove(image)

def build(path):
    c=json.loads(path.read_text())
    folder=path.parent
    name=folder.name
    (folder/'textures').mkdir(exist_ok=True)
    b.ops.wm.read_factory_settings(use_empty=True)
    scene=b.context.scene
    scene.unit_settings.system='METRIC'
    root=b.data.collections.new(name)
    scene.collection.children.link(root)
    if 'spans' in c:
        origin=((c['right']-c['left'])/2,(c['spans'][0][0]-c['spans'][-1][1])/2,0)
    else:origin=(c['width']/2,c['depth']/2,0)
    k=Kit(root,folder,origin,defaults['palette'] | {'brick':'ffffff'})
    k.material('sand','e1c383')
    if 'spans' in c:bridge(k,c)
    else:wing(k,c)
    if c.get('reflected'):
        reflect=Matrix.Diagonal((1,-1,1,1))
        for mesh in {o.data for o in root.all_objects}:
            if mesh.materials[0].name.startswith('Sign'):
                for loop in mesh.uv_layers.active.data:
                    loop.uv.x=1-loop.uv.x
            mesh.transform(reflect)
            mesh.flip_normals()
            mesh.update()
        for obj in root.all_objects:
            obj.location.y*=-1
            obj.rotation_euler=(reflect@obj.rotation_euler.to_matrix().to_4x4()@reflect).to_euler()
    if 'spans' not in c:
        sign_atlas(k)
    b.context.view_layer.update()
    b.ops.file.pack_all()
    b.context.preferences.filepaths.save_version=0
    b.ops.wm.save_as_mainfile(filepath=str(folder/'campus.blend'),compress=True)
    export(root,assets.parents[1]/'public/models/buildings'/(name+'.glb'),k.scale)

for path in sorted(assets.glob('teaching-*/campus.json')):
    if '--' not in sys.argv or path.parent.name in sys.argv[sys.argv.index('--')+1:]:
        build(path)
