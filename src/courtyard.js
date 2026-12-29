import {DodecahedronGeometry} from 'three';
import {builder,paint,round} from './indoor-kit.js';
const canopy=new DodecahedronGeometry(.5);

export function courtyard([north,south],group){
  const {box,finish}=builder();
  const x=north.west+.15,a=north.s,b=south.n,end=b-4.7;
  const iron=0x252631,brick=0xb96951,cap=0xe8e1cf;
  const pole=(x,y,z,w,h,c,rx=0,rz=0)=>box(x,y,z,w,h,w,c,paint,rz,0,rx,round);
  const solids=[];
  // Brick plinth, capped piers and wrought iron panels.
  const pitch=(end-a)/4;
  box(x,.19,(a+end)/2,.32,.44,end-a,brick);
  box(x,.43,(a+end)/2,.38,.09,end-a,cap);
  for(let i=0;i<=4;i++){
    const z=a+i*pitch;
    box(x,1.39,z,.39,2.82,.39,brick);
    for(const [y,w,h] of [[.24,.47,.5],[2.75,.48,.12],[2.87,.57,.12]])
      box(x,y,z,w,h,w,cap);
    if(!i)continue;
    for(const y of [.59,.88,2.02,2.28])box(x,y,z-pitch/2,.055,.052,pitch,iron);
    for(let j=1;j<16;j++){
      const u=z-j*pitch/16;
      box(x,1.48,u,.032,2.03,.032,iron);
      box(x,2.46,u,.065,.085,.065,iron,paint,0,0,Math.PI/4);
      if(j%2)for(const h of [.735,2.15])for(let k=0;k<8;k++){
        const t=k*Math.PI/4;
        box(x,h+.119*Math.cos(t),u+.119*Math.sin(t),.026,.028,.103,iron,paint,0,0,t);
      }
    }
  }
  solids.push([x-.21,a,x+.21,end]);
  // Open leaf folded towards the lawn, clear of the path.
  for(const y of [.14,2.61])box(x-1,y,end,2,.065,.065,0x756e60);
  for(let j=0;j<=14;j++)box(x-j/7,1.38,end,.035,2.5,.035,0x756e60);
  solids.push([x-2,end-.04,x,end+.04]);
  const start=south.west-3,stop=south.left;
  box((start+stop)/2,.012,b-2.1,stop-start,.055,4.18,0xd8cbb7);
  for(let i=0;i<3;i++){
    const d=1.2-i*.38;
    box((south.west+stop)/2,.012+i*.012,b-d/2,stop-south.west,.06+i*.024,d,0xb48072);
  }
  const path=x-11;
  for(let i=0;i<19;i++)box(path,.024,b-4.2-(i+.5)*.235,2.36,.064,.23,i%3?0xc69285:0xce9c88);
  for(const side of [-1,1])box(path+side*1.22,.032,b-6.43,.085,.08,4.46,cap);
  for(const [u,v,w] of [[x-4,b-12.7,.17],[x-17,b-6,.45],[x-25,b-6,.19],[x+4,a+4,.16],[x+13,b-6,.17]]){
    solids.push([u-w,v-w,u+w,v+w]);
    pole(u,2.7,v,w,5.4,0x715442);
    pole(u,.65,v,w+.025,1.35,0xe4dfce);
    for(const s of [-1,1]){
      pole(u+s*.55,1.18,v,.069,2.68,0x806348,0,s*.43);
      pole(u,1.18,v+s*.55,.069,2.68,0x806348,-s*.43);
    }
    pole(u,2.29,v,w+.19,.12,0x574634);
    for(let j=0;j<11;j++){
      const t=j*2.4,r=j%3*.78;
      box(u+Math.cos(t)*r,5.15+j%4*.42,v+Math.sin(t)*r,2.9,2.34,2.8,
        [0x608434,0x769840,0x476f36][j%3],paint,t,0,t,canopy);
    }
  }
  const court=finish();
  court.name='一教与二教 · 庭院西门';
  group.add(court);
  return {blocked:(u,v,r)=>solids.some(([l,n,h,s])=>u>l-r&&u<h+r&&v>n-r&&v<s+r)};
}
