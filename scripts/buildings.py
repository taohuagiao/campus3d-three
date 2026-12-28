"""Build editable campus architecture collections and render three exterior studies."""
from pathlib import Path
import math
import os
import bpy
from mathutils import Vector

out = Path(__file__).resolve().parent.parent / 'exports' / 'buildings'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out/'Buildings.glb'),import_pack_images=True)
scene=bpy.context.scene
scene.name='茂名职业技术学院 · 南校区建筑'
scene.render.engine='CYCLES'
draft=bool(os.environ.get('MMPT_DRAFT'))
scene.cycles.samples=5 if draft else 22
scene.cycles.max_bounces=3
scene.cycles.use_denoising=True
scene.render.resolution_x=1800
scene.render.resolution_y=1125
scene.render.resolution_percentage=45 if draft else 100
scene.render.image_settings.file_format='PNG'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=bpy.data.worlds.new('自然天光')
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.67,.81,1,1)
bg.inputs[1].default_value=.64
root=bpy.data.objects['茂职南校区建筑']
buildings=list(root.children)
assert len(buildings)==21, [o.name for o in buildings]

def collection(name):
    c=bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c

def place(obj,c):
    for current in list(obj.users_collection):
        current.objects.unlink(obj)
    c.objects.link(obj)

studio=collection('00 · 摄影棚与机位')
sets=[collection(x) for x in ['01 · 图书馆','02 · 教学楼','03 · 宿舍楼','04 · 架空连廊']]
for obj in buildings:
    index=3 if '连廊' in obj.name else 1 if '教学' in obj.name else 2 if '宿舍' in obj.name else 0
    for node in [obj,*obj.children_recursive]:
        place(node,sets[index])
        if node.type!='MESH':
            node.empty_display_size=.35
        elif not node.get('layer') and '主体' not in node.name:
            node.name=obj.name+' · 标牌'
root.empty_display_size=.5
bpy.ops.object.select_all(action='DESELECT')
for obj in scene.objects:
    if obj.type=='MESH':
        obj.select_set(True)
bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY',center='BOUNDS')
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.object.light_add(type='SUN',location=(25,-60,170))
sun=bpy.context.object
sun.name='斜射日光'
sun.rotation_euler=Vector((.94,.32,-1)).to_track_quat('-Z','Y').to_euler()
sun.data.energy=4.5
sun.data.angle=.075
sun.data.color=(1,.9,.79)
place(sun,studio)
bpy.ops.mesh.primitive_plane_add(size=5000,location=(0,0,-.03))
floor=bpy.context.object
floor.name='展示台 · 可隐藏'
mat=bpy.data.materials.new('浅灰展示台')
mat.diffuse_color=(.46,.49,.48,1)
floor.data.materials.append(mat)
place(floor,studio)
def vec(x,y,z):
    return Vector((x,-z,y))

# Camera offsets are relative to the centre of the library facade.
entry=(-50.28996,40.754497)
def at(u,y,v):
    return (entry[0]+u,y,entry[1]+v)
for offset in [-8,-3.15,0,3.15,8]:
    bpy.ops.object.light_add(type='AREA',location=vec(*at(offset,4.19,2.75)))
    light=bpy.context.object
    light.name='首层檐下照明'
    light.data.energy=95
    light.data.color=(1,.84,.66)
    light.data.shape='RECTANGLE'
    light.data.size=.82
    light.data.size_y=.24
    place(light,studio)
shots=[
    ('楼梯侧面','Library-Stairs',at(32,2.18,15.2),at(10,4.05,9.03),56,lambda n:n=='图书馆'),
    ('首层双开玻璃门','Library-Doors',at(2.44,1.72,7.48),at(0,2.03,1.34),86,lambda n:n=='图书馆'),
    ('图书馆南立面','Library',(-138,35,181),(-71,11.8,31),54,lambda n:'图书馆' in n),
    ('教学楼组团','Teaching',(-328,54,87),(-229,9,-55),54,lambda n:'教学楼' in n),
    ('11 号宿舍','Dormitory',(-390,41,217),(-314,11,101),51,lambda n:'11号宿舍楼'==n),
    ('图书馆入口','Portal',(-45,5.7,100),(-49,14.4,44),57,lambda n:'图书馆' in n),
    ('宿舍阳台','Balcony',(-281,10.4,157),(-304,12.1,124),48,lambda n:n=='11号宿舍楼'),
    ('东区宿舍','Courtyard',(287,87,86),(112,8,-101),65,lambda n:'宿舍' in n and n.split('号')[0] in [str(i) for i in range(1,11)]),
    ('总览','All',(380,684,759),(-81,0,38),48,lambda n:True),
]
cams=[]
for name,filename,eye,look,fov,_ in shots:
    bpy.ops.object.camera_add(location=vec(*eye))
    c=bpy.context.object
    c.name=name+' · 镜头'
    c.rotation_euler=(vec(*look)-c.location).to_track_quat('-Z','Y').to_euler()
    c.data.clip_end=10000
    c.data.angle=math.radians(fov)
    place(c,studio)
    cams.append(c)
scene.camera=cams[0]
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            v=area.spaces.active
            v.clip_end=10000
            v.region_3d.view_perspective='CAMERA'
            v.overlay.show_overlays=False
            v.shading.color_type='VERTEX'
            v.shading.show_cavity=True
bpy.ops.object.select_all(action='DESELECT')
notes=bpy.data.texts.new('说明')
notes.write('19 栋建筑与两段连廊 · 单位为米。主体按原项目轮廓建模，细部参照官网及招生网照片推绘。\n')
notes.write('各楼按构件分层，可在编辑模式下将鼠标悬停于构件并按 L 选择相连网格。颜色保存在顶点色中。\n')
notes.write('图书馆南入口按侧照重建，上下层平台分开。首层为一组双开玻璃门，位置与柱距为估计值。\n')
notes.write('模型为外观展示，尺寸和未拍摄的立面有估算，未建室内。摄影棚地面可在 00 集合隐藏。\n')
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
if not draft:
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Buildings.blend'),compress=True)
for c,(_,name,_,_,_,include) in zip(cams,shots):
    if name=='All':continue
    if os.getenv('MMPT_LIBRARY_ONLY') and name not in ('Library-Stairs','Library-Doors','Portal','Library'):continue
    for obj in buildings:
        for child in obj.children_recursive:
            child.hide_render=not include(obj.name)
    scene.camera=c
    scene.render.filepath=str((Path('/tmp') if draft else out)/(name+'.png'))
    bpy.ops.render.render(write_still=True)
