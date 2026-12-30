"""blender -b -P assets/landscape/west-lake/build.py. XZ metres -> X,-Z,Y."""
import bpy, json
from pathlib import Path
root=Path(__file__).resolve().parent
rows=json.loads((root/'sections.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
materials=[]
for name,color in [('湿水线',(0.16,.105,.052)),('砂岩色混凝土',(.55,.32,.15)),('压顶',(.68,.43,.22)),('岸坡',(.21,.36,.065))]:
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*color,1)
    materials.append(mat)
verts=[]
faces=[]
for i,(x,z,dx,dz,w) in enumerate(rows):
    edge=min(.36,w*.6)
    for d,y in [(-.14,.025),(-.14,.52),(-.14,.58),(-.09,.62),(edge,.62),(w,.075)]:
        verts.append((x+dx*d,-z-dz*d,y))
    for j in range(5):
        a=i*6+j;b=((i+1)%len(rows))*6+j
        faces.append((a,b,b+1,a+1))
mesh=bpy.data.meshes.new('West Lake | surveyed bank')
mesh.from_pydata(verts,[],faces)
for m in materials:mesh.materials.append(m)
for i,face in enumerate(mesh.polygons):face.material_index=[0,1,1,2,3][i%5]
mesh.update()
obj=bpy.data.objects.new('西湖 · 低护岸与草坡',mesh)
bpy.context.collection.objects.link(obj)
bpy.context.scene.unit_settings.system='METRIC'
bpy.ops.wm.save_as_mainfile(filepath=str(root/'west-lake.blend'),compress=True)
# Store the editable mesh's cross sections for synchronous web loading.
points=[[round(v.co.x,4),round(v.co.z,4),round(-v.co.y,4)] for v in mesh.vertices]
(root/'bank.json').write_text(json.dumps(points,separators=(',',':')))
