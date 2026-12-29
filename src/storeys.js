import * as T from 'three';
import clip from 'polygon-clipping';
import {ringBounds,pointInPolygon} from './geo.js';
import {libraryDoor} from './survey.js';
import {builder,lit,sign} from './indoor-kit.js';

const wall=0xf1ede2,steel=0x536473,wood=0xc18c59,white=0xfafafa;
const slab=new T.MeshLambertMaterial({color:0xe7dfcf,side:T.DoubleSide});
const rect=(a,b,c,d)=>[[[a,b],[c,b],[c,d],[a,d],[a,b]]];
const clamp=(n,m)=>Math.max(0,Math.min(n,m));

// Split orthogonal wings at every courtyard edge. Leave a cross aisle
// between groups and a through passage in front of each row.
function bays(polys,width){
  const rooms=[];
  for(const poly of polys){
    const {minX,maxX}=ringBounds(poly[0]);
    const vertices=poly.flat();
    const zs=[...new Set(vertices.map(v=>v[1]))].sort((a,b)=>a-b);
    for(let a=minX+1.6,col=0;a+width<=maxX-1.55;a+=width+(++col%3===0?1.8:0)){
      const xs=[a-1.48,a+width+1.48];
      for(const [x] of vertices)if(x>a-1.48&&x<a+width+1.48)xs.push(x-.001,x+.001);
      let start;
      for(let i=0;i<zs.length;i++){
        if(i+1<zs.length&&xs.every(x=>pointInPolygon(x,(zs[i]+zs[i+1])/2,poly))){
          start??=zs[i];
          continue;
        }
        if(start==null)continue;
        const length=zs[i]-start;
        const count=Math.floor(length/9.15);
        for(let j=0;j<count;j++){
          const span=length/count;
          rooms.push({x:a+width/2,z:start+j*span+1.95,w:width,d:Math.min(span-3.5,9.4)});
        }
        start=undefined;
      }
    }
  }
  // At offsets in the facade a short row can be boxed in by two
  // longer neighbours. Keep a lateral path out of each doorway.
  return rooms.filter(r=>[-1,1].some(s=>!rooms.some(q=>
    Math.abs(q.x-r.x-s*r.w)<.01&&q.z<r.z-.1&&q.z+q.d>r.z-1.55)));

}

