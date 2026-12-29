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
  const north=[11,15,17,19,23].includes(id),west=[12,14,27].includes(id);
  const nx=west?-1:id===13?1:0,nz=nx?0:north?-1:1;
  const x=west?minX:nx?maxX:id===22?-215:cx;
  const z=id===14?local(1287.44,440).z:id===27?canteenDoor.z:nx?-193.78:north?minZ:maxZ;
  const yaw=Math.atan2(nx,nz);
  const at=(u,v)=>[x+nz*u+nx*v,z-nx*u+nz*v];
  const across=(a,b)=>nz*(a-x)-nx*(b-z);
  const outward=(a,b)=>nx*(a-x)+nz*(b-z);
  const deck=id===27?terraceHeight(x,z)+4.4:id===14?terraceHeight(x-2,z)+.3:base+.3;
  const height=id===28?9:props.category==='dorm'?3.25:3.9;
  const half=id===28?23:props.category==='lab'?10:id===27?7:6;
  const depth=id===28?47:id===27?21:props.category==='lab'?11:9.5;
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
  return {id,court,main,x,z,nx,nz,yaw,at,across,outward,deck,base,height,w,d,solids:[]};
}

// Subdivide just the wall quad that contains the doorway. Interpolate the
// original UVs so window rows on either side stay aligned.
export function openHall(geo,solid,p,offset){
  const {across,outward,at,w,d}=p;
  const ring=solid[0];
  const i=ring.findIndex(([x,z],k)=>k+1<ring.length&&Math.abs(outward(x,z))<.01&&
    Math.abs(outward(...ring[k+1]))<.01&&across(x,z)*across(...ring[k+1])<0);
  if(i<0)return;
  const gap=1.68;
  const cut=[[-gap,0],[-gap,-.45],[-w,-.45],[-w,-d],[w,-d],[w,-.45],[gap,-.45],[gap,0]];
  if(across(...ring[i])>0)cut.reverse();
  ring.splice(i+1,0,...cut.map(c=>at(...c)));
  cutQuad(geo,p,offset);
  if(p.court)cutQuad(geo,{...p,outward:(x,z)=>outward(x,z)+d},offset);
}

