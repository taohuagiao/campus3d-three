"""Strip the placeholder interior from the authored .blend for the live campus."""
import bpy as b
import sys, json
from mathutils import Vector
from pathlib import Path

out=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(out/'scripts'))
from export_glb import export

b.ops.wm.open_mainfile(filepath=str(out/'library.blend'))
root=b.data.collections['Library']
data=json.loads((out/'facade-data.json').read_text())
ref=Vector((12,-21.279,0))
def edge(x,y,z,w,d,h):
    b.ops.mesh.primitive_cube_add(size=1, location=ref+Vector((x,y,z)))
    obj=b.context.object
    obj.name='Deck fascia'
    obj.dimensions=(w,d,h)
    if obj.name not in root.all_objects:
        root.objects.link(obj)
    obj.data.materials.append(b.data.materials['Terracotta'])
    for loop in obj.data.uv_layers.active.data:
        loop.uv.x*=max(w,d)/3.2
        loop.uv.y*=h/3.2

target=out.parents[2]/'public/models/buildings/library.glb'
target.parent.mkdir(exist_ok=True,parents=True)
# The campus already supplies the walkable decks, rooms and open lobby doors.
for obj in list(root.all_objects):
    n=obj.name
    x,y,z=obj.location-ref
    if n.startswith('Undercroft round'):
        obj.location.y=ref.y-4.68
        continue
    if (obj.users_collection[0].name=='Floors'
        or n.startswith(('Grand door','Atrium entry','Atrium transom','Lobby ','Stack column',
            'Reading rib','Reading girder','Reading Sill','Reading Header','Reading Reveal','Library crosswall',
            'Gallery rib','Return ','Atrium gallery','Atrium return',
            'Court guard','Court return','Curved guard','Court rail','Tower core','Tower inner','Tower spine','Fillet','Atrium pier'))
        and obj.users_collection[0].name!='Roof'
        or (n.startswith('Pulls') and abs(y)<1 and z>4)
        or (n.startswith('Curtain') and y<1 and abs(x)<30 and abs(z-4.7)<2)):
        b.data.objects.remove(obj,do_unlink=True)
# Keep the visible slab ends without extending a second floor into the stairwell.
for z in data['levels'][:-1]:
    h=min(.32,z)

    edge(0,35.16,z-h/2,20,.396,h)
    for s in (-1,1):
        edge(s*32.16,35.16,z-h/2,34.32,.396,h)
        edge(s*56.12,14.18,z-h/2,.404,28.36,h)

b.context.view_layer.update()

textured={m.name for m in b.data.materials if m.node_tree and any(n.type=='TEX_IMAGE' for n in m.node_tree.nodes)}
export(root,target,textured,campus=True)
