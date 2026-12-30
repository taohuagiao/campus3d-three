"""North gate; local origin at the inscription, positive Y faces the avenue."""
from pathlib import Path
import math,sys
import numpy as np
import bpy,bmesh
from collections import defaultdict
from math import pi,sin,atan2,hypot
base=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(base/'components/teaching'))
from parts import Kit
out=base/'buildings/main-gate'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
k=Kit(scene.collection,out,(0,0,0),dict(gold='f6c665',ink='971f1b',ivory='eadfc7',frame='52646b',yellow='edb22e',grey='a49a89'))
B=k.box
for mat in ['ink','gold']:
    bs=k.mat[mat].node_tree.nodes.get('Principled BSDF')
    bs.inputs['Metallic'].default_value=.24
    bs.inputs['Roughness'].default_value=.32

def trace():
    # Trace both exterior strokes and counters of the photograph's red channel mask.
    image=bpy.data.images.load(str(out/'textures/inscription.png'))
    w,h=image.size
    mask=np.array(image.pixels[:]).reshape(h,w,4)[:,:,0]>.18
    edges=defaultdict(list)
    for r,c in zip(*np.nonzero(mask)):
        for i,j,a,b in [(0,-1,(c,r),(c+1,r)),(1,0,(c+1,r),(c+1,r+1)),
                        (0,1,(c+1,r+1),(c,r+1)),(-1,0,(c,r+1),(c,r))]:
            if not mask[r+j,c+i]:edges[a].append(b)
    curve=bpy.data.curves.new('茂名职业技术学院','CURVE')
    curve.dimensions='2D'
    curve.fill_mode='BOTH'
    curve.extrude=.025
    while edges:
        start=pt=next(iter(edges))
        loop=[]
        while True:
            loop.append(pt)
            to=edges[pt].pop()
            if not edges[pt]:del edges[pt]
            pt=to
            if pt==start:break
        if len(loop)<9:continue
        q=np.array(loop,dtype=float)
        for _ in range(4):q=(2*q+np.roll(q,1,axis=0)+np.roll(q,-1,axis=0))/4
        q=q[::3]
        s=curve.splines.new('POLY')
        s.points.add(len(q)-1)
        for p,(u,v) in zip(s.points,q):p.co=((u-w/2)*8.55/w,(v-h/2)*8.55/w,0,1)
        s.use_cyclic_u=True
    curve.materials.append(k.mat['ink'])
    return curve

writing=trace()
def title(x,y,z,gold=False):
    data=writing.copy() if gold else writing
    if gold:data.materials[0]=k.mat['gold']
    ob=bpy.data.objects.new('题字.茂名职业技术学院',data)
    scene.collection.objects.link(ob)
    ob.location=(x,y,z)
    ob.rotation_euler=(pi/2,0,pi)
    if gold:ob.scale=(.79,.79,1)

B('Monument.Base','grey',0,0,.04,10.32,1.17,.25,r=.03)
# Pale speckled slab, retaining the shared granite normal map.
slab=k.mat['stone'].copy()
slab.name='Pale granite'
rng=np.random.default_rng(11)
grain=np.clip(rng.normal(.81,.068,(512,512,1)),.38,.96)
rgba=np.ones((512,512,4),dtype=np.float32)
rgba[:,:,:3]=grain*[1,.99,.96]
surface=bpy.data.images.new('Pale granite',512,512,alpha=False)
surface.pixels.foreach_set(rgba.ravel())
surface.pack()
for node in slab.node_tree.nodes:
    if node.type=='TEX_IMAGE' and node.image.colorspace_settings.name=='sRGB':
        node.image=surface
k.mat['slab']=slab
k.scale[slab.name]=2
stone=B('Monument.Granite','slab',0,0,.29,10,.92,1.5,r=.024)
for v in stone.data.vertices:v.co.x*=1-.016*v.co.z
title(0,.483,1.06)
D=-22.07324
X=-11.115
for x,w in [(-19,9),(14,6.6)]:
    B('Wall.Base','grey',x,D,.04,w+.1,.84,.3)
    B('Wall.Panel','brick',x,D,.34,w,.75,1.63)
    B('Wall.Cap','stone',x,D,1.97,w+.16,.88,.12)
    for i in range(1,6):B('Wall.Joint','frame',x+w*(i/6-.5),D+.376,.35,.012,.012,1.6)
title(-19.57,D+.398,1.16,True)
k.material('Signcrest','ffffff','crest')
badge=B('Wall.Badge','Signcrest',-15.53,D+.408,1.16-.41,.82,.056,.82,sides=0,r=0)
# Round the photograph to the outline of the badge.
mesh=badge.data
bm=bmesh.new()
bmesh.ops.create_cone(bm,cap_ends=True,segments=40,radius1=.41,radius2=.41,depth=.056)
bmesh.ops.triangulate(bm,faces=list(bm.faces))
bm.to_mesh(mesh);bm.free()
uv=mesh.uv_layers.active or mesh.uv_layers.new()
for loop in mesh.loops:
    v=mesh.vertices[loop.vertex_index].co
    uv.data[loop.index].uv=(.5-v.x/.82,.5+v.y/.82)
