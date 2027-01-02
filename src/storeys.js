import {sampleWindows} from './render/sample-windows.js';
import {academicPlan} from './academic-center.js';
import {trainingFloor,equipLab,trainingFinish} from './training-rooms.js';
import {stairRails} from './stair-rails.js';
import {talentPlan,cycleDeck} from './talent-housing.js';
import {partitions} from './dorm-twelve.js';
import {trainingFacade,trainingCourt,approach} from './training-eight.js';
import {facade} from './facade.js';
import {dormRows,standardWing,wire} from './dorm-access.js';
import {secondDining,diningTile} from './second-dining.js';
import * as T from 'three';
import clip from 'polygon-clipping';
import {garden as planting} from './vegetation.js';
import {ringBounds,pointInPolygon,pointInRing,distanceToRing} from './geo.js';
import {libraryDoor} from './survey.js';
import {builder,lit,sign} from './indoor-kit.js';

const wall=0xf1ede2,steel=0x536473,wood=0xc18c59,white=0xfafafa;
const glass=new T.MeshBasicMaterial({color:0xc4edff,transparent:true,opacity:.115,depthWrite:false});
const foodCeiling=new T.MeshStandardMaterial({side:T.DoubleSide,color:0xffffff,emissive:0xbfc0c2});
const slab=new T.MeshLambertMaterial({color:0xe7dfcf,side:T.DoubleSide});
const rect=(a,b,c,d)=>[[[a,b],[c,b],[c,d],[a,d],[a,b]]];
const clamp=(n,m)=>Math.max(0,Math.min(n,m));

// Split orthogonal wings at every courtyard edge. Leave a cross aisle
// between groups and a through passage in front of each row.
function bays(polys,width){
  const rooms=[];
  for(const poly of polys){
    const {minX,maxX}=ringBounds(poly[0]);
    const vertices=poly.flat();
    const zs=[...new Set(vertices.map(v=>v[1]))].sort((a,b)=>a-b);
    for(let a=minX+1.6,col=0;a+width<=maxX-1.55;a+=width+(++col%3===0?1.8:0)){
      const xs=[a-1.48,a+width+1.48];
      for(const [x] of vertices)if(x>a-1.48&&x<a+width+1.48)xs.push(x-.001,x+.001);
      let start;
      for(let i=0;i<zs.length;i++){
        if(i+1<zs.length&&xs.every(x=>pointInPolygon(x,(zs[i]+zs[i+1])/2,poly))){
          start??=zs[i];
          continue;
        }
        if(start==null)continue;
        const length=zs[i]-start;
        const count=Math.floor(length/9.15);
        for(let j=0;j<count;j++){
          const span=length/count;
          rooms.push({x:a+width/2,z:start+j*span+1.95,w:width,d:Math.min(span-3.5,9.4)});
        }
        start=undefined;
      }
    }
  }
  // At offsets in the facade a short row can be boxed in by two
  // longer neighbours. Keep a lateral path out of each doorway.
  return rooms.filter(r=>[-1,1].some(s=>!rooms.some(q=>
    Math.abs(q.x-r.x-s*r.w)<.01&&q.z<r.z-.1&&q.z+q.d>r.z-1.55)));

}

function furnish(box,blocks,r,H,kind,legacy){
  const {x,z,w,d}=r;
  function part(u,y,v,a,b,c,color,solid=false,mat){
    const dir=r.dir??1;
    box(x+u,y,z+dir*v,a,b,c,color,mat,0,dir<0?Math.PI:0);
    if(solid)blocks.push([x+u,z+dir*v,a/2,c/2]);
  }
  const h=H-.16;
  const classroom=kind==='教室'||r.training;
  if(r.outer!=null){
    const edge=Math.abs(r.outer-z)-.1;
    const interior=box;
    box=legacy.box;
    for(const s of [-1,1]){
      part(s*(w+1.7)/4,h/2,d,(w-1.7)/2,h,.1,wall,true);
      part(s*(w/2-.06),h/2,(d+edge)/2,.11,h,edge-d,wall,true);
    }
    part(0,(h+2.35)/2,d,1.7,h-2.35,.12,wall);
    part(0,2.65,(d+edge)/2,w-.22,.045,.045,steel);
    part(0,.014,edge,w,.5,.22,facade.brick,true);
    for(const y of [.36,.97,1.15])part(0,y,edge,w,.055,.08,0xc4cbce);
    for(let u=.12;u<w;u+=.265)part(u-w/2,.69,edge,.038,.93,.043,0xbcc5ca);
    for(const s of [-1,1])part(s*(w/2-.1),h/2,edge,.2,h,.24,0xe7eaeb);
    box=interior;
  }else if(!classroom)part(0,h/2,d,w-.08,h,.09,wall,true);
  part(0,(h+2.32)/2,0,1.72,h-2.32,.1,wall);
  part(0,2.54,-.07,1.42,.32,.05,white,false,sign(kind));
  if(!classroom&&!r.dir)part(0,1.65,d-.06,w*.64,1.48,.04,0xbcd7de,false,lit);
  if(!classroom&&!r.dir)for(let i=-1;i<=1;i++)part(i*w*.16,1.65,d-.09,.036,1.51,.04,steel);
  if(!classroom&&!r.dir)for(const v of [.91,1.99,2.39])part(0,v,d-.09,w*.65,.04,.04,steel);
  for(const v of [-.88,d*.32,d*.74])part(0,h-.07,v,1.7,.09,.17,white,false,lit);
  for(const s of [-1,1]){
    part(s*(w/2-.048),h/2,d/2,.09,h,d,wall,true);
    if(classroom){
      const u=s*(w+1.72)/4,b=(w-1.72)/2;
      part(u,.48,0,b,.96,.13,wall,true);
      part(u,(h+2.98)/2,0,b,h-2.98,.13,wall);
      part(u,1.97,0,b,2.02,.035,white,false,glass);
      for(let j=0;j<b;j+=1.25)part(s*(.86+j),1.97,0,.055,2.02,.09,steel);
      for(const y of [.96,2.52,2.98])part(u,y,0,b,.06,.11,steel);
      part(s*.93,1.16,0,.15,2.32,.23,wood);
    }else part(s*(w+1.72)/4,h/2,0,(w-1.72)/2,h,.1,wall,true);
    part(s*.86,1.18,0,.08,2.36,.2,steel);
    part(s*(w+1.72)/4,.14,-.06,(w-1.72)/2,.28,.05,steel);
  }
}

