import {glazing} from './render/glass.js';
import * as T from 'three';
import {ringBounds} from './geo.js';
import {hoop,netPanel} from './sports.js';
import {paint,lit,round} from './indoor-kit.js';

const white=0xf2f1e9,steel=0x526069,green=0x19895e,teal=0x30988d,gold=0xf6b52e;
const floor=new T.MeshStandardMaterial({roughness:.63});
const landing=2.3,tread=.36,rise=.12,half=4.1;

// Facing east from the recessed west entrance, +u is south and +v is outside.
// The setback from the return wall is estimated from the entrance photographs.
export function gymPlan(main,base){
  const ring=main[0],b=ringBounds(ring);
  const [x,turn]=ring.find(([a,c])=>a>b.minX&&a<b.cx&&c>b.minZ&&c<b.maxZ);
  const corner=5,z=turn-corner;
  const north=ring.filter(([,c])=>c===b.minZ);
  const d=Math.max(...north.map(([a])=>a))-x;
  return {id:28,main,x,z,corner,d,southDepth:b.maxX-x,left:b.minZ-z,right:b.maxZ-z,
    nx:-1,nz:0,yaw:-Math.PI/2,base,deck:base+.15+3*rise,height:10.5,gallery:4.1,
    at:(u,v)=>[x-v,z+u],across:(a,c)=>c-z,outward:a=>x-a,
    annex:{x:(x+b.minX)/2,z:(turn+b.maxZ)/2,w:x-b.minX,d:b.maxZ-turn},
    stair:{x:x-2.25,z:turn+6,dir:1},links:[],doors:[],solids:[]};
}

function entrance({box,block,text,p},name,glass){
  const apron=-3*rise;
  box(-4,apron-.08,6,17,.16,12,0xdfd4bd);
  for(let i=-12;i<=4;i++)box(i,apron+.002,6,i%4?.015:.16,.004,12,0xba9681);
  for(let i=1;i<12;i++)box(-4,apron+.006,i,17,.004,i%4?.015:.16,0xba9681);
  for(let i=0;i<3;i++){
    const depth=i?tread:landing,h=(3-i)*rise;
    box(0,apron+h/2,i?landing+(i-.5)*tread:landing/2,2*half,h,depth,0xb89e8d);
  }
  for(const s of [-1,1]){
    block(s*3.12,2,.35,2.88,4,.96,0xb8654b);
    box(s*3.08,1.54,.85,1.77,2.72,.08,0xffffff,glazing);
    for(const y of [.19,1.24,2.86])box(s*3.08,y,.91,1.8,.05,.055,steel);
    box(s*3.08,1.54,.91,.06,2.72,.055,steel);
    box(s*1.65,1.45,.32,.1,2.9,1.12,steel);
    box(s*1.6,1.43,1.58,.035,2.78,1.48,0xffffff,glass);
    box(s*1.58,1.32,2.16,.045,.78,.045,steel);
    for(const z of [.87,2.3])box(s*1.6,1.42,z,.055,2.84,.055,steel);
  }
  box(0,3.64,.35,9.12,1.5,1,0xb8654b);
  text(0,3.55,3.36,3.74,.59,name);
  box(0,3.26,1.65,9.4,.065,3.36,0xcde0db,glass);
  for(let j=-4;j<=4;j++)box(j*1.12,3.18,1.98,.08,.11,2.6,white);
  box(0,3.23,3.33,9.4,.12,.09,steel);
}

