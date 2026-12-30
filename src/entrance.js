import { terraceHeight } from './terraces.js';
import { gate, local } from './survey.js';
import { Group } from 'three';
import { sign,createBatch } from './architecture.js';

// Looking south from the avenue, the guard room and long inscription are
// on the viewer's right (west). Dimensions inferred from the front elevation.
export function buildMainGate(parent,{box:siteBox,post,crown},{tree,palm,addBarrier}) {
  const {x,z}=gate;
  const group=new Group();
  group.name='正门 · 回退';
  parent.add(group);
  const legacy=createBatch(group);
  let box=legacy.box;
  const cream='#f3eddd', red='#994f42', steel='#59636b', glass='#4b6877';
  const title='茂名职业技术学院';
  box(x,.28,z,10.3,.35,1.16,'#827972');
  box(x,1.13,z,10,1.48,.92,'#e1dfd7');
  sign(group,title,x,1.16,z-.47,8.6,.99,Math.PI,'#941f1b');
  addBarrier(x,z,10.3,1.16);
  box=siteBox;
  // The planted crescent is on the outer lawn, across the light paving.
  for(let i=-20;i<=20;i++){
    const u=i/20;
    crown(x+u*6.5,.26,z-12.6-1.8*(1-u*u),.67,.54,2.5-2.1*u*u,'#778539');
    crown(x+u*5.4,.26,z-.79,.44,.42,.55,i%3?'#994535':'#cc5e47');
  }
  for(const s of [-1,1]){

    for(const dz of [-16,-12,-9,1,4]){
      crown(x+s*9.96,.4,z+dz,.88,.67,.89,'#63833a');
      crown(x+s*9.96,.67,z+dz,.7,.44,.76,'#dc564f');
    }
    for(const v of [111,136,161]){
      const p=local(1120+s*45,v);
      palm(p.x,p.z);
    }
  }

  box=legacy.box;
  const booth=local(1100,188), bx=booth.x, bz=booth.z;
  box(bx,.74,bz,5.3,1.13,4.6,red);
  box(bx,2.37,bz,5.12,2.2,4.42,glass);
  for(const s of [-1,1]){
    for(const k of [-2,-1,0,1,2])box(bx+k*1.27,2.37,bz+s*2.24,.11,2.21,.13,cream);
    for(const k of [-1,0,1])box(bx+s*2.56,2.37,bz+k*2.21,.13,2.21,.13,cream);
    box(bx+s*2.34,4.6,bz,.42,1.74,3.66,cream);
  }
  box(bx,3.69,bz,5.62,.56,4.96,red);
  box(bx,4.06,bz,5.86,.18,5.12,cream);
  addBarrier(bx,bz,5.3,4.6);
  // Shallow wave canopy with continuous metal fascia and a shaded soffit.
  const wave=t=>5.95-.68*Math.sin(t*Math.PI*1.48);
  const span=12.6, n=24;
  for(let i=0;i<n;i++){
    const a=wave(i/n), b=wave((i+1)/n), w=span/n;
    const u=bx-4.8+w*(i+.5), roll=Math.atan2(b-a,w), len=Math.hypot(w,b-a)+.02;
    box(u,(a+b)/2,bz,len,.28,6.2,cream,0,0,roll);
    for(const side of [-1,1])box(u,(a+b)/2-.07,bz+side*3.1,len,.13,.09,steel,0,0,roll);
  }
  for(const [offset,width] of [[-19,9],[14,6.6]]){
    const u=x+offset;
    box(u,1.08,bz,width,1.8,.75,red);
    box(u,2.04,bz,width+.22,.14,.89,cream);
    addBarrier(u,bz,width,.75);
    if(offset<0)sign(group,title,u,1.18,bz-.39,7.96,.92,Math.PI,'#ffdc85');
  }
  // Short retracted sections at either side leave the centre open.
  for(const s of [-1,1]){
    box=legacy.box;
    const edge=x+s*5.2;
    box(edge,.93,bz,1.48,1.39,.49,steel);
    for(let i=0;i<6;i++)box(edge-.6+i*.24,1.04,bz,.07,1.61,.56,cream);
    addBarrier(edge,bz,1.48,.56);
    box=siteBox;
    for(const [v,length] of s<0?[[239,44]]:[[211,16],[261,21]]){
      const p=local(1120+s*16,v);
      for(let j=0;j<length;j++){
        const z=p.z-length/2+j+.5;
        const rise=terraceHeight(p.x+2.15,z)-terraceHeight(p.x-2.15,z);
        box(p.x,.31,z,Math.hypot(4.3,rise),.28,1.01,'#748a40',0,0,Math.atan2(rise,4.3));
        for(const k of [-1,1])box(p.x+k*2.15,.37,z,.2,.29,1.01,cream);
      }
      for(let j=0;j<length;j+=1.3)crown(p.x+s*1.1,.76,p.z-length/2+j+.6,1.72,1.09,1.8,j%2<1?'#934f46':'#658235');
    }
    for(const v of [204,221,251,270]){
      const p=local(1120+s*16,v);
      if(s<0)tree(p.x,p.z,.94);
      else palm(p.x,p.z);
    }
    for(const v of [225,270]){
      const p=local(1120+s*12,v);
      post(p.x,3.2,p.z,.15,6,.15,steel);
      box(p.x-s*.52,6.22,p.z,1.24,.14,.24,cream);
    }
  }
  legacy.finish();
  // Curbs follow the surveyed island. Leave the central crossing open.
  for(const s of [-1,1]){
    for(const [a,b] of [[117,134.5],[143.5,157]]){
      const p=local(1120+20*s,(a+b)/2);
      for(let j=0;j<9;j++){
        const len=(local(1120,b).z-local(1120,a).z)/9;
        box(p.x,.21,p.z+(j-4)*len,.28,.19,len-.012,'#d6b68a');
      }
    }
    for(let i=0;i<20;i++){
      const p=local(1120+(i-9.5)*1.71,s<0?115:160);
      box(p.x,.18,p.z,.94,.19,.19,'#e1c28f');
    }
    for(let i=0;i<4;i++){
      const u=x+s*(6+i*.82);
      post(u,.28,z+1.7,.067,.39,.067,steel);
      box(u,.48,z+1.7,.13,.075,.12,cream);
    }
    for(const u of [6,s<0?8.48:10.7])addBarrier(x+s*u,bz,.32,.46);
  }
  const stop=local(1120,277);
  box(stop.x,.327,stop.z,8,.03,.26,cream);
  for(const s of [-1,1]){
    const u=x+s*2.04, v=stop.z-4;
    box(u,.33,v,.19,.032,3.4,cream);
    for(const k of [-1,1])box(u+k*.31,.33,v+s*1.15,.2,.032,1.26,cream,k*s*.54);
  }
}
