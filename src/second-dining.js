import * as T from 'three';
import {lit,sign,texture,round} from './indoor-kit.js';

const inox=new T.MeshStandardMaterial({metalness:.26,roughness:.34,emissive:0x63676a});
const pane=new T.MeshStandardMaterial({transparent:true,opacity:.21,roughness:.18,depthWrite:false});
let floorMaterial;
export function diningTile(){
  if(floorMaterial)return floorMaterial;
  const map=texture('dining-tile',512,512,ctx=>{
    ctx.fillStyle='#826761';ctx.fillRect(0,0,512,512);
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      ctx.fillStyle=['#c99e90','#cba193','#c69c8e'][(i*i+j*7+i*j)%3];
      ctx.fillRect(i*64,j*64,63,63);
    }
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.set(1/4.8,1/4.8);
  return floorMaterial=new T.MeshStandardMaterial({map,roughness:.54,side:T.DoubleSide});
}

export function secondDining(p,b,H,box,blocks){
  const {minX:L,maxX:R,minZ:N,maxZ:S}=b;
  const white=0xf5f6f2,metal=0xa0acb3,gold=0xf4b626,dark=0x52616a;
  const solid=(x,y,z,w,h,d,c)=>{box(x,y,z,w,h,d,c,c===metal?inox:undefined);blocks.push([x,z,w/2,d/2])};
  const front=S-7;

  box((L+R-3)/2,.45,S-1.2,R-L-27,.9,1,metal);
  box((L+R-3)/2,1.85,S-.26,R-L-27,.13,.36,metal);
  const rooms=[{x:L+6,z:front,w:12,d:7,name:'空房间'},{x:R-11,z:front,w:8,d:7,name:'洗碗间'}];
  const flights=[{x:R-4,z:S-5.68},{x:R-10,z:N+5.68,dir:-1}];
  for(const {x,z,w,name} of rooms){
    for(const s of [-1,1]){
      if(name==='空房间'&&s<0)solid(L,2,z+1.6,.12,4,3.2,white);
      else solid(x+s*w/2,2,z+3.5,.12,4,7,white);
      solid(x+s*(w+2)/4,2,z,(w-2)/2,4,.12,white);
    }
    box(x,3.35,z,2,1.4,.12,white);
    box(x,2.96,z-.09,2,.42,.04,white,sign(name),0,Math.PI);
  }
  function sinks(x,z){
    solid(x,.46,z,6,.92,1,metal);
    for(let i=-2;i<=2;i++){
      box(x+i,.93,z,.88,.03,.68,dark);
      box(x+i,1.13,z+.39,.05,.46,.05,metal);
      box(x+i,1.35,z+.19,.05,.05,.45,metal);
    }
  }
  sinks(R-11,S-1);
  const number=i=>{
    const map=texture('stall-number'+i,512,128,ctx=>{
      ctx.fillStyle='#ffc233';ctx.fillRect(0,0,512,128);
      ctx.fillStyle='#b0321d';ctx.textAlign='center';ctx.font='bold 78px sans-serif';
      ctx.fillText(String(i).padStart(2,'0'),256,90);
      ctx.beginPath();ctx.arc(256,63,59,0,2*Math.PI);ctx.lineWidth=4;ctx.strokeStyle='#b0321d';ctx.stroke();
    });
    return new T.MeshBasicMaterial({map});
  };
  const width=(R-L-27)/16;
  for(let i=0;i<16;i++){
    const x=L+12+width*(i+.5);
    solid(x,.53,front,width,1.06,.98,gold);
    box(x,1.08,front,width,.07,1.1,metal);
    box(x,3.3,front,width,1.6,.34,gold);
    box(x,2.97,front-.19,width-.15,.62,.04,white,number(i+1),0,Math.PI);
    box(x-width/2,1.8,front,.1,1.55,.16,metal);
    box(x,2.04,front-.16,width-.1,.92,.04,0xd9eafa,pane);
    box(x,1.56,front-.16,width,.045,.08,metal,inox);
    for(let j=-2;j<=2;j++){
      box(x+j*.43,1.16,front,.41,.09,.56,metal,inox);
      box(x+j*.43,1.214,front,.35,.023,.49,[0xbd6331,0x718843,0xe1ac46][(i+j+2)%3]);
    }
  }
  for(const u of [6,12,18,23,34,40,46,52,58])for(const v of [4,7,10,17,20]){
    if(v<10&&u>=46)continue;
    const x=L+u,z=N+v;
    solid(x,.76,z,3.8,.09,.84,metal);
    for(const s of [-1,1]){
      solid(x,.43,z+s*.8,3.8,.08,.38,metal);
      box(x+s*1.45,.36,z,.09,.72,.09,metal,inox);
      box(x+s*1.45,.23,z,.08,.09,1.7,metal,inox);
      for(const t of [-1,1]){
        box(x+s*1.45,.22,z+t*.8,.08,.39,.08,metal,inox);
        box(x+s*1.45,.035,z+t*.8,.09,.07,.09,dark);
      }
    }
    box(x,H-.45,z,2.3,.09,.22,white,lit);
    for(const dx of [-.85,.85])box(x+dx,H-.3,z,.018,.3,.018,dark);
  }
  for(const u of [9,21,37,49])for(const v of [8.5,18.5]){
    solid(L+u,2,N+v,.6,4,.6,white);
    box(L+u,2.8,N+v,.63,.38,.63,gold);
    box(L+u,4.04,N+v,.45,.1,.45,white);
    box(L+u,3.95,N+v,9,.26,.37,white);
    box(L+u+2,3.73,N+v,1,.51,1,dark);
    box(L+u+2,3.44,N+v,1.13,.1,1.13,white);
    for(let i=-4;i<=4;i++)box(L+u+2+i*.078,3.38,N+v,.044,.026,.72,dark);
    box(L+u-2,3.7,N+v,.04,.8,.04,white);
    box(L+u-2,3.28,N+v,.24,.16,.24,white,undefined,0,0,0,round);
    for(let j=0;j<3;j++){
      const a=j*Math.PI*2/3;
      box(L+u-2+.39*Math.cos(a),3.28,N+v-.39*Math.sin(a),.66,.03,.12,white,undefined,0,a);
    }
  }
  for(const v of [8.5,18.5]){
    for(let i=0;i<3;i++)box(L+30,3.75,N+v+i*.105,55,.084,.084,0x292932);
  }
  for(const [x,label] of [[L+10,'餐具回收'],[R-11,'洗碗间']]){
    box(x,2.32,front-.26,1.9,.46,.05,white,sign(label),0,Math.PI);
    if(x===L+10){
      solid(x,.44,front-.65,2,.88,.94,metal);
      for(let i=0;i<6;i++)box(x,.92+i*.035,front-.68,.62,.028,.42,white);
    }
  }
  return {rooms,flights,front};
}
