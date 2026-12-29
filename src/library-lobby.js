import * as T from 'three';
import {libraryDoor as origin} from './survey.js';
import {builder,round,paint,lit,shade,sign} from './indoor-kit.js';

const deck=4.7,half=30,depth=24;
const front=0.04;
const wingDepth=13.5;
const ivory=0xf6f2ea,oak=0xb7784b,edge=0x73442d,metal=0x79868d,ink=0x20313c;

// Keep the roof and other elevations. Replace the south elevation with
// two solid wings and the full-height transparent entrance assembly.
export function openLibraryFacade(geometry,solid){
  const ring=solid[0],z=Math.max(...ring.map(p=>p[1]));
  const i=ring.findIndex((p,k)=>p[1]===z&&ring[k+1]?.[1]===z);
  const x=origin.x,back=origin.z-depth;
  const opening=[[x-half,z],[x-half,origin.z-wingDepth],[x-11.5,origin.z-wingDepth],
    [x-11.5,back],[x+11.5,back],[x+11.5,origin.z-wingDepth],[x+half,origin.z-wingDepth],[x+half,z]];
  if(ring[i][0]>ring[i+1][0])opening.reverse();
  ring.splice(i+1,0,...opening);
  const pos=geometry.attributes.position;
  const groups=geometry.groups.slice();
  geometry.clearGroups();
  for(const {start,count,materialIndex} of groups){
    let from=start;
    for(let j=start;j<start+count;j+=3){
      if([0,1,2].some(k=>Math.abs(pos.getZ(j+k)-z)>.002))continue;
      if(j>from)geometry.addGroup(from,j-from,materialIndex);
      from=j+3;
    }
    if(from<start+count)geometry.addGroup(from,start+count-from,materialIndex);
  }
}

export function libraryInterior(item){
  if(!item)return;
  item.interior={position:[origin.x,origin.z-12.4],yaw:Math.PI,label:'进图书馆'};
  item.rooms=[
    {label:'阅览室',position:[origin.x+13.6,origin.z-3.8],yaw:-Math.PI/2},
    {label:'图书流通库',position:[origin.x-13.6,origin.z-3.8],yaw:Math.PI/2}
  ];
  const fittings=item.group.getObjectByName('图书馆 · 挑空门厅').userData.solids;
  const inside=(x,z)=>Math.abs(x-origin.x)<=half&&z>=origin.z-(Math.abs(x-origin.x)>11.5?wingDepth:depth)&&z<=origin.z+front;
  return {
    floor:(x,z)=>inside(x,z)?deck:undefined,
    ceiling:(x,z)=>inside(x,z)?deck+(Math.abs(x-origin.x)<11&&z>origin.z-14?13.9:4.25):Infinity,
    blocked(x,z,r,feet){
      const u=x-origin.x,v=z-origin.z;
      if(Math.abs(u)>half+1||v>2||v < -depth-1)return false;
      if(v>-.3&&v<.5&&(Math.abs(u)>2.55-r||feet<3))return true;
      return fittings.some(([a,b,w,d])=>Math.abs(u-a)<w/2+r&&Math.abs(v-b)<d/2+r);
    },
    update:p=>p&&inside(p.x,p.z)?'图书馆 · '+(Math.abs(p.x-origin.x)>12?(p.z>origin.z-7.7?(p.x>origin.x?'阅览室':'图书流通库'):'侧廊'):'入口大厅'):''
  };
}