function furnish(box,blocks,r,H,kind,variant){
  const {x,z,w,d}=r;
  function part(u,y,v,a,b,c,color,solid=false,mat){
    box(x+u,y,z+v,a,b,c,color,mat);
    if(solid)blocks.push([x+u,z+v,a/2,c/2]);
  }
  const h=H-.16;
  part(0,h/2,d,w-.08,h,.09,wall,true);
  part(0,(h+2.32)/2,0,1.72,h-2.32,.1,wall);
  part(0,2.54,-.07,1.42,.32,.05,white,false,sign(kind));
  part(0,1.65,d-.06,w*.64,1.48,.04,0xbcd7de,false,lit);
  for(let i=-1;i<=1;i++)part(i*w*.16,1.65,d-.09,.036,1.51,.04,steel);
  for(const v of [.91,1.99,2.39])part(0,v,d-.09,w*.65,.04,.04,steel);
  for(const v of [-.88,d*.32,d*.74])part(0,h-.07,v,1.7,.09,.17,white,false,lit);
  for(const s of [-1,1]){
    part(s*(w/2-.048),h/2,d/2,.09,h,d,wall,true);
    part(s*(w+1.72)/4,h/2,0,(w-1.72)/2,h,.1,wall,true);
    part(s*.86,1.18,0,.08,2.36,.2,steel);
    part(s*(w+1.72)/4,.14,-.06,(w-1.72)/2,.28,.05,steel);
    const u=s*(w/2-.72);
    if(kind==='八人间'||kind==='上床下桌'){
      const loft=kind==='上床下桌';
      for(const v of [1.45,3.68]){
        const cloth=[0x516487,0x86a799,0xd39d91,0x8baccb][(variant+(s>0?1:0)+(v>2?2:0))%4];
        for(const a of [-.5,.5])for(const b of [-1,1])part(u+a,1.12,v+b,.055,2.24,.055,steel);
        for(const y of loft?[1.65]:[.39,1.65]){
          part(u,y,v,1.08,.09,2.06,steel,true);
          part(u,y+.1,v,1,.13,2,wall);
          part(u,y+.21,v-.25,.99,.12,1.42,cloth);
          part(u,y+.22,v+.74,.74,.14,.38,white);
        }
        for(const b of [.5,.96])part(u-s*.52,.9,v+b,.05,1.8,.05,steel);
        for(let j=1;j<=6;j++)part(u-s*.52,j*.26,v+.73,.05,.04,.46,steel);
        part(u-s*.52,2.09,v-.25,.05,.05,1.54,steel);
        if(loft){
          part(u,.76,v,1,.09,1.98,wood);
          part(u+s*.31,1.22,v,.34,.06,1.95,wall);
          part(u-s*.47,.24,v,.39,.48,.45,wood,true);
        }
      }
      part(u,1.05,d-.48,1.05,2.1,.68,0xb5c5cb,true);
      part(u,1,d-.84,.05,.38,.05,steel);
    }else if(kind==='设备间'||kind==='器材室'||kind==='书库'){
      for(let v=1;v<d-.45;v+=1.37){
        part(u,1.03,v,.85,2.06,1.28,steel,true);
        for(let j=0;j<5;j++){
          part(u-s*.44,.23+j*.39,v,.06,.34,1.19,wood);
          for(let k=0;k<8;k++)part(u-s*.49,.24+j*.39,v-.49+k*.14,.06,.29,.12,
            [0x8ea5be,wall,0x995446,0x629488][(k+j)%4]);
        }
      }
    }else{
      const pc=kind==='实训室'||kind==='办公室';
      for(let v=1.42;v<d-.68;v+=1.87){
        const a=s*w*.25,b=w*.5-1.62;
        part(a,.76,v,b,.09,.78,kind==='阅览室'?0x38acce:wood,true);
        for(const t of [-1,1])part(a+t*(b/2-.12),.36,v,.075,.72,.68,steel);
        for(const t of [-1,1]){
          const q=a+t*b*.24;
          part(q,.43,v-.61,.48,.09,.44,wood,true);
          part(q,.21,v-.61,.33,.42,.29,steel);
          if(pc){
            part(q,.99,v+.16,.07,.38,.08,steel);
            part(q,1.21,v+.16,.81,.49,.07,0x253444);
            part(q,1.21,v+.12,.75,.42,.02,0x386187);
            part(q,.83,v-.14,.52,.04,.2,steel);
          }
        }
      }
    }
  }
}