export function buildGym(data,name,glass){
  const {box,block,text,p}=data;
  const {left,right,corner,d,southDepth:depth,height:H,gallery}=p;
  entrance(data,name,glass);
  // Keep the two unequal wings within their own surveyed rectangles.
  for(const [lo,hi,len,tone] of [[left,corner,d,white],[corner,right,depth,green]]){
    const u=(lo+hi)/2,w=hi-lo;
    box(u,-.1,-len/2,w,.2,len,0xe2dac7);
    box(u,H,-len/2,w,.18,len,lo<0?0xeee9d7:0xc3d9d6);
    box(u,H/2,-len+.08,w,H,.16,tone);
    box(lo<0?lo+.08:hi-.08,H/2,-len/2,.16,H,len,tone);
    for(let i=0;i<8;i++){
      const v=-(i+.5)*len/8;
      box(u,H-.35,v,w,.49,.2,steel);
      for(let j=0;j<5;j++){
        const a=lo+(j+.5)*w/5;
        box(a,H-1,v,.025,.92,.025,steel);
        box(a,H-1.46,v,.5,.09,.5,white,lit,0,0,0,round);
      }
    }
    for(let j=1;j<20;j++)box(lo+w*j/20,H-.15,-len/2,.075,.12,len,steel);
  }
  for(const s of [-1,1]){
    const end=s<0?left:corner;
    box((end+s*1.68)/2,H/2,-.1,Math.abs(end)-1.68,H,.2,white);
  }
  box(0,(H+2.92)/2,-.1,3.36,H-2.92,.2,white);
  // Shared vestibule, plus a rear cross-passage between the two courts.
  for(const [u,len,tone] of [[-3,d,white],[corner,depth,green]]){
    for(const [a,b] of [[0,2],[6.5,17],[21,len]])
      block(u,H/2,-(a+b)/2,.18,H,b-a,tone);
    for(const [v,width] of [[-4.25,4.5],[-19,4]]){
      box(u,(H+3)/2,v,.18,H-3,width,tone);
      text(u-Math.sign(u)*.12,3.43,v,2.38,.55,u<0?'篮球馆':'羽毛球馆',-Math.sign(u)*Math.PI/2);
    }
  }
  block(1,H/2,-7.8,8,H,.18,white);
  box(1,3.92,-3.9,8,.18,7.8,white);
  for(const v of [-1.5,-5.7])box(.6,3.81,v,2,.07,.38,white,lit);
  for(let j=1;j<=7;j++){
    box(1,.002,-j,7.8,.004,.014,0xb5aa99);
    box(j-3,.002,-3.9,.014,.004,7.6,0xb5aa99);
  }
  for(const u of [-3,corner]){
    for(const v of [-2,-6.5])box(u,1.5,v,.25,3,.1,steel);
    box(u,3,-4.25,.25,.1,4.6,steel);
  }
  box(1,.09,-7.68,7.8,.18,.055,steel);
  text(0,1.86,-7.67,4.3,.62,'← 篮球馆    羽毛球馆 →');
  // The west wing slab is built in storeys.js. Leave access under the balcony.
  box((corner+right)/2,gallery-.21,0,right-corner,.42,.3,green);
  for(let i=0;i<=8;i++){
    const u=corner+(right-corner)*i/8;
    block(u,H/2,-.22,.4,H,.42,green);
    box(u,gallery+.54,.06,.055,1.08,.055,steel);
  }
  for(const h of [.48,1.04])box((corner+right)/2,gallery+h,.06,right-corner,.064,.065,steel);
  box((corner+right)/2,(H+gallery*2)/2,0,right-corner,H-gallery*2,.2,white);
  basketball(data);
  badminton(data);
}

function badminton({box,block,p}){
  const mid=-p.southDepth/2;
  box((p.corner+p.right)/2,.016,mid,p.right-p.corner-.4,.026,p.southDepth-.36,teal,floor);
  const line=(u,v,w,d)=>box(u,.045,v,w,.009,d,white);
  for(let i=-2;i<=2;i++){
    const u=(p.corner+p.right)/2+i*8;
    for(const s of [-1,1]){
      for(const a of [2.59,3.05])line(u+s*a,mid,.045,13.4);
      for(const a of [1.98,5.94,6.7])line(u,mid+s*a,6.1,.045);
      line(u,mid+s*4.34,.045,4.72);
      block(u+s*3.13,.78,mid,.074,1.56,.074,gold);
      block(u+s*3.13,.11,mid,.3,.16,.68,gold);
    }
    p.solids.push([u,mid,3.15,.08]);
    netPanel(box,u,1.16,mid,6.2,.76);
    box(u,1.55,mid,6.22,.04,.035,white);
  }
  for(let i=0;i<9;i++){
    const u=p.corner+3+i*5.9;
    box(u,4.12,-p.southDepth+.23,.34,8.24,.22,green);
    for(const y of [2,5.63]){
      box(u+2.9,y,-p.southDepth+.21,3.1,2.12,.06,white);
      box(u+2.9,y,-p.southDepth+.26,2.95,1.98,.06,[0x226485,0x369ab2,0x993536][i%3]);
      box(u+2.9,y,-p.southDepth+.32,.1,1.36,.05,white,paint,-.62);
      box(u+3.34,y+.6,-p.southDepth+.32,.52,.06,.52,gold,paint,0,0,Math.PI/2,round);
    }
  }
}