function cutQuad(geo,p,offset){
  const {across,outward}=p,gap=1.68;
  const {position}=geo.attributes;
  const sides=geo.groups[1];
  for(let j=sides.start;j<sides.start+sides.count;j+=6){
    const u=k=>across(position.getX(k),position.getZ(k));
    if(Math.abs(outward(position.getX(j),position.getZ(j)))>.01||
       Math.abs(outward(position.getX(j+1),position.getZ(j+1)))>.01||u(j)*u(j+1)>=0)continue;
    const bottom=p.deck-p.base-offset,top=bottom+2.92;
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
  return {...batch,box(x,y,z,w,h,d,c,yaw=0,...rest){
    const u=p.across(x,z),v=p.outward(x,z);
    const along=Math.abs(Math.cos(yaw-p.yaw))>.5;
    const span=(along?w:d)/2,thick=(along?d:w)/2;
    const bottom=p.deck-base;
    if((Math.abs(v)>thick+2.15&&(!p.court||Math.abs(v+p.d)>thick+.15))||Math.abs(u)>span+1.68||y-h/2>=bottom+2.91||y+h/2<=bottom+.01)
      return batch.box(x,y,z,w,h,d,c,yaw,...rest);
    const draw=(a,b,cy,dy)=>{
      if(b-a<.002||dy<.002)return;
      const [px,pz]=p.at((a+b)/2,v);
      batch.box(px,cy,pz,along?b-a:w,dy,along?d:b-a,c,yaw,...rest);
    };
    draw(u-span,-1.68,y,h);
    draw(1.68,u+span,y,h);
    const top=bottom+2.92;
    if(y+h/2>top)draw(Math.max(u-span,-1.68),Math.min(u+span,1.68),(y+h/2+top)/2,y+h/2-top);
  }};
}

const white=0xf2f1e9,steel=0x526069,wood=0xc68c52,blue=0x214b69;
export function buildHall(p,props,parent){
  const {box,finish}=builder(),{id,w,d,height:H,deck,base,solids}=p;
  const block=(x,y,z,a,b,c,color)=>{
    solids.push([x,z,a/2,c/2]);
    box(x,y,z,a,b,c,color);
  };
  const text=(x,y,z,a,b,t,ry=0)=>box(x,y,z,a,b,.045,0xffffff,sign(t),0,ry);
  const gym=id===28;
  const data={box,block,text,p};
  box(0,-.1,-d/2,w*2,.2,d+.1,0xe2dac7);
  box(0,H+.08,-d/2,w*2,.16,d,white);
  if(p.court)computerCourt(data);
  else if(gym){
    block((-w+5.5)/2,H/2,-d,w+5.5,H,.14,white);
    block((w+8.5)/2,H/2,-d,w-8.5,H,.14,white);
    box(7,(H+3)/2,-d,3,H-3,.14,white);
  }else block(0,H/2,-d,w*2,H,.14,white);
  for(const s of [-1,1]){
    const gap=gym?0:props.category==='dorm'?2:2.65;
    block(s*w,H/2,-(d+gap)/2,.13,H,d-gap,white);
    if(gap)box(s*w,(H+2.45)/2,-gap/2,.13,H-2.45,gap,white);
    box(s*(w+1.68)/2,H/2,-.37,w-1.68,H,.15,white);
    box(s*1.68,1.5,-.15,.12,3,.67,steel);
    for(const h of [.06,2.8])box(s*1.75,h,.64,.08,.08,1.39,steel);
    box(s*1.75,1.44,1.31,.08,2.78,.08,steel);
    box(s*1.71,1.13,1.13,.075,.64,.046,wood);
    box(s*1.75,1.45,.66,.04,2.69,1.32,0xffffff,doorGlass);
    box(s*(w-.09),.1,-(d+gap)/2,.08,.2,d-gap,steel);
  }
  box(0,(H+2.9)/2,-.36,3.38,H-2.9,.15,white);
  box(0,2.94,.03,3.55,.14,.98,steel);
  if(id!==14){
    box(0,3.1,1.21,5.4,.18,2.76,white);
    text(0,3.17,2.61,4.9,.55,props.name);
  }
  if(!gym){
    for(let j=1;j<d;j++)box(0,.002,-j,2*w,.004,.012,0xbdb8ae);
    for(let j=1-w;j<w;j++)box(j,.002,-d/2,.012,.004,d,0xbdb8ae);
    for(let j=2;j<d;j+=2.8)for(const s of [-1,1]){
      box(s*w*.46,H-.15,-j,1.85,.29,.19,white);
      box(s*w*.46,H-.31,-j,1.77,.04,.13,0xefffff,lit);
    }
    if(!p.court)text(0,H-.66,-d+.12,3.3,.56,props.name);
  }
  if(props.category==='dorm')dormRoom(data,id===24);
  else if(gym)sportsHall(data);
  else if(props.category==='lab')training(data);
  else if(id===27){
    for(const s of [-1,1])for(let j=0;j<6;j++){
      const z=-3-j*2.57;
      block(3.8*s,.77,z,3.9,.11,.85,wood);
      for(const k of [-1,1]){
        block(3.8*s,.43,z+k*.86,3.86,.08,.35,wood);
        box(s*3.8+k*1.53,.37,z,.095,.73,1.82,steel);
      }
    }
    for(let i=-1;i<=1;i++){
      block(i*4.25,.57,-19,4.16,1.14,1.12,wood);
      box(i*4.25,2.5,-19,4.16,.18,1.42,white);
      text(i*4.25,2.43,-18.24,4.15,.61,['面食','自选餐','饮品'][i+1]);
      for(const s of [-1,1])box(i*4.25+s*1.96,1.76,-18.52,.07,1.45,.07,steel);
      for(let j=-2;j<=2;j++)box(i*4.25+j*.72,1.18,-19,.62,.096,.76,0xbabfba);
    }
  }else if(id===31){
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
    floor:(x,z)=>inside(x,z)||inCourt(x,z)||(p.id===14&&Math.abs(across(x,z))<3.3&&outward(x,z)>=0&&outward(x,z)<3.9)?deck:undefined,
    ceiling:(x,z)=>inside(x,z)?deck+height:Infinity,
    blocked(x,z,r){
      const u=across(x,z),v=outward(x,z);
      if(Math.abs(u)>w+1||v>1.6||v< -d-1&&!p.court)return false;
      if(p.court&&v< -d){
        if(z<p.court.minZ||Math.abs(u)>10.5)return false;
        if(z<p.court.minZ+1+r||Math.abs(u)>9.95-r)return true;
      }
      if(Math.abs(u)>1.62-r&&Math.abs(u)<1.86+r&&v>-.44-r)return true;
      return solids.some(([a,b,l,h])=>Math.abs(u-a)<l+r&&Math.abs(v-b)<h+r);
    },
    update(pos){if(pos&&inCourt(pos.x,pos.z))return props.name+' · 一楼中庭';return pos&&inside(pos.x,pos.z)?props.name+' · '+(p.id===28?(outward(pos.x,pos.z)<-24?'篮球馆':'羽毛球馆'):props.category==='dorm'?(p.id===24?'上床下桌':'八人间'):'入口层'):''}
  };
  const rooms=p.id===28?[
    {label:'羽毛球馆',position:at(3,-5),yaw:0},
    {label:'篮球馆',position:at(-3,-35),yaw:-Math.PI/2}
  ]:p.court?[
    {label:'一楼中庭',position:at(0,-17),yaw:0},
    {label:'读书角',position:at(-2.35,-10.6),yaw:1.86},
    {label:'智能楼宇实训',position:at(0,-1.55),yaw:-.85}
  ]:[];
  return {hall,rooms,entrance:at(0,p.id===27?15:3.4),entranceYaw:p.yaw,
    interior:{position:at(0,props.category==='dorm'?-2.72:-2.1),yaw:p.yaw,label:props.category==='dorm'?'进宿舍':props.category==='lab'?'进实训室':'进楼'}};
}

function sportsHall({p,box,block,text}){
  const green=0x13805e,teal=0x30988d,gold=0xf6b52e;
  const line=(x,z,w,d)=>box(x,.035,z,w,.012,d,white);
  const hoop=new T.TorusGeometry(.235,.025,8,32);
  const circle=(x,z,r,arc=Math.PI*2,rot=0)=>{
    const tube=new T.TorusGeometry(r,.025,4,72,arc);
    box(x,.04,z,1,1,1,white,paint,0,rot,-Math.PI/2,tube);
  };
  for(let i=-2;i<=2;i++){
    const x=i*8;
    box(x,.016,-12,7.96,.026,16.8,teal);
    for(const s of [-1,1]){
      for(const a of [2.59,3.05])line(x+s*a,-12,.045,13.4);
      for(const a of [1.98,5.94,6.7])line(x,-12+s*a,6.1,.045);
      line(x,-12+s*4.34,.045,4.72);
      block(x+s*3.13,.82,-12,.074,1.64,.074,gold);
      box(x+s*3.13,.11,-12,.3,.16,.68,gold);
    }
    block(x,1.16,-12,6.2,.76,.018,net);
    for(let k=-35;k<=35;k++)box(x+k*.088,1.16,-12,.007,.76,.008,steel);
    for(let k=0;k<9;k++)box(x,.8+k*.086,-12,6.2,.008,.008,steel);
    box(x,1.55,-12,6.22,.04,.035,white);
  }
  for(const s of [-1,1]){
    block(s*12.6,4.5,-23,20.8,9,.22,white);
    box(s*12.6,4,-22.86,20.8,8,.08,green);
    box(s*22.83,4,-11.5,.21,8,23,green);
    for(let j=0;j<6;j++){
      const x=s*(3.85+j*3.34);
      for(const y of [2.1,5.88]){
        box(x,y,-22.76,1.73,2.46,.07,white);
        box(x,y,-22.71,1.6,2.34,.06,[blue,0x983849,0x268cb6][j%3]);
        box(x,y,-22.66,.33,1.86,.04,white,paint,j%2?.48:-.48);
        box(x+.4,y+.65,-22.6,.41,.41,.41,gold,paint,0,0,0,round);
      }
    }
    box(s*12,4.4,-1.9,22,.27,3.7,green);
    box(s*12,4.9,-3.74,22,.9,.16,green);
    box(s*12,5.46,-3.74,22,.08,.07,steel);
    for(let j=0;j<4;j++)block(s*(4+j*5.8),4.5,-3.62,.39,9,.43,green);
  }
  text(0,3.77,-22.84,4.5,.71,'室内篮球馆');
  text(0,3.77,-23.16,4.5,.71,'羽毛球馆',Math.PI);
  box(0,6,-23,4.4,6,.22,white);
  box(0,.014,-35,45.6,.026,23.6,teal);
  box(0,.027,-35,28,.01,15,0xc95e55);
  for(const s of [-1,1]){
    line(0,-35+s*7.5,28,.045);line(s*14,-35,.045,15);
    box(s*11.1,.032,-35,5.8,.006,4.9,teal);
    for(const k of [-1,1])line(s*11.1,-35+k*2.45,5.8,.045);
    line(s*8.2,-35,.05,4.9);
    circle(s*8.2,-35,1.8);
    circle(s*12.46,-35,6.75,Math.PI,s*Math.PI/2);
    block(s*15.2,1.41,-35,1.14,2.82,1.22,blue);
    box(s*13.96,2.96,-35,2.65,.23,.28,blue);
    box(s*12.73,3.46,-35,.11,1.09,1.88,0xbbdce7);
    box(s*12.42,3.05,-35,1,1,1,0xc9431b,paint,0,0,Math.PI/2,hoop);
    for(let j=0;j<12;j++)box(s*12.42+.2*Math.cos(j*.524),2.85,-35+.2*Math.sin(j*.524),.014,.39,.014,white);
    for(let j=0;j<7;j++){
      const z=-25-j*3.33;
      box(s*22.86,3.7,z,.09,6.76,2.12,0xcbe2e9,lit);
      for(let k=-3;k<=3;k++)box(s*22.78,3.7,z+k*.32,.04,6.8,.035,steel);
      for(let k=1;k<=6;k++)box(s*22.78,k,z,.04,k===4?.32:.045,2.16,steel);
    }
  }
  line(0,-35,.05,15);circle(0,-35,1.8);
  for(const s of [-1,1])for(let k=0;k<8;k++){
    const x=s*(1.72+k*2.7);
    box(x,4.5,-46.85,1.85,6.56,.08,0xd6e9ed,lit);
    for(let j=-2;j<=2;j++)box(x+j*.4,4.5,-46.77,.034,6.56,.06,steel);
    for(let j=0;j<7;j++)box(x,1.4+j,-46.76,1.85,.05,.07,steel);
  }
  for(let z=-2;z>-47;z-=5.4){
    box(0,8.46,z,46,.51,.32,steel);
    for(let x=-20;x<=20;x+=5){
      box(x,7.97,z,.025,1.24,.025,ink);
      box(x,7.35,z,.5,.13,.5,0xf3fcff,lit,0,0,0,round);
    }
  }
  for(let x=-22;x<23;x++)box(x,8.87,-23.5,.11,.22,47,steel);
}
const net=new T.MeshLambertMaterial({color:0x354847,transparent:true,opacity:.32,depthWrite:false});

function training({box,block,text,p}){
  const {w,d,id}=p;
  const computer=id===5||id===6;
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const z=-3.3-i*2.47;
      for(let j=0;j<3;j++){
        const x=s*(2.5+j*1.92);
        block(x,.74,z,1.85,.11,.78,0xbccbd3);
        for(const k of [-1,1])box(x+k*.79,.37,z,.09,.74,.72,steel);
        box(x,.96,z,.09,.43,.09,steel);
        box(x,1.26,z,.99,.59,.1,ink);
        box(x,1.26,z+.055,.89,.49,.02,computer?0x427da7:0x355c62);
        box(x,.826,z+.24,.57,.045,.22,ink);
        block(x,.41,z+.74,.52,.095,.48,wood);
        for(const k of [-1,1])box(x+k*.19,.19,z+.74,.05,.38,.43,steel);
        if(j===2||id===6){
          box(x,1.31,z-.44,1.81,1.18,.13,steel);
          for(const k of [-1,1]){
            box(x+.66*k,1.35,z-.34,.3,.95,.065,white);
            for(let b=0;b<6;b++)box(x+.66*k,1+b*.13,z-.29,.16,.06,.055,[blue,ink,0xb83928][b%3]);
          }
          box(x+.68,2,z-.41,.061,.79,.061,steel);
          box(x+.68,2.34,z-.25,.19,.15,.47,white);
          box(x+.68,2.23,z-.09,.15,.16,.15,ink,paint,0,0,0,round);
        }
      }
    }
    for(let j=0;j<4;j++){
      box(s*(w-.12),1.95,-2-j*2.5,.08,2.35,2.14,0xcee3ec,lit);
      for(let i=0;i<8;i++)box(s*(w-.2-i%2*.04),1.96,-1.09-j*2.5-i*.093,.12,2.42,.102,i%2?0x90a873:0x748c57);
    }
  }
  text(0,p.court?3.39:2.15,-d+.12,4.7,.61,computer?'计算机综合实训室':'专业技能实训室');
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
    // Red tiled pilasters, grille, pale infill and classroom windows.
    for(let i=0;i<5;i++){
      const x=s*(4.15+i*4.26);
      for(let k=0;k<24;k++)box(x-1.94+k*.167,1.65,1.03,.024,3.25,.038,steel);
      for(let k=0;k<7;k++)box(x,.25+k*.44,1.03,4.16,.032,.043,steel);
      box(x+s*2.04,10.6,.84,.39,21.2,.48,terra);
      for(let j=1;j<=4;j++){
        const y=j*4.4;
        box(x,y+.57,.67,4.2,1.16,.29,0xe2cb98);
        box(x,y+2.44,.64,4.14,2.62,.14,0x7da2b0);
        box(x,y+4,.84,4.27,.74,.43,terra);
        for(let k=0;k<6;k++)box(x-1.69+k*.68,y+2.43,.76,.048,2.61,.12,steel);
      }
    }
  }
  box(0,3.46,-d,3.3,1,.19,white);
  box(0,-.11,mid,20,.22,len,0xcfcabb);
  box(0,2,back,20,4,.15,white);
  for(let i=0;i<114;i++)box(-9.89+i*.175,1.95,back+2.45,.025,3.9,.025,steel);
  for(const y of [1,2.25,3.68])box(0,y,back+2.45,20,.042,.047,steel);
  p.solids.push([0,back+2.45,10,.08]);
  box(0,4,1.28,15,.91,.15,0xb23632);
  for(const s of [-1,1]){
    for(let j=0;j<5;j++)box(s*1.91,6.04+j*3.57,1.01,3.78,3.46,.18,0x913e32);
    for(let j=0;j<4;j++)box(s*1.91,6.84+j*4.4,1.16,3.27,2.44,.14,0x83a6ad);
  }
  text(0,3.97,1.38,13.6,.82,'计算机工程系 · 实训中心');
  // Shared reading table and books behind the computer benches.
  const x=-5.7;
  block(x,.76,-11.3,3.96,.09,1.01,wood);
  for(const side of [-1,1]){
    for(let j=0;j<4;j++){
      const u=x-1.53+j*1.01;
      block(u,.46,-11.3+side*.81,.57,.08,.54,white);
      box(u,.78,-11.3+side*1.06,.57,.6,.054,wood);
      for(const k of [-1,1])box(u+k*.22,.23,-11.3+side*.81,.046,.46,.46,steel);
    }
    box(x+side*1.86,.38,-11.3,.077,.76,.86,white);
  }
  block(x,1.23,-13.37,4.23,2.46,.48,wood);
  for(let k=0;k<5;k++)for(let i=0;i<45;i++)box(x-1.97+i*.089,.33+k*.43,-13.07,.078,.32+.056*Math.sin(i*5+k),.2,
    [white,terra,blue,0x83bace,0xe4bf79][(i+2*k)%5]);
  text(x,2.85,-13.18,2.81,.54,'读书时光');
}
const newLeaf=new T.DodecahedronGeometry(.5);
