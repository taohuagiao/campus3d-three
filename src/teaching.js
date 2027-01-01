import {courtyard} from './courtyard.js';
import {bridgeAccess} from './teaching-access.js';
import * as T from 'three';
import { makeFloor, galleryPosts, furnish, distantRoom } from './classroom.js';

const H=4.2, base=.05, flight=3.84, half=2.35;
const level=y=>Number.isFinite(y)?T.MathUtils.clamp(Math.round((y-base)/H),0,4):0;

// One plan drives both the architecture and the walkable surfaces.
export function plan(item,left,right,index){
  const {min,max}=item.box;
  const west=min.x,east=max.x,n=min.z,s=max.z,hall=s-3.6;
  const a=index===3?right:west+(index?5.55:0),b=index===3?east-5.55:left;
  const count=Math.round((b-a)/18), length=(b-a)/count;
  const x0=left+.12, mid=x0+half,x1=mid+half,turn=hall-flight,back=turn-2.5;
  const stairs=[{x0,mid,x1,hall,turn,back}];
  if(index===0){
    const first=stairs[0];
    first.back=n+.14;
    first.turn=first.back+2.5;
    first.hall=first.turn+flight;
  }else{
    const x=index===3?east-4.85:west+.15;
    stairs.push({x0:x,mid:x+half,x1:x+2*half,hall,turn,back});
  }
  const walls=[],furniture=[];
  const wall=(x,z,u,v)=>walls.push([x,z,u,v]);
  const rooms=[];
  for(let i=0;i<count;i++){
    const lo=a+i*length,hi=lo+length,front=lo+3.15,rear=hi-1.65;
    const depth=hall-n,blocks=depth>13?3:2;
    const span=(depth-2.8-(blocks-1)*1.95)/blocks;
    const rows=Math.floor((length-7.4)/1.08);
    const banks=[];
    for(let j=0;j<blocks;j++){
      const z=n+1.4+j*(span+1.95);
      banks.push({z,span,seats:Math.floor(span/.64)});
      furniture.push([lo+4.5,z,lo+4.5+rows*1.08,z+span]);
    }
    const podium=n+depth*.28;
    furniture.push([lo+.8,podium-.8,lo+1.65,podium+.8]);
    rooms.push({lo,hi,n,hall,front,rear,podium,banks,rows});
    wall(lo,n,lo,hall);
    wall(lo,hall,front-1.12,hall);
    wall(front+1.12,hall,rear-1.12,hall);
    wall(rear+1.12,hall,hi,hall);
  }
  wall(b,n,b,hall);
  const main=rooms[Math.floor(count/2)],door=main.rear;
  // Buildings 2–4 have north-facing galleries.
  const reflected=index===1||index===2||index===3;
  const mapZ=reflected?z=>n+s-z:z=>z;
  item.entrance=[door,mapZ(s+3.3)];
  if(reflected)item.entranceYaw=Math.PI;
  item.interior={position:[door,mapZ(main.banks[1].z-.975)],yaw:Math.PI/2,label:'进教室'};
  wall(west,n,west,s);wall(east,n,east,s);
  const partitions=walls.slice();
  wall(west,n,index===0?east:x1,n);
  if(index<2){
    // First floor is a colonnade. Match the piers in the Blender gallery.
    for(const [l,r] of [[west,door-1.55],[door-1.55,door+1.55],[door+1.55,x1]]){
      const count=Math.max(1,Math.round((r-l)/4.4));
      for(let j=0;j<=count;j++){
        const x=l+j*(r-l)/count;
        wall(x-.19,s-.36,x+.19,s+.14);
      }
    }
  }else if(index===2){
    wall(west,s,a,s);
    for(const x of galleryPosts({a,b,door}))wall(x,s,x,s);
  }else{
    // The north bridge ends between the western stair and the first classroom.
    if(index===3)wall(west,s,x1,s);
    wall(index===3?right:west,s,door-1.55,s);
    wall(door+1.55,s,index===3?east:x1,s);
  }
  if(index===3) {
    wall(x1,n,east,n);
  }
  for(const t of stairs){
    for(const x of [t.x0,t.mid,t.x1])wall(x,x===t.mid?t.turn:t.back,x,t.hall);
    wall(t.x0,t.back,t.x1,t.back);
  }
  return {item,reflected,mapZ,west,east,n,s,a,b,left,right,index,door,rooms,walls,partitions,furniture,
    x0,mid,x1,hall,turn,back,H,base,stairs};
}