function labPlan(p,b){
  const c=ringBounds(p.main[1]),L=b.minX+.4,R=b.maxX-.4;
  const west=Math.min(c.minX-1,L+18);
  const sx=p.nx?c.minX-2.12:p.x-p.w-2.18;
  const east=Math.min(...p.main[0].map(([x])=>x).filter(x=>x>c.maxX));
  const stairs=[{x:sx,z:p.nx?p.z-7:b.maxZ-5.68},{x:west+5.56,z:b.minZ+5.68,dir:-1},
    {x:east-2.18,z:c.minZ+2}];
  const rooms=[];
  function row(a,b,z,d,side,n=1){
    if(b-a<4)return;
    const w=(b-a)/n;
    for(let i=0;i<n;i++)rooms.push({x:a+w*(i+.5),z,w,d,side});
  }
  const north=c.minZ-3,front=c.maxZ+3;
  row(L,west-1,north,north-b.minZ-.35,'west');
  row(west-1,west+3.5,north,north-b.minZ-.35,'wc');
  row(west+10.5,R,north,north-b.minZ-.35,'north',2);
  const southRow=(a,b,n)=>row(a,b,front,boundsEnd-front,'south',n);
  const boundsEnd=b.maxZ-.35;
  if(p.nx)southRow(L,R,3);
  else{
    // Finish the western bay at the stair rail. Keep the lobby through-route.
    if(p.id===7||p.id===8)southRow(L,sx-2.15,1);
    southRow(p.x+p.w+.2,R,R-p.x-p.w>18?2:1);
    rooms.push({x:p.x,z:front,w:p.w*2,d:boundsEnd-front,side:'entry'});
  }
  return {stairs,rooms};
}

function fitLab(kit,blocks,r,H,l,training){
  const {x,z,w,d,side}=r;
  const north=['west','wc','north'].includes(side);
  const dir=north?-1:1;
  const kind=r.kind??(side==='wc'?'卫生间':!north&&l===2?'办公室':'教室');
  const box=(u,y,v,a,h,b,color,mat)=>kit.box(x+u,y,z+dir*v,a,h,b,color,mat,0,north?Math.PI:0);
  const local=[];
  furnish(box,local,{x:0,z:0,w,d,training:training&&side!=='wc'},H,kind);
  for(const [a,b,u,v] of local)blocks.push([x+a,z+dir*b,u,v]);
  return {...r,dir,kind};
}

