import {trainingLobby} from './training-eight.js';
import {hoop,netPanel} from './sports.js';
import {facade} from './facade.js';
import {dormGate,dormLinks} from './dorm-access.js';
import * as T from 'three';
import {canteenDoor,local} from './survey.js';
import {pointInPolygon,ringBounds} from './geo.js';
import {terraceHeight} from './terraces.js';
import {builder,paint,lit,sign,round} from './indoor-kit.js';

// Local +Z points outside. Pick the exposed elevation, not the joint between
// paired dorm blocks. The two elevated entries use their existing landings.
export function entryPlan(props,parts,base){
  const id=Number(props.id.slice(9));
  if(id<=4||id===25||id===26)return;
  const width=part=>{const b=ringBounds(part[0]);return b.maxX-b.minX};
  const main=parts.reduce((a,b)=>width(a)>width(b)?a:b);
  const {minX,maxX,minZ,maxZ,cx}=ringBounds(main[0]);
  const dorm=props.category==='dorm';
  const nx=dorm&&id!==11?(id===18?1:-1):[6,27].includes(id)?-1:0,nz=nx?0:id===11?-1:1;
  const shared=[15,16,19,20].includes(id);
  const seam=shared?main[0][id%2?2:9]:null;
  const x=shared?seam[0]:nx<0?minX:nx?maxX:cx;
  const end=main[0].find(([a,b],i,r)=>i&&a===x&&r[i-1][0]===x);
  const sideMid=end?(end[1]+main[0][main[0].indexOf(end)-1][1])/2:0;
  const z=shared?seam[1]:id===6?local(1157,235).z:id===14?local(1287.44,440).z:id===27?canteenDoor.z:
    id===13?-198.9:nx?sideMid:id===11?minZ:maxZ;
  const yaw=Math.atan2(nx,nz);
  const at=(u,v)=>[x+nz*u+nx*v,z-nx*u+nz*v];
  const across=(a,b)=>nz*(a-x)-nx*(b-z);
  const outward=(a,b)=>nx*(a-x)+nz*(b-z);
  const deck=id===27?terraceHeight(x,z)+4.4:id===14?base+.3+(props.height-.56)/props.levels:base+.3;
  const height=id===28?9:props.category==='dorm'?3.25:3.9;
  const half=id===28?23:props.category==='lab'?(id===5?10:6):id===27?7:6;
  const depth=id===28?47:id===27?21:props.category==='lab'?9:9.5;
  // Stay clear of recessed courtyards and short gable walls.
  let w=half,d=depth;
  function fits(){
    for(let u=-w;u<=w;u+=.5)for(let v=.15;v<=d+.01;v+=.5)
      if(!pointInPolygon(...at(u,-v),main))return false;
    return true;
  }
  while(!fits()&&w>4)w-=.5;
  while(!fits()&&d>6)d-=.5;
  const court=id===5?ringBounds(main[1]):null;
  if(court)d=z-court.maxZ;
  const doors=id===27?[[cx-4,minZ,0,-1],[maxX,minZ+14,1,0],[minX,minZ+13,-1,0],[minX,maxZ-2,-1,0]].map(([a,b,i,j])=>({
    x:a,z:b,nx:i,nz:j,yaw:Math.atan2(i,j),deck:deck-4.25,base,
    across:(u,v)=>j*(u-a)-i*(v-b),outward:(u,v)=>i*(u-a)+j*(v-b),at:(u,v)=>[a+j*u+i*v,b-i*u+j*v]
  })):[];
  const links=dormLinks(id);
  return {indirect:id===11||id===18,shared,links,doors,id,court,main,x,z,nx,nz,yaw,at,across,outward,deck,base,height,w,d,solids:[]};
}

