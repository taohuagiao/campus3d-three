"""Regenerate the selected dormitory. All dimensions in metres."""
import sys, math, json, random
from pathlib import Path
import bpy
from mathutils import Matrix,Vector

out=Path(__file__).resolve().parents[1]
components=out.parents[1]/'components'
sys.path[:0]=[str(components/'teaching'),str(components/'dorm')]
from parts import Kit
from structure import wing,connector,plate_grid

class Dorm(Kit):
    def __init__(self,*args):
        super().__init__(*args)
        self.made=[]

    def box(self,name,mat,x,y,z,w,d,h,angle=0,r=0,sides=0):
        if name in ('Frame.Post','Frame.Lintel','Balcony.Edge','Rooms.Jamb','Entrance.Canopy'):
            r=.014
        o=super().box(name,mat,x,y,z,w,d,h,angle,r,sides)
        self.made.append(o)
        return o

    def rotate(self,index,x,y,angle):
        rot=Matrix.Rotation(angle,3,'Z')
        for ob in self.made[index:]:
            ob.location=rot@(ob.location+self.offset)+Vector((x,y,0))-self.offset
            ob.rotation_euler=(rot@ob.rotation_euler.to_matrix()).to_euler()

    def turn(self,index,x,y):
        self.rotate(index,x,y,math.pi)

p=json.loads((out/'dorm-config.json').read_text())
W,D=p['width'],p['depth']
zs=[p['grade'],p['grade']+p['groundRise']]
rise=(p['height']-p['parapet']-zs[1])/(p['levels']-1)
zs.extend(zs[1]+rise*i for i in range(1,p['levels']))
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
root=bpy.data.collections.new('Dorm '+str(p['number']))
scene.collection.children.link(root)
k=Dorm(root,out,(W/2,D/2,0),p['palette'])
plate_grid(k,p)
rng=random.Random(p['seed'])
count=0
for c in p['wings']:
    left,right=p['connections']
    if c['rotate']:left,right=([W-r,W-l] for l,r in (right,left))
    local=p | dict(guardSpans=[(left[1],right[0])],endWidths=[left[0],W-right[1]])
    assert W/c['bays']>p['stair']['flightWidth']*2+.3
    wing(k,local,c,zs,rng,count)
    count+=c['bays']-len(c['stairs'])
for i in range(len(p['connections'])):connector(k,p,i,zs)
bpy.context.view_layer.update()
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
print('linked objects',len(k.made),'meshes',len(k.cache),flush=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out/(out.name+'.blend')),compress=True)
# Merge the atlas labels only in the delivery copy.
labels=[o for o in k.made if o.name.startswith('Numbers.')]
for o in labels:o.select_set(True)
bpy.context.view_layer.objects.active=labels[0]
bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=str(out/(out.name+'.glb')),export_format='GLB',
    export_yup=True,export_tangents=True,export_gpu_instances=False)

from instances import pack
pack(out/(out.name+'.glb'))
