// Regenerate campus working plans from the same registered footprints and walk surfaces.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {registerCampus} from '../../../src/survey.js';
import {ringToLocal} from '../../../src/geo.js';
import {plan} from '../../../src/teaching.js';
import {bayCount} from '../../../src/teaching-access.js';
const data=registerCampus(JSON.parse(readFileSync('public/data/campus.geojson')));
const schools=data.features.filter(({properties:p})=>p.kind==='building'&&p.category==='school').map(f=>{
  const points=ringToLocal(f.geometry.coordinates[0]);
  const bound=fn=>({x:fn(...points.map(v=>v[0])),z:fn(...points.map(v=>v[1]))});
  return {...f.properties,box:{min:bound(Math.min),max:bound(Math.max)}};
}).sort((a,b)=>a.box.min.z-b.box.min.z);
const bridge=data.features.find(f=>f.properties.kind==='corridor'&&f.properties.category==='school');
const xs=ringToLocal(bridge.geometry.coordinates[0]).map(pt=>pt[0]);
const left=Math.min(...xs),right=Math.max(...xs);
const save=(key,obj)=>{
  const dir='assets/buildings/teaching-'+key;
  mkdirSync(dir,{recursive:true});
  writeFileSync(dir+'/campus.json',JSON.stringify(obj,(_,v)=>typeof v==='number'?+v.toFixed(6):v,2)+'\n');
};
const spans=[];
schools.forEach((item,i)=>{
  const {west,east,n,s,reflected,stairs,rooms,door,H,base,a,b}=plan(item,left,right,i);
  const id=item.id.split('-')[1];
  const types={1:'gallery',2:'wisdom',3:'open',4:'bow'};
  if(!types[id])throw Error(item.name);
  save(id.padStart(2,'0'),{id,name:item.name,type:types[id],levels:item.levels,H,base,
    center:[(west+east)/2,(n+s)/2],width:east-west,depth:s-n,reflected,door:door-west,
    left:left-west,right:right-west,a:a-west,b:b-west,
    rooms:rooms.map(r=>[r.lo-west,r.hi-west]),stairs:stairs.map(t=>[t.x0-west,s-t.hall])});
  if(i){
    const start=schools[i-1].box.max.z;
    spans.push([start,n,bayCount(n-start)]);
  }
  console.log(id,rooms.length,stairs.length,item.levels);
});
save('corridors',{id:bridge.properties.id,left,right,spans,levels:schools[0].levels,H:schools[0].height/schools[0].levels,base:.05});