// Subdivide just the wall quad that contains the doorway. Interpolate the
// original UVs so window rows on either side stay aligned.
export function openHall(geo,solid,p,offset){
  const {across,outward,at,w,d}=p;
  const ring=solid[0];
  if(p.id===17||p.id===18){
    const i=p.id===17?6:4;
    const [a,b]=p.main[0][i];
    p.passage={x:(a+p.main[0][i+1][0])/2,z:b};
    cutQuad(geo,{...p,across:x=>x-p.passage.x,outward:(_,z)=>z-b},offset);
    if(p.indirect)return;
  }
  if(p.shared){
    const side=p.id%2?-1:1;
    cutQuad(geo,{...p,gap:.84,across:(x,z)=>p.across(x,z)-side*.84},offset);
    cutQuad(geo,{...p,gap:2.99,across:x=>x-p.x-3,outward:(_,z)=>z-p.z},offset);
    return;
  }
  const i=ring.findIndex(([x,z],k)=>k+1<ring.length&&Math.abs(outward(x,z))<.01&&
    Math.abs(outward(...ring[k+1]))<.01&&across(x,z)*across(...ring[k+1])<0);
  if(i<0)return;
  const gap=1.68;
  const cut=[[-gap,0],[-gap,-.45],[-w,-.45],[-w,-d],[w,-d],[w,-.45],[gap,-.45],[gap,0]];
  if(across(...ring[i])>0)cut.reverse();
  ring.splice(i+1,0,...cut.map(c=>at(...c)));
  if(p.id!==13)cutQuad(geo,p,offset);
  for(const link of p.links)cutQuad(geo,{...link,base:p.base,deck:p.base+offset,through:true},offset);
  for(const door of p.doors)cutQuad(geo,door,offset);
  if(p.court)cutQuad(geo,{...p,outward:(x,z)=>outward(x,z)+d},offset);
}

function cutQuad(geo,p,offset){
  const {across,outward}=p,gap=p.gap??1.68;
  const {position}=geo.attributes;
  const sides=geo.groups[1];
  for(let j=sides.start;j<sides.start+sides.count;j+=6){
    const u=k=>across(position.getX(k),position.getZ(k));
    if(Math.abs(outward(position.getX(j),position.getZ(j)))>.01||
       Math.abs(outward(position.getX(j+1),position.getZ(j+1)))>.01||u(j)*u(j+1)>=0)continue;
    const bottom=p.deck-p.base-offset,top=p.through?position.getY(j+2):bottom+2.92;
    const h=position.getY(j+2),lo=Math.min(u(j),u(j+1)),hi=Math.max(u(j),u(j+1));
    const rects=[[lo,-gap,0,h],[gap,hi,0,h],[-gap,gap,0,bottom],[-gap,gap,top,h]];
    for(const [key,attr] of Object.entries(geo.attributes)){
      const n=attr.itemSize,old=attr.array,out=new Float32Array(old.length+18*n);
      out.set(old.subarray(0,j*n));
      out.set(old.subarray((j+6)*n),(j+24)*n);
      let t=j*n;
      for(const [a,b,l,r] of rects)for(let k=j;k<j+6;k++){
        const s=((u(k)<0?a:b)-u(j))/(u(j+1)-u(j));
        const y=position.getY(k)>h/2?r:l;
        for(let q=0;q<n;q++){
          const value=old[j*n+q];
          out[t++]=value+s*(old[(j+1)*n+q]-value)+y/h*(old[(j+2)*n+q]-value);
        }
      }
      geo.setAttribute(key,new T.BufferAttribute(out,n));
    }
    sides.count+=18;
    return;
  }
}

// Cut plinths, existing door leaves and trim in the same local coordinates.
export function trimEntry(batch,p,base){
  if(!p)return batch;
  for(const link of p.links??[])batch=trimEntry(batch,{...link,deck:base,through:true},base);
  for(const door of p.doors??[])batch=trimEntry(batch,door,base);
  return {...batch,box(x,y,z,w,h,d,c,yaw=0,...rest){
    const u=p.across(x,z),v=p.outward(x,z);
    const along=Math.abs(Math.cos(yaw-p.yaw))>.5;
    const span=(along?w:d)/2,thick=(along?d:w)/2;
    const bottom=p.deck-base;
    if((Math.abs(v)>thick+2.15&&(!p.court||Math.abs(v+p.d)>thick+.15))||Math.abs(u)>span+1.68||y-h/2>=bottom+(p.through?23:2.91)||y+h/2<=bottom+.01)
      return batch.box(x,y,z,w,h,d,c,yaw,...rest);
    const draw=(a,b,cy,dy)=>{
      if(b-a<.002||dy<.002)return;
      const [px,pz]=p.at((a+b)/2,v);
      batch.box(px,cy,pz,along?b-a:w,dy,along?d:b-a,c,yaw,...rest);
    };
    draw(u-span,-1.68,y,h);
    draw(1.68,u+span,y,h);
    const top=bottom+(p.through?23:2.92);
    if(y+h/2>top)draw(Math.max(u-span,-1.68),Math.min(u+span,1.68),(y+h/2+top)/2,y+h/2-top);
  }};
}

