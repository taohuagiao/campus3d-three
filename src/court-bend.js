import * as THREE from 'three';
import { courtBend, local } from './survey.js';
import { stoneMaterial } from './library-rear.js';

const {low,high}=courtBend;

export function buildBend(group,{post,crown},obstacles){
  // The bank has a grass shoulder above the exposed stone lower face.
  const stone=stoneMaterial();
  function facing(p,q,r,s,offset=0){
    const geo=new THREE.BufferGeometry();
    const pts=[p,q,r,s].map(([u,v,y])=>{
      const {x,z}=local(u,v);
      return new THREE.Vector3(x,y,z);
    });
    const length=pts[0].distanceTo(pts[1]),depth=pts[0].distanceTo(pts[2]);
    geo.setFromPoints(pts);
    geo.setAttribute('uv',new THREE.Float32BufferAttribute([offset,0,offset+length/5,0,offset,depth/2.5,offset+length/5,pts[1].distanceTo(pts[3])/2.5],2));
    geo.setIndex([0,1,2,2,1,3]);
    geo.computeVertexNormals();
    stone.side=THREE.DoubleSide;
    const mesh=new THREE.Mesh(geo,stone);
    mesh.name='球场下层道路毛石护坡';
    mesh.receiveShadow=true;
    group.add(mesh);
    return offset+length/5;
  }
  const lower=u=>[u,649,low+.04];
  const crest=u=>[u,641,high-.2*(high-low)+.04];
  let uv=facing(lower(1175),lower(1208),crest(1175),crest(1208));
  // Join the south and east slopes with a diagonal face inset from the road.
  const topY=high-.2*(high-low)+.04;
  uv=facing(lower(1208),lower(1250),crest(1208),crest(1252.4),uv);
  uv=facing(lower(1250),[1260,639,low+.04],crest(1252.4),[1254.4,639,topY],uv);
  facing([1260,639,low+.04],[1260,604,low+.04],[1254.4,639,topY],[1254.4,604,topY],uv);
  // Close the gap between the toe and the recessed terrain surface.
  const baseLine=[lower(1175),lower(1250),[1260,639,low+.04],[1260,604,low+.04]];
  for(let i=1;i<baseLine.length;i++){
    const a=baseLine[i-1],b=baseLine[i];
    facing([a[0],a[1],low-.32],[b[0],b[1],low-.32],a,b);
  }
  const edge=[[1175,640],[1253,640],[1253,604],[1259,604],[1259,639],
    [1250,648],[1175,648],[1175,640]];
  obstacles.push([edge.map(([u,v])=>{
    const {x,z}=local(u,v);
    return [x,z];
  })]);
  for(const u of [1180,1193,1206,1219,1231]){
    const p=local(u,639);
    post(p.x,high+1.8,p.z,.28,4,.28,'#80604d');
    crown(p.x,high+4.4,p.z,5.8,3.8,5.4,'#588049');
  }
  for(const [u,v,y] of [[1236,637,high],[1258,640,low]]){
    const p=local(u,v);
    post(p.x,y+1.85,p.z,.09,4.2,.09,'#888e8b');
    post(p.x,y+3.96,p.z,.64,.12,.64,'#737979');
    post(p.x,y+3.85,p.z,.42,.14,.42,'#fff2c8');
  }
}
