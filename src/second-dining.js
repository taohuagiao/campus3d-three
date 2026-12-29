import {lit,sign} from './indoor-kit.js';

export function secondDining(p,b,H,box,blocks){
  const {minX:L,maxX:R,minZ:N,maxZ:S}=b;
  const white=0xf5f6f2,metal=0xa0acb3,gold=0xf4b626,dark=0x52616a;
  const solid=(x,y,z,w,h,d,c)=>{box(x,y,z,w,h,d,c);blocks.push([x,z,w/2,d/2])};
  const front=S-7;
  box((L+R)/2,2,S-.12,R-L,4,.16,white);
  box((L+R-3)/2,.45,S-1.2,R-L-27,.9,1,metal);
  box((L+R-3)/2,1.85,S-.26,R-L-27,.13,.36,metal);
  const rooms=[{x:L+6,z:front,w:12,d:7,name:'空房间'},{x:R-11,z:front,w:8,d:7,name:'洗碗间'}];
  const flights=[{x:R-4,z:S-6},{x:R-10,z:N+2}];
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
  const width=(R-L-27)/10;
  for(let i=0;i<10;i++){
    const x=L+12+width*(i+.5);
    solid(x,.53,front,width,1.06,.98,white);
    box(x,1.08,front,width,.07,1.1,metal);
    box(x,3.3,front,width,1.6,.34,gold);
    box(x,2.97,front-.19,width-.15,.62,.04,white,sign(`${i+1} 号窗口`),0,Math.PI);
    box(x-width/2,1.8,front,.1,1.55,.16,metal);
    for(let j=-2;j<=2;j++)box(x+j*.61,1.17,front,.55,.12,.56,dark);
  }
  for(const u of [6,12,18,23,34,40,46,52,58])for(const v of [4,7,10,17,20]){
    if(v<10&&u>=46)continue;
    const x=L+u,z=N+v;
    solid(x,.76,z,3.8,.09,.84,0xd2d9dc);
    for(const s of [-1,1]){
      solid(x,.43,z+s*.8,3.8,.08,.38,metal);
      box(x+s*1.45,.36,z,.09,.72,1.95,dark);
    }
    box(x,H-.45,z,2.3,.09,.22,white,lit);
  }
  for(const u of [9,21,37,49])for(const v of [8.5,18.5]){
    solid(L+u,2,N+v,.6,4,.6,white);
    box(L+u,2.8,N+v,.63,.38,.63,gold);
    box(L+u,3.85,N+v,.3,.15,15,dark);
  }
  return {rooms,flights,front};
}
