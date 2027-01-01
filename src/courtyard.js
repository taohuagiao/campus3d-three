import {garden} from './vegetation.js';
import {MeshBasicMaterial} from 'three';
import {builder,paint,round,texture} from './indoor-kit.js';


export function courtyard([north,south,third],group){
  const {box,finish}=builder(),plants=garden();
  const x=north.west+.15,a=north.s,b=south.n;
  const cap=0xe8e1cf;
  const pole=(x,y,z,w,h,c,rx=0,rz=0)=>box(x,y,z,w,h,w,c,paint,rz,0,rx,round);
  const solids=[];
  const start=south.west-3,stop=south.left;
  box((start+stop)/2,.012,b-2.1,stop-start,.055,4.18,0xd8cbb7);
  for(let i=0;i<3;i++){
    const d=1.2-i*.38;
    box((south.west+stop)/2,.012+i*.012,b-d/2,stop-south.west,.06+i*.024,d,0xb48072);
  }
  const path=x-11;
  for(let i=0;i<19;i++)box(path,.024,b-4.2-(i+.5)*.235,2.36,.064,.23,i%3?0xc69285:0xce9c88);
  for(const side of [-1,1])box(path+side*1.22,.032,b-6.43,.085,.08,4.46,cap);
  for(const [u,v] of [[x-17,b-6],[x-25,b-6],[x+4,a+4]])
    plants.bush(u,.36,v,1.38,.68,1.17,0x49733e);
  wisdomSquare(south,third,{box,pole,solids,plants});
  const court=finish();
  court.name='教学楼庭院 · 开放中庭与智慧广场';
  group.add(court);
  plants.finish(group);
  return {blocked:(u,v,r)=>solids.some(([l,n,h,s])=>u>l-r&&u<h+r&&v>n-r&&v<s+r)};
}

function wisdomSquare(north,south,{box,pole,solids,plants}){
  const west=north.west+.4,east=south.left,a=north.s,b=south.n;
  const gate=-85.06,stone=0xd4c8b2;
  const pave=(l,r,u,v,c=stone,h=.07)=>box((l+r)/2,h/2-.01,(u+v)/2,r-l,h,v-u,c);
  const l=west+6,r=east-6,top=gate+2.65,bottom=b-3.7;
  pave(west+3.1,east,gate-2.65,top);
  pave(west+3.1,l,top,b);
  pave(r,east,top,b);
  pave(l,r,bottom,b);
  pave(west+3.1,west+26,a,gate-2.65);
  pave(west,west+3.1,gate-2.65,top);
  for(const z of [top,bottom])pave(l,r,z-.09,z+.09,0x989685,.16);
  for(const u of [l,r])pave(u-.09,u+.09,top,bottom,0x989685,.16);
  for(let j=0;j<3;j++)pave(west+5.4,east,b-1.08+j*.36,b-.72+j*.36,0xb58072,.09+j*.048);
  for(const [start,end] of [[a,gate-2.75],[gate+2.75,b]]){
    pave(west+2.92,west+3.08,start,end,0x99988b,.17);
    for(let v=start+.9;v<end;v+=2.55){
      plants.grass(west+1.3,0,v);
      plants.bush(west+1.7,.69,v+.86,1.23,1.18,1.25,0x597e24,v);
    }
  }
  for(let i=0;i<5;i++){
    for(const v of [top+2.42,bottom-1.54])
      plants.bush(l+6+i*7.5,.38,v,1.8,.72,1.35,0x447040);
  }
  const u=l+1.35,v=top+1.07;
  const map=texture('wisdom-notice',256,384,ctx=>{
    const sky=ctx.createLinearGradient(0,0,0,384);
    sky.addColorStop(0,'#88c7e4');sky.addColorStop(.66,'#f9ffef');sky.addColorStop(1,'#4592b1');
    ctx.fillStyle=sky;ctx.fillRect(0,0,256,384);
    ctx.fillStyle='#ae3731';ctx.font='bold 32px sans-serif';
    ['为党育人','为国育才','立德树人'].forEach((line,i)=>[...line].forEach((c,j)=>ctx.fillText(c,176-i*66,82+j*73)));
  });
  for(const side of [-1,1])pole(u,1.15,v+side*.62,.06,2.3,0x807e78);
  box(u,1.48,v,.08,1.6,1.21,0xffffff,new MeshBasicMaterial({map}),0,-Math.PI/2);
  solids.push([u-.06,v-.66,u+.06,v+.66]);
}
