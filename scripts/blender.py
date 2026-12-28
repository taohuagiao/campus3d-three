"""Load the calibrated GLB with its named viewpoints and render previews."""
import json
import math
from pathlib import Path

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parent.parent
out = root / 'exports'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out/'MMPT.glb'), import_pack_images=True)
s = bpy.context.scene
s.name = '茂名职业技术学院 · 南校区'
s.render.engine = 'CYCLES'
s.cycles.samples = 12
s.cycles.max_bounces = 2
s.cycles.use_denoising = True
s.render.resolution_percentage = 100
s.view_settings.view_transform = 'AgX'
s.view_settings.look = 'AgX - Medium High Contrast'
sky = bpy.data.worlds.new('晴空')
s.world = sky
sky.use_nodes = True
background = sky.node_tree.nodes.get('Background')
background.inputs[0].default_value = (0.56,0.77,1,1)
background.inputs[1].default_value = 0.82

def vec(x,y,z):
    return Vector((x,-z,y))

bpy.ops.object.light_add(type='SUN', location=(-80,-240,300))
sun = bpy.context.object
sun.rotation_euler = vec(440,-560,-340).to_track_quat('-Z','Y').to_euler()
sun.data.energy = 3.8
sun.data.angle = 0.06
sun.data.color = (1,0.9,0.74)
cams=[]
for name, eye, look in json.loads((out/'cameras.json').read_text()):
    bpy.ops.object.camera_add(location=vec(*eye))
    cam=bpy.context.object
    cam.name=name+' · 镜头'
    cam.rotation_euler=(vec(*look)-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.clip_end=12000
    cam.data.angle=math.radians(60 if cams else 61)
    cams.append(cam)
s.camera=cams[0]
s.render.resolution_x=1800
s.render.resolution_y=1125
s.render.image_settings.file_format='PNG'
s.render.filepath='//MMPT.png'
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.clip_end=15000
            view.region_3d.view_perspective='CAMERA'
            view.overlay.show_overlays=False
            view.shading.color_type='MATERIAL'
            view.shading.show_cavity=True
notes=bpy.data.texts.new('数据与使用说明')
notes.write('茂名职业技术学院南校区 · 校园示意模型\n建筑父级下有立面和主体。高度和细节含估算。\n')
notes.write(json.dumps(json.loads((root/'public/data/terrain.json').read_text())['sources'],ensure_ascii=False,indent=2))
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'MMPT.blend'),compress=True)
for i,cam in enumerate(cams):
    s.camera=cam
    if i:
        s.render.resolution_x=540
        s.render.resolution_y=348
    s.render.filepath=str(out/('MMPT.png' if not i else f'view-{i}.png'))
    bpy.ops.render.render(write_still=True)

# Additional north-up gate view for comparison with the supplied aerial.
# The saved project keeps its original tour cameras.
gate_camera=cams[1].copy()
gate_camera.data=cams[1].data.copy()
s.collection.objects.link(gate_camera)
s.camera=gate_camera
gate_camera.location=Vector((21.4,251,127))
gate_camera.rotation_euler=(Vector((21.4,307,0))-gate_camera.location).to_track_quat('-Z','Y').to_euler()
gate_camera.data.lens=32
s.render.resolution_x=900
s.render.resolution_y=1350
s.render.filepath=str(out/'MMPT-Gate.png')
bpy.ops.render.render(write_still=True)

# Looking south from the entrance over the stepped hillside.
gate_camera.location=vec(0,156,-306)
gate_camera.rotation_euler=(vec(-12,4,-112)-gate_camera.location).to_track_quat('-Z','Y').to_euler()
gate_camera.data.lens=30
s.render.resolution_x=1400
s.render.resolution_y=1000
s.render.filepath=str(out/'MMPT-Terraces.png')
bpy.ops.render.render(write_still=True)

gate_camera.location=vec(39,38,-248)
gate_camera.rotation_euler=(vec(24,8,-128)-gate_camera.location).to_track_quat('-Z','Y').to_euler()
gate_camera.data.lens=34
s.render.resolution_y=840
s.render.filepath=str(out/'MMPT-Uphill.png')
bpy.ops.render.render(write_still=True)

# Compare the raised forecourt and both flights looking south.
gate_camera.location=vec(19.7,92,-218)
gate_camera.rotation_euler=(vec(19.7,4,-204)-gate_camera.location).to_track_quat('-Z','Y').to_euler()
gate_camera.data.lens=42
s.render.resolution_x=1200
s.render.resolution_y=1140
s.render.filepath=str(out/'MMPT-Square.png')
bpy.ops.render.render(write_still=True)
gate_camera.location=vec(53,25,-252)
gate_camera.rotation_euler=(vec(19.7,4,-209)-gate_camera.location).to_track_quat('-Z','Y').to_euler()
gate_camera.data.lens=33
s.render.resolution_y=870
s.render.filepath=str(out/'MMPT-Square-Stairs.png')
bpy.ops.render.render(write_still=True)

# Looking at the plaza end from the central paving and from above.
s.render.resolution_x=1200
s.render.resolution_y=820
for tag,eye,target,lens in [
    ('Square-End',(18.6,6.9,-194),(19.7,6.55,-180),30),
    ('Square-Path',(19.7,36,-213),(19.7,4,-181),36),
]:
    gate_camera.location=vec(*eye)
    gate_camera.rotation_euler=(vec(*target)-gate_camera.location).to_track_quat('-Z','Y').to_euler()
    gate_camera.data.lens=lens
    s.render.filepath=str(out/f'MMPT-{tag}.png')
    bpy.ops.render.render(write_still=True)

# Court perimeter, power-house lane and dorm switchback.
for tag,eye,target,lens in [
 ('Power-Stairs',(44.5,7.95,-40),(46.2,8.76,-53),26),
 ('Power-Overview',(45.8,26,-29),(46.5,8.8,-54),29),
 ('Bend',(101.8,8,-49),(90,9.45,-55),19),
 ('Downhill',(46.5,8,-45.6),(71,7.75,-48.64),22),
 ('Bank',(101.9,8,-61),(100,8.5,-90),20),
 ('Rim',(103,48,-47),(86,8,-56),31),
 ('Lane',(46.96,12.55,-60),(46.96,11.9,-140),21),
 ('Opening',(45.4,11.8,-132),(51.5,10.85,-138),22),
 ('Courts-Gate',(18,31,-124),(51,10,-124),17),
 ('Courts',(70,139,-205),(74,10,-121),36)]:
    gate_camera.location=vec(*eye)
    gate_camera.rotation_euler=(vec(*target)-gate_camera.location).to_track_quat('-Z','Y').to_euler()
    gate_camera.data.lens=lens
    s.render.resolution_x,s.render.resolution_y=(1140,1400) if tag=='Courts' else (1024,680)
    s.render.filepath=str(out/f'MMPT-{tag}.png')
    bpy.ops.render.render(write_still=True)

# Library north-east courtyard and raised path, from the photo directions.
s.render.resolution_x=1280
s.render.resolution_y=880
for tag,eye,target,lens in [
    ('Rear',(6,2.1,12),(8,2.25,-3),30),
    ('Walk',(13,5.95,-13.9),(-25,6,-13.9),27),
    ('Corner',(24,19,16),(6,2,-5),33),
]:
    gate_camera.location=vec(*eye)
    gate_camera.rotation_euler=(vec(*target)-gate_camera.location).to_track_quat('-Z','Y').to_euler()
    gate_camera.data.lens=lens
    s.render.filepath=str(out/f'MMPT-Library-{tag}.png')
    bpy.ops.render.render(write_still=True)