export function buildLobby(parent){
  const {box,finish}=builder();
  const legacy=builder();
  const glass=new T.MeshPhongMaterial({color:0xc2e7ff,transparent:true,opacity:.19,depthWrite:false});
  const floor=new T.MeshPhongMaterial({color:0xeee1c9,shininess:65,specular:0x938268});
  const leaf=new T.DodecahedronGeometry(.5);
  const solids=[];
  const solid=(x,y,z,w,h,d,c,mat)=>{
    solids.push([x,z,w,d]);
    box(x,y,z,w,h,d,c,mat);
  };
  const contact=(x,z,w,d)=>box(x,.016,z,w,.006,d,0xffffff,shade());
  for(const [w,start,end] of [[60,0,wingDepth],[23,wingDepth,depth]]){
    const center=-(start+end)/2;
    box(0,-.12,center,w,.24,end-start,0xffffff,floor);
    for(let x=1-w/2;x<w/2;x++)box(x,.002,center,.009,.003,end-start,0xd5c9b7);
    for(let z=start+1;z<end;z++)box(0,.002,-z,w,.003,.009,0xd5c9b7);
    box(0,14,center,w,.22,end-start,ivory);
  }
  for(const s of [-1,1])solid(s*6.5,7,-24,10,14,.22,ivory);
  box(0,8.5,-24,3,11,.22,ivory);
  for(const s of [-1,1]){
    solid(s*11.5,7,-18.75,.19,14,10.5,ivory);
    for(let i=0;i<4;i++){
      const x=s*(2+i*1.91);
      box(x,1.67,-23.81,1.86,3.34,.24,oak);
      for(let k=0;k<11;k++)box(x-.79+k*.16,1.67,-23.65,.055,3.32,.12,edge);
    }
    for(const z of [-18.6,-21.5]){
      solid(s*11.3,1.51,z,.46,3.02,2.45,0x54626a);
      for(const d of [-.58,.58])box(s*11.03,1.41,z+d,.09,2.77,1.14,0x98a4a6);
      box(s*10.99,2.97,z,.08,.29,.55,ink);
    }
  }
  box(0,-.12,.08,5.15,.24,.2,ivory);
  contact(0,-9.41,6,2.7);
  // South-facing curtain wall. The middle pair of leaves stays open.
  for(const s of [-1,1]){
    const span=s<0?57.84:54.98;
    legacy.box(s*(span+12)/2,7.1,0,span-12,23.6,.11,0xeee6d8);
    box(s*30,7,-6.75,.2,14,13.5,ivory);
    box(s*11.78,7,-3.7,.46,14,7.4,ivory);
    for(const x of [3.2,6.2,9.5,11.6])legacy.box(s*x,7,-.25,.33,14,.64,ivory);
    box(s*7.25,2.05,0,9.4,4.1,.045,0xffffff,glass);
    for(let x=2.58;x<12;x+=1.45)box(s*x,2.05,0,.07,4.1,.12,metal);
    box(s*2.54,1.51,.79,.055,3,1.58,0xffffff,glass);
    for(const h of [.06,3])box(s*2.54,h,.79,.08,.09,1.58,metal);
    box(s*2.54,1.51,1.55,.06,3,.07,metal);
    box(s*2.43,1.41,1.32,.052,1.22,.052,metal);
  }
  for(const y of [4.35,9.05,13.65])legacy.box(0,y,-.22,24,.65,.61,ivory);
  for(const y of [6.69,11.35]){
    legacy.box(0,y,0,23.7,4.07,.045,0xffffff,glass);
    for(let x=-11.2;x<=11.3;x+=1.4)legacy.box(x,y,-.06,.066,4.1,.11,metal);
    for(const d of [-1,0,1])legacy.box(0,y+d,-.06,24,.06,.1,metal);
  }
  box(0,3.55,0,5.1,.99,.05,0xffffff,glass);
  box(0,3.03,0,5.2,.1,.17,metal);
  // Planter returns and the central timber plinth.
  function planter(x,z,w,d){
    solid(x,.4,z,w,.8,d,oak);
    box(x,.76,z,w+.06,.075,d+.06,edge);
    box(x,.82,z,w-.09,.06,d-.09,0x523b29);
    contact(x,z,w+.8,d+.8);
    for(let j=0;j<Math.max(w,d)*6;j++){
      const t=j/6-Math.max(w,d)/2+.08;
      box(x+(w>d?t:0),.93+.04*Math.sin(j),z+(d>w?t:0),.29,.28,.34,
        [0x326138,0x548631,0x274f24][j%3],paint,j,j*.8,0,leaf);
    }
  }
  planter(0,-9.2,9.6,.61);
  solid(0,.62,-9.61,2.27,1.24,.65,0x995c39);
  box(0,1.22,-9.64,2.37,.24,.73,oak);
  box(0,.06,-9.61,2.45,.12,.76,edge);
  for(const s of [-1,1]){
    planter(s*4.62,-10.48,.62,2.5);
    for(const [x,z,w,h] of [[5.07,-9.25,1.19,14],[6.88,-16.68,1.3,4.36],[11.46,-8.3,.89,14],[11.46,-15,.89,14]]){
      solid(s*x,h/2,z,w,h,w,oak);
      for(let k=.11;k<h;k+=1.36)box(s*x,k,z,w+.012,.018,w+.012,edge);
      contact(s*x,z,w+1.7,w+1.7);
    }
    for(const z of [-2.15,-6.75,-8.1]){
      const x=s*(z===-8.1?7.8:9.64);
      solid(x,.32,z,.83,.64,.83,ivory);
      contact(x,z,2.1,2.1);
      for(let k=0;k<19;k++)box(x+.42*Math.sin(2.4*k),.87+k*.061,z+.4*Math.cos(2.4*k),.62,.58,.61,
        [0x234e2c,0x46733c,0x34693d][k%3],paint,k,k,0,leaf);
    }
    // Open side galleries above the cross passage.
    for(const y of [4.6,9.28]){
      box(s*20.65,y,-6.75,18.7,.39,13.5,ivory);
      box(s*11.46,y+.41,-10.8,.42,1.44,5.5,oak);
      box(s*11.46,y+1.34,-10.8,.065,.075,5.5,metal);
      for(let z=-13.3;z<-8.55;z+=1.2)box(s*11.46,y+1.18,z,.04,.35,.04,metal);
    }
    for(const z of [-7.7,-13.48]){
      if(z===-7.7){
        solid(s*12.15,7,z,1.3,14,.22,ivory);
        solid(s*22.6,7,z,14.8,14,.22,ivory);
        box(s*14,8.45,z,2.4,11.1,.22,ivory);
        box(s*14,3.32,z-.14,2.2,.46,.06,0xffffff,sign(s===1?'阅览室':'图书流通库'),0,Math.PI);
        readingWing(s,box,solid,legacy);
      }else solid(s*20.75,7,z,18.5,14,.22,ivory);
      for(let k=0;k<4;k++){
        if(z===-7.7&&k===0)continue;
        const x=s*(14+k*4.22),face=z+(z===-7.7?-.13:.13);
        box(x,1.37,face,1.72,2.74,.09,0x596970);
        box(x,1.84,face,1.36,1.36,.13,0x91aeb6);
        box(x+.54,1.1,face,.065,.32,.22,metal);
        box(x+1.5,1.33,face,.59,1.1,.18,k===1?0xb23825:0xe5ddc8);
      }
    }
    for(let k=0;k<5;k++){
      const x=s*(12.3+3.9*k);
      box(x,4.19,-6.75,.33,.41,13.5,oak);
      box(x,4.13,-11.6,1.62,.08,.25,0xfff7db,lit);
    }
    solid(s*24,.5,-10.58,.38,1,2.8,0xe3dbcd);
    box(s*24,1.15,-10.58,.055,.06,2.8,metal);
    box(s*29.86,2.16,-10.58,.1,3.48,5.6,0xc3d9de,lit);
    for(let j=-3;j<=3;j++)box(s*29.78,2.16,-10.58+j*.86,.12,3.48,.062,metal);
  }
  box(0,4.55,-19,23.1,.4,10,ivory);
  box(0,4.69,-14,23.1,1.5,.45,oak);
  for(let i=0;i<46;i++)box(0,4.22,-14.1-i*.21,22.8,.22,.079,edge);
  for(let i=0;i<43;i++)box(-11.34+i*.54,13.75,-7,.23,.3,14,oak);
  for(let x=-10;x<=10;x+=2)for(const z of [-3,-8,-12,-16,-20])
    box(x,z<-14?4.07:13.56,z,.24,.07,.23,0xfff7d7,lit);
  // Looking out, stainless turnstiles are left and white security gates right.
  for(let i=0;i<3;i++){
    const x=5.95+i*1.32;
    for(const s of [-1,1])contact(x*s,-4.83,1.14,2.8);
    solid(x,.51,-4.83,.37,1.02,1.52,0xa8b1ae);
    box(x,1.04,-4.83,.38,.086,1.53,0xdfe4de);
    box(x,1.09,-5.27,.19,.04,.38,ink);
    box(x,1.12,-5.28,.13,.023,.17,0x55c789,lit);
    solid(-x,1.01,-4.83,.22,2.02,.86,ivory);
    box(-x,1.78,-5.27,.17,.08,.05,ink);
    box(-x,.17,-4.83,.31,.13,1.02,metal);
    for(let k=0;k<6;k++)box(-x,.48+.15*k,-4.83+.18*Math.sin(k),.23,.1,.07,0x8e5543,paint,0,0,.52);
  }
  for(const s of [-1,1])contact(s*6.88,-16,3.5,3.5);
  solid(-6.88,1.13,-15.88,1.02,2.26,.24,ink);
  box(-6.88,1.38,-15.74,.91,1.51,.042,0x436987);
  box(-6.88,1.92,-15.7,.88,.21,.05,0xffffff,sign('楼层索引'));
  for(let j=0;j<4;j++)box(-6.88,1.63-j*.22,-15.7,.67,.075,.05,0xb2d2dd);
  for(const x of [6.26,7.53]){
    solid(x,.39,-15.35,1.24,.78,.62,ivory);
    box(x,.08,-15.35,1.29,.14,.91,metal);
    box(x,1.03,-15.33,1.26,.84,.16,ivory,paint,0,0,-.58);
    box(x,1.05,-15.21,1.07,.62,.04,0x53718b,paint,0,0,-.58);
    box(x,1.14,-15.25,.98,.21,.044,0xffffff,sign('馆藏查询'),0,0,-.58);
  }

  const hall=finish();
  const facade=legacy.finish();
  facade.name='程序化外窗';
  hall.add(facade);
  hall.userData.solids=solids;
  hall.name='图书馆 · 挑空门厅';
  hall.userData.layer='入口大厅';
  hall.position.set(origin.x,deck,origin.z);
  parent.add(hall);
}

