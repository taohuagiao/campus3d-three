"""Extract the editable library and its south-entrance cameras from Buildings.blend."""
from pathlib import Path
import bpy

out=Path(__file__).resolve().parent.parent/'exports'/'library'
out.mkdir(exist_ok=True)
scene=bpy.context.scene
library=bpy.data.objects['图书馆']
keep=[library,*library.children_recursive]
cameras=('图书馆南立面','图书馆入口','楼梯侧面','首层双开玻璃门')
for obj in list(scene.objects):
    if (obj in keep or obj.type=='LIGHT' or obj.name.startswith('展示台')
        or (obj.type=='CAMERA' and obj.name.split(' · ')[0] in cameras)):
        continue
    bpy.data.objects.remove(obj,do_unlink=True)
for col in list(bpy.data.collections):
    if not col.objects and not col.children:
        bpy.data.collections.remove(col)
scene.name='茂名职业技术学院 · 图书馆'
scene.camera=bpy.data.objects['楼梯侧面 · 镜头']
scene.render.filepath='//Library-Stairs.png'
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active=library
notes=bpy.data.texts.get('说明')
notes.clear()
notes.write('南校区图书馆外观，单位为米。按入口侧照调整两段楼梯、休息平台、架空门厅和扶手。\n')
notes.write('主入口下方有一组双开玻璃门。位置、门扇尺寸、立柱数和踏步数按照片和原立面估算。未制作室内及开门动画。\n')
notes.write('在场景大纲下可按层选择入口楼梯、侧墙与扶手、门廊圆柱、架空门廊和首层双开玻璃门。\n')
bpy.data.orphans_purge(do_recursive=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Library.blend'),compress=True)