const white=0xf2f1e9,steel=0x526069,wood=0xc68c52,blue=0x214b69;
export function buildHall(p,props,parent){
  if(p.id===27||p.shared&&p.id%2===0)return;
  const {box,finish}=builder(),{id,w,d,height:H,deck,base,solids}=p;
  const block=(x,y,z,a,b,c,color)=>{
    solids.push([x,z,a/2,c/2]);
    box(x,y,z,a,b,c,color);
  };
  const text=(x,y,z,a,b,t,ry=0)=>box(x,y,z,a,b,.045,0xffffff,sign(t),0,ry);
  if(p.shared)props={...props,name:id===15?'5、6 号宿舍':'9、10 号宿舍'};
  const gym=id===28;
  const data={box,block,text,p};
  box(0,-.1,-d/2,w*2,.2,d+.1,0xe2dac7);
  box(0,H+.08,-d/2,w*2,.16,d,white);
  if(p.court)computerCourt(data);
  else if(gym){
    block((-w+5.5)/2,H/2,-d,w+5.5,H,.14,white);
    block((w+8.5)/2,H/2,-d,w-8.5,H,.14,white);
    box(7,(H+3)/2,-d,3,H-3,.14,white);
  }else if(props.category==='lab'){
    for(const s of [-1,1])block(s*(w+1.5)/2,H/2,-d,w-1.5,H,.14,white);
    box(0,(H+2.7)/2,-d,3,H-2.7,.14,white);
  }else if(props.category!=='dorm')block(0,H/2,-d,w*2,H,.14,white);
  for(const s of [-1,1]){
    const gap=props.category==='dorm'?d:gym||id===7?0:2.65;
    const end=p.court?d-3:d;
    if(end>gap)block(s*w,H/2,-(end+gap)/2,.13,H,end-gap,white);
    if(gap)box(s*w,(H+2.45)/2,-gap/2,.13,H-2.45,gap,white);
    if(id!==7)box(s*(w+1.68)/2,H/2,-.37,w-1.68,H,.15,white);
    box(s*1.68,1.5,-.15,.12,3,.67,steel);
    if(id!==7){
      for(const h of [.06,2.8])box(s*1.75,h,.64,.08,.08,1.39,steel);
      box(s*1.75,1.44,1.31,.08,2.78,.08,steel);
      box(s*1.71,1.13,1.13,.075,.64,.046,wood);
      box(s*1.75,1.45,.66,.04,2.69,1.32,0xffffff,doorGlass);
    }
    if(end>gap)box(s*(w-.09),.1,-(end+gap)/2,.08,.2,end-gap,steel);
  }
  if(id!==7)box(0,(H+2.9)/2,-.36,3.38,H-2.9,.15,white);
  if(id!==7)box(0,2.94,.03,3.55,.14,.98,steel);
  if(props.category==='lab'&&id!==7){
    for(const s of [-1,1]){
      block(s*4.45,1.92,2.4,.72,3.84,.72,facade.ivory);
      box(s*4.45,.31,2.4,.94,.62,.94,steel);
      box(s*4.45,2.1,2.78,.21,3,.04,0xaf8543);
      box(s*2.6,3.57,1.8,3,.05,.14,white,lit);
    }
    box(0,3.8,1.66,11,.39,4.2,white);
    box(0,4.29,3.44,10.9,.92,.46,facade.fascia);
    for(const y of [3.84,4.74])box(0,y,3.69,11,.065,.09,facade.brass);
    text(0,4.29,3.7,5.2,.77,props.name);
  }else if(gym){
    for(const s of [-1,1]){
      box(s*5.62,2.27,.43,7.86,4.54,1.06,0xaf674f);
      box(s*5.62,.13,.96,7.85,.26,.13,0xd1bdad);
      box(s*1.76,1.45,.96,.12,2.9,.14,steel);
      for(let j=0;j<6;j++){
        const x=s*(2.57+j*1.38);
        box(x,3.41,1.59,.085,.127,3.2,white);
        box(x,3.2,1.6,.079,.074,3.24,steel,paint,0,0,-.13);
      }
      for(let j=0;j<4;j++){
        const x=s*(3.27+j*1.34);
        box(x,1.57,1.01,1.32,2.83,.14,0x345461);
        for(const y of [.17,1.56,2.88])box(x,y,1.12,1.36,.055,.06,steel);
        box(x-.65,1.51,1.12,.066,2.8,.06,steel);
      }
    }
    box(0,3.51,1.62,19.2,.06,3.3,0xcde0db,doorGlass);
    box(0,3.51,3.23,19.2,.09,.09,steel);
    box(0,3.79,.52,19.12,1.75,1.01,0xac6349);
    text(0,4,1.06,4.2,.6,props.name);
    for(let i=0;i<3;i++)box(0,.15-i*.073,i?3.19+i*.34:1.68,18+i*.68,.14,i?.34:3.36,0xb89e8d);
  }else if(id!==14&&id!==7){
    box(0,3.1,1.21,5.4,.18,2.76,white);
    box(0,3.32,2.56,5.4,.66,.18,facade.fascia);
    box(0,3,2.67,5.4,.05,.06,facade.brass);
    text(0,3.32,2.68,4.3,.53,props.name);
  }
  if(!gym){
    for(let j=1;j<d;j++)box(0,.002,-j,2*w,.004,.012,0xbdb8ae);
    for(let j=1-w;j<w;j++)box(j,.002,-d/2,.012,.004,d,0xbdb8ae);
    for(let j=2;j<d;j+=2.8)for(const s of [-1,1]){
      box(s*w*.46,H-.15,-j,1.85,.29,.19,white);
      box(s*w*.46,H-.31,-j,1.77,.04,.13,0xefffff,lit);
    }
    if(!p.court&&id!==7)text(0,H-.66,-d+.12,3.3,.56,props.name);
  }
  if(props.category==='dorm'){
    dormGate(p,box,parent);
    text(0,2.65,-1.9,2.6,.43,id===14?'宿舍入口':'风雨走廊');
  }
  else if(gym)sportsHall(data);
  else if(id===7)trainingLobby(p,box,block,doorGlass);
  else if(props.category==='lab'){ /* Unfurnished entrance bay. */ }
  else if(id===31){
    for(const s of [-1,1])for(let j=0;j<6;j++){
      const z=-2-j*1.12;
      block(s*3.36,1.25,z,1.31,2.5,1.09,0x838f91);
      box(s*2.68,1.68,z,.08,.42,.64,steel);
      for(let k=0;k<6;k++)box(s*2.67,.32+k*.055,z,.06,.026,.8,steel);
      box(s*1.78,.012,z,.07,.02,1.12,0xe5bd39);
    }
  }else{
    for(const s of [-1,1]){
      block(s*3.79,.51,-3.5,2.95,1.02,.85,wood);
      box(s*3.79,1.3,-3.54,.83,.55,.08,ink);
      for(let j=0;j<3;j++){
        block(s*3.5,.26,-5.5-j*1.25,3,.52,.55,blue);
        box(s*3.5,.72,-5.75-j*1.25,3,.47,.12,blue);
      }
    }
    text(0,1.74,-d+.14,4,.76,id===29?'学术交流中心 · 报告厅':'人才公寓 · 服务大厅');
  }
  const hall=finish();
  hall.name=props.name+' · 入口层';
  hall.userData.layer='入口层';
  hall.rotation.y=p.yaw;
  hall.position.set(p.x,deck-base,p.z);
  parent.add(hall);
}
const ink=0x242d3b;
const doorGlass=new T.MeshPhongMaterial({transparent:true,opacity:.19,color:0x95cadd,depthWrite:false});