function readingWing(s,box,solid,legacy){
  const cyan=0x029abb;
  for(let i=0;i<5;i++){
    const x=s*(13.5+i*3.24);
    legacy.box(x,2.12,-.16,2.85,2.87,.11,0xc8e5f0,lit);
    for(const y of [.74,2.65,3.51])legacy.box(x,y,-.25,2.88,.063,.06,edge);
    for(const k of [-1,0,1])legacy.box(x+k*1.39,2.12,-.23,.073,2.81,.12,edge);
    for(let k=0;k<6;k++)legacy.box(x+1.28+k*.057,2.13,-.3,.068,3.26,.12,k%2?0xc6aa8b:0xdac1ab);
    for(const z of [-2,-5.8]){
      box(x,3.99,z,1.68,.066,.16,0xf2fcff,lit);
      for(const k of [-1,1])box(x+k*.68,4.19,z,.018,.38,.018,metal);
    }
    box(x,3.92,-3.8,.94,.22,.94,0xb7c5c6);
    for(let k=-3;k<=3;k++)box(x+k*.09,3.8,-3.8,.047,.02,.69,metal);
  }
  const colors=[0xd0e1ee,0x749ab0,0xa6433a,0xe7bd81,0x39576b,0xfdf0d6];
  if(s>0){
    for(let j=0;j<7;j++){
      const x=16.55+j*1.88;
      for(const z of [-2.05,-5.52]){
        solid(x,.76,z,.82,.076,1.57,cyan);
        for(const k of [-1,1]){
          for(const a of [-1,1])box(x+k*.31,.37,z+a*.65,.055,.74,.056,ivory);
          box(x+k*.64,.42,z,.42,.07,1.43,cyan);
          box(x+k*.83,.73,z,.05,.61,1.42,cyan);
          for(const a of [-1,1])box(x+k*.64,.21,z+a*.59,.29,.42,.07,ivory);
        }
      }
      solid(x,.52,-7.17,1.52,1.04,.53,0xd3bc96);
      for(let k=0;k<6;k++)box(x,.33+k*.115,-6.86,1.35,.089,.09,colors[(j+k)%6]);
    }
  }else{
    for(let j=0;j<6;j++)for(const z of [-1.96,-5.96]){
      const x=-16.7-j*2.23;
      solid(x,1.13,z,.49,2.26,2.64,0x826044);
      for(let k=0;k<5;k++)for(const side of [-1,1]){
        box(x+side*.3,.13+k*.427,z,.26,.05,2.65,0xc59969);
        for(let a=0;a<22;a++)box(x+side*.31,.33+k*.427,z-1.22+a*.116,.21,.33-.03*(a%3),.105,colors[(k*7+a*a+j+a)%6]);
      }
    }
  }
}