function inStair(p,x,z){
  return p.stairs.find(t=>x>=t.x0&&x<=t.x1&&z>=t.back&&z<t.hall);
}
function surface(p,x,z,feet){
  const t=inStair(p,x,z);
  if(t){
    const step=Math.min(12,Math.ceil((t.hall-z)*12/flight));
    const rise=(x<t.mid?step:24-step)*H/24;
    const storey=Number.isFinite(feet)?T.MathUtils.clamp(Math.round((feet-base-rise)/H),0,3):0;
    return base+storey*H+rise;
  }
  const stage=z<=p.hall-.35 && p.rooms.some(r=>x>=r.lo && x<r.lo+2.05);
  return base+level(feet)*H+(stage ? .16 : 0);
}

export function createTeaching(items,group){
  const schools=items.filter(i=>i.category==='school').sort((a,b)=>a.box.min.z-b.box.min.z);
  if(schools.length!==4)return;
  const left=schools[3].box.min.x,right=schools[0].box.max.x;
  const plans=schools.map((s,i)=>plan(s,left,right,i));
  const court=courtyard(plans,group);
  const access=bridgeAccess(plans,left,right);
  const at=(x,z,r=0)=>plans.find(p=>x>=p.west-r&&x<=p.east+r&&z>=p.n-r&&z<=p.s+r);
  const bridge=(x,z)=>x>=left&&x<=right&&z>=plans[0].n&&z<=plans[3].s;
  function floor(x,z,feet){
    const p=at(x,z);
    if(p)return surface(p,x,p.mapZ(z),feet);
    if(bridge(x,z)&&level(feet))return base+level(feet)*H;
  }
  function blocked(x,z,r,feet){
    const p=at(x,z,r+.15);
    const upper=level(feet)>0;
    if(!upper&&(court.blocked(x,z,r)||access.blocked(x,z,r)))return true;
    if(upper && x>left-1 && x<right+1 && z>plans[0].s && z<plans[3].n && (!p||z<p.n||z>p.s)
      && (x<left+r+.35||x>right-r-.35))return true;
    if(!p)return false;
    z=p.mapZ(z);
    const hit=([a,b,c,d])=>x>=a-r&&x<=c+r&&z>=b-r&&z<=d+r;
    if(p.walls.some(hit)||p.furniture.some(hit))return true;
    if(upper&&Math.abs(z-p.s)<r+.1&&(p.index<3?x<=p.x1:Math.abs(x-p.door)<1.6))return true;
    if(inStair(p,x,z)&&Number.isFinite(feet)&&Math.abs(surface(p,x,z,feet)-feet)>.32)return true;
    return false;
  }
  function ceiling(x,z,feet){
    const p=at(x,z);
    if(p)z=p.mapZ(z);
    if(p)return (inStair(p,x,z)?surface(p,x,z,feet):base+level(feet)*H)+3.55;
    return bridge(x,z)?base+level(feet)*H+3.82:Infinity;
  }
  for(const p of plans){
    p.item.group.visible=false;
    p.shell=new T.Group();
    p.shell.name=p.item.name+' · 室内';
    if(p.reflected){
      p.shell.scale.z=-1;
      p.shell.position.z=p.n+p.s;
    }
    group.add(p.shell);
    // Every floor has fixed furniture. Only fine details like chair slats
    // switch with viewing distance. The openings are part of the permanent shell.
    p.legacy=[];
    const first=p.rooms[0];
    const close=furnish(first),far=distantRoom(first);
    const cx=(first.lo+first.hi)/2,cz=(p.hall+p.n)/2;
    close.position.set(-cx,0,-cz);
    far.position.copy(close.position);
    for(let f=0;f<5;f++){
      const storey=makeFloor(p,f);
      p.legacy.push(...storey.children);
      p.shell.add(storey);
      for(const [i,room] of p.rooms.entries()){
        const furniture=new T.LOD();
        furniture.name=(f+1)+'0'+(i+1)+' 教室';
        furniture.position.set((room.lo+room.hi)/2,0,cz);
        furniture.addLevel(close.clone(),0);
        furniture.addLevel(far.clone(),30,.12);
        storey.add(furniture);
      }
    }
  }
  function update(position,feet){
    const x=position?.x,z=position?.z;
    const inside=position&&at(x,z);
    const f=level(feet);
    if(!inside)return '';
    const localZ=inside.mapZ(z);
    const room=inside.rooms.find(r=>x>r.lo&&x<r.hi&&localZ<inside.hall);
    return inside.item.name+' · '+(f+1)+' 层 · '+(room?(f+1)+'0'+(inside.rooms.indexOf(room)+1)+' 教室':inStair(inside,x,localZ)?'楼梯间':'走廊');
  }
  return {plans,gates:access.gates,floor,blocked,ceiling,update};
}