export function createStoreys(item,hall){
  const p=item.layout,{id,main,base,deck}=p;
  const lib=id===25,gym=id===28,dorm=item.category==='dorm'||id===30;
  const levels=item.levels,entry=[14,25,27].includes(id)?1:0;
  const H=lib?3.74:gym?6.8:id===14?3.55:id===27?4.25:(item.height-.56)/levels;
  const ground=deck-entry*H;
  const bounds=ringBounds(main[0]);
  const {x,z}=lib?libraryDoor:p;
  const reserve=lib?[rect(x-30,z-13.5,x+30,z+.2),rect(x-11.5,z-24,x+11.5,z)]:
    [rect(...p.at(-p.w,0),...p.at(p.w,-p.d))];
  const outline=clip.difference(main,...reserve);
  const rooms=bays(outline,dorm?5.05:6.85);
  if(id===31){
    for(const offset of [-6,0,6])rooms.push({x:x+offset,z:bounds.minZ+1.7,w:5.7,d:5.4});
  }
  rooms.sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z));
  const stair=levels>1?rooms.shift():null;
  const run=3.75,end=5.5,N=13;
  const slot=stair?rect(stair.x-2,stair.z,stair.x+2,stair.z+end):null;
  const kind=i=>dorm?(id===24?'上床下桌':'八人间'):lib?(i%2?'书库':'阅览室'):
    gym?'器材室':id===31?'设备间':id===27?'用餐区':id===29?(i%3?'办公室':'会议室'):'实训室';
  const root=new T.Group();
  root.name='楼层与房间';
  item.group.add(root);
  const blocks=[],kit=builder();
  rooms.forEach((r,i)=>furnish(kit.box,blocks,r,H,kind(i),i));
  const repeated=kit.finish();
  const atrium=lib||gym;
  const upperBlocks=[],upperKit=builder();
  const extra=atrium||levels===1?[]:bays(reserve,dorm?5.05:6.85);
  extra.forEach((r,i)=>furnish(upperKit.box,upperBlocks,r,H,kind(i),i));
  const upper=upperKit.finish();
  upper.position.y=entry===0?H:0;
  root.add(upper);
  // Reuse one fitted floor while walking. Stair flights and landings
  // are permanent so looking into the stairwell shows adjacent levels.
  root.add(repeated);
  const frame=builder(),{box}=frame;
  if(stair){
    const {x:a,z:b}=stair;
    for(const s of [-1,1]){
      box(a+2*s,H*levels/2,b+end/2,.11,H*levels,end,wall);
      blocks.push([a+2*s,b+end/2,.06,end/2]);
    }
    box(a,H*levels/2,b+end,4,H*levels,.12,wall);
    blocks.push([a,b+end,2,.06],[a,b+run/2,.06,run/2]);
    for(let l=0;l<levels-1;l++){
      const y=l*H;
      box(a,y+H/2-.09,b+(run+end)/2,4,.18,end-run,0xc7c6bf);
      for(let i=0;i<N;i++)for(const s of [-1,1]){
        const top=y+(s<0?i+1:2*N-i)*H/(2*N),v=b+(i+.5)*run/N;
        box(a+s,top-.15,v,2,.3,run/N,0xd2cabc);
        box(a+s,top+.004,v,1.98,.01,.04,steel);
        box(a+s*.055,top+.47,v,.05,.94,.04,steel);
        box(a+s*.055,top+.94,v,.08,.07,run/N+.01,wood);
      }
    }
    for(const [l,s] of [[0,1],[levels-1,-1]])box(a+s,l*H+.52,b,2,1.04,.1,steel);
  }
  const edges=[];
  for(const ring of main)for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    edges.push([(a+c)/2,(b+d)/2,Math.abs(c-a)/2,Math.abs(d-b)/2]);
  }
  // Line the shell and atrium walls from inside, leaving the original
  // furnished lobby and its exits open at entrance height.
  for(const polygon of outline)for(const ring of polygon)for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    const u=(a+c)/2,v=(b+d)/2;
    const side=lib?Math.abs(u-x)<=30.01&&v>=z-24.01:
      Math.abs(p.across(u,v))<=p.w+.01&&p.outward(u,v)>=-p.d-.01;
    const w=Math.abs(c-a)+.06,depth=Math.abs(d-b)+.06;
    if(!side)box(u,H*levels/2,v,w,H*levels,depth,wall);
    else{
      if(!atrium)continue;
      if(entry)box(u,H*entry/2,v,w,H*entry,depth,wall);
      const start=entry*H+(lib?3:gym?3:p.height);
      if(start<H*levels)box(u,(H*levels+start)/2,v,w,H*levels-start,depth,wall);
    }
  }
  if(!atrium){
    const [a,b]=p.at(0,0);
    for(let l=0;l<levels;l++)if(l!==entry){
      box(a,(l+.5)*H,b,p.nz?2*p.w:.08,H,p.nz?.08:2*p.w,wall);
    }
    if(p.court){
      const [u,v]=p.at(0,-p.d);
      box(u,(levels+1)*H/2,v,2*p.w,(levels-1)*H,.09,wall);
    }
  }
  const path=r=>r.map(([a,b])=>new T.Vector2(a,-b));
  const slabs=new Map();
  for(let l=0;l<levels;l++){
    const boundary=atrium||l===entry?outline:[main];
    const key=Number(boundary===outline);
    for(const ceiling of [false,true]){
      const cut=slot&&(ceiling||l>0);
      const cacheKey=key*2+Number(!!cut);
      if(!slabs.has(cacheKey)){
        const polys=cut?clip.difference(boundary,slot):boundary;
        const shapes=polys.map(poly=>{
          const shape=new T.Shape(path(poly[0]));
          shape.holes=poly.slice(1).map(r=>new T.Path(path(r)));
          return shape;
        });
        slabs.set(cacheKey,new T.ShapeGeometry(shapes));
      }
      const floor=new T.Mesh(slabs.get(cacheKey),slab);
      floor.rotation.x=-Math.PI/2;
      floor.position.y=l*H+(ceiling?H-.16:0);
      root.add(floor);
    }
  }
  root.add(frame.finish());
  root.position.y=ground-base;
  root.visible=false;
  const index=y=>Number.isFinite(y)?clamp(Math.round((y-ground)/H),levels-1):entry;
  const near=(a,b)=>a>=bounds.minX-1&&a<=bounds.maxX+1&&b>=bounds.minZ-1&&b<=bounds.maxZ+1;
  const inside=(a,b)=>pointInPolygon(a,b,main);
  const reserved=(a,b)=>reserve.some(r=>pointInPolygon(a,b,r));
  function stairs(a,b,y){
    if(!stair||Math.abs(a-stair.x)>2)return;
    const t=b-stair.z;
    if(t<0||t>end)return;
    const n=Math.min(N,Math.ceil(t*N/run));
    const rise=(a<stair.x?n:2*N-n)*H/(2*N);
    return ground+rise+H*clamp(Math.round(((Number.isFinite(y)?y:deck)-ground-rise)/H),levels-2);
  }
  function floor(a,b,y){
    if(!near(a,b))return;
    if(index(y)===entry){
      const old=hall.floor(a,b,y);
      if(old!=null)return old;
    }
    if(inside(a,b)&&((!atrium&&index(y)!==entry)||!reserved(a,b)))return stairs(a,b,y)??ground+index(y)*H;
  }
  const hits=(list,a,b,r)=>list.some(([u,v,w,d])=>Math.abs(a-u)<w+r&&Math.abs(b-v)<d+r);
  return {rooms,stair,levels,ground,H,floor,
    blocked(a,b,r,y){
      if(!near(a,b))return false;
      const first=index(y)===entry;
      if(first&&hall.blocked(a,b,r,y))return true;
      const opening=first&&(lib?Math.abs(a-x)<2.55-r&&Math.abs(b-z)<1:
        Math.abs(p.across(a,b))<1.62-r&&Math.abs(p.outward(a,b))<1);
      const court=first&&p.court&&Math.abs(p.across(a,b))<1.5-r&&Math.abs(p.outward(a,b)+p.d)<1;
      if(!opening&&!court&&hits(edges,a,b,r))return true;
      if(!inside(a,b))return false;
      if(!first&&(atrium?reserved(a,b):hits(upperBlocks,a,b,r)))return true;
      const step=stairs(a,b,y);
      if(step!=null&&Number.isFinite(y)&&Math.abs(step-y)>.38)return true;
      return hits(blocks,a,b,r);
    },
    ceiling(a,b,y){
      if(!near(a,b))return Infinity;
      if(index(y)===entry&&hall.floor(a,b,y)!=null)return hall.ceiling(a,b,y);
      const h=floor(a,b,y);
      return h==null?Infinity:h+H-.16;
    },
    update(pos,y){
      root.visible=!!pos&&near(pos.x,pos.z);
      if(!root.visible)return '';
      const l=index(y);
      upper.visible=l!==entry;
      repeated.position.y=l*H;
      upper.position.y=l===entry?(entry===0?H:0):l*H;
      if(l===entry){
        const label=hall.update(pos,y);
        if(label)return label;
      }
      if(!inside(pos.x,pos.z))return '';
      const i=(l!==entry&&reserved(pos.x,pos.z)?extra:rooms).findIndex(r=>Math.abs(pos.x-r.x)<r.w/2&&pos.z>=r.z&&pos.z<r.z+r.d);
      return item.name+' · '+(l+1)+' 层 · '+(i>=0?kind(i):stairs(pos.x,pos.z,y)!=null?'楼梯间':'走廊');
    }
  };
}
