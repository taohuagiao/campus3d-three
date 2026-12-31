import {courtyardTwelve} from './dorm-twelve.js';
import * as T from 'three';
import {sign} from './indoor-kit.js';

// Shared openings in the surveyed north dormitories, in campus metres.
export function dormLinks(id){
  const links=[];
  const link=(x,z,nx,nz)=>links.push({x,z,nx,nz,yaw:Math.atan2(nx,nz),
    across:(a,b)=>nz*(a-x)-nx*(b-z),outward:(a,b)=>nx*(a-x)+nz*(b-z),
    at:(u,v)=>[x+nz*u+nx*v,z-nx*u+nz*v]});
  if(id===11||id===12)for(const x of [63.25,120.65])link(x,-208.38,0,id===11?1:-1);
  if(id===12||id===13)link(130.88,-198.9,id===12?1:-1,0);
  if(id===12||id===14)link(120.65,-186.48,0,id===12?1:-1);
  if(id===13||id===14)link(169.4,-179.75,0,id===13?1:-1);
  return links;
}

// Fit residential floors to the same facade bays as build_all_dorms.py.
// Keep bridge openings clear, including their jambs. Ground floor is public.
export function standardWing(id,main){
  if(id===22)return courtyardTwelve(main);
  const axis={15:130,16:130,17:123,18:157,19:73,20:73,21:-339,23:-234,24:-228}[id];
  const cuts={19:[119.2259],21:[-279.0449],23:[-246.4845,-193.1322]};
  const ring=main[0],zs=ring.map(v=>v[1]),rooms=[];
  let stair;
  for(const dir of main[1]?[-1,1]:[id%2?-1:1]){
    const face=dir<0?Math.min(...zs):Math.max(...zs);
    const xs=ring.filter(v=>v[1]===face).map(v=>v[0]);
    const bridges=(id===19?dir<0:dir>0)?cuts[id]??[]:[];
    const ends=[Math.min(...xs),...bridges.flatMap(x=>[x-4.51,x+4.51]),Math.max(...xs)];
    for(let i=0;i<ends.length;i+=2){
      const start=ends[i],span=ends[i+1]-start;
      if(span<3.6)continue;
      const count=Math.round(span/4.3),w=span/count;
      for(let j=0;j<count;j++){
        const x=start+(j+.5)*w;
        if(!stair&&Math.abs(x-axis)<=w/2){
          stair={x,z:face-dir*5.5,dir,half:w/2-.115};
          continue;
        }
        rooms.push({x,z:face-dir*8,w,d:8,dir});
      }
    }
  }
  return {rooms,stair,roomsAt:l=>l?rooms:[]};
}

export function dormRows(id){
  const rooms=[];
  function row(a,b,z,d){
    const n=Math.floor((b-a)/5),w=(b-a)/n;
    for(let i=0;i<n;i++)rooms.push({x:a+w*(i+.5),z,w,d});
  }
  if(id===11)row(54,130,-226,8);
  if(id===12){row(64,116,-197,8);row(123,130,-197,8)}
  if(id===13)row(131.5,166,-197,8);
  if(id===14)row(125,181,-169.6,9);
  for(const r of rooms){
    r.dir=id%2?-1:1;
    if(r.dir<0)r.z+=r.d;
    r.outer=({11:-228.59,12:-186.48,13:-201.08,14:-157.96})[id];
  }
  const stair={11:[67.6,-214.5],12:[116.4,-206.7],13:[173.55,-185.8],14:[173.55,-178.1]}[id];
  return {rooms,stair:{x:stair[0],z:stair[1]}};
}

const green=0x176747;
export function wire(box,x,z,length,vertical=false,height=2){
  const part=(u,y,w,h)=>box(x+(vertical?0:u),y,z+(vertical?u:0),vertical?.03:w,h,vertical?w:.03,green);
  const n=Math.ceil(length/.16);
  for(let i=0;i<=n;i++)part(length*(i/n-.5),height/2,i%12?.015:.065,height);
  for(let i=1;i<=height*6;i++)part(0,i/6,length,.015);
}