function dormRoom({p,box,block,text},loft){
  const {w,d,height:H}=p;
  const frame=0xc2c7c7;
  // A cross passage leads to a sample room and its drying balcony.
  for(const side of [-1,1]){
    const x=side*1.8;
    block(side*2.55,H/2,-(d+2)/2,.13,H,d-2,white);
    block(side*1.72,H/2,-2,1.61,H,.13,white);
    for(const z of [-3.28,-5.53]){
      const cloth=side<0?0x959bae:0x50627e;
      for(const a of [-1,1])for(const b of [-1,1])
        box(x+a*.51,1.15,z+b*1.01,.052,2.3,.052,frame);
      for(const y of loft?[1.67]:[.38,1.67]){
        block(x,y,z,1.08,.08,2.08,frame);
        box(x,y+.102,z,1.01,.14,1.98,0xfaf2da);
        box(x,y+.21,z-.28,1,.09,1.34,cloth);
        box(x,y+.225,z+.75,.73,.14,.39,white);
      }
      const aisle=x-side*.53;
      for(let j=0;j<6;j++)box(aisle,.19+j*.27,z+.74,.05,.04,.44,frame);
      box(aisle,.91,z+.51,.05,1.82,.05,frame);
      box(aisle,2.17,z-.24,.045,.052,1.53,frame);
      for(let j=0;j<5;j++)box(aisle,1.93,z-.94+j*.34,.034,.46,.034,frame);
      for(const y of [1.86,2.22,2.57])box(aisle-side*.04,y,z-.62,.023,.019,.715,0xaabacb);
      for(let j=0;j<11;j++)box(aisle,2.18,z-.96+j*.068,.06,.98,.074,j%2?cloth:blue);
      if(loft){
        box(x,.77,z,1.07,.08,1.95,wood);
        box(x+side*.41,.85,z,.11,1.62,1.96,white);
        box(x-side*.43,.42,z,.56,.08,.52,wood);
        for(let k=0;k<8;k++)box(x,.97,z-.89+k*.074,.25,.34,.069,[blue,white,wood][k%3]);
      }
    }
    if(!loft){
      block(side*3.72,.74,-3.65,1.72,.085,2.86,wood);
      for(const k of [-1,1]){
        box(side*3.72,.38,-3.65+k*1.27,1.54,.76,.085,white);
        block(side*4.98,.42,-3.65+k*.65,.61,.07,.58,steel);
      }
    }
    block(side*1.72,.52,-7.04,1.58,1.04,.1,white);
    box(side*1.72,1.9,-7.04,1.55,1.74,.068,0xc8dce4,lit);
    for(const h of [1.06,2.27,2.8])box(side*1.72,h,-7,1.6,.057,.11,wood);
    box(side*.91,1.41,-7,.09,2.82,.12,wood);
    block(side*(w+2.6)/2,.9,-d+.31,w-2.7,1.8,.6,0x80999d);
  }
  box(0,2.76,-2,1.85,.94,.13,white);
  text(0,2.7,-1.89,1.68,.34,loft?'上床下桌':'八人寝室');
  box(0,2.6,-7.02,1.63,.39,.37,white);
  box(0,2.51,-6.82,1.46,.054,.04,steel);
  box(0,2,-d+.13,4.9,2.78,.085,0xb7d5dc,lit);
  box(0,2.35,-d+.58,4.42,.04,.048,steel);
  for(let i=-3;i<=3;i++){
    box(i*.53,1.93,-d+.58,.41,.72,.09,[white,blue,0x96aabd][(i+3)%3]);
    box(i*.53,.61,-d+.4,.04,1.22,.04,steel);
  }
  box(0,1.2,-d+.4,4.9,.06,.07,steel);
}

