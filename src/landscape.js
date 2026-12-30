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
const palette = ['#599350','#648f47','#82ad51','#337a55','#4b935c','#8eb953','#407954'];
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
  const rand=randomSource(37);
  for(let j=0;j<n;j++){
    ctx.fillStyle=rand()<.5?'#ffffff20':'#301d1928';
    ctx.fillRect(rand()*w,rand()*h,1+rand()*2,1+rand()*2);
  }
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
      concrete: [128,128,ctx=>{
        ctx.fillStyle='#bab7ae';
        ctx.fillRect(0,0,128,128);
        ctx.fillStyle='#99978f';
        ctx.fillRect(0,0,1,128);
      }],
      pavers: [128,128,ctx=>{
        ctx.fillStyle='#d6cdbb';
        ctx.fillRect(0,0,128,128);
        ctx.strokeStyle='#b7ab96';
        ctx.lineWidth=1;
        for(let i=0;i<4;i++)for(let j=0;j<4;j++)ctx.strokeRect(i*32,j*32,32,32);
      }],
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
      if(type==='sports')uv.setXY(i,x/8,z/8);
      else if(type==='gateConcrete')uv.setXY(i,x/14,z/14);
      else if(type==='gateStone')uv.setXY(i,x/4,z/4);
      else if(type==='pavers') uv.setXY(i,x/2,z/2);
      else if(type==='trailBrick') uv.setXY(i,x/2.4,z/2.4);
      else if(type==='steppingStone') uv.setXY(i,x/2,z/3.3);
      else if(type==='clay'||type==='concrete')uv.setXY(i,x/3.4,z/3.4);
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
  const courtyard=items.find(i=>i.id==='building-5')?.box;
  const clearEntry=(x,z)=>entries.some(([u,v])=>Math.abs(u-x)<4&&Math.abs(v-z)<4)||
    (courtyard&&x>courtyard.min.x&&x<courtyard.max.x&&z>courtyard.min.z&&z<courtyard.max.z);
  const { box, post, crown } = batch;
  const raised=draw=>(x,y,z,...args)=>draw(x,y+terraceHeight(x,z),z,...args);
  const site={box:raised(box),post:raised(post),crown:raised(crown)};
  const rng = randomSource(690);
  const blocks = [];
  const roads = [], crossings = [];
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
    const y = Math.max(outer ? -10 : 0, terrain.heightAtLocal(x,z));
    const tone = palette[Math.floor(rng()*palette.length)];
    const rotation=rng()*6;
    if(!outer&&clearEntry(x,z))return;
    post(x,y+size*2,z,size*0.52,size*4.3,size*0.52,'#946949');
    crown(x,y+size*5.2,z,size*6.7,size*7.1,size*6.9,tone,rotation,0.27);
    if (!outer) {
      crown(x+size*1.7,y+size*4.6,z+size,4.4*size,size*5.2,size*4.8,tone,1.7);
      crown(x-size,y+size*6.6,z-size,4.8*size,size*5.7,size*4.9,tone,2.2);
    }
  }
  function palm(x,z) {
    const y = Math.max(0,terrain.heightAtLocal(x,z));
    post(x,y+3.85,z,0.44,7.7,0.44,'#987454');
    for (let i=0; i<10; i++) {
      const a=i*2.4, up=i%2;
      crown(x+Math.sin(a)*1.65,y+7.3+up,z+Math.cos(a)*1.65,1.3,0.55,4.8,
        up?'#83aa3f':'#468541',a,up?-0.29:0.35);
    }
  }
  function lamp(x,z) {
    const y = Math.max(0,terrain.heightAtLocal(x,z));
    post(x,y+3,z,0.17,6,0.17,'#48616d');
    box(x,y+6,z,0.86,0.18,0.86,'#384d5c');
    box(x,y+5.8,z,0.74,0.25,0.74,'#ffefbd');
  }

  const gym=items.find(i=>i.id==='building-28')?.layout;
  if(gym){
    box(gym.x,.174,gym.z+5,28,.2,10,'#dfd4bd');
    for(let i=-14;i<=14;i++)box(gym.x+i,.276,gym.z+5,i%4?.015:.23,.004,10,'#ba9681');
    for(let i=1;i<=10;i++)box(gym.x,.28,gym.z+i,28,.004,i%4?.015:.23,'#ba9681');
  }
  const gear=equipment(group,addBarrier);
  for (const f of geo.features) {
    const { groundType:t, kind, id } = f.properties;
    if (!['building','ground','corridor','stairs'].includes(kind)) continue;
    for (const polygon of polygonRings(f.geometry)) {
      const rings = polygon.map(ringToLocal), r = rings[0];
      const bounds = ringBounds(r);
      if (t === 'base') boundary = rings;
      else if (t !== 'green') blocks.push({ rings, ...bounds });
      if (t === 'road') roads.push({r,id});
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
      if (t === 'water' || t === 'plazaSteps') {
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

  // Leave openings in the kerbs at junctions, footpaths and plaza entrances.
  // Combine successive clear samples so long straight edges stay a single mesh.
  function kerb(a,b,road) {
    const [x,z]=a, dx=b[0]-x, dz=b[1]-z;
    const n=Math.ceil(Math.hypot(dx,dz)/.45);
    const at=i=>[x+dx*i/n,z+dz*i/n];
    let start=0;
    for(let i=0;i<=n;i++){
      if(i<n && !junction(...at(i+.5),road))continue;
      if(i>start)line(at(start),at(i),.42,.20,.24,'#e4dcc6');
      start=i+1;
    }
  }
  const junction=(x,z,road)=>crossings.some(b=>b.r!==road &&
    x>=b.minX && x<=b.maxX && z>=b.minZ && z<=b.maxZ && pointInPolygon(x,z,b.rings));

  // The two sides of every road polygon are stored in opposite order.
  for (const {r,id} of roads) {
    const n=(r.length-1)/2;
    const middle = r.slice(0,n).map(([x,z],i)=>[(x+r[2*n-1-i][0])/2,(z+r[2*n-1-i][1])/2]);
    let walked = 0, nextTree = 6, nextLamp = 15, nextDash = 2;
    for (let i=1; i<n; i++) {
      const [x,z] = middle[i-1];
      const dx=middle[i][0]-x, dz=middle[i][1]-z, len=Math.hypot(dx,dz);
      if (!len) continue;
      const ux=dx/len, uz=dz/len, angle=Math.atan2(-dz,dx);
      const half=Math.hypot(r[i][0]-middle[i][0],r[i][1]-middle[i][1]);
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
      for (;nextTree<walked+len;nextTree+=10) {
        for (const s of [-1,1]) {
          const px=x+(nextTree-walked)*ux+s*(half+2.9)*uz;
          const pz=z+(nextTree-walked)*uz-s*(half+2.9)*ux;
          if (vacant(px,pz,1.9)) tree(px,pz,0.74+rng()*0.43);
        }
      }
      for (;nextLamp<walked+len;nextLamp+=32) {
        const px=x+(nextLamp-walked)*ux+(half+2.05)*uz;
        const pz=z+(nextLamp-walked)*uz-(half+2.05)*ux;
        if(vacant(px,pz,.3))lamp(px,pz);
      }
      walked+=len;
    }
  }
  for(let i=0; i<5300; i++) {
    const x=rng()*920-460, z=rng()*680-340;
    if (!pointInPolygon(x,z,boundary) || !vacant(x,z,4.1)) continue;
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
    if(grove.some(([a,b])=>Math.hypot(x-a,z-b)<5))continue;
    grove.push([x,z]);
    const y=terrain.heightAtLocal(x,z),h=3.2+plants()*3.1;
    post(x,y+h/2,z,.32,h,.32,'#785742');
    crown(x,y+h,z,5.9,h,6.1,palette[Math.floor(plants()*palette.length)],plants()*6);
    crown(x+1.1,y+.87*h,z-.9,4.3,3.9,4.5,'#548041');
  }
  for(let i=0; i<5200;i++) {
    const x=rng()*1600-800, z=rng()*1340-670;
    if (pointInPolygon(x,z,boundary) || !vacant(x,z,6) || (z< -315 && Math.abs(x-gate.x)<36)) continue;
    tree(x,z,1.05+rng()*1.65,true);
  }

  // Low-poly distant groves: one instanced canopy batch, no shadow pass.
  const forest=randomSource(2319);
  const crowns=[];
  const tint=new THREE.Color();
  for(let i=0;i<42000;i++){
    const x=(forest()-.5)*4200,z=(forest()-.5)*4200;
    const radius=Math.hypot(x,z);
    if(radius>2100 || (Math.abs(x)<800 && Math.abs(z)<670))continue;
    const density=.68+.21*Math.sin(x/93+z/71)+.19*Math.cos(z/54-x/65);
    if(forest()>density*(1-THREE.MathUtils.smoothstep(radius,1770,2100)))continue;
    if(terrain.rawElevationLocal(x,z)+terrain.referenceElevation<=0)continue;
    const size=6+forest()*6;
    const y=terrain.surfaceAtLocal(x,z);
    crowns.push([x,y+size*.32,z,size,forest(),forest()]);
  }
  const distant=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
    new THREE.MeshLambertMaterial({flatShading:true}),crowns.length);
  distant.name='远景林带';
  const treePose=new THREE.Object3D();
  crowns.forEach(([x,y,z,size,angle,tone],i)=>{
    treePose.position.set(x,y,z);
    treePose.scale.set(size,size*(.86+tone*.55),size*.94);
    treePose.rotation.y=angle*Math.PI;
    treePose.updateMatrix();
    distant.setMatrixAt(i,treePose.matrix);
    distant.setColorAt(i,tint.set(palette[Math.floor(tone*palette.length)]).multiplyScalar(.86+angle*.22));
  });
  group.add(distant);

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
  buildMainGate(group,site,{tree,palm,addBarrier});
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
  box(busStop.x,3.3,busStop.z,4,0.3,12,'#456276');
  for (const dz of [-5,0,5]) post(busStop.x-1,1.62,busStop.z+dz,0.24,3.3,0.24,cream);
  box(busStop.x,0.6,busStop.z,1,0.5,9,'#b77850');
  for (const s of [-1,1]) box(eastGate.x,2.2,eastGate.z+6*s,3,4.4,2.2,'#b96e54');
}
