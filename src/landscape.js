import {portal,besidePortal,floweringPaths,springStone,banks} from './south-garden.js';
import {westLakeId} from './west-lake.js';
import {builder} from './indoor-kit.js';
import {streetLamp,shelter,scooter} from './street-kit.js';
import {streetFinish} from './paving.js';
import {equipment,stand,sportType} from './sports.js';
import { oldPlazaLayer } from './wisdom-plaza.js';
import { buildRear } from './library-rear.js';
import { buildSquare } from './entry-square.js';
import { terraceHeight } from './terraces.js';
import { buildMainGate } from './entrance.js';
import { gate, eastGate, statue, track, lakePlaza, busStop, local } from './survey.js';
import * as THREE from 'three';
import { distanceToRing, pointInPolygon, polygonRings, ringBounds, ringToLocal } from './geo.js';
import { sign } from './architecture.js';

const cream = '#fffaec';
function randomSource(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

function paintSurface(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function grain(ctx,w,h,n){
  // Repeat just the fine aggregate. Field lines and stripes stay full size.
  const tile=document.createElement('canvas');
  tile.width=tile.height=256;
  const noise=tile.getContext('2d');
  const rand=randomSource(37);
  const count=Math.round(n*tile.width*tile.height/(w*h));
  for(let j=0;j<count;j++){
    noise.fillStyle=rand()<.5?'#ffffff20':'#301d1928';
    noise.fillRect(rand()*tile.width,rand()*tile.height,1+rand()*2,1+rand()*2);
  }
  ctx.fillStyle=ctx.createPattern(tile,'repeat');
  ctx.fillRect(0,0,w,h);
}
function stadium(c){
  c.fillStyle='#ad4840';c.fillRect(0,0,2048,4096);
  grain(c,2048,4096,320000);
  c.translate(1024,2048);c.scale(2048/93.41,4096/179.86);
  c.strokeStyle=cream;c.fillStyle=cream;c.lineWidth=.063;
  for(let i=0;i<=8;i++){
    const r=33.65+i*1.22;
    c.beginPath();c.arc(0,-39.4,r,Math.PI,2*Math.PI);c.arc(0,39.4,r,0,Math.PI);
    c.closePath();c.stroke();
    if(i===8)break;
    c.fillRect(r,37.8,1.22,.09);
    c.fillRect(r,36-i*7.66,1.22,.07);
    c.font='bold 1px sans-serif';c.fillText(String(i+1),r+.27,39);
  }
}
function field(c){
  for(let i=0;i<24;i++){
    c.fillStyle=i%2?'#759d4c':'#80a754';c.fillRect(0,i*86,1024,86);
  }
  grain(c,1024,2048,135000);
  c.translate(512,1024);c.scale(1024/65.55,2048/144.36);
  c.strokeStyle=cream;c.fillStyle=cream;c.lineWidth=.13;
  c.strokeRect(-30,-52,60,104);c.fillRect(-30,0,60,.13);
  c.beginPath();c.arc(0,0,9.15,0,2*Math.PI);c.stroke();
  for(const s of [-1,1]){
    c.save();c.scale(1,s);
    c.strokeRect(-20.16,-52,40.32,16.5);c.strokeRect(-9.16,-52,18.32,5.5);
    c.beginPath();c.arc(0,-41,.17,0,2*Math.PI);c.fill();
    c.beginPath();c.arc(0,-41,9.15,.645,Math.PI-.645);c.stroke();c.restore();
  }
}
function court(c,type){
  const tennis=type==='tennis',volley=type==='volley';
  c.fillStyle=tennis?'#488972':volley?'#bd564e':type==='courtBlue'?'#477ea1':'#32835f';
  c.fillRect(0,0,768,1280);
  grain(c,768,1280,50000);
  c.translate(384,640);c.scale(768/(tennis?20.965:15.9),1280/(tennis?38:25));
  c.strokeStyle=cream;c.lineWidth=.066;
  const w=tennis?5.485:volley?4.5:7.15,d=tennis?11.885:volley?9:11.625;
  if(tennis||volley){
    c.fillStyle=tennis?'#5289ad':'#568866';c.fillRect(-w,-d,w*2,d*2);
    if(tennis){
      c.strokeRect(-4.115,-d,8.23,2*d);c.strokeRect(-4.115,-6.4,8.23,12.8);
      c.strokeRect(0,-6.4,0,12.8);
    }else c.strokeRect(-w,-3,w*2,6);
  }else{
    c.beginPath();c.arc(0,0,1.8,0,2*Math.PI);c.stroke();
    for(let i=0;i<2;i++){
      c.scale(1,-1);c.fillStyle='#be544b';c.fillRect(-2.45,-d,4.9,5.8);
      c.strokeRect(-2.45,-d,4.9,5.8);
      c.beginPath();c.arc(0,5.8-d,1.8,0,2*Math.PI);c.stroke();
      c.beginPath();c.moveTo(6.6,-d);c.arc(0,1.575-d,6.75,.211,Math.PI-.211);
      c.lineTo(-6.6,-d);c.stroke();
    }
  }
  c.strokeRect(-w,-d,2*w,2*d);c.strokeRect(-w,0,2*w,0);
}

export function surfaces() {
  const maps = new Map();
  return (geometry, type, bounds) => {
    const recipes = {
      ...Object.fromEntries(['courtGreen','courtBlue','tennis','volley'].map(t=>[t,[768,1280,c=>court(c,t)]])),
      field: [1024,2048,field],
      track: [2048,4096,stadium],
      sports: [512,512,c=>{c.fillStyle='#bb534c';c.fillRect(0,0,512,512);grain(c,512,512,24000)}],
      trailBrick: [256,256,ctx=>{
        ctx.fillStyle='#916253';ctx.fillRect(0,0,256,256);
        for(let j=0;j<16;j++)for(let i=-1;i<8;i++){
          ctx.fillStyle=['#cd8874','#c78370','#d48d74'][(i+2*j+3)%3];
          ctx.fillRect(i*32+(j%2)*16,16*j,31,15);
        }
      }],
      steppingStone: [256,256,ctx=>{
        ctx.fillStyle='#858968';ctx.fillRect(0,0,256,256);
        ctx.fillStyle='#d8cfb6';
        for(let i=0;i<6;i++)ctx.fillRect(2,256*i/6+3,252,36);
      }],
      clay: [256,256,ctx=>{
        ctx.fillStyle='#cca892';
        ctx.fillRect(0,0,256,256);
        ctx.strokeStyle='#886a57';
        ctx.lineWidth=1.25;
        for(let i=0;i<16;i++)for(let j=0;j<16;j++)ctx.strokeRect(i*16,j*16,16,16);
        ctx.lineWidth=7;
        ctx.strokeRect(0,0,256,256);
      }],
      gateConcrete: [512,512,ctx=>{
        ctx.fillStyle='#858380';ctx.fillRect(0,0,512,512);
        for(let j=0;j<4;j++)for(let i=0;i<4;i++){
          ctx.fillStyle=['#c7c5be','#c6c3bd','#c9c7c1'][(i*j+i+j)%3];
          ctx.fillRect(i*128+1,j*128+1,127,127);
        }
        let n=376;
        const noise=()=>((n=Math.imul(1664525,n)+1013904223>>>0)/4294967296);
        for(let j=0;j<49000;j++){
          ctx.fillStyle=j%2?'#413b3433':'#ffffff55';
          ctx.fillRect(512*noise(),512*noise(),1.4,1.3);
        }
      }],
      gateStone: [256,256,ctx=>{
        ctx.fillStyle='#999d9e';
        ctx.fillRect(0,0,256,256);
        for(let row=0;row<8;row++)for(let col=0;col<4;col++){
          ctx.fillStyle=['#c6c7c5','#c1c3c2','#c9cac8','#c4c6c6'][(row*7+col*3+row*col)%4];
          ctx.fillRect(col*64,row*32,63,31);
          for(let i=0;i<96;i++){
            ctx.fillStyle=i%2?'#ffffff32':'#363c4024';
            ctx.fillRect(col*64+(i*37+row*11)%63,row*32+(i*i*7+col*13+i)%31,1,1);
          }
        }
      }],
      road:streetFinish('road'),
      concrete:streetFinish('concrete'),
      pavers:streetFinish('pavers'),
      sidewalk: [256,256,ctx=>{
        ctx.fillStyle='#ae8171';
        ctx.fillRect(0,0,256,256);
        ctx.fillStyle='#dfb578';
        ctx.fillRect(0,118,256,20);
        ctx.strokeStyle='#835f53';
        ctx.lineWidth=1;
        for(let i=0;i<8;i++)for(let j=0;j<8;j++)ctx.strokeRect(32*i,32*j,32,32);
        ctx.fillStyle='#e4cfac';
        for(const y of [0,250])ctx.fillRect(0,y,256,6);
      }],
      square: [128,128,ctx=>{
        ctx.fillStyle='#dce1e2';
        ctx.fillRect(0,0,128,128);
        ctx.strokeStyle='#ad6252';
        ctx.lineWidth=10;
        ctx.strokeRect(0,0,128,128);
      }],
      plaza: [128,128,ctx=>{
        ctx.fillStyle = '#ebdfcb';
        ctx.fillRect(0,0,128,128);
        ctx.strokeStyle = '#c39581';
        ctx.lineWidth = 6;
        ctx.strokeRect(0,0,128,128);
      }],
      water: [512,512,ctx=>{
        const rng = randomSource(2004);
        const gradient = ctx.createLinearGradient(0,0,220,512);
        gradient.addColorStop(0,'#429aa4');
        gradient.addColorStop(1,'#67c7bd');
        ctx.fillStyle = gradient;
        ctx.fillRect(0,0,512,512);
        ctx.fillStyle = '#edffff60';
        for (let i=0; i<850; i++) ctx.fillRect(rng()*512,rng()*512,rng()*13+1,1.1);
      }],
    };
    if (!recipes[type]) return null;
    if (!maps.has(type)) {
      const map = paintSurface(...recipes[type]);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      maps.set(type,map);
    }
    const { minX,minZ,maxX,maxZ } = bounds;
    const { uv,position } = geometry.attributes;
    const repeat = type==='tennis' ? 4 : 1;
    for (let i=0; i<uv.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      if(type==='road')uv.setXY(i,x/4,z/4);
      else if(type==='concrete')uv.setXY(i,x/7.2,z/7.2);
      else if(type==='sports')uv.setXY(i,x/8,z/8);
      else if(type==='gateConcrete')uv.setXY(i,x/14,z/14);
      else if(type==='gateStone')uv.setXY(i,x/4,z/4);
      else if(type==='pavers') uv.setXY(i,x/3.6,z/3.6);
      else if(type==='trailBrick') uv.setXY(i,x/2.4,z/2.4);
      else if(type==='steppingStone') uv.setXY(i,x/2,z/3.3);
      else if(type==='clay')uv.setXY(i,x/3.4,z/3.4);
      else if(type==='sidewalk') uv.setXY(i,x/5,(z-minZ)/(maxZ-minZ));
      else if(type==='square') uv.setXY(i,(x-bounds.cx)/2.75+.5,(z-bounds.cz)/2.75+.5);
      else if (type==='plaza') uv.setXY(i,(x+z)/8,(x-z)/8);
      else uv.setXY(i,repeat*(x-minX)/(maxX-minX),(maxZ-z)/(maxZ-minZ));
    }
    return maps.get(type);
  };
}

export function landscape(geo, terrain, group, batch, obstacles, items=[]) {
  const entries=items.filter(i=>i.hall).map(i=>i.entrance);
  const schools=items.filter(i=>i.category==='school').sort((a,b)=>a.box.min.z-b.box.min.z);
  const yards=schools.slice(1,3).map((school,i)=>({
    minX:Math.min(schools[i].box.min.x,school.box.min.x),maxX:schools[i].box.max.x,
    minZ:schools[i].box.max.z,maxZ:school.box.min.z
  }));
  const clearEntry=(x,z)=>entries.some(([u,v])=>Math.abs(u-x)<4&&Math.abs(v-z)<4)||
    yards.some(b=>x>b.minX-1&&x<b.maxX+1&&z>b.minZ-1&&z<b.maxZ+1);
  const { box, post, crown } = batch;
  const raised=draw=>(x,y,z,...args)=>draw(x,y+terraceHeight(x,z),z,...args);
  const plantsKit=batch.garden;
  const site={box:raised(box),post:raised(post),crown:raised(plantsKit.bush)};
  const rng = randomSource(690);
  const blocks = [];
  const smallPaths=[],roads = [], crossings = [], paths=[], shores=new Map();
  let boundary;
  const addBarrier = (x,z,w,d) => obstacles.push([[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]]]);
  const line = (a,b,w,h,y,color) => {
    const dx=b[0]-a[0], dz=b[1]-a[1];
    const len=Math.hypot(dx,dz), n=Math.ceil(len/2);
    let start=terraceHeight(...a);
    for(let i=1;i<=n;i++){
      const end=terraceHeight(a[0]+dx*i/n,a[1]+dz*i/n);
      const t=(i-.5)/n;
      box(a[0]+dx*t,y+(start+end)/2,a[1]+dz*t,Math.hypot(len/n,end-start)+.05,h,w,
        color,Math.atan2(-dz,dx),0,Math.atan2(end-start,len/n));
      start=end;
    }
  };
  function tree(x,z,size,outer=false) {
    const y=outer?terrain.heightAtLocal(x,z):Math.max(terraceHeight(x,z),terrain.heightAtLocal(x,z));
    // Keep the existing layout RNG sequence independent of model complexity.
    rng();rng();
    if(!outer&&(clearEntry(x,z)||besidePortal(x,z)))return;
    plantsKit.tree(x,y,z,size);
    if(!outer)for(let i=0;i<4;i++){
      const u=x+.51*Math.sin(1.57*i),v=z+.51*Math.cos(1.57*i);
      plantsKit.grass(u,Math.max(terraceHeight(u,v),terrain.heightAtLocal(u,v)),v);
    }
  }
  function palm(x,z) {
    plantsKit.tree(x,Math.max(terraceHeight(x,z),terrain.heightAtLocal(x,z)),z,1,true);
  }
  const street=builder();
  const grade=(x,z)=>Math.max(terraceHeight(x,z),terrain.heightAtLocal(x,z));
  function lamp(x,z,yaw){
    streetLamp(street.box,x,grade(x,z),z,yaw);
  }

  const gear=equipment(group,addBarrier);
  for (const f of geo.features) {
    const { groundType:t, kind, id } = f.properties;
    if (!['building','ground','corridor','stairs'].includes(kind)) continue;
    for (const polygon of polygonRings(f.geometry)) {
      const rings = polygon.map(ringToLocal), r = rings[0];
      const bounds = ringBounds(r);
      if(['survey-ridge','survey-hill-path','survey-summit-library'].includes(id))paths.push(r);
      if(id==='ground-29'||id==='ground-30')shores.set(id,r);
      if (t === 'base') boundary = rings;
      else if (t !== 'green') blocks.push({rings:kind==='building'?[r]:rings,...bounds});
      // Surveyed footpaths use paired edges. Do not treat plaza polygons as lanes.
      if(t==='path'&&id.startsWith('survey-')&&r.length%2===1&&!f.properties.paving&&
         Math.hypot(r[0][0]-r.at(-2)[0],r[0][1]-r.at(-2)[1])<=4.6)smallPaths.push(r);
      if (t === 'road') roads.push({r,id,offCampus:f.properties.offCampus});
      if (['road','path','plaza','slope','apron'].includes(t)) crossings.push({r,rings,...bounds});
      if(id==='survey-rear-stair'||oldPlazaLayer(id)||id==='ground-60')continue;
      if(id==='survey-entry'){
        buildSquare(r,batch,group,obstacles);
        continue;
      }
      if(id==='survey-power-steps'||id==='survey-court-stairs'||id.startsWith('survey-entry-steps'))continue;
      // Stone facing closes the exposed sides of hillside paths.
      if(t==='slope'||(['path','plaza','apron','sports'].includes(t) &&
          bounds.maxX>-218 && bounds.minX<260 && bounds.minZ<65 && bounds.maxZ>-340)){
        const top=f.properties.paving === "road" ? .29 : {slope:.28,path:.25,plaza:.13,apron:.19,sports:.33}[t];
        for(const ring of rings)for(let i=1;i<ring.length;i++)
          line(ring[i-1],ring[i],.16,.9,top-.45,t==='slope'?'#ba9b7e':'#b8ac98');
      }
      if ((t === 'water' && id!==westLakeId && !shores.has(id)) || t === 'plazaSteps') {
        for (let i=1;i<r.length;i++) line(r[i-1],r[i],t==='water'?1.4:0.56,0.62,t==='water'?0.39:0.15,cream);
      }
      if(t==='courtGreen'||t==='courtBlue')gear.court(sportType(id,t),bounds);
      if(id==='ground-32')gear.goals(bounds);
    }
  }
  gear.finish();
  const vacant = (x,z,gap) => {
    if ((Math.abs(x-eastGate.x)<32 && Math.abs(z-eastGate.z)<11) ||
        (Math.abs(x-296)<6 && Math.abs(z-track.z)<36)) return false;
    if (Math.hypot(x+56,z+97)<12 || (Math.abs(x-gate.x)<26 && z< -239) ||
        (Math.abs(x-statue.x)<16 && z>41 && z<140)) return false;
    return !blocks.some(b=>x>b.minX-gap && x<b.maxX+gap && z>b.minZ-gap && z<b.maxZ+gap &&
      (pointInPolygon(x,z,b.rings) || distanceToRing(x,z,b.rings[0])<gap));
  };

  if(geo.features.some(f=>f.properties.id==='survey-hill-path')){
    portal(batch,obstacles);
    floweringPaths(group,plantsKit,paths,grade,vacant);
  }
  for(const [id,ring] of shores)banks(ring,id==='ground-29',plantsKit,grade,vacant,line);
  if(shores.has('ground-30'))springStone(group,plantsKit,obstacles,grade);

  // Leave openings in the kerbs at junctions, footpaths and plaza entrances.
  // Combine successive clear samples so long straight edges stay a single mesh.
  function kerb(a,b,road) {
    const [x,z]=a, dx=b[0]-x, dz=b[1]-z;
    const n=Math.ceil(Math.hypot(dx,dz)/.45);
    const at=i=>[x+dx*i/n,z+dz*i/n];
    let start=0;
    for(let i=0;i<=n;i++){
      if(i<n && !junction(...at(i+.5),road))continue;
      if(i>start){
        line(at(start),at(i),.38,.18,.26,'#c7beb0');
        for(let j=start+3;j<i;j+=3){
          const [u,v]=at(j);
          box(u,terraceHeight(u,v)+.352,v,.018,.008,.376,'#897e71',Math.atan2(-dz,dx));
        }
      }
      start=i+1;
    }
  }
  const junction=(x,z,road)=>crossings.some(b=>b.r!==road &&
    x>=b.minX && x<=b.maxX && z>=b.minZ && z<=b.maxZ && pointInPolygon(x,z,b.rings));

  // The two sides of every road polygon are stored in opposite order.
  const trunks=[];
  function verge(x,z,size,gap){
    if(clearEntry(x,z)||besidePortal(x,z)||!pointInPolygon(x,z,boundary)||!vacant(x,z,gap))return;
    if(trunks.some(([u,v])=>(x-u)**2+(z-v)**2<19))return;
    trunks.push([x,z]);
    plantsKit.tree(x,grade(x,z),z,size);
  }
  for (const {r,id,offCampus} of roads) {
    const n=(r.length-1)/2;
    const middle = r.slice(0,n).map(([x,z],i)=>[(x+r[2*n-1-i][0])/2,(z+r[2*n-1-i][1])/2]);
    const walk=Math.hypot(r[0][0]-r.at(-2)[0],r[0][1]-r.at(-2)[1])>=7.1?2.22:1.67;
    let walked = 0, nextBush=1.5, nextTree = 6, nextLamp = 15, nextDash = 2;
    for (let i=1; i<n; i++) {
      const [x,z] = middle[i-1];
      const dx=middle[i][0]-x, dz=middle[i][1]-z, len=Math.hypot(dx,dz);
      if (!len) continue;
      const ux=dx/len, uz=dz/len, angle=Math.atan2(-dz,dx);
      // Project onto the segment normal so corners do not widen the verge.
      const half=Math.abs((r[i][0]-middle[i][0])*uz-(r[i][1]-middle[i][1])*ux);
      for(const side of [1,-1]) {
        const edge = side>0 ? i : 2*n-1-i;
        if(id!=='ground-24'&&id!=='survey-dorm-access')kerb(r[edge-side],r[edge],r);
      }
      for (;nextDash<walked+len; nextDash+=6) {
        const d=nextDash-walked;
        if (half>3.2 && !['ground-2','ground-22','ground-73','ground-74'].includes(id) && !id.endsWith('-access') && !junction(x+d*ux,z+d*uz,r)) {
          line([x+(d-1.35)*ux,z+(d-1.35)*uz],[x+(d+1.35)*ux,z+(d+1.35)*uz],.15,.025,.329,cream);
        }
      }
      if(!offCampus&&id!=='ground-2'){
        for(;nextBush<walked+len;nextBush+=1.85)for(const side of [-1,1]){
          const d=nextBush-walked,offset=side*(half+walk+.61);
          const u=x+d*ux+offset*uz,v=z+d*uz-offset*ux;
          if(clearEntry(u,v)||!pointInPolygon(u,v,boundary)||!vacant(u,v,.49))continue;
          const h=.48+.12*Math.sin(3*nextBush);
          plantsKit.bush(u,grade(u,v)+h*.52,v,1.56,h,.75,0x46753e,angle);
        }
        for(;nextTree<walked+len;nextTree+=9.5)for(const side of [-1,1]){
          const d=nextTree-walked,offset=side*(half+walk+1.28);
          verge(x+d*ux+offset*uz,z+d*uz-offset*ux,.86+.13*Math.sin(x+nextTree),1.1);
        }
      }else for(;nextTree<walked+len;nextTree+=10)for(const s of [-1,1]){
        const px=x+(nextTree-walked)*ux+s*(half+2.9)*uz;
        const pz=z+(nextTree-walked)*uz-s*(half+2.9)*ux;
        if(vacant(px,pz,1.9))tree(px,pz,.74+rng()*.43);
      }
      for (;nextLamp<walked+len;nextLamp+=32) {
        const px=x+(nextLamp-walked)*ux+(half+2.05)*uz;
        const pz=z+(nextLamp-walked)*uz-(half+2.05)*ux;
        if(vacant(px,pz,.3))lamp(px,pz,Math.atan2(-ux,-uz));
      }
      walked+=len;
    }
  }
  // Paths keep their original surface. Place shade trees outside both edges.
  for(const ring of smallPaths){
    const n=(ring.length-1)/2;
    for(const side of [-1,1]){
      let next=side>0?3:5;
      for(let i=1;i<n;i++){
        const j=side>0?i:2*n-1-i;
        const [x,z]=ring[j-side],dx=ring[j][0]-x,dz=ring[j][1]-z,len=Math.hypot(dx,dz);
        if(len<.01)continue;
        for(;next<len;next+=8.4)
          verge(x+(next*dx-side*1.94*dz)/len,z+(next*dz+side*1.94*dx)/len,1.08+.12*Math.sin(x+next),1.65);
        next-=len;
      }
    }
  }
  for(let i=0; i<5300; i++) {
    const x=rng()*920-460, z=rng()*680-340;
    if (!pointInPolygon(x,z,boundary) || !vacant(x,z,4.1)||trunks.some(([u,v])=>(x-u)**2+(z-v)**2<16)) continue;
    const woods=Math.hypot(x+56,z+97)<84 || (x>195 && z< -128);
    if (woods || rng()<0.63) tree(x,z,0.66+rng()*0.88);
    else if (rng()<0.44&&!clearEntry(x,z)) site.crown(x,0.73,z,3.4,2,3.4,'#9db94e');
  }
  // Independent seed keeps planting outside the hill stable.
  const plants=randomSource(979565),grove=[];
  for(let i=0;i<550;i++){
    const u=728+plants()*418,v=430+plants()*265;
    const {x,z}=local(u,v);
    if((u<892 && v<545) || Math.hypot(u-979,v-565)<22 || !vacant(x,z,3.4))continue;
    if(besidePortal(x,z)||grove.some(([a,b])=>Math.hypot(x-a,z-b)<5))continue;
    grove.push([x,z]);
    const y=terrain.heightAtLocal(x,z),h=3.2+plants()*3.1;
    plants();plants();
    if(!clearEntry(x,z))plantsKit.tree(x,y,z,h/5.8);
  }
  for(let i=0; i<5200;i++) {
    const x=rng()*1600-800, z=rng()*1340-670;
    if (pointInPolygon(x,z,boundary) || !vacant(x,z,6) || (z< -315 && Math.abs(x-gate.x)<36)) continue;
    tree(x,z,1.05+rng()*1.65,true);
  }

  const forest=randomSource(2319);
  for(let i=0;i<42000;i++){
    const x=(forest()-.5)*4200,z=(forest()-.5)*4200;
    const radius=Math.hypot(x,z);
    if(radius>2100 || (Math.abs(x)<800 && Math.abs(z)<670))continue;
    const density=.68+.21*Math.sin(x/93+z/71)+.19*Math.cos(z/54-x/65);
    if(forest()>density*(1-THREE.MathUtils.smoothstep(radius,1770,2100)))continue;
    if(terrain.rawElevationLocal(x,z)+terrain.referenceElevation<=0)continue;
    const size=6+forest()*6;
    const y=terrain.surfaceAtLocal(x,z);
    plantsKit.tree(x,y,z,size*.18,false,size*.28);
    forest();forest();
  }

  // Trees in the narrow verge between the lane and fence, clear of the gate.
  for(const v of [451,464,477,506,519,532,545,558,571,584]){
    const {x,z}=local(1172.4,v);
    tree(x,z,1.12+.08*Math.cos(v));
    addBarrier(x,z,.48,.48);
  }

  // Grandstand along the west straight and floodlights.
  for(let i=0;i<7;i++){
    const h=.48*(i+1),x=stand.x+3-i;
    for(const s of [-1,1]){
      box(x,h/2,stand.z+s*14.6,1,h,26.8,i%2?'#d8c5aa':'#ede6d8');
      box(x+.48,h-.03,stand.z+s*14.6,.04,.06,26.8,'#aa8872');
    }
    for(let j=0;j<3;j++){
      const y=h-.32+j*.16;
      box(x+(1-j)/3,y/2,stand.z,1/3,y,2.4,'#cbc7bc');
    }
  }
  for(const s of [-1,1])addBarrier(stand.x,stand.z+s*14.6,7,26.8);
  box(stand.x-4.2,1.68,stand.z,1.4,3.36,56,'#bebbb2');
  addBarrier(stand.x-4.85,stand.z,.12,56);
  for(const s of [-1,1])addBarrier(stand.x-4.2,stand.z+s*28,1.4,.12);
  for(let i=-28;i<=28;i+=2)post(stand.x-4.85,3.86,stand.z+i,.06,1,.06,'#69737b');
  for(const y of [3.86,4.36])box(stand.x-4.85,y,stand.z,.065,.065,56,'#69737b');
  for(const s of [-1,1]){
    for(const side of [-1,1]){
      const x=track.x+s*49, z=track.z+side*47;
      post(x,9,z,0.44,18,0.44,'#71818b');
      box(x,18,z,0.52,2.4,5,'#617688');
      for(let i=-2;i<=2;i++)for(const j of [-.5,.5])
        box(x-s*.31,18+j,z+i*.96,.14,.82,.86,cream,0,0,-s*.26);
      addBarrier(x,z,.46,.46);
    }
  }
  const plaza=lakePlaza;
  post(plaza.x,0.28,plaza.z,22,0.16,22,'#c8ac89');
  post(plaza.x,0.37,plaza.z,20,0.08,20,cream);
  buildRear(group,batch,obstacles,tree);
  buildMainGate(group,site,{tree,palm,addBarrier,lamp});
  for(const s of [-1,1])for(let i=0;i<6;i++)palm(statue.x+s*13,66+i*11);

  const {x:sx,z:sz}=statue;
  post(sx,0.38,sz,13,0.5,13,'#d4c6ae');
  box(sx,1.35,sz,3.6,2.1,3.6,'#ded8ca');
  sign(group,'墨子',sx,1.5,sz+1.82,1.6,0.9);
  post(sx,4.1,sz,2.15,3.4,1.7,cream);
  crown(sx,6.25,sz,1.24,1.55,1.3,cream);
  for(const s of [-1,1]) crown(sx+s*0.94,4.95,sz+0.44,1,2.3,1.24,cream,0,-0.65,s*0.2);
  addBarrier(sx,sz,3.6,3.6);
  // Sheltered bus stop and east gate piers.
  shelter(street.box,busStop.x,grade(busStop.x,busStop.z)+.26,busStop.z);
  // Approximate parking row beneath the second canteen windows, clear of the south path.
  [0x835555,0xd2cbc1,0x455568,0x617271].forEach((color,i)=>{
    const {x,z}=local(1037+2*i,409);
    scooter(street.box,x,grade(x,z)+.20,z,color);
  });
  group.add(street.finish());
  for (const s of [-1,1]) box(eastGate.x,2.2,eastGate.z+6*s,3,4.4,2.2,'#b96e54');
}