export function createStoreys(item,hall){
  const p=item.layout,{id,main,base,deck}=p;
  const lib=id===25,gym=id===28,talent=id===30,academic=id===29;
  const root=new T.Group();
  const levels=item.levels,entry=[14,25,27].includes(id)?1:0;
  const H=lib?3.74:gym?p.gallery:id===27?4.25:(item.height-.56)/levels;
  const ground=id===14?base+.3:deck-entry*H;
  const bounds=ringBounds(main[0]);
  const {x,z}=lib?libraryDoor:p;
  // Only the west return has a second floor. Both playing volumes stay open.
  const reserve=gym?[rect(x,bounds.minZ,bounds.maxX,bounds.maxZ)]:p.indirect||talent||academic?[]:lib?[rect(x-30,z-13.5,x+30,z+.2),rect(x-11.5,z-24,x+11.5,z)]:
    [rect(...p.at(-p.w,0),...p.at(p.w,-p.d))];
  const food=id===27,openCourt=item.category==='lab'&&!!main[1];
  const residence=item.category==='dorm';
  const blocks=[],bedrooms=[],kit=builder();
  const dining=food?secondDining(p,bounds,H,kit.box,blocks):null;
  const outline=food||!reserve.length?[main]:clip.difference(main,...reserve);
  const lab=item.category==='lab'?labPlan(p,bounds):null;
  const cluster=p.links?.length?dormRows(id):null;
  const housing=academic?academicPlan(p,bounds,H,root):talent?talentPlan(bounds):cluster??(residence?standardWing(id,main):null);
  // Reading areas and meeting suites need wider spans than residential bays.
  const moduleWidth=lib?13.6:residence?5.05:6.85;
  const rooms=gym?[p.annex]:housing?.rooms??dining?.rooms??(lab?lab.rooms.filter(r=>r.side!=='entry'):bays(outline,moduleWidth));
  if(id===31)rooms.length=0; // Open utility hall, no inferred equipment cells.
  rooms.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
  if(residence)rooms.sort((a,b)=>a.z-b.z||a.x-b.x);
  const stair=gym?p.stair:housing?housing.stair:food?dining.flights[0]:lab?lab.stairs[0]:levels>1?rooms.shift():null;
  // Align an open stair with the adjacent room partition in a spare bay.
  if(stair?.w){
    const side=rooms.find(r=>Math.abs(r.z-stair.z)<.01&&Math.abs(Math.abs(r.x-stair.x)-(r.w+stair.w)/2)<.01);
    if(side)stair.x+=Math.sign(side.x-stair.x)*(stair.w/2-2);
  }
  const flights=housing?.flights??dining?.flights??lab?.stairs??(stair?[stair]:[]);
  const run=3.75,end=5.5,N=13;
  const slots=flights.map(({x,z,half=2,dir=1})=>rect(x-half,z,x+half,z+dir*end));
  const kind=i=>residence?'寝室':lib?(i%2?'书库':'阅览室'):
    gym?'侧厅':id===31?'设备间':id===27?'用餐区':'实训室';
  root.name='楼层与房间';
  item.group.add(root);
  const training=lab&&id>=5&&id<=8;
  const fits=new Map();
  function labFloor(l){
    const key=l===4&&!openCourt?1:l;
    if(!fits.has(key)){
      const k=builder(),walls=[];
      const bays=training?trainingFloor(id,lab.rooms,l):lab.rooms.filter(r=>l||r.side!=='entry');
      const list=bays.map(r=>fitLab(k,walls,r,H,l,training));
      const gear=builder();
      for(const r of list)if(r.equipped)equipLab(id,r,gear,walls);
      const mesh=k.finish();
      mesh.position.y=l*H;
      mesh.visible=openCourt;
      root.add(mesh);
      const fixtures=gear.finish();
      if(fixtures.children.length){
        fixtures.name=item.name+' · '+(l+1)+'层实训设备';
        fixtures.visible=false;
        mesh.add(fixtures);
      }
      fits.set(key,{mesh,walls,list,fixtures});
    }
    return fits.get(key);
  }
  const parking=[];
  if(talent)cycleDeck(root,bounds,housing,H,parking);
  const roomsAt=housing?.roomsAt;
  const partitionsByLevel=housing?.partitions??[];
  if(roomsAt&&!academic){
    const shared=new Map();
    for(let l=1;l<levels;l++){
      const list=roomsAt(l);
      if(!shared.has(list))shared.set(list,partitions(list,H));
      const {model,blocks}=shared.get(list);
      const floor=model.clone();
      floor.name=item.name+' · '+(l+1)+'层隔墙';
      floor.position.y=l*H;
      root.add(floor);
      partitionsByLevel[l]=blocks;
    }
  }
  const oldSkin=cluster?builder():null;
  const oldBalconies=[];
  if(lab)for(let l=0;l<levels;l++)labFloor(l);
  else if(!gym&&!food&&!roomsAt)rooms.forEach((r,i)=>furnish(kit.box,residence?bedrooms:blocks,r,H,kind(i),oldSkin));
  if(training){
    for(const r of labFloor(0).list.filter(r=>r.equipped)){
      item.rooms.push({label:r.kind,position:[r.x,r.z+1.45*r.dir],yaw:r.dir>0?Math.PI:0});
    }
  }
  const repeated=kit.finish();
  const balcony=cluster?oldSkin.finish():null;
  const atrium=lib||gym;
  const upperBlocks=[],upperKit=builder();
  const extra=academic||talent||residence||food||lab||atrium||levels===1?[]:bays(reserve,moduleWidth);
  extra.forEach((r,i)=>furnish(upperKit.box,upperBlocks,r,H,kind(i)));
  const upper=upperKit.finish();
  upper.position.y=entry===0?H:0;
  if(!residence)root.add(upper);
  // Reuse one fitted floor while walking. Stair flights and landings
  // are permanent so looking into the stairwell shows adjacent levels.
  if(!residence)root.add(repeated);
  if(food)item.diningContents=[repeated];
  if(residence)repeated.visible=false;
  // The dining hall is visible through its entrances even from outside.
  if(food||residence&&!roomsAt)for(let l=1;l<levels;l++){
    const floor=repeated.clone();
    floor.visible=true;
    floor.position.y=l*H;
    root.add(floor);
    if(food)item.diningContents.push(floor);
    if(balcony){
      const outer=balcony.clone();
      outer.position.y=l*H;
      oldBalconies.push(outer);
      root.add(outer);
    }
    if(residence&&extra.length&&l!==entry){
      const infill=upper.clone();
      infill.position.y=l*H;
      root.add(infill);
    }
  }
  const frame=builder(),lining=residence?builder():null;
  let box=frame.box;
  const courts=main.slice(1);
  const inGarden=(a,b)=>courts.some(ring=>pointInRing(a,b,ring)||distanceToRing(a,b,ring)<.001);
  const garden=[];
  if(id===7)root.add(trainingCourt(p,levels,H,garden));
  else for(const ring of courts){
    const {minX,maxX,minZ,maxZ,cx,cz}=ringBounds(ring);
    const shape=new T.Shape(ring.map(([x,z])=>new T.Vector2(x,-z)));
    const pad=new T.Mesh(new T.ShapeGeometry(shape),slab);
    pad.rotation.x=-Math.PI/2;
    pad.name=item.name+' · 开放中庭';
    root.add(pad);
    const plants=planting();
    // Short, staggered planting beds, away from the centre and the reading corner.
    for(const x of [minX+2.8,maxX-2.8])for(const z of [minZ+2.2,maxZ-2.2]){
      if(!pointInRing(x,z,ring)||Math.abs(x-cx)<2||Math.abs(z-cz)<1.6)continue;
      box(x,.07,z,2.8,.14,1.12,0x8b806c);
      garden.push([x,z,1.4,.56]);
      for(const dx of [-.88,0,.88])plants.bush(x+dx,.46,z,.94,.64,.95,0x487548);
    }
    plants.finish(root);
    if(!openCourt&&!lib)continue;
    for(let i=1;i<ring.length;i++){
      const [a,b]=ring[i-1],[c,d]=ring[i],n=Math.ceil(Math.hypot(c-a,d-b)/1.65);
      if(training){
        const spans=Math.ceil(n/4)|1;
        for(let j=0;j<spans;j++){
          const x=a+(c-a)*j/spans,z=b+(d-b)*j/spans;
          box(x,levels*H/2,z,.38,levels*H,.38,wall);
          garden.push([x,z,.19,.19]);
        }
      }
      for(let l=1;l<levels;l++){
        for(const h of [.12,.58,1.1])box((a+c)/2,l*H+h,(b+d)/2,Math.abs(c-a)+.08,h===.12?.24:.07,Math.abs(d-b)+.08,h===.12?wall:steel);
        for(let j=0;j<n;j++)box(a+(c-a)*j/n,l*H+.55,b+(d-b)*j/n,.07,1.1,.07,steel);
      }
    }
  }
  for(const stair of flights){
    const {x:a,z:b,dir=1,half=2}=stair;
    const hand=stair.mirrored?-1:1;
    // Only the open rail lines block movement. No independent stair shell.
    for(const s of [-1,1])blocks.push([a+half*s,b+dir*end/2,.04,end/2]);
    blocks.push([a,b+dir*end,half,.04],[a,b+dir*run/2,.06,run/2]);
    for(let l=0;l<levels;l++){
      const y=l*H;
      stairRails(box,{x:a,z:b,dir,half,run,end,H,y,hand,first:l===0,last:l===levels-1});
      if(l===levels-1)break;
      box(a,y+H/2-.09,b+dir*(run+end)/2,2*half,.18,end-run,0xc7c6bf);
      for(let i=0;i<N;i++)for(const s of [-1,1]){
        const top=y+(s*hand<0?i+1:2*N-i)*H/(2*N),v=b+dir*(i+.5)*run/N;
        box(a+s*half/2,top-.15,v,half,.3,run/N,0xd2cabc);
        box(a+s*half/2,top+.004,v,half-.02,.01,.04,steel);
      }
    }
  }
  const edges=[];
  for(const ring of main)for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    edges.push([(a+c)/2,(b+d)/2,Math.abs(c-a)/2,Math.abs(d-b)/2]);
  }
  const outerEdges=edges.slice(0,main[0].length-1);
  // Line the shell and atrium walls from inside, leaving the original
  // furnished lobby and its exits open at entrance height.
  const oldFood=food?builder():null;
  if(food){
    box=oldFood.box;
    box(bounds.cx,H*levels/2,bounds.maxZ-.12,bounds.maxX-bounds.minX,H*levels,.16,white);
  }
  if(training)root.add(trainingFacade(p,levels,H));
  else if(openCourt||food){
    const ring=main[0];
    for(let i=1;i<ring.length;i++){
      const [a,b]=ring[i-1],[c,d]=ring[i],vertical=a===c;
      const lo=vertical?Math.min(b,d):Math.min(a,c),hi=vertical?Math.max(b,d):Math.max(a,c);
      const door=vertical?p.z:p.x;
      const entrance=Math.abs(p.outward(a,b))<.01&&Math.abs(p.outward(c,d))<.01&&door>lo&&door<hi;
      if(food&&!vertical&&b===bounds.maxZ)continue; // Solid kitchen wall.
      function spans(l){
        if(!food)return entrance&&!l?[[lo,door-p.w],[door+p.w,hi]]:[[lo,hi]];
        const doors=(l===entry?[p]:l===0?p.doors:[])
          .filter(g=>Math.abs(g.outward(a,b))<.01&&Math.abs(g.outward(c,d))<.01)
          .map(g=>vertical?g.z:g.x).sort((u,v)=>u-v);
        const result=[];
        let start=lo;
        for(const center of doors){
          result.push([start,center-1.68]);
          start=center+1.68;
        }
        return [...result,[start,hi]];
      }
      for(let l=0;l<levels;l++)for(const [start,end] of spans(l)){
        const len=end-start,n=Math.ceil(len/1.55);
        const panel=(u,y,w,h,t,color,mat)=>box(vertical?a:u,l*H+y,vertical?u:b,vertical?t:w,h,vertical?w:t,color,mat);
        const mid=(start+end)/2;
        panel(mid,.46,len,.92,.22,wall);
        panel(mid,(H+3.1)/2,len,H-3.1,.22,wall);
        panel(mid,2.01,len,2.18,.035,white,glass);
        for(const y of [.92,2.54,3.1])panel(mid,y,len,.06,.15,facade.frame);
        for(let j=0;j<=n;j++)panel(start+j*len/n,2.01,j%3?.055:.14,2.18,.14,facade.frame);
      }
    }
  }
  if(p.glassSample)root.add(sampleWindows(bounds,levels,H,p));
  if(residence)box=lining.box;
  if(!p.glassSample&&!cluster&&!food&&!openCourt)for(const polygon of outline)for(const ring of polygon)for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    const u=(a+c)/2,v=(b+d)/2;
    if(academic){
      // Match both the through doors and the upper facade lining.
      const vertical=a===c;
      const panel=(start,end,bottom)=>{
        if(end<=start)return;
        const mid=(start+end)/2,h=levels*H-bottom;
        box(vertical?u+.05*Math.sign(bounds.cx-u):mid,bottom+h/2,
          vertical?mid:v+.05*Math.sign(bounds.cz-v),vertical?.08:end-start,h,vertical?end-start:.08,wall);
      };
      let start=vertical?bounds.minZ:bounds.minX;
      const doors=u===bounds.minX?p.doors:v===bounds.maxZ?[p]:[];
      for(const door of doors){
        const center=vertical?door.z:door.x,gap=door.gap??1.68;
        panel(start,center-gap,0);
        panel(center-gap,center+gap,2.92);
        start=center+gap;
      }
      panel(start,vertical?bounds.maxZ:bounds.maxX,0);
      continue;
    }
    if(talent){
      // Keep the lining behind the window texture on the outer shell.
      const dx=a===c?.05*Math.sign(bounds.cx-u):0;
      const dz=b===d?.05*Math.sign(bounds.cz-v):0;
      box(u+dx,(levels+1)*H/2,v+dz,dx?.08:Math.abs(c-a)-.02,(levels-1)*H,dz?.08:Math.abs(d-b)-.02,wall);
      continue;
    }
    if(gym&&Math.abs(u-x)<.01)continue; // Open gallery facing the badminton hall.
    if(courts.some(r=>distanceToRing(u,v,r)<.01))continue;
    const side=lib?Math.abs(u-x)<=30.01&&v>=z-24.01:
      !gym&&Math.abs(p.across(u,v))<=p.w+.01&&p.outward(u,v)>=-p.d-.01;
    const w=Math.abs(c-a)+.06,depth=Math.abs(d-b)+.06;
    if(p.passage&&Math.abs(v-p.passage.z)<.01&&Math.abs(u-p.passage.x)<w/2){
      const cx=p.passage.x;
      for(const [lo,hi] of [[u-w/2,cx-1.68],[cx+1.68,u+w/2]])box((lo+hi)/2,1.46,v,hi-lo,2.92,depth,wall);
      box(u,(H*levels+2.92)/2,v,w,H*levels-2.92,depth,wall);
      continue;
    }
    if(!side||p.indirect)box(u,H*levels/2,v,w,H*levels,depth,wall);
    else{
      if(!atrium)continue;
      if(entry)box(u,H*entry/2,v,w,H*entry,depth,wall);
      const start=entry*H+(lib?3:p.height);
      if(start<H*levels)box(u,(H*levels+start)/2,v,w,H*levels-start,depth,wall);
    }
  }
  if(residence&&!roomsAt){
    box=frame.box;
    for(const r of rooms){
      box(r.x,H-.28,r.z+(r.dir??1)*r.d/2,2.4,.08,.21,white,lit);
      box(r.x,H-.18,r.z+(r.dir??1)*r.d/2,r.w,.12,.35,wall);
    }
  }
  if(cluster){
    box=lining.box;
    for(const [u,v,w,d] of edges){
      if(id===11&&(d>5||Math.abs(v-rooms[0].outer)<.02&&!d)){
        const span=2*(w||d);
        box(u,.16,v,w?span:.36,.32,d?span:.36,0xbcbab0);
        box(u,H-.19,v,w?span:.42,.38,d?span:.42,white);
        if(d){
          const n=Math.ceil(span/3.5);
          wire(box,u,v,span,true,H-.35);
          for(let j=0;j<=n;j++)box(u,H/2,v-d+j*span/n,.42,H,.38,white);
        }
      }
      if(d||!w)continue;
      const joint=p.links.find(g=>Math.abs(g.z-v)<.02&&Math.abs(g.x-u)<=w);
      if(joint){
        for(const [lo,hi] of [[u-w,joint.x-1.68],[joint.x+1.68,u+w]]){
          if(hi>lo)box((lo+hi)/2,H*levels/2,v,hi-lo,H*levels,.12,wall);
        }
        continue;
      }
      const outer=Math.abs(v-rooms[0].outer)<.02;
      if(outer){
        // Fill the ends between balcony bays and the gables, not the openings.
        const bays=rooms.filter(r=>Math.abs(r.x-u)<=w).sort((a,b)=>a.x-b.x);
        let start=u-w;
        for(const r of [...bays,{x:u+w,w:0}]){
          const stop=r.x-r.w/2;
          if(stop-start>.08){
            const mid=(start+stop)/2;
            wire(box,mid,v,stop-start);
            for(let l=1;l<levels;l++){
              box(mid,l*H+.014,v,stop-start,.5,.22,facade.brick);
              box(mid,l*H+1.13,v,stop-start,.075,.09,steel);
            }
          }
          start=r.x+r.w/2;
        }
        for(const r of rooms){
          if(r.x<u-w||r.x>u+w)continue;
          for(const s of [-1,1])box(r.x+s*(r.w/2-.09),H/2,v,.2,H,.38,wall);
          wire(box,r.x,v,r.w-.36,false,H-.18);
        }
        continue;
      }
      for(let l=0;l<levels;l++){
        box(u,l*H+.13,v,2*w,.26,.14,wall);
        for(const h of [.61,1.13])box(u,l*H+h,v,2*w,.07,.08,steel);
        for(let j=0;j<2*w;j+=1.45)box(u-w+j,l*H+.57,v,.065,1.14,.065,steel);
      }
    }
    for(const [u,v,len] of ({11:[[61.4,-212,7],[122.6,-212,7]],12:[[61.4,-204.7,7],[122.6,-204.7,7]],13:[[167.5,-183,6]],14:[[114.75,-179.7,12],[123,-179.7,12],[167.5,-176,6]]})[id]){
      wire(frame.box,u,v,len,true);
      blocks.push([u,v,.03,len/2]);
    }
  }
  if(food){
    for(const door of [p,...p.doors]){
      const y=door.deck-ground;
      for(const s of [-1,1]){
        const [u,v]=door.at(s*1.68,0);
        box(u,y+1.46,v,.16,2.92,.16,steel);
      }
      box(door.x,y+3,door.z,3.55,.18,.34,steel,undefined,0,door.yaw);
      box(door.x,y+(H+3.09)/2,door.z,3.36,H-3.09,.22,wall,undefined,0,door.yaw);
    }
    box=frame.box;
    const {minX:a,maxZ:b}=bounds;
    box(a-5,-.08,b-1,10,.16,5,wall);
    box(a-5,3.88,b-1,10,.2,5,wall);
    for(const v of [b-3.5,b+1.5])box(a-5,1.9,v,10,3.8,.14,wall);
    box(a-10,1.9,b-1,.14,3.8,5,wall);
    box(a-5,.47,b+.7,6,.94,1,steel);
    for(let i=0;i<5;i++)box(a-7+i,.95,b+.7,.85,.04,.7,0x394652);
  }else if(!academic&&!talent&&!atrium&&!openCourt&&!p.indirect){
    const [a,b]=p.at(0,0);
    for(let l=0;l<levels;l++)if(l!==entry){
      box(a,(l+.5)*H,b,p.nz?2*p.w:.08,H,p.nz?.08:2*p.w,wall);
    }
  }
  const path=r=>r.map(([a,b])=>new T.Vector2(a,-b));
  const slabs=new Map();
  for(let l=0;l<levels;l++){
    const boundary=atrium||l===entry?outline:[main];
    const key=Number(boundary===outline);
    for(const ceiling of [false,true]){
      const cut=slots.length&&(ceiling||l>0);
      const cacheKey=key*2+Number(!!cut);
      if(!slabs.has(cacheKey)){
        const polys=cut?clip.difference(boundary,...slots):boundary;
        const shapes=polys.map(poly=>{
          const shape=new T.Shape(path(poly[0]));
          shape.holes=poly.slice(1).map(r=>new T.Path(path(r)));
          return shape;
        });
        slabs.set(cacheKey,new T.ShapeGeometry(shapes));
      }
      const floor=new T.Mesh(slabs.get(cacheKey),training?trainingFinish(id,ceiling):food?(ceiling?foodCeiling:diningTile()):slab);
      floor.rotation.x=-Math.PI/2;
      floor.position.y=l*H+(ceiling?H-.16:0);
      root.add(floor);
    }
  }
  if(residence){
    const walls=lining.finish();
    root.add(walls);
    p.exterior=active=>{
      walls.visible=!active;
      for(const balcony of oldBalconies)balcony.visible=!active;
      root.visible=true;
    };
  }
  if(food){
    const skin=oldFood.finish();
    root.add(skin);
    item.diningLegacy=[...item.group.children.filter(node=>node!==root),skin];
  }
  root.add(frame.finish());
  root.position.y=ground-base;
  // These buildings use the floor meshes as their exterior facade.
  const permanent=academic||talent||gym||food||openCourt||!!cluster;
  root.visible=permanent;
  const index=y=>Number.isFinite(y)?clamp(Math.round((y-ground)/H),levels-1):entry;
  const near=(a,b)=>a>=bounds.minX-(food?11:1)&&a<=bounds.maxX+1&&b>=bounds.minZ-1&&b<=bounds.maxZ+(food?2:1);
  const inside=(a,b)=>pointInPolygon(a,b,main);
  const reserved=(a,b)=>reserve.some(r=>pointInPolygon(a,b,r));
  function stairs(a,b,y){
    const stair=flights.find(s=>{
      const t=(b-s.z)*(s.dir??1);
      return Math.abs(a-s.x)<=(s.half??2)&&t>=0&&t<=end;
    });
    if(!stair)return;
    const t=(b-stair.z)*(stair.dir??1);
    const n=Math.min(N,Math.ceil(t*N/run));
    const ascending=stair.mirrored?a>stair.x:a<stair.x;
    const rise=(ascending?n:2*N-n)*H/(2*N);
    return ground+rise+H*clamp(Math.round(((Number.isFinite(y)?y:deck)-ground-rise)/H),levels-2);
  }
  const annex=(a,b)=>food&&a<bounds.minX&&a>=bounds.minX-10&&b>=bounds.maxZ-3.5&&b<=bounds.maxZ+1.5;
  function floor(a,b,y){
    if(gym&&p.outward(a,b)>0&&p.across(a,b)<p.corner)return hall.floor(a,b,y);
    if(near(a,b)&&inGarden(a,b))return ground;
    if(id===7&&b>=p.z)return approach(p,a,b);
    if(annex(a,b))return ground;
    if(food&&index(y)===0&&p.doors.some(d=>Math.abs(d.across(a,b))<1.65&&Math.abs(d.outward(a,b))<.3))return ground;
    if(!near(a,b))return academic?hall.floor(a,b):undefined;
    if(index(y)===entry){
      const old=hall?.floor(a,b,y);
      if(old!=null)return old;
    }
    if(inside(a,b)&&((!atrium&&index(y)!==entry)||!reserved(a,b)))return stairs(a,b,y)??ground+index(y)*H;
  }
  const hits=(list,a,b,r)=>list.some(([u,v,w,d])=>Math.abs(a-u)<w+r&&Math.abs(b-v)<d+r);
  return {buildingId:id,dormId:residence?id:null,trainingId:training?id:null,rooms,roomsAt:lab?l=>labFloor(l).list:roomsAt,stair,flights,levels,ground,H,floor,
    blocked(a,b,r,y){
      if(!near(a,b))return false;
      const first=index(y)===entry;
      if(gym&&!first&&p.across(a,b)>=p.corner&&p.across(a,b)<=p.right&&Math.abs(p.outward(a,b))<r+.12)return true;
      if(annex(a,b))return a<bounds.minX-10+r||Math.abs(b-bounds.maxZ+1)>2.5-r||Math.abs(a-bounds.minX+5)<3+r&&b>bounds.maxZ+.2-r;
      if(!food&&first&&hall?.blocked(a,b,r,y))return true;
      const opening=!p.indirect&&first&&(lib?Math.abs(a-x)<2.55-r&&Math.abs(b-z)<1:
        Math.abs(p.across(a,b))<1.62-r&&Math.abs(p.outward(a,b))<1);
      const court=first&&p.court&&Math.abs(p.across(a,b))<1.5-r&&Math.abs(p.outward(a,b)+p.d)<1;
      const lower=(food||academic)&&index(y)===0&&p.doors.some(d=>Math.abs(d.across(a,b))<(d.gap??1.62)-r&&Math.abs(d.outward(a,b))<1);
      const port=p.activeLinks?.some(([x,z,nx,nz])=>
        Math.abs((a-x)*nx+(b-z)*nz)<1 && Math.abs((a-x)*nz-(b-z)*nx)<1.64-r);
      const link=port||cluster&&p.links.some(d=>Math.abs(d.across(a,b))<1.65-r&&Math.abs(d.outward(a,b))<1);
      const sharedPass=p.shared&&first&&Math.abs(b-z)<1&&a>x+.5&&a<x+p.d-.5;
      const passage=first&&p.passage&&Math.abs(a-p.passage.x)<1.68-r&&Math.abs(b-p.passage.z)<1;
      const atGrade=index(y)===0;
      if(talent&&atGrade&&hits(parking,a,b,r))return true;
      if(atGrade&&hits(garden,a,b,r))return true;
      if(!(talent&&atGrade)&&!passage&&!sharedPass&&!link&&!lower&&!opening&&!court&&hits(atGrade?outerEdges:edges,a,b,r))return true;
      if(!inside(a,b))return !atGrade&&inGarden(a,b);
      if(!first&&(atrium?reserved(a,b):hits(upperBlocks,a,b,r)))return true;
      const step=stairs(a,b,y);
      if(step!=null&&Number.isFinite(y)&&Math.abs(step-y)>.38)return true;
      return hits(blocks,a,b,r)||(academic&&hits(partitionsByLevel[index(y)]??[],a,b,r))||((residence||talent)&&index(y)>0&&hits(partitionsByLevel[index(y)]??bedrooms,a,b,r))||!!lab&&hits(labFloor(index(y)).walls,a,b,r);
    },
    ceiling(a,b,y){
      if(!near(a,b))return Infinity;
      if(inGarden(a,b))return Infinity;
      if(index(y)===entry&&hall?.floor(a,b,y)!=null)return hall.ceiling(a,b,y);
      const h=floor(a,b,y);
      return h==null?Infinity:h+H-.16;
    },
    update(pos,y){
      const scan=p.gate?.update(pos,y);
      const nearby=residence&&pos&&pos.x>=bounds.minX-18&&pos.x<=bounds.maxX+18&&
        pos.z>=bounds.minZ-18&&pos.z<=bounds.maxZ+18;
      root.visible=!!p.activeLinks||permanent||!!nearby||!!pos&&near(pos.x,pos.z);
      if(training){
        const active=pos&&near(pos.x,pos.z)?index(y):-1;
        for(const [l,f] of fits)f.fixtures.visible=l===active;
      }
      if(!pos||!root.visible)return '';
      const l=index(y);
      if(lab&&!openCourt){
        const current=labFloor(l);
        for(const f of fits.values())f.mesh.visible=f===current;
        current.mesh.position.y=l*H;
      }
      upper.visible=l!==entry;
      if(!food&&!residence)repeated.position.y=l*H;
      if(scan)return item.name+' · '+scan;
      if(talent&&!l&&inside(pos.x,pos.z))return item.name+' · 一楼 · '+(stairs(pos.x,pos.z,y)!=null?'楼梯间':'架空停车层');
      if(residence&&!l&&inside(pos.x,pos.z))return item.name+' · 一楼 · '+(stairs(pos.x,pos.z,y)!=null?'楼梯间':'风雨走廊');
      upper.position.y=l===entry?(entry===0?H:0):l*H;
      if(food){
        if(annex(pos.x,pos.z))return '第二食堂 · 洗碗间';
        if(!inside(pos.x,pos.z))return '';
        const room=rooms.find(r=>Math.abs(pos.x-r.x)<r.w/2&&pos.z>=r.z);
        const zone=room?.name??(stairs(pos.x,pos.z,y)!=null?'楼梯间':pos.z>dining.front-3?'打饭窗口':'用餐区');
        return '第二食堂 · '+(l+1)+' 层 · '+zone;
      }
      if(l===entry){
        const label=hall?.update(pos,y);
        if(label)return label;
      }
      if(inGarden(pos.x,pos.z))return item.name+' · 中庭';
      if(!inside(pos.x,pos.z))return '';
      if(lab){
        const room=labFloor(l).list.find(r=>Math.abs(pos.x-r.x)<r.w/2&&(pos.z-r.z)*r.dir>=0&&(pos.z-r.z)*r.dir<r.d);
        return item.name+' · '+(l+1)+' 层 · '+(room?.kind??(stairs(pos.x,pos.z,y)!=null?'楼梯间':'走廊'));
      }
      if(academic){
        const room=roomsAt(l).find(r=>(pos.x-r.door)*r.side>=0&&Math.abs(pos.z-r.z)<r.w/2);
        const zone=room?.label??(stairs(pos.x,pos.z,y)!=null?'楼梯间':l===0?'门厅':l<3?'公共走廊':'开放空间');
        return item.name+' · '+(l+1)+' 层 · '+zone;
      }
      if(roomsAt){
        const i=roomsAt(l).findIndex(r=>Math.abs(pos.x-r.x)<r.w/2&&(pos.z-r.z)*r.dir>=0&&(pos.z-r.z)*r.dir<r.d);
        const zone=i>=0?(talent?'住房 ':'寝室 ')+(i+1):stairs(pos.x,pos.z,y)!=null?'楼梯间':'公共走廊';
        return item.name+' · '+(l+1)+' 层 · '+zone;
      }
      const i=(l!==entry&&reserved(pos.x,pos.z)?extra:rooms).findIndex(r=>Math.abs(pos.x-r.x)<r.w/2&&(pos.z-r.z)*(r.dir??1)>=0&&(pos.z-r.z)*(r.dir??1)<r.d);
      if(residence&&i>=0)return `${item.name} · ${l+1}${String(i+1).padStart(2,'0')} 室`;
      return item.name+' · '+(l+1)+' 层 · '+(i>=0?kind(i):stairs(pos.x,pos.z,y)!=null?'楼梯间':'走廊');
    }
  };
}
