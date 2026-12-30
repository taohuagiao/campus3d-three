// Snapshot the same footprint and circulation data used by campus.js.
import fs from 'node:fs';
import {registerCampus} from '../../../src/survey.js';
import {polygonRings,ringToLocal,ringBounds} from '../../../src/geo.js';
import {entryPlan} from '../../../src/entry-halls.js';
import {dormFootprint,dormRows,standardWing} from '../../../src/dorm-access.js';
import {terraceHeight} from '../../../src/terraces.js';

const geo=registerCampus(JSON.parse(fs.readFileSync('public/data/campus.geojson')));
const list=[];
for(const f of geo.features){
  const {category,kind,name,id,height,levels}=f.properties;
  if(category!=='dorm'||kind!=='building')continue;
  const parts=polygonRings(dormFootprint(f).geometry).map(r=>r.map(ringToLocal));
  const base=ringBounds(parts[0][0]);
  const p=entryPlan(f.properties,parts,terraceHeight(base.cx,base.cz));
  const n=p.id-10;
  const {cx,cz,minX,maxX,minZ,maxZ}=ringBounds(parts.flatMap(r=>r[0]));
  const {rooms,stair,flights}=p.links.length?dormRows(p.id):standardWing(p.id,p.main);
  const type=p.links.length?'connected':p.main.length>1?'courtyard':n===14?'extended':'paired';
  const opening=({x,z,nx,nz})=>[x,z,nx,nz];
  const links=p.links.map(opening);
  if(p.shared)links.push([p.x+p.d/2,p.z,0,n%2?1:-1]);
  if([17,18].includes(p.id)){
    const i=p.id===17?6:4,r=p.main[0];
    links.push([(r[i][0]+r[i+1][0])/2,r[i][1],0,n===7?1:-1]);
  }
  const bridge=n===11||n===12?[-283.5132,-274.5766,123.6847,138.8863]:null;
  if(bridge)links.push([(bridge[0]+bridge[1])/2,bridge[n===11?2:3],0,n===11?1:-1]);
  const joins=parts.flatMap(poly=>poly[0].slice(1).flatMap(([a,b],i)=>{
    const [x,z]=poly[0][i];
    return b===z&&Math.abs(x-a)>8&&Math.abs(x-a)<10&&
      (n===14&&b===minZ||[5,7,9].includes(n)&&b===maxZ)?[[(x+a)/2,b]]:[];
  }));
  list.push({id,name,n,type,height,levels,x:cx,z:cz,yaw:0,base:p.base,width:maxX-minX,depth:maxZ-minZ,
    rise:(height-.56)/levels,parts,bridge,joins,entry:p.indirect?null:opening(p),entryFloor:n===4?1:0,links,stair,flights,
    furnishedRooms:n===12?0:rooms.length,rooms:rooms.map(r=>[r.x,r.z,r.w,r.d,r.dir??1]),roomBays:rooms.filter(r=>r.outer!=null).map(r=>[r.x,r.w,Math.abs(r.outer-r.z)-r.d]),
    faces:type==='courtyard'?[minZ,maxZ]:[n%2?minZ:maxZ],
    tankCount:n===13?5:0,balcony:1.88,railHeight:1.12,shop:n===4,meshFloors:n===4?[3]:[],pitch:4.3,seed:n*1009,
    finish:'brick',gallery:'tile',file:'dorm-'+String(n).padStart(2,'0')});
}
for(const d of list)for(const [x,z] of d.joins){
  const dir=d.n===14?-1:1;
  const peer=list.find(o=>o!==d&&o.parts.some(([ring])=>ring.slice(1).some(([a,b],i)=>
    Math.abs(b-z)<.01&&Math.abs(ring[i][1]-z)<.01&&(a-x)*(ring[i][0]-x)<0)));
  if(!peer||d.links.some(([a,b])=>Math.abs(b-z)<.01&&Math.abs(a-x)<3))continue;
  d.links.push([x,z,0,dir]);
  peer.links.push([x,z,0,-dir]);
}
// The detached western branch of 8 ends on the north wall of 9.
const branch=list.find(d=>d.n===8)?.parts[0][0];
if(branch){
  const {cx,maxZ}=ringBounds(branch);
  list.find(d=>d.n===8).links.push([cx,maxZ,0,1]);
  list.find(d=>d.n===9).links.push([cx,maxZ,0,-1]);
}
fs.writeFileSync(new URL('dorm-registry.json',import.meta.url),JSON.stringify(list,(_,v)=>typeof v==='number'?+v.toFixed(4):v,2)+'\n');
for(const d of list)console.log(d.n,d.base,d.entry,d.links,d.roomBays[0]);
