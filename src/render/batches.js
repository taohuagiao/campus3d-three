import * as T from 'three';

// The DEM extends kilometres past the dense campus grid. Use wider tiles
// outside campus and copy existing seam normals, UVs and heights exactly.
export function terrainTiles(mesh){
  const group=new T.Group(),source=mesh.geometry;
  const pos=source.attributes.position,cols=source.userData.columns;
  const rows=pos.count/cols;
  const cuts=(count,position)=>{
    const out=[0];
    let i=0;
    for(const limit of [-1050,-420,-210,0,210,420,1050]){
      while(i<count-1&&position(i)<limit)i++;
      if(i>out.at(-1)&&i<count-1)out.push(i);
    }
    out.push(count-1);
    return out;
  };
  const xs=cuts(cols,i=>pos.getX(i)),zs=cuts(rows,i=>pos.getZ(i*cols));
  for(let r=1;r<zs.length;r++)for(let c=1;c<xs.length;c++){
    const x=xs[c-1],z=zs[r-1],w=xs[c]-x+1,h=zs[r]-z+1;
    const geo=new T.BufferGeometry();
    for(const [name,attr] of Object.entries(source.attributes)){
      const n=attr.itemSize,data=new Float32Array(w*h*n);
      for(let j=0;j<h;j++){
        const start=((z+j)*cols+x)*n;
        data.set(attr.array.subarray(start,start+w*n),j*w*n);
      }
      geo.setAttribute(name,new T.BufferAttribute(data,n));
    }
    const Index=w*h>65535?Uint32Array:Uint16Array;
    const indices=new Index((w-1)*(h-1)*6);
    let k=0;
    for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){
      const a=j*w+i;
      indices[k++]=a;indices[k++]=a+w;indices[k++]=a+1;
      indices[k++]=a+1;indices[k++]=a+w;indices[k++]=a+w+1;
    }
    geo.setIndex(new T.BufferAttribute(indices,1));
    const part=new T.Mesh(geo,mesh.material);
    part.name=mesh.name;
    part.receiveShadow=true;
    group.add(part);
  }
  return group;
}

export function splitOutdoor(group){
  for(const m of group.children.slice()){
    if(!m.isInstancedMesh||m.count<10000||m.name!=='box')continue;
    const cells=new Map(),mat=new T.Matrix4(),color=new T.Color();
    for(let i=0;i<m.count;i++){
      m.getMatrixAt(i,mat);
      const key=Math.floor(mat.elements[12]/160)*65536+Math.floor(mat.elements[14]/160);
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(i);
    }
    for(const ids of cells.values()){
      const part=new T.InstancedMesh(m.geometry,m.material,ids.length);
      part.name=m.name;
      part.castShadow=m.castShadow;
      part.receiveShadow=m.receiveShadow;
      ids.forEach((id,i)=>{
        m.getMatrixAt(id,mat);m.getColorAt(id,color);
        part.setMatrixAt(i,mat);part.setColorAt(i,color);
      });
      group.add(part);
    }
    group.remove(m);
    m.dispose();
  }
}
