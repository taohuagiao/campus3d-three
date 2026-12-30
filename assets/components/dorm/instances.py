"""Pack repeated root meshes from a static Blender GLB."""
import json
import struct
from collections import defaultdict

def pack(path, shared=None):
    raw=path.read_bytes()
    end=20+struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:end])
    data=bytearray(raw[end+8:])
    if shared:
        # Extract common PBR images once. Keep each building sign embedded.
        import hashlib
        views=doc['bufferViews']
        removed=set()
        for image in doc.get('images',[]):
            if image['name'].startswith('Sign'):continue
            idx=image.pop('bufferView')
            view=views[idx]
            a=view.get('byteOffset',0)
            blob=data[a:a+view['byteLength']]
            file=shared/(hashlib.sha256(blob).hexdigest()[:16]+'.png')
            if not file.exists():file.write_bytes(blob)
            image['uri']=file.relative_to(path.parent).as_posix()
            removed.add(idx)
        compact=bytearray()
        mapping={}
        for i,v in enumerate(views):
            if i in removed:continue
            mapping[i]=len(mapping)
            offset=v.get('byteOffset',0)
            v['byteOffset']=len(compact)
            compact.extend(data[offset:offset+v['byteLength']])
            compact.extend(b'\0'*(-len(compact)%4))
        data=compact
        doc['bufferViews']=[views[i] for i in mapping]
        for acc in doc['accessors']:acc['bufferView']=mapping[acc['bufferView']]
        for im in doc.get('images',[]):
            if 'bufferView' in im:im['bufferView']=mapping[im['bufferView']]
    groups=defaultdict(list)
    assert len(doc['scenes'])==1 and len(doc['nodes'])==len(doc['scenes'][0]['nodes'])
    for node in doc['nodes']:
        assert set(node)<=set(('name','mesh','translation','rotation','scale'))
        groups[node['mesh']].append(node)
    nodes=[]
    ext='EXT_mesh_gpu_instancing'
    for mesh,group in groups.items():
        if len(group)==1:
            nodes.extend(group)
            continue
        attrs={}
        for key,default in [('translation',[0,0,0]),('rotation',[0,0,0,1]),('scale',[1,1,1])]:
            if key!='translation' and not any(key in n for n in group):continue
            values=[n.get(key,default) for n in group]
            count=len(values)
            dim=len(default)
            attrs[key.upper()]=len(doc['accessors'])
            doc['accessors'].append(dict(bufferView=len(doc['bufferViews']),count=count,
                componentType=5126,type=f'VEC{dim}',min=list(map(min,zip(*values))),max=list(map(max,zip(*values)))))
            doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=4*dim*count))
            for v in values:data.extend(struct.pack(f'<{dim}f',*v))
        nodes.append(dict(name=group[0]['name'],mesh=mesh,extensions={ext:dict(attributes=attrs)}))
    doc['nodes']=nodes
    doc['scenes'][0]['nodes']=list(range(len(nodes)))
    for key in ('extensionsUsed','extensionsRequired'):doc.setdefault(key,[]).append(ext)
    doc['buffers'][0]['byteLength']=len(data)
    meta=json.dumps(doc,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(data),len(meta),b'JSON')
                     +meta+struct.pack('<I4s',len(data),b'BIN\0')+data)
