import { local, powerSteps as st } from './survey.js';

// Geometry and walking use the same tread boundaries. The top flight
// shifts right from the landing as seen from the lower road.
const count=st.first+st.second;
const height=i=>st.low+.30+(st.high-st.low)*i/count;
const half=local(st.west+st.half,st.foot).x-local(st.west,st.foot).x;
const slabs=[];
function flight(n,from,to,x0,x1,offset){
  for(let i=0;i<n;i++){
    const z0=local(x0,from+(to-from)*i/n).z;
    const z1=local(x0,from+(to-from)*(i+1)/n).z;
    const x=local(x0+(x1-x0)*(i+.5)/n,from).x;
    slabs.push({x,z0,z1,y:height(offset+i+1)});
  }
}
flight(st.first,st.foot,st.landing,st.west,st.west,0);
flight(1,st.landing,st.turn,st.west,st.west,st.first-1);
flight(st.second,st.turn,st.head,st.west,st.east,st.first);

export function powerFloor(x,z){
  if(z>slabs[0].z0||z<slabs.at(-1).z1)return null;
  const step=slabs.find(s=>z>=s.z1);
  return step && Math.abs(x-step.x)<=half ? step.y : null;
}

export function buildPowerSteps({box,post},obstacles){
  for(const [i,{x,z0,z1,y}] of slabs.entries()){
    const depth=z0-z1,z=(z0+z1)/2;
    box(x,y-.42,z,2*half,.84,depth+.002,'#954f42');
    box(x,y-.028,z,2*half+.015,.056,depth+.004,i%3?'#bd7965':'#b7715c');
    box(x,y-.015,z0-.017,2*half,.032,.04,'#d99b81');
    for(const side of [-1,1]){
      const edge=x+side*(half+.07);
      box(edge,y-.27,z,.15,.64,depth+.01,'#a46351');
      obstacles.push([[[edge-.075,z1],[edge+.075,z1],[edge+.075,z0],[edge-.075,z0],[edge-.075,z1]]]);
    }
  }
  for(const i of [5,st.first,slabs.length-1]){
    const {x,y,z0}=slabs[i],u=x-half-.48;
    post(u,y+1.42,z0,.085,3.65,.085,'#767c77');
    post(u,y+3.22,z0,.36,.17,.36,'#f2eaca');
    post(u,y+3.33,z0,.54,.075,.54,'#59625f');
  }
}
