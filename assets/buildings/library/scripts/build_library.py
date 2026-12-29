"""Blender 5.3 · build from the editable facade, not the campus."""
import bpy as b
import bmesh
import numpy as np
import json, math, struct, zlib
from pathlib import Path
from mathutils import Vector
from math import pi, sin, cos

out=Path(__file__).resolve().parents[1]
for sub in ['textures','previews/final']: (out/sub).mkdir(parents=True,exist_ok=True)
b.ops.wm.open_mainfile(filepath=str(out/'library-facade.blend'))
root=b.data.collections['Library']
data=json.loads((out/'facade-data.json').read_text())
rng=np.random.default_rng(254)
scale={}
def png(name,pixels,normal=False):
    h,w=pixels.shape[:2]
    def chunk(kind,blob):
        return struct.pack('>I',len(blob))+kind+blob+struct.pack('>I',zlib.crc32(kind+blob))
    buf=b''.join(b'\0'+r.tobytes() for r in pixels.clip(0,255).astype('uint8'))
    p=out/'textures'/(name+'.png')
    p.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+
                  chunk(b'IDAT',zlib.compress(buf,8))+chunk(b'IEND',b''))
    img=b.data.images.load(str(p))
    if normal: img.colorspace_settings.name='Non-Color'
    img.pack()
    return img