export function hallAccess(p,props){
  const {w,d,at,across,outward,deck,height,solids}=p;
  const inCourt=(x,z)=>p.court&&Math.abs(across(x,z))<=10&&outward(x,z)<-d&&z>=p.court.minZ+.8;
  const inside=(x,z)=>Math.abs(across(x,z))<=w&&outward(x,z)<=0&&outward(x,z)>=-d;
  const hall={
    floor:(x,z)=>p.id===14&&Math.abs(across(x,z))<3.3&&outward(x,z)>0&&outward(x,z)<3.9
      ?terraceHeight(p.x-2,p.z)+.3
      :inside(x,z)||inCourt(x,z)||(p.id===6&&Math.abs(across(x,z))<1.62&&outward(x,z)>=0&&outward(x,z)<.2)?deck:undefined,
    ceiling:(x,z)=>inside(x,z)?deck+height:Infinity,
    blocked(x,z,r){
      const u=across(x,z),v=outward(x,z);
      if(p.gate?.blocked(u,v,r))return true;
      if(Math.abs(u)>w+1||v>1.6||v< -d-1&&!p.court)return false;
      if(p.court&&v< -d){
        if(z<p.court.minZ||Math.abs(u)>10.5)return false;
        if(z<p.court.minZ+1+r||Math.abs(u)>9.95-r)return true;
      }
      if(p.id!==7&&Math.abs(u)>1.62-r&&Math.abs(u)<1.86+r&&v>-.44-r)return true;
      return solids.some(([a,b,l,h])=>Math.abs(u-a)<l+r&&Math.abs(v-b)<h+r);
    },
    update(pos){if(pos&&inCourt(pos.x,pos.z))return props.name+' · 一楼中庭';return pos&&inside(pos.x,pos.z)?props.name+' · '+(p.id===28?(across(pos.x,pos.z)<-2.5?'篮球馆':across(pos.x,pos.z)>2.5?'羽毛球馆':'入口大厅'):props.category==='dorm'?(p.id===14?'宿舍入口':'风雨走廊'):'入口层'):''}
  };
  const rooms=p.id===28?[
    {label:'羽毛球馆',position:at(8,-5),yaw:-.45},
    {label:'篮球馆',position:at(-10,-5),yaw:.13}
  ]:p.court?[
    {label:'一楼中庭',position:at(0,-17),yaw:0},
    {label:'读书角',position:at(-2.35,-17),yaw:1.86},
    {label:'入口大厅',position:at(0,-1.55),yaw:-.85}
  ]:[];
  return {hall,rooms,entrance:at(0,p.id===27?15:3.4),entranceYaw:p.yaw,
    interior:{position:at(0,props.category==='dorm'?-2.72:-2.1),yaw:p.yaw,label:props.category==='dorm'?'进宿舍':props.category==='lab'?'进楼':'进楼'}};
}

