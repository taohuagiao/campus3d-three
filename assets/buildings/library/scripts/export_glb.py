"""Create disposable material batches only after saving the editable scene."""
import bpy as b
import numpy as np
import bmesh

def export(root, target, scale, campus=False):
    scene=b.context.scene
    shared,colors={},{}
    b.ops.object.select_all(action='DESELECT')
    dg=b.context.evaluated_depsgraph_get()
    batches={}
    seen={}
    duplicates=0
    for ob in root.all_objects:
        obj=ob.evaluated_get(dg)
        mesh=obj.data
        mat=mesh.materials[0]
        assert mat.name!='Chalk'
        tint=mat.diffuse_color[:]
        if campus:
            for prefix in ('Drape','Glazing'):
                if mat.name.startswith(prefix):
                    if prefix not in shared:
                        material=mat.copy()
                        material.name=prefix
                        shader=next(n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
                        shader.inputs['Base Color'].default_value=(1,1,1,1)
                        shared[prefix]=material
                    mat=shared[prefix]
                    colors.setdefault(mat,[]).extend([(tint[0],tint[1],tint[2],1)]*len(mesh.vertices))
                    break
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
        if m in colors:
            attr=mesh.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='POINT')
            attr.data.foreach_set('color',np.asarray(colors[m],dtype=np.float32).ravel())
            mesh.color_attributes.render_color_index=0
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
    b.ops.export_scene.gltf(filepath=str(target),use_selection=True,export_format='GLB',
        export_yup=True,export_vertex_color='ACTIVE',export_tangents=True,export_image_format='AUTO')