def material(name,color,rough,metal=0,alpha=1,tile=None):
    m=b.data.materials.new(name)
    m.use_nodes=True
    m.diffuse_color=tuple((x/255)**2.2 for x in color)+(alpha,)
    nt=m.node_tree
    p=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value=m.diffuse_color
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    if alpha<1:
        m.surface_render_method='BLENDED'
        p.inputs['Alpha'].default_value=alpha
        p.inputs['IOR'].default_value=1.48
    if tile:
        size,nx,ny,grain=tile
        scale[name]=size
        k=512 if nx else 256
        y,x=np.mgrid[:k,:k]
        def noise(n):
            field=rng.standard_normal((n,n))
            i=x*n/k
            j=y*n/k
            a=i.astype(int)
            c=j.astype(int)
            u=i-a
            v=j-c
            return sum(field[(c+r)%n,(a+s)%n]*(v if r else 1-v)*(u if s else 1-u)
                       for r in range(2) for s in range(2))
        stone=noise(8)*.52+noise(32)*.46+noise(128)*.7+rng.normal(0,.66,(k,k))
        variation=grain*stone
        relief=stone*.022
        if nx:
            grout=((x%(k//nx)==0)|(y%(k//ny)==0))
            variation+=rng.normal(0,4,(ny,nx))[y*ny//k,x*nx//k]-grout*27
            relief-=grout*.54
        rgb=np.array(color)+variation[:,:,None]
        a,c=[np.roll(relief,1,i)-np.roll(relief,-1,i) for i in (1,0)]
        normals=np.stack([a,-c,np.ones_like(a)],axis=-1)
        normals/=np.linalg.norm(normals,axis=-1,keepdims=True)
        for j,img in enumerate([png(name,rgb),png(name+'_N',127.5*(1+normals),True)]):
            t=nt.nodes.new('ShaderNodeTexImage')
            t.image=img
            t.location=(-780,270-j*360)
            if j:
                bump=nt.nodes.new('ShaderNodeNormalMap')
                bump.location=(-410,-130)
                bump.inputs['Strength'].default_value=.48
                nt.links.new(t.outputs[0],bump.inputs['Color'])
                nt.links.new(bump.outputs[0],p.inputs['Normal'])
            else: nt.links.new(t.outputs[0],p.inputs['Base Color'])
    return m

china=material('Porcelain',(225,222,211),.69,tile=(3.2,32,32,2))
red=material('Terracotta',(170,102,86),.78,tile=(3.2,16,32,3))
sand=material('Sandstone',(199,176,144),.72,tile=(3.2,32,32,3))
roof=material('WeatheredRoof',(121,121,114),.94,tile=(6,0,0,14))
rock=material('RoseGranite',(162,129,117),.78,tile=(3.2,4,8,6))
cement=material('Cement',(186,178,162),.89,tile=(4,0,0,5))
cream=material('Plaster',(215,207,190),.83)
frame=material('Aluminium',(91,94,91),.39,.49)
steel=material('BrushedSteel',(187,192,191),.33,.62)
black=material('Graphite',(44,49,54),.5,.22)
oak=material('Oak',(174,116,74),.57)
shades=[material('Drape'+str(i),col,.88) for i,col in enumerate([(161,166,152),(188,174,150),(87,99,103)])]
glass=[material('Glazing'+str(i),col,.19,.19,.68) for i,col in enumerate(
       [(100,133,150),(113,143,151),(82,107,125),(139,156,161)])]
canopy=material('Laminated',(144,181,185),.17,.12,.48)
def uv(mesh,period):
    layer=mesh.uv_layers.active or mesh.uv_layers.new()
    for f in mesh.polygons:
        axis=max(range(3),key=lambda i:abs(f.normal[i]))
        a,c=[(1,2),(0,2),(0,1)][axis]
        for j in f.loop_indices:
            v=mesh.vertices[mesh.loops[j].vertex_index].co
            layer.data[j].uv=(v[a]/period,v[c]/period)
def finish(o):
    n=o.name
    g=o.users_collection[0].name
    if n.startswith(('Portico','Fin nose','Portal jamb','Portal cap')): return china
    if n.startswith('Inscription'): return black
    if n=='Canopy': return canopy
    if n.startswith(('Canopy','Door head')): return steel
    if n.startswith(('Grand flight','Outer flight','Rest.','Top landing')) or n=='Rest': return rock
    if n.startswith(('Planter','Threshold','North flight','Lower landing','North landing')): return cement
    if n.startswith(('Lobby','Hall rib','Hall crossbeam','Atrium brace')): return oak
    if n.startswith(('Tower','Shaft')): return china
    if g=='Roof' and ('Deck' in n or 'Spine' in n or n.startswith(('Tower cap','West annex'))): return roof
    if n.startswith('West annex'): return cement
    if n.startswith('Right Tower apron'): return sand
    if 'Tower' in n: return china
    if n.startswith(('Wing ','Front Wing','Front Loggia','Rear Reading','Rear Central',
                     'Left West','Right East','End panel','South coping','Side upstand',
                     'North coping','Raised central','Stair reveal','Loggia cheek','Rear jamb',
                     'Rear lintel','Loggia return','Stairwell head','Notch')):
        return china if g=='WindowSills' else red
    if n.startswith(('Reading','Stack','Library cross','Return ')): return cream
    if g=='Floors': return cement
    if g=='Cornices' or g=='WindowSills': return china
    return china

links={}
for o in list(root.all_objects):
    m=finish(o)
    key=(o.data.name,m.name)
    if key not in links:
        mesh=o.data.copy()
        mesh.materials.clear()
        mesh.materials.append(m)
        if m.name in scale: uv(mesh,scale[m.name])
        links[key]=mesh
    o.data=links[key]

groups={}
for label in ['Frames','Glazing','Shades','Doors','Guardrails','Services','Trim']:
    groups[label]=b.data.collections.new(label)
    root.children.link(groups[label])
cache={}
# A local kit is built facing -Y. Repeated assemblies share one mesh per finish.
class Kit:
    def __init__(self):
        self.v=[]
        self.f=[]
    def bar(self,x,y,z,w,d,h):
        assert min(w,d,h)>0
        i=len(self.v)
        self.v.extend((x+a*w/2,y+t*d/2,z+c*h/2) for c in (-1,1)
                      for a,t in [(-1,-1),(1,-1),(1,1),(-1,1)])
        self.f.extend(tuple(i+j for j in face) for face in
                      [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    def tube(self,a,c,r,sides=8):
        a,c=Vector(a),Vector(c)
        q=(c-a).to_track_quat('Z','Y')
        rows=[]
        for p in (a,c):
            rows.append(list(range(len(self.v),len(self.v)+sides)))
            self.v.extend(tuple(p+q@Vector((r*cos(2*pi*j/sides),r*sin(2*pi*j/sides),0))) for j in range(sides))
        u,v=rows
        self.f.extend([u[::-1],v])
        for j in range(sides): self.f.append((u[j-1],u[j],v[j],v[j-1]))
    def put(self,g,name,m,pos=(0,0,0),angle=0):
        if not self.v: return
        key=(tuple(self.v),m.name)
        if key not in cache:
            mesh=b.data.meshes.new(name)
            mesh.from_pydata(self.v,[],self.f)
            mesh.update()
            mesh.materials.append(m)
            if m.name in scale: uv(mesh,scale[m.name])
            cache[key]=mesh
        o=b.data.objects.new(name,cache[key])
        groups[g].objects.link(o)
        o.location=pos
        o.rotation_euler.z=angle
        return o

def window(name,face,pos,w,h,depth,door=False):
    angle={'Front':0,'Left':-pi/2,'Right':pi/2,'Rear':pi}[face]
    high=name.startswith(('Clerestory','Atrium'))
    tower=name.startswith('Tower')
    n=2 if tower else max(1,round(w/(1.42 if high else 1.06)))
    if door: n=2*max(1,round(w/2.6))
    t=.115 if door else .088 if high else .062
    y=depth*.43
    bars,pane,pulls=Kit(),Kit(),Kit()
    rows=[0,h]
    if door: rows.insert(1,min(2.95,h-.55))
    elif high or tower: rows=[j*h/max(2,round(h/1.45)) for j in range(max(2,round(h/1.45))+1)]
    elif h>1.8: rows.insert(1,h-.66)
    for j in range(n+1):
        x=(w-t)*(j/n-.5)
        bars.bar(x,y,h/2,t,.135,h)
        if door and 0<j<n and j%2:
            for s in (-1,1):
                u=x+s*.148
                pulls.tube((u,y-.17,.83),(u,y-.17,1.57),.024)
                for z in (.9,1.5): pulls.tube((u,y-.17,z),(u,y,z),.021)
    for j,z in enumerate(rows):
        z=max(t/2,min(h-t/2,z))
        bars.bar(0,y,z,w-2*t,.113,t)
    pane.bar(0,y+.032,h/2,w-2*t,.012,h-2*t)
    bars.put('Doors' if door else 'Frames',name,black if door else frame,pos,angle)
    pulls.put('Doors','Pulls',steel,pos,angle)
    pane.put('Glazing',name+' glass',glass[2 if tower or door else int(rng.choice([0,0,1,2,3]))],pos,angle)
    if not (door or high or tower) and rng.random()<.82:
        drape=Kit()
        ratio=float(rng.choice([.14,.33,.475,.5]))
        for s in (-1,1):
            drape.bar(s*w*(1-ratio)/2,depth+.08,h/2,w*ratio,.028,h)
        drape.put('Shades','Curtain',shades[int(rng.choice([0,0,1,2]))],pos,angle)

for item in data['openings']:
    key=item['type']
    dims=data['types'][key]
    door='door' in key or key.startswith('Undercroft')
    window(key,item['face'],item['xyz'],dims['width'],dims['height'],dims['depth'],door)

# South lobby side lights, below the high window bands and beside them.
for s in (-1,1):
    for bottom,h in [(10.98,5.02),(16.63,6.02)]:
        window('Atrium side','Front',(12+s*9.765,-21.279,bottom),4.47,h,.64)
    window('Atrium entry','Front',(12+s*8.65,-21.279,4.7),6.7,5.65,.52)
window('Atrium transom','Front',(12,-21.279,9.64),10.6,.71,.42)

# Return a physical landing between the three stair runs and add tubular railings.
ref=Vector((12,-21.279,0))
def rail(x,y,end,z,top,height=1.0,dense=True):
    k=Kit()
    for h,r in [(height,.043),(.19,.024)]:
        k.tube((0,0,h),(0,end-y,h+top-z),r)
    count=math.ceil(abs(end-y)/(.23 if dense else 1.18))
    for j in range(count+1):
        a=j/count
        foot=-.03 if j%5==0 or j==count or not dense else .19
        k.tube((0,a*(end-y),a*(top-z)+foot),(0,a*(end-y),a*(top-z)+height),.028 if foot<0 else .016)
    k.put('Guardrails','Handrail',steel,ref+Vector((x,y,z)))
for s in (-1,1):
    for y,end,z,top in [(-18.7,-13.25,.2,2.45),(-13.25,-10.45,2.45,2.45),(-10.45,-5,2.45,4.7)]:
        for x in (6.06,8.33): rail(s*x,y,end,z+.48,top+.48,.59)
        rail(s*11.24,y,end,z+.78,top+.78,.27,False)
    for side in (-1,1): rail(12.5*s+side*2.08,35.358,42.358,5.55,.85,.3,False)
    rail(s*11.02,-5,-.03,4.7,4.7,1.07)
    # Crown around exposed slab edges of each courtyard.
    for z in (4.7,10.35,16):
        for y in (12.905,22.095):
            k=Kit()
            k.tube((-10,0,.22),(10,0,.22),.04)
            for j in range(-5,6): k.tube((2*j,0,0),(2*j,0,.22),.022)
            k.put('Guardrails','Court rail',steel,ref+Vector((27*s,y,z+1)))

# N1: staggered outdoor units concentrated on the eastern half of the north elevation.
for x,z in [(17,4.7),(23,4.7),(30,4.7),(39,4.7),(27,10.35),(44,10.35),
            (17,16),(27,16),(34,16),(43,16),(-18,10.35),(-37,4.7)]:
    pos=ref+Vector((x,35.358,z+.02))
    case,stand,fan=Kit(),Kit(),Kit()
    case.bar(0,.32,.38,1.12,.45,.72)
    for dx in (-.39,.39):
        stand.bar(dx,.3,-.01,.06,.6,.06)
        stand.bar(dx,.036,.33,.06,.072,.62)
    fan.tube((.16,.545,.38),(.16,.56,.38),.295,20)
    for j in range(-5,6):
        stand.bar(.16,.573,.38+j*.05,2*math.sqrt(.295**2-(j*.05)**2),.018,.018)
    for j in range(5): fan.bar(-.365,.558,.26+j*.046,.21,.018,.012)
    case.put('Services','Condenser',cream,pos)
    stand.put('Services','Bracket and grille',steel,pos)
    fan.put('Services','Fan recess',black,pos)

for s in (-1,1):
    down=Kit()
    down.tube((0,0,.32),(0,0,24.1),.081,12)
    for z in (1,4.7,10.35,16,22.4):
        down.tube((0,0,z),(0,0,z+.09),.103)
        down.bar(0,.105,z+.04,.087,.12,.076)
    down.put('Services','Rain leader',cream,ref+Vector((s*14.84,-.139,0)))
    vents=Kit()
    for dx in (-1.5,1.5):
        vents.tube((dx,0,0),(dx,0,1.7),.23,12)
        vents.tube((dx,0,1.7),(dx,0,1.84),.31,12)
    vents.put('Services','Tower vents',steel,ref+Vector((s*52.822,31.8,27.13)))

# Continue the terracotta facing across slab ends, keeping openings unobstructed.
for s in (-1,1):
    belt=Kit()
    for z in data['levels'][1:]:
        belt.bar(0,-.017,z-.16,41.3,.034,.32)
    belt.put('Trim','Front slab edge',red,ref+Vector((s*35.65,0,0)))
deck=Kit()
deck.bar(-68.322,24.879,5.615,23.48,34.838,.03)
deck.put('Trim','Annex membrane',roof,ref)
for o in list(root.all_objects):
    if o.name.startswith('Planter base'):
        w,d,h=o.dimensions
        k=Kit()
        for x in (-w/2+.07,w/2-.07): k.bar(x,0,h/2+.076,.14,d,.152)
        for y in (-d/2+.07,d/2-.07): k.bar(0,y,h/2+.076,w-.28,.14,.152)
        k.put('Trim','Bed coping',china,o.location).rotation_euler=o.rotation_euler
        k=Kit()
        k.bar(0,0,h/2+.025,w-.28,d-.28,.05)
        k.put('Trim','Bed recess',roof,o.location).rotation_euler=o.rotation_euler
    if o.name.startswith(('Grand flight','Outer flight','North flight')):
        edge=o.modifiers.new('Stone edge','BEVEL')
        edge.width=.012
        edge.segments=1

# Editable source stays modular. Export only a temporary material-batched copy.
b.context.view_layer.update()
b.context.preferences.filepaths.save_version=0
scene=b.context.scene
scene.render.filepath='//previews/final/'
for area in b.context.screen.areas:
    if area.type=='VIEW_3D': area.spaces.active.shading.color_type='MATERIAL'
b.ops.wm.save_as_mainfile(filepath=str(out/'library.blend'),compress=True)
b.ops.object.select_all(action='DESELECT')
dg=b.context.evaluated_depsgraph_get()
batches={}
seen={}
duplicates=0
for ob in root.all_objects:
    obj=ob.evaluated_get(dg)
    mesh=obj.data
    mat=mesh.materials[0]
    assert mat!=b.data.materials['Chalk']
    verts,faces,uvs=batches.setdefault(mat,([],[],[]))
    offset=len(verts)
    verts.extend(tuple(obj.matrix_world@v.co) for v in mesh.vertices)
    layer=mesh.uv_layers.active
    for f in mesh.polygons:
        ids=[offset+i for i in f.vertices]
        key=tuple(sorted(tuple(round(t,5) for t in verts[i]) for i in ids))
        if key in seen:
            duplicates+=1
            continue
        seen[key]=ob.name
        faces.append(ids)
        if mat.name in scale:
            uvs.extend(tuple(layer.data[j].uv) for j in f.loop_indices)
for m,(verts,faces,uvs) in batches.items():
    mesh=b.data.meshes.new(m.name+' batch')
    mesh.from_pydata(verts,[],faces)
    mesh.materials.append(m)
    if uvs:
        assert len(uvs)==len(mesh.loops)
        mesh.uv_layers.new().data.foreach_set('uv',np.asarray(uvs,dtype=np.float32).ravel())
    mesh.update()
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
    bm.to_mesh(mesh)
    bm.free()
    ob=b.data.objects.new(m.name,mesh)
    scene.collection.objects.link(ob)
    ob.select_set(True)
print('Batches',len(batches),'duplicate polygons removed',duplicates)
b.ops.export_scene.gltf(filepath=str(out/'library.glb'),use_selection=True,export_format='GLB',
    export_yup=True,export_tangents=True,export_image_format='AUTO')