function sportsHall({box,block,text,p}){
  const green=0x19895e,teal=0x30988d,gold=0xf6b52e;
  const floor=new T.MeshStandardMaterial({roughness:.63});
  const line=(x,z,w,d)=>box(x,.045,z,w,.009,d,white);
  const mid=-p.d/2;
  // From the south entrance the two doors face each other across a shared lobby.
  for(const s of [-1,1]){
    const tone=s<0?white:green;
    for(const [a,b] of [[0,2],[7,17],[22,p.d]])
      block(s*2.5,4.5,-(a+b)/2,.18,9,b-a,tone);
    for(const z of [-4.5,-19.5]){
      box(s*2.5,6,z,.18,6,5,tone);
      text(s*2.38,3.43,z,2.38,.55,s<0?'篮球馆':'羽毛球馆',-s*Math.PI/2);
    }
    box(s*12.75,8.76,mid,20.4,.19,p.d,s<0?0xe2dcbb:0xc3d9d6,new T.MeshStandardMaterial({emissive:0x494a44}));
    for(let i=0;i<10;i++){
      const x=s*(3.6+2*i);
      box(x,8.56,mid,.09,.16,p.d,steel);
    }
    for(let i=0;i<8;i++){
      const z=-2.5-i*6;
      box(s*12.75,8.28,z,20.43,.46,.19,steel);
      for(let j=0;j<4;j++){
        const x=s*(5+j*5);
        box(x,7.83,z,.021,.89,.021,steel);
        box(x,7.37,z,.46,.094,.46,0xf3fcff,lit,0,0,0,round);
      }
    }
  }
  for(let i=0;i<8;i++){
    const z=-2.8-i*5.86;
    box(-2.62,6.54,z,.09,1.53,2.57,steel);
    for(const a of [-1,1])box(-2.68,6.54,z+a*.61,.04,1.42,1.17,0x886c80);
    if(i%3===1){
      block(-3.18,.46,z,.43,.09,2.74,wood);
      for(const a of [-1,1])box(-3.18,.22,z+a,.31,.44,.09,steel);
    }
  }
  box(0,3.87,-4.12,5,.19,7.6,white);
  box(0,3.74,-4,2,.07,.38,white,lit);
  box(0,1.52,-7.8,5,3.04,.18,white);
  p.solids.push([0,-7.8,2.5,.09]);
  text(0,1.86,-7.68,4.3,.62,'← 篮球馆    羽毛球馆 →');
  // Upper viewing gallery and recessed bays.
  box(4.01,3.96,mid,3,.24,p.d,green);
  box(5.48,4.51,mid,.18,.9,p.d,green);
  box(5.48,5.19,mid,.07,.07,p.d,steel);
  for(let j=0;j<8;j++){
    const z=-1-j*6.35;
    block(5.48,4.24,z,.36,8.48,.39,green);
    box(5.48,5.07,z-1,.05,.25,.05,steel);
    box(22.83,3.65,z,.29,7.3,.43,green);
  }
  box(22.91,3.67,mid,.14,7.34,p.d,green);
  for(const z of [-.48,-p.d+.13])box(12.72,3.67,z,20.3,7.34,.1,green);
  for(let j=0;j<12;j++)for(const y of [1.97,5.43]){
    const z=-2-j*3.85;
    box(22.78,y,z,.08,2.49,1.92,white);
    box(22.71,y,z,.07,2.37,1.8,[blue,0x369ab2,0x993536][j%3]);
    box(22.65,y,z,.04,1.35,.14,white,paint,0,0,.62);
    box(22.63,y+.48,z-.33,.44,.055,.44,gold,paint,Math.PI/2,0,0,round);
  }
  for(let i=-2;i<=2;i++){
    const z=mid+i*8,x=14;
    box(x,.016,z,16.58,.026,7.98,teal,floor);
    for(const s of [-1,1]){
      for(const a of [2.59,3.05])line(x,z+s*a,13.4,.045);
      for(const a of [1.98,5.94,6.7])line(x+s*a,z,.045,6.1);
      line(x+s*4.34,z,4.72,.045);
      block(x,.78,z+s*3.13,.074,1.56,.074,gold);
      box(x,.11,z+s*3.13,.68,.16,.3,gold);
    }
    p.solids.push([x,z,.08,3.15]);
    netPanel(box,x,1.16,z,6.2,.76,true);
    box(x,1.55,z,.035,.04,6.22,white);
  }
  const x=-12.75;
  box(x,.016,mid,20.25,.026,45.8,teal,floor);
  box(x,.027,mid,15,.01,28,0xc95e55,floor);
  const circle=new T.TorusGeometry(1.8,.025,4,72);
  const arc=new T.TorusGeometry(6.75,.025,4,90,Math.PI-.422);
  for(const s of [-1,1]){
    line(x+s*7.5,mid,.045,28);line(x,mid+s*14,15,.045);
    box(x,.035,mid+s*11.1,4.9,.005,5.8,teal);
    for(const k of [-1,1])line(x+k*2.45,mid+s*11.1,.045,5.8);
    line(x,mid+s*8.2,4.9,.05);
    box(x,.046,mid+s*8.2,1,1,1,white,paint,0,0,-Math.PI/2,circle);
    box(x,.046,mid+s*12.425,1,1,1,white,paint,0,s>0?.211:Math.PI+.211,-Math.PI/2,arc);
    for(const a of [-1,1])line(x+a*6.6,mid+s*12.5,.05,3);
    hoop(box,x,.031,mid+s*12.425,s,true);
    p.solids.push([x,mid+s*15.225,.56,.56]);
    for(let j=0;j<7;j++){
      const u=x+(j-3)*2.86,z=s>0?-.51:-p.d+.17;
      box(u,3.84,z,1.95,6.83,.075,0xc8e3ed,lit);
      for(let a=-3;a<=3;a++)box(u+a*.287,3.84,z-s*.061,.025,6.83,.034,steel);
      for(let a=1;a<=7;a++)box(u,a,z-s*.05,1.96,a===5?.39:.045,.05,steel);
    }
  }
  for(let i=0;i<13;i++){
    const z=-2.3-i*3.52;
    box(-22.86,3.86,z,.09,6.9,2.18,0xcbe2e9,lit);
    for(let k=-3;k<=3;k++)box(-22.78,3.86,z+k*.32,.04,6.91,.035,steel);
    for(let k=1;k<=7;k++)box(-22.78,k,z,.04,k===5?.38:.045,2.2,steel);
    box(-22.65,2.45,z+1.45,.45,.14,.45,steel,paint,Math.PI/2,0,0,round);
  }
  line(x,mid,15,.05);
  box(x,.046,mid,1,1,1,white,paint,0,0,-Math.PI/2,circle);
}

