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

function stadium(ctx) {
  ctx.fillStyle = '#c75b4d';
  ctx.fillRect(0,0,1024,1792);
  ctx.strokeStyle = cream;
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 9; i++) {
    const r = 505-i*18;
    ctx.beginPath();
    ctx.arc(512,510,r,Math.PI,Math.PI*2);
    ctx.arc(512,1282,r,0,Math.PI);
    ctx.closePath();
    ctx.stroke();
  }
  for (let i = 0; i < 8; i++) ctx.strokeRect(868+i*18, 540+i*25,18,2);
}

function field(ctx) {
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = i%2 ? '#67aa58' : '#73b75c';
    ctx.fillRect(0, i*52,512,52);
  }
  ctx.strokeStyle = cream;
  ctx.lineWidth = 3.6;
  ctx.strokeRect(36,150,440,724);
  ctx.strokeRect(36,512,440,0);
  ctx.beginPath();
  ctx.arc(256,512,62,0,2*Math.PI);
  ctx.stroke();
  for (const s of [1,-1]) {
    const y = s === 1 ? 150 : 874;
    ctx.strokeRect(120,y,272,s*108);
    ctx.strokeRect(196,y,120,s*37);
    ctx.beginPath();
    ctx.arc(256,y+s*76,60,(s>0?0.18:1.18)*Math.PI,(s>0?0.82:1.82)*Math.PI);
    ctx.stroke();
  }
}

function court(ctx, blue) {
  ctx.fillStyle = blue ? '#3689ba' : '#499a76';
  ctx.fillRect(0,0,320,520);
  ctx.strokeStyle = cream;
  ctx.lineWidth = 3;
  ctx.strokeRect(15,18,290,484);
  ctx.strokeRect(15,260,290,0);
  ctx.beginPath();
  ctx.arc(160,260,32,0,2*Math.PI);
  ctx.stroke();
  for (const y of [18,502]) {
    const s = y===18 ? 1 : -1;
    ctx.fillStyle = blue ? '#74bad2' : '#ce6558';
    ctx.fillRect(113,y,94,s*105);
    ctx.strokeRect(113,y,94,s*105);
    ctx.beginPath();
    ctx.arc(160,y+s*105,32,0,2*Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(160,y,128,s>0 ? 0 : Math.PI,s>0 ? Math.PI : 2*Math.PI);
    ctx.stroke();
  }
}

export function surfaces() {
  const maps = new Map();
  return (geometry, type, bounds) => {
    const recipes = {
      courtGreen: [320,520,ctx=>court(ctx,false)],
      courtBlue: [320,520,ctx=>court(ctx,true)],
      field: [512,1024,field],
      track: [1024,1792,stadium],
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
    const repeat = type==='courtBlue' ? Math.max(1,Math.round((maxX-minX)/19)) : 1;
    for (let i=0; i<uv.count; i++) {
      const x = position.getX(i), z = position.getZ(i);
      if(type==='gateConcrete')uv.setXY(i,x/14,z/14);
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
      if (t==='courtGreen'||t==='courtBlue') {
        const {minX,maxX,minZ,maxZ} = bounds;
        const count=Math.max(1,Math.round((maxX-minX)/19));
        for (let i=0;i<count;i++) {
          const x = minX+(i+0.5)*(maxX-minX)/count;
          for (const s of [-1,1]) {
            const z = s===1?minZ:maxZ;
            site.post(x,2.02,z,0.17,3.4,0.17,'#285b69');
            site.box(x,3.73,z+s*0.53,0.15,0.14,1.1,'#285b69');
            site.box(x,3.96,z+s,1.85,1.16,0.1,cream);
            site.post(x,3.52,z+s*1.36,0.51,0.09,0.51,'#d35f32');
          }
        }
      }
      if (id==='ground-32') {
        for (const dz of [-52,52]) {
          const z = track.z+dz;
          for(const s of [-1,1]) box(track.x+3.66*s,1.65,z,0.18,2.5,0.18,cream);
          box(track.x,2.9,z,7.5,0.19,0.19,cream);
        }
      }
    }
  }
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
  const stand=local(1612,354);
  for (let i=0;i<7;i++) {
    const h=0.48*(i+1);
    box(stand.x+3-i,h/2,stand.z,1.01,h,56,i%2?'#d8c5aa':'#ede6d8');
  }
  addBarrier(stand.x,stand.z,7,56);
  for(const s of [-1,1]){
    for(const side of [-1,1]){
      const x=track.x+s*49, z=track.z+side*47;
      post(x,9,z,0.44,18,0.44,'#71818b');
      box(x,18,z,0.52,2.4,5,'#617688');
      box(x-s*0.31,18,z,0.14,2,4.7,cream);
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
