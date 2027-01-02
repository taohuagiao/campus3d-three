import {builder,lit,sign} from './indoor-kit.js';

// School's 2026 accommodation schedule, p.3 (room numbers only):
// https://www.mmpt.edu.cn/__local/A/A4/8C/67143DDB56384664817DC70A86E_603381B4_121531.pdf
// Orientation, shop spans and stair positions are inferred from the footprint.
const bays=10, aisle=3.4;
export function shopDoors({minX,minZ,maxZ},base,deck){
  return Array.from({length:7},(_,i)=>{
    const z=minZ+(i+.5)*(maxZ-minZ)/bays;
    return {x:minX,z,base,deck,yaw:-Math.PI/2,gap:1.24,
      across:(_,b)=>b-z,outward:a=>minX-a,at:(u,v)=>[minX-v,z+u]};
  });
}

export function academicPlan(p,bounds,H,root){
  const {minX,maxX,minZ,maxZ,cx}=bounds;
  const pitch=(maxZ-minZ)/bays;
  const flights=[{x:maxX-2.18,z:minZ+5.7,dir:-1},{x:maxX-2.18,z:maxZ-5.7,dir:1}];
  const floors=[],partitions=[];
  const height=H-.16;
  for(let l=0;l<=2;l++){
    const {box,finish}=builder(),walls=[],list=[];
    function wall(x,z,w,d,color=0xf0ede4){
      box(x,height/2,z,w,height,d,color);
      walls.push([x,z,w/2,d/2]);
    }
    for(const side of [-1,1]){
      const first=side<0?0:2,end=side<0?(l?bays:p.doors.length):(l?8:2);
      const door=cx+side*aisle/2,outer=side<0?minX+.09:maxX-.09;
      const depth=Math.abs(outer-door);
      for(let i=first;i<end;i++){
        const z=minZ+(i+.5)*pitch;
        const label=l?String(100*(l+1)+2*i+(side<0?1:0)):'商铺';
        list.push({x:door+side*1.25,z,door,side,label,w:pitch,d:depth});
        // One shared partition per bay boundary. The two end lobbies stay open.
        for(const j of [i,i+1])if(j!==0&&j!==bays&&(j===i||j===end))
          wall((door+outer)/2,minZ+j*pitch,depth,.12);
        const gap=l?1.5:2.1;
        for(const s of [-1,1]){
          const v=z+s*(pitch+gap)/4;
          wall(door,v,.14,(pitch-gap)/2);
          box(door,.12,v,.16,.24,(pitch-gap)/2,0x757e7a);
          box(door,1.19,z+s*gap/2,.21,2.38,.072,0x83583b);
        }
        box(door,(height+2.36)/2,z,.14,height-2.36,gap,0xefece3);
        box(door-side*.095,2.65,z,1.15,.35,.04,0xffffff,sign(label),0,-side*Math.PI/2);
        box((door+outer)/2,height-.06,z,1.4,.08,.19,0xfffcf1,lit);
      }
    }
    for(let j=0;j<bays;j++)
      box(cx,height-.065,minZ+(j+.5)*pitch,1.35,.09,.23,0xfffcf3,lit);
    const mesh=finish();
    mesh.name='学术交流中心 · '+(l+1)+'层分区';
    mesh.position.y=l*H;
    root.add(mesh);
    floors[l]=list;
    partitions[l]=walls;
  }
  return {flights,stair:flights[0],rooms:floors[1],roomsAt:l=>floors[l]??[],partitions};
}

// The common slab and ceiling already run to the south facade.
// Distances from the surveyed south and west elevations to the existing walks.
function approaches(p){
  const pitch=p.doors[1].z-p.doors[0].z;
  return [[0,2.08,4.4,4.16],[p.doors[0].x-p.x-3.06,p.doors[3].z-p.z,6.12,7*pitch]];
}

export function academicAccess(p){
  const pads=approaches(p);
  return {
    entrance:p.at(0,3.4),entranceYaw:p.yaw,rooms:[],
    interior:{position:p.at(0,-2.1),yaw:p.yaw,label:'进入门厅'},
    hall:{
      floor(x,z){
        if(pads.some(([u,v,w,d])=>Math.abs(x-p.x-u)<=w/2&&Math.abs(z-p.z-v)<=d/2))return p.deck-.012;
      },
      blocked:()=>false,ceiling:()=>Infinity,update:()=>''
    }
  };
}

export function academicEntrance({box,text,p},name,glass){
  const steel=0x364b51;
  for(const [x,z,w,d] of approaches(p)){
    box(x,-.17,z,w,.316,d,0xc1b9a8);
    for(let i=1;i<Math.round(d);i++)box(x,-.011,z-d/2+i*d/Math.round(d),w,.003,.012,0x928d82);
    for(let i=1;i<Math.round(w);i++)box(x-w/2+i*w/Math.round(w),-.011,z,.012,.003,d,0x928d82);
  }
  for(const s of [-1,1]){
    box(s*1.66,1.46,0,.13,2.92,.32,steel);
    box(s*1.62,1.39,.68,.04,2.72,1.32,0xffffff,glass);
    box(s*1.58,1.22,1.18,.04,.67,.045,steel);
    box(s*3.2,3.16,1.05,.12,.2,2.2,steel);
  }
  box(0,3.33,1.08,7.6,.22,2.42,0xeee9da);
  box(0,3.39,2.28,7.6,.63,.12,0x814b39);
  text(0,3.38,2.36,4.6,.49,name);
  for(const door of p.doors){
    const x=door.x-p.x,z=door.z-p.z;
    for(const s of [-1,1]){
      box(x,1.46,z+s*door.gap,.19,2.92,.11,steel);
      box(x+.42,1.36,z+s*(door.gap-.06),.85,2.68,.04,0xffffff,glass);
    }
    box(x-.46,3.03,z,1.18,.14,3.68,0x52676a);
    box(x-.93,2.94,z,.09,.14,3.68,0xcda575);
  }
}