function computerCourt({box,block,text,p}){
  const {w,d,court,z}=p;
  const back=court.minZ-z+1,mid=(back-d)/2,len=-back-d;
  const terra=0xb66551;
  // The door through the training room leads to the existing open light well.
  for(const s of [-1,1]){
    block(s*(w+1.65)/2,1.93,-d,w-1.65,3.86,.19,white);
    box(s*9.88,2.06,mid,.19,4.1,len,white);
    for(let j=0;j<5;j++){
      const y=j*4.4;
      box(s*8.74,y,mid,2.5,.18,len,white);
      if(j)box(s*7.58,y+.52,mid,.17,1.02,len,white);
      for(let k=0;k<5;k++)box(s*7.63,y+2.2,back+k*len/4,.33,4.4,.38,white);
      if(j){
        box(s*7.58,y+1.18,mid,.065,.063,len,steel);
        box(0,y,back+1.3,15.3,.21,2.55,white);
        box(0,y+.51,back+2.5,15.4,1,.2,white);
        box(0,y+1.15,back+2.5,15.4,.07,.065,steel);
      }
    }
    for(let k=0;k<4;k++){
      const x=s*(1.14+2*k);
      box(x,10.8,back+2.42,.34,21.6,.39,white);
    }
    for(let i=0;i<3;i++){
      const x=s*4.7,v=mid+3.2*(i-1);
      block(x,.21,v,3.29,.42,3.16,0x69944d);
      box(x,2.14,v,.23,4.2,.23,wood,paint,0,0,0,round);
      for(let k=0;k<11;k++){
        const t=k*2.4;
        box(x+Math.cos(t)*.83,3.2+.16*k,v+Math.sin(t)*.83,.83,.19,2.72,
          [0x477335,0x5d983f,0x26733a][k%3],paint,0,Math.PI/2-t,.6,newLeaf);
      }
    }
  }
  box(0,3.46,-d,3.3,1,.19,white);
  box(0,-.11,mid,20,.22,len,0xcfcabb);
  box(0,2,back,20,4,.15,white);
  for(let i=0;i<114;i++)box(-9.89+i*.175,1.95,back+2.45,.025,3.9,.025,steel);
  for(const y of [1,2.25,3.68])box(0,y,back+2.45,20,.042,.047,steel);
  p.solids.push([0,back+2.45,10,.08]);
  // Shared reading table and books in the courtyard.
  const x=-5.7;
  block(x,.76,-17,3.96,.09,1.01,wood);
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){
      const u=x-1.53+j*1.01;
      block(u,.46,-17+side*.81,.57,.08,.54,white);
      box(u,.78,-17+side*1.06,.57,.6,.054,wood);
      for(const k of [-1,1])box(u+k*.22,.23,-17+side*.81,.046,.46,.46,steel);
    }
    box(x+side*1.86,.38,-17,.077,.76,.86,white);
  }
  block(x,1.23,-19.37,4.23,2.46,.48,wood);
  for(let k=0;k<5;k++)for(let i=0;i<45;i++)box(x-1.97+i*.089,.33+k*.43,-19.07,.078,.32+.056*Math.sin(i*5+k),.2,
    [white,terra,blue,0x83bace,0xe4bf79][(i+2*k)%5]);
  text(x,2.85,-19.18,2.81,.54,'读书时光');
}
const newLeaf=new T.DodecahedronGeometry(.5);