function basketball({box,block,p}){
  const x=(p.left-3)/2,mid=-p.d/2;
  const line=(u,v,w,d)=>box(u,.045,v,w,.009,d,white);
  box(x,.016,mid,-p.left-3.4,.026,p.d-.6,teal,floor);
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
    for(let j=-4;j<=4;j++){
      const u=x+j*3.46,v=s>0?-.28:-p.d+.24;
      box(u,3.84,v,2.12,6.83,.075,0xffffff,glazing);
      for(let a=-3;a<=3;a++)box(u+a*.31,3.84,v-s*.061,.03,6.83,.034,steel);
      for(let a=1;a<=7;a++)box(u,a,v-s*.05,2.14,a===5?.39:.045,.05,steel);
    }
  }
  for(let i=0;i<9;i++){
    const z=-2-i*3.67;
    box(p.left+.23,3.86,z,.09,6.9,2.18,0xffffff,glazing);
    for(let k=-3;k<=3;k++)box(p.left+.31,3.86,z+k*.32,.04,6.91,.035,steel);
    for(let k=1;k<=7;k++)box(p.left+.31,k,z,.04,k===5?.38:.045,2.2,steel);
    box(p.left+.47,2.45,z+1.45,.45,.14,.45,steel,paint,Math.PI/2,0,0,round);
    box(-3.14,6.54,z,.09,1.53,2.57,steel);
    for(const a of [-1,1])box(-3.2,6.54,z+a*.61,.04,1.42,1.17,0xffffff,glazing);
    if(i===2||i===6)block(-3.53,.24,z,.48,.48,2.74,0xc68c52);
  }
  line(x,mid,15,.05);
  box(x,.046,mid,1,1,1,white,paint,0,0,-Math.PI/2,circle);
}

export function gymAccess(p,name){
  const {at,across,outward,deck,yaw,corner,left,right,d,southDepth}=p;
  const inside=(u,v)=>u>=left&&u<=right&&v<=0&&v>=-(u<corner?d:southDepth);
  const hall={
    floor(x,z){
      const u=across(x,z),v=outward(x,z);
      if(inside(u,v))return deck;
      if(v<=0||v>12||u< -12.5||u>4.5)return;
      const i=Math.max(0,Math.ceil((v-landing)/tread));
      return deck-rise*(Math.abs(u)<=half?Math.min(3,i):3);
    },
    ceiling(x,z){
      const u=across(x,z),v=outward(x,z);
      return inside(u,v)?deck+(u>=-3&&u<=corner&&v>=-7.8?3.83:p.height-.1):Infinity;
    },
    blocked(x,z,r){
      const u=across(x,z),v=outward(x,z);
      if(u<left-r||u>right+r||v>2.34+r||v< -southDepth-r)return false;
      if(Math.abs(Math.abs(u)-1.6)<r+.05&&v>-.12-r)return true;
      return p.solids.some(([a,b,w,h])=>Math.abs(u-a)<w+r&&Math.abs(v-b)<h+r);
    },
    update(pos){
      if(!pos)return '';
      const u=across(pos.x,pos.z),v=outward(pos.x,pos.z);
      if(!inside(u,v))return '';
      return name+' · '+(u< -3?'篮球馆':u>corner?'羽毛球馆':v< -7.8?'馆间通道':'入口大厅');
    }
  };
  return {hall,entrance:at(0,8),entranceYaw:yaw,interior:{position:at(0,-2.1),yaw,label:'进楼'},
    rooms:[{label:'篮球馆',position:at(-10,-4.25),yaw:yaw+.63},
      {label:'羽毛球馆',position:at(10,-4.25),yaw:yaw-.83}]};
}
