import {meshWire,standFloor} from './sports.js';
import {buildDormLane} from './dorm-lane.js';
import { buildPowerSteps, powerFloor } from './power-steps.js';
import { buildBend } from './court-bend.js';
import * as THREE from 'three';
import { courts, local } from './survey.js';

const {west,east,north,south,start,end,lower,upper,steps,gates,halfGate}=courts;
const a=local(west,start), b=local(east,end);
const tread=(b.z-a.z)/steps;
const level=i=>lower+.34+(upper-lower)*i/steps;

export function courtFloor(x,z){
  const seat=standFloor(x,z);
  if(seat!=null)return seat;
  const stair=powerFloor(x,z);
  if(stair!=null)return stair;
  if(x<a.x || x>b.x || z<a.z || z>b.z)return null;
  return level(Math.ceil((z-a.z)/tread));
}

export function buildCourts(group,batch,obstacles){
  const {box}=batch;
  buildPowerSteps(batch,obstacles);
  buildBend(group,batch,obstacles);
  buildDormLane(group,obstacles);
  const low=level(0),high=level(steps),run=b.z-a.z,mid=(a.z+b.z)/2;
  const red='#a73439';
  // Three stair openings separated by two planted banks.
  const cuts=[west,1182,1209,1218,1245,east].map(u=>local(u,start).x);
  for(let j=0;j<cuts.length-1;j++){
    const left=cuts[j],right=cuts[j+1],x=(left+right)/2,w=right-left;
    if(j%2===0){
      for(let i=1;i<=steps;i++){
        const z=a.z+tread*(i-.5),y=level(i),base=low-.32;
        box(x,(y+base)/2,z,w,y-base,tread,red);
        box(x,y-.018,z,w,.036,tread+.002,'#77716e');
      }
      continue;
    }
    const slope=(high-low-.42)/run;
    box(x,(low+high)/2+.11-.35,mid,w-.24,.7,run,'#809052',0,0,0,slope);
    box(x,low+.13,a.z,w,.48,.15,red);
    box(x,high-.26,b.z,w,.52,.16,'#aaa39a');
    for(const edge of [left+.06,right-.06])
      box(edge,(low+high)/2-.14,mid,.12,.74,run,red,0,0,0,slope);
    obstacles.push([[[left,a.z],[right,a.z],[right,b.z],[left,b.z],[left,a.z]]]);
    box(x,low+.008,a.z-.26,w,.016,.32,'#594846');
    for(let k=0;k<w-.08;k+=.14)
      box(left+k+.04,low+.019,a.z-.26,.055,.01,.24,'#282426');
  }

  // The raised court has a red retaining wall along the power-house lane.
  const far=local(west,south);
  box(a.x-.045,high-1.04,(b.z+far.z)/2,.18,2.08,far.z-b.z,red);
  box(a.x-.045,high-.04,(b.z+far.z)/2,.21,.08,far.z-b.z,'#c69784');

  // One framed opening on the lower landing. Keep the sill flush.
  const [,gateV]=gates.find(([u])=>u===west);
  for(const sign of [-1,1]){
    const post=local(west,gateV+sign*halfGate);
    box(post.x,low+1.85,post.z,.17,3.7,.17,'#204d3b');
    box(post.x,low+.18,post.z,.27,.36,.27,'#a8a597');
  }

  for(const [u,v] of gates){
    const p=local(u,v),y=level(0);
    box(p.x,y+3.64,p.z,.14,.14,halfGate*1.12, '#204d3b');
    for(const sign of [-1,1]){
      const edge=local(u,v+sign*halfGate);
      for(const h of [.38,2.14])box(p.x,y+h,edge.z,.18,.18,.21,'#818c85');
      box(p.x+.09,y+1.17,edge.z,.08,.25,.05,'#c5cac0');
    }
  }
  const vertices=[],indices=[],uv=[],height=3.6,green='#166549';
  function panel(p,q,y0,y1){
    const dx=q.x-p.x,dz=q.z-p.z,len=Math.hypot(dx,dz);
    const alongX=!!dx;
    const at=d=>[p.x+dx*d/len,y0+(y1-y0)*d/len,p.z+dz*d/len];
    const count=Math.ceil(len/3.2);
    for(let i=0;i<=count;i++){
      const [x,y,z]=at(i*len/count);
      box(x,y+height/2,z,.105,height+.22,.105,green);
    }
    for(const h of [.08,1.8,height]){
      const angle=Math.atan2(y1-y0,len);
      box((p.x+q.x)/2,(y0+y1)/2+h,(p.z+q.z)/2,Math.hypot(len,y1-y0),.07,.07,
        green,Math.atan2(-dz,dx),0,angle);
    }
    const k=vertices.length/3;
    for(const d of [0,len]){
      const [x,y,z]=at(d);
      vertices.push(x,y,z,x,y+height,z);
      uv.push(d/.155,0,d/.155,height/.155);
    }
    indices.push(k,k+1,k+2,k+1,k+3,k+2);
    const w=alongX?.01:.19, d=alongX?.19:.01;
    const x=p.x-w,z=p.z-d,u=q.x+w,v=q.z+d;
    obstacles.push([[[x,z],[u,z],[u,v],[x,v],[x,z]]]);
  }
  panel(local(west,north),local(east,north),level(0),level(0));
  panel(local(west,south),local(east,south),level(steps),level(steps));
  for(const x of [west,east]){
    const openings=gates.filter(([u])=>u===x).map(([,v])=>v);
    const cuts=[north,start,end,south,...openings.flatMap(v=>[v-halfGate,v+halfGate])].sort((a,b)=>a-b);
    for(let i=1;i<cuts.length;i++){
      const v=cuts[i-1],w=cuts[i];
      if(openings.some(c=>Math.abs(c-(v+w)/2)<halfGate))continue;
      panel(local(x,v),local(x,w),level(v<=start?0:steps),level(w<=start?0:steps));
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const fence=new THREE.Mesh(geometry,meshWire());
  fence.material.color.set(green);
  fence.name='3号运动场绿色菱形围网';
  group.add(fence);
}
