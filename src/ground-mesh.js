import {BufferAttribute,BufferGeometry} from 'three';
import {terraceHeight} from './terraces.js';

// ShapeGeometry is planar here. Bisect its longest edge depth first,
// sampling height once per new point. Only final triangles need normals
// and UVs, so intermediate levels never allocate full geometry buffers.
export function drapeGround(shape){
  const source=shape.attributes.position,indices=shape.index.array;
  const xyz=[],uv=[];
  function point(x,z){
    return {x,z,y:terraceHeight(Math.fround(x),Math.fround(z))};
  }
  const vertices=Array.from({length:source.count},(_,i)=>point(source.getX(i),source.getZ(i)));
  const length2=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
  const midpoint=(a,b)=>point((a.x+b.x)/2,(a.z+b.z)/2);
  function split(a,b,c,depth){
    const ab=length2(a,b),bc=length2(b,c),ac=length2(a,c);
    if(depth===18||Math.max(ab,bc,ac)<=1.45**2){
      xyz.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
      uv.push(a.x,-a.z,b.x,-b.z,c.x,-c.z);
    }else if(ab>=bc&&ab>=ac){
      const m=midpoint(a,b);
      split(a,m,c,depth+1);
      split(m,b,c,depth+1);
    }else if(bc>=ac){
      const m=midpoint(b,c);
      split(a,b,m,depth+1);
      split(m,c,a,depth+1);
    }else{
      const m=midpoint(a,c);
      split(a,b,m,depth+1);
      split(m,b,c,depth+1);
    }
  }
  for(let i=0;i<indices.length;i+=3)split(vertices[indices[i]],vertices[indices[i+1]],vertices[indices[i+2]],0);
  const result=new BufferGeometry();
  result.setAttribute('position',new BufferAttribute(new Float32Array(xyz),3));
  result.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2));
  result.computeVertexNormals();
  return result;
}
