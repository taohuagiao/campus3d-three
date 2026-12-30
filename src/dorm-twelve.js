import {builder} from './indoor-kit.js';
import {ringBounds} from './geo.js';

// Intervals are zero-based exterior bays [first, end). The west bridge
// excludes 4.51 m on each side of its axis in build_all_dorms.py.
const wings=[
  {dir:-1, depth:9.6, spans:[[0,2],[3,23]]},
  {dir: 1, depth:10.2, spans:[[0,18]]}
];
const pitch=4.3,door=1.6;
const overrides=new Map(); // one-based floor -> replacement wing definitions

export function courtyardTwelve(main){
  const {maxX,minZ,maxZ}=ringBounds(main[0]);
  // Registry link is the centre line shared with dorm 11.
  const northStart=-279.0449+4.51;
  const southStart=Math.min(...main[0].filter(([,z])=>z===maxZ).map(([x])=>x));
  function rows(definitions){
    const rooms=[];
    for(const {dir,depth,spans} of definitions){
      const start=dir<0?northStart:southStart;
      const outer=dir<0?minZ:maxZ;
      const width=maxX-start,w=width/Math.round(width/pitch);
      for(const [first,end] of spans)for(let j=first;j<end;j++){
        rooms.push({x:start+(j+.5)*w,z:outer-dir*depth,w,d:depth,dir});
      }
    }
    return rooms;
  }
  // The third north bay is the existing stair screen. The two adjacent
  // party walls enclose the stair, with a recessed landing facing the court.
  const bay=(maxX-northStart)/Math.round((maxX-northStart)/pitch);
  const stair={x:northStart+2.5*bay,z:minZ+5.5,dir:-1,half:bay/2,sharedSides:true};
  const rooms=rows(wings);
  const custom=new Map([...overrides].map(([f,defs])=>[f,rows(defs)]));
  return {rooms,stair,roomsAt:l=>l===0?[]:custom.get(l+1)??rooms};
}

// One wall per shared boundary. The GLB (or fallback shell) owns the
// window and balcony side. Only full-height walls block the player.
export function partitions(rooms,rise){
  const {box,finish}=builder(),blocks=[],sides=new Set();
  const height=rise-.16,t=.12;
  function wall(x,z,w,d,base=0){
    box(x,(height+base)/2,z,w,height-base,d,0xf1eee5);
    if(!base)blocks.push([x,z,w/2,d/2]);
  }
  for(const {x,z,w,d,dir} of rooms){
    const side=(w-door)/2;
    for(const sign of [-1,1]){
      const edge=x+sign*w/2;
      const key=[edge.toFixed(4),z,dir].join('/');
      if(!sides.has(key)){
        wall(edge,z+dir*(d+t/2)/2,t,d-t/2);
        sides.add(key);
      }
      wall(x+sign*(door+side)/2,z,side,t);
    }
    wall(x,z,door,t,2.3);
  }
  return {model:finish(),blocks};
}