export function dormGate(p,box,parent){
  const gate=new T.Group();
  gate.name='宿舍刷脸闸机';
  gate.position.set(p.x,p.deck-p.base,p.z);
  gate.rotation.y=p.yaw;
  parent.add(gate);
  const light=new T.MeshBasicMaterial({color:0xff653c});
  const leaves=[];
  for(const s of [-1,1]){
    box(s*1.12,.51,-.82,.38,1.02,1.36,0x849594);
    box(s*1.12,1.32,-.5,.06,.6,.06,0x39434a);
    box(s*1.12,1.55,-.5,.36,.48,.12,0x18212a);
    box(s*1.12,1.55,-.43,.32,.34,.02,0xffffff,sign('刷脸'));
    const lamp=new T.Mesh(new T.BoxGeometry(.27,.04,.03),light);
    lamp.position.set(s*1.12,1.36,-.42);gate.add(lamp);
    const leaf=new T.Mesh(new T.BoxGeometry(.91,.65,.06),new T.MeshLambertMaterial({color:0x77c9cd,transparent:true,opacity:.78}));
    leaf.position.set(s*.47,.65,-.8);gate.add(leaf);leaves.push(leaf);
    wire(box,s*(p.w+1.85)/2,.12,p.w-1.85);
  }
  let started=null,open=false;
  p.gate={
    blocked(u,v,r){return Math.abs(v+.8)<.68+r&&Math.abs(u)<1.32+r&&Math.abs(u)>.93-r||!open&&Math.abs(v+.8)<r+.04&&Math.abs(u)<.95+r},
    update(pos,y){
      const near=pos&&Math.abs(y-p.deck)<1.6&&Math.abs(p.across(pos.x,pos.z))<1.65&&Math.abs(p.outward(pos.x,pos.z)+.8)<2.7;
      const now=performance.now();
      started=near?(started??now):null;
      open=near&&now-started>320;
      light.color.set(open?0x31ff79:near?0xffbc24:0xff653c);
      for(const leaf of leaves)leaf.visible=!open;
      return near?(open?'刷脸通过':'正在刷脸…'):'';
    }
  };
}

export function dormFootprint(feature){
  const props=feature.properties;
  // Assign the detached link to the south wing so it has a continuous floor.
  if(props.id==='building-13'||props.id==='building-14'){
    feature=structuredClone(feature);
    if(props.id==='building-13')feature.geometry.coordinates.shift();
    else {
      const ring=feature.geometry.coordinates[0];
      const north=ring[8][1]+(ring[8][1]-ring[7][1]);
      ring[8][1]=ring[9][1]=north;
    }
  }
  return feature;
}

// Independent bridge decks share the adjoining storeys' walking datum.
export function dormSpan(item,{minX,maxX,minZ,maxZ},active){
  const H=(item.height-.56)/item.levels,ground=item.layout.base+.3;
  const inside=(x,z)=>x>=minX&&x<=maxX&&z>=minZ-.001&&z<=maxZ+.001;
  function floor(x,z,y){
    if(!active()||!inside(x,z))return;
    const level=Number.isFinite(y)?Math.round((y-ground)/H):0;
    return ground+Math.min(item.levels-1,Math.max(0,level))*H;
  }
  return {floor,
    ceiling(x,z,y){const h=floor(x,z,y);return h==null?Infinity:h+H-.31},
    blocked(x,z,r){
      return !!active()&&z>=minZ&&z<=maxZ&&x>minX-r&&x<maxX+r&&
        (x<minX+.4+r||x>maxX-.4-r||Math.abs(x-(minX+maxX)/2)>1.62-r&&(z<minZ+r||z>maxZ-r));
    },
    update(pos){return active()&&pos&&inside(pos.x,pos.z)?item.name+' · 连廊':''}
  };
}