badge.rotation_euler.x=pi/2
# Glazed security office and pierced wave canopy.
B('Guard.Skirting','stone',X,D,.04,5.39,4.7,.34)
B('Guard.Dado','brick',X,D,.38,5.3,4.6,.95)
B('Guard.Sill','stone',X,D,1.33,5.42,4.74,.09)
for s in [-1,1]:
    for j in range(4):
        B('Guard.Pane','glass',X+(j-1.5)*1.28,D+s*2.21,1.42,1.26,.038,2.04)
    for j in range(5):B('Guard.Mullion','frame',X+(j-2)*1.28,D+s*2.21,1.42,.079,.12,2.04)
    for h in [1.45,2.84,3.39]:
        B('Guard.Transom','frame',X,D+s*2.21,h,5.16,.13,.058)
        B('Guard.Return','frame',X+s*2.56,D,h,.13,4.4,.058)
    B('Guard.Window','glass',X+s*2.56,D,1.42,.04,4.36,2.04)
    for j in range(3):B('Guard.Post','ivory',X+s*2.56,D+(j-1)*2.19,1.42,.18,.19,2.04)
    B('Guard.Beam','tile',X+s*2.37,D,4.1,.42,4.76,1.16 if s==1 else .65)
B('Guard.Fascia','brick',X,D,3.46,5.65,5,.49)
B('Guard.Coping','tile',X,D,3.95,5.8,5.15,.18)
def wave(t):return 5.95-.68*sin(t*pi*1.48)
for i in range(36):
    t=(i+.5)/36
    a,b=wave(i/36),wave((i+1)/36)
    for j in range(-2,3):
        o=B('Guard.Wave','tile',X-4.8+t*12.6,D+1.48*j,(a+b)/2-.15,hypot(.35,b-a)+.012,1.5 if .18<t<.6 else .28,.3,r=0)
        o.rotation_euler.y=-atan2(b-a,.35)
for t in [0,.18,.61,.8,.99]:
    B('Guard.Rib','tile',X-4.8+t*12.6,D,wave(t)-.14,.18,6.1,.27)
for a in [-2.37,2.37]:
    for j in [-1,1]:
        B('Guard.Support','tile',X+a,D+j*2.14,4.13,.38,.38,wave((a+4.8)/12.6)-4.21)
for s in [-1,1]:
    x=5.2*s
    for i in range(7):
        u=x-.63+i*.21
        B('Gate.Stile','steel',u,D,.41,.052,.47,1.39)
        if i<6:
            for d in [-1,1]:
                k.rod('Gate.Scissor','steel',(u,D+.248,.99+d*.45),(u+.21,D+.248,.99-d*.45),.033)
        if i%2==0:
            wheel=B('Gate.Wheel','dark',u,D,.3,.24,.24,.12,sides=12)
            wheel.rotation_euler.x=pi/2
    B('Gate.Drive','frame',x-s*.65,D,.35,.29,.58,1.57)
    B('Gate.Beacon','fire',x-s*.65,D,1.92,.17,.17,.092,sides=12)
    for i in range(3):
        for j in range(14):
            B('Road.Hump','yellow' if j%2 else 'dark',s*(.32+j*.275),D+s*(1.41+i*.61),.297,.275,.25,.048,r=.008)
    for u in [x+s*1.5,x+s*2.46]:
        B('Lane.Bollard','steel',u,D,.2,.14,.14,.94,sides=12)
        B('Lane.Reflector','fire',u,D,.89,.148,.148,.075,sides=12)
    for x1,x2 in [(6,8.48 if s<0 else 10.7),(17.3 if s>0 else 23.5,24.1)]:
        if x2-x1<1:continue
        for u in [x1,x2]:
            B('Fence.Post','brick',s*u,D,.09,.35,.42,1.92)
            B('Fence.Cap','tile',s*u,D,2.01,.48,.51,.12)
        if x1==6:continue
        for j in range(40):B('Fence.Bar','dark',s*(x1+(x2-x1)*j/40),D,.23,.032,.032,1.53)
        for h in [.4,1.59]:B('Fence.Rail','dark',s*(x1+x2)/2,D,h,x2-x1,.07,.065)
    B('Lighting.Pole','steel',s*21,4,.05,.096,.096,6.43,sides=10)
    B('Lighting.Head','frame',s*21,4,6.48,.39,.3,.27)
    B('Lighting.Lens','lamp',s*21,3.84,6.5,.34,.038,.21)
# Editable linked parts in Blender, static batches by finish for the web.
bpy.context.view_layer.update()
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'main-gate.blend'),compress=True)
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active=stone
bpy.ops.object.convert(target='MESH')
groups=defaultdict(list)
for ob in scene.objects:groups[ob.active_material].append(ob)
for mat,objects in groups.items():
    mat.name='Gate/'+mat.name
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:ob.select_set(True)
    bpy.context.view_layer.objects.active=objects[0]
    bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=str(base.parent/'public/models/buildings/main-gate.glb'),export_format='GLB')
