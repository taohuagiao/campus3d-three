import * as T from 'three';
import {builder} from './indoor-kit.js';

// The last bay carries the cross street between buildings 3 and 4.
export const bayCount=span=>span<8?1:Math.max(2,Math.floor(span/5.2));
export function bridgeAccess(plans,left,right,group){
  const {box,finish}=builder(),closures=[],posts=[],gates=[];
  const steel=0x305247;
  const wire=[];
  function fence(x,a,b){
    if(b<=a)return;
    closures.push([x,a,b]);
    const n=Math.ceil((b-a)/2.5);
    for(let i=0;i<=n;i++)box(x,1.35,a+(b-a)*i/n,.092,2.7,.092,steel);
    for(const y of [.35,1.4,2.54])box(x,y,(a+b)/2,.064,.065,b-a,steel);
    for(let z=a-2.2;z<b;z+=.145){
      const l=Math.max(z,a),r=Math.min(z+2.2,b);
      for(const side of [-1,1])wire.push(x,1.44+side*(l-z-1.1),l,x,1.44+side*(r-z-1.1),r);
    }
  }
  for(let i=1;i<plans.length;i++){
    const a=plans[i-1].s,b=plans[i].n,n=bayCount(b-a),pitch=(b-a)/n;
    const z=b-pitch/2,half=i===3?2.97:1.68;
    gates.push({z,half});
    for(let k=0;k<=n;k++)for(const x of [left+.26,right-.26])posts.push([x,a+k*pitch]);
    fence(right,a,z-half);fence(right,z+half,b);
    for(const s of [-1,1]){
      const edge=z+s*half;
      box(right,1.55,edge,.15,2.84,.15,steel);
      box(right,2.99,edge,.17,.13,.17,0xf7cc6d);
      // The pedestrian gate leaves are locked open along the passage.
      if(i<3){
        const x=right-.97;
        closures.push([x,edge-.05,edge+.05,1]);
        for(const y of [.39,2.37])box(x,y,edge,1.88,.069,.066,steel);
        for(let j=0;j<=14;j++)box(right-.06-j*.13,1.38,edge,.033,1.98,.036,steel);
      }
    }
  }
  const mesh=finish();
  mesh.name='教学楼连廊 · 林侧铁丝网与常开门';
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(wire,3));
  mesh.add(new T.LineSegments(geometry,new T.LineBasicMaterial({color:steel,transparent:true,opacity:.58})));
  group.add(mesh);
  function blocked(x,z,r){
    if(x<left-1||x>right+1||z<plans[0].s-.6||z>plans[3].n+.6)return false;
    return posts.some(([u,v])=>Math.abs(x-u)<r+.275&&Math.abs(z-v)<r+.275)||
      closures.some(([u,a,b,w=0])=>Math.abs(x-u)<r+w+.09&&z>a-r&&z<b+r);
  }
  return {blocked,gates};
}
