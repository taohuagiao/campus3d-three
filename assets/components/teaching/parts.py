"""Metre primitives. Coordinates are horizontal centres and bottom elevation."""
import bpy as b, bmesh, math, subprocess
from mathutils import Vector

class Kit:
    def __init__(self,root,out,offset,palette):
        self.root,self.out,self.offset=root,out,Vector(offset)
        self.groups,self.cache,self.mat,self.scale={},{},{},{}
        for k,col in dict(steel='b8bfbe',glass='8bafba',lamp='ffe6af',dark='31383a',fire='af3734',
                          tile='ffffff',brick='ffffff',floor='ffffff',roof='ffffff',stone='ffffff').items():
            self.material(k,palette.get(k,col))
        for k,col in palette.items():
            if k not in self.mat:self.material(k,col)

    def material(self,k,col,label=None):
        m=b.data.materials.new(k)
        m.use_nodes=True
        nt=m.node_tree
        p=nt.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=(*[(v/255)**2.2 for v in bytes.fromhex(col)],1)
        p.inputs['Roughness'].default_value={'steel':.31,'glass':.18,'frame':.38,'door':.49,'floor':.46}.get(k,.77)
        if k in ('steel','frame'):p.inputs['Metallic'].default_value=.74
        if k=='glass':
            p.inputs['Alpha'].default_value=.39
            m.surface_render_method='BLENDED'
        self.mat[k]=m
        tex={'tile':('Porcelain',3.2),'brick':('Terracotta',3.2),'floor':('Sandstone',9.6),
             'stone':('RoseGranite',3.2),'roof':('WeatheredRoof',6)}.get(k)
        if not tex and not label:return
        self.scale[m.name]=tex[1] if tex else 1
        if label:
            file=self.out/'textures'/(k+'.png')
            if not file.exists():
                font=next(iter(__import__('pathlib').Path('/usr/share/fonts').rglob('NotoSansMonoCJK*.ttc')))
                subprocess.run(['magick','-background','#f8f4eb','-fill','#842f29','-font',str(font),'-pointsize','96','-gravity','center','-size','600x150','label:'+label,str(file)],check=True)
        for normal in ([False,True] if tex else [False]):
            path=self.out.parent/'library/textures'/(tex[0]+('_N' if normal else '')+'.png') if tex else file
            node=nt.nodes.new('ShaderNodeTexImage')
            node.image=b.data.images.load(str(path),check_existing=True)
            node.location=(-730,-350 if normal else 200)
            if normal:
                node.image.colorspace_settings.name='Non-Color'
                n=nt.nodes.new('ShaderNodeNormalMap')
                n.location=(-380,-300)
                n.inputs['Strength'].default_value=.42
                nt.links.new(node.outputs[0],n.inputs['Color'])
                nt.links.new(n.outputs[0],p.inputs['Normal'])
            elif col=='ffffff':
                nt.links.new(node.outputs[0],p.inputs['Base Color'])
            else:
                # Bake tint into the shared image pixels, keeping glTF nodes simple.
                import numpy as np
                im=node.image
                pixels=np.empty(len(im.pixels),dtype=np.float32)
                im.pixels.foreach_get(pixels)
                pixels.reshape(-1,4)[:,:3]*=[v/255 for v in bytes.fromhex(col)]
                im.pixels.foreach_set(pixels)
                im.filepath_raw=str(self.out/'textures'/(k+'.png'))
                im.save()
                nt.links.new(node.outputs[0],p.inputs['Base Color'])

    def box(self,name,k,x,y,z,w,d,h,angle=0,r=.009,sides=0):
        key=(k,round(w,5),round(d,5),round(h,5),r,sides)
        if key not in self.cache:
            assert min(w,d,h)>0,key
            mesh=b.data.meshes.new(name)
            bm=bmesh.new()
            if sides:bmesh.ops.create_cone(bm,cap_ends=True,segments=sides,radius1=.5,radius2=.5,depth=1)
            else:bmesh.ops.create_cube(bm,size=1)
            bmesh.ops.scale(bm,vec=(w,d,h),verts=list(bm.verts))
            if r and not sides and min(w,d,h)>.075:
                bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(r,min(w,d,h)*.1),segments=1,affect='EDGES')
            bm.to_mesh(mesh)
            bm.free()
            mesh.update()
            m=self.mat[k]
            mesh.materials.append(m)
            if m.name in self.scale:
                uv=mesh.uv_layers.new()
                for f in mesh.polygons:
                    a=max(range(3),key=lambda i:abs(f.normal[i]))
                    for j in f.loop_indices:
                        v=mesh.vertices[mesh.loops[j].vertex_index].co
                        u,t=(v.y,v.z) if a==0 else (v.x,v.z if a==1 else v.y)
                        uv.data[j].uv=(u/w+.5,t/h+.5) if k.startswith('Sign') else (u/self.scale[m.name],t/self.scale[m.name])
            self.cache[key]=mesh
        group=name.split('.')[0]
        if group not in self.groups:
            self.groups[group]=b.data.collections.new(group)
            self.root.children.link(self.groups[group])
        ob=b.data.objects.new(name,self.cache[key])
        self.groups[group].objects.link(ob)
        ob.location=Vector((x,y,z+h/2))-self.offset
        ob.rotation_euler.z=angle
        return ob

    def rod(self,name,k,a,b,d=.052):
        v=Vector(b)-Vector(a)
        x,y,z=(Vector(a)+Vector(b))/2
        ob=self.box(name,k,x,y,z-v.length/2,d,d,v.length,sides=8)
        ob.rotation_euler=v.to_track_quat('Z','Y').to_euler()

    def sign(self,label,x,y,z,w):
        k='Sign'+label
        if k not in self.mat:self.material(k,'ffffff',label)
        self.box('Signs.'+label,k,x,y,z,w,.036,w/4,r=0)
