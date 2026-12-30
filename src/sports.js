import * as T from 'three';
import {builder,texture,round} from './indoor-kit.js';
import {terraceHeight} from './terraces.js';
import {local} from './survey.js';

const steel=new T.MeshStandardMaterial({metalness:.38,roughness:.47});
const glass=new T.MeshStandardMaterial({transparent:true,opacity:.32,depthWrite:false,roughness:.25});
const rim=new T.TorusGeometry(.225,.012,6,40);
const white=0xfffced, navy=0x214875;
const pi=Math.PI;
export function meshWire(){
  const map=texture('sports-wire',128,128,c=>{
    c.strokeStyle='white';c.lineWidth=6;
    c.beginPath();c.moveTo(0,0);c.lineTo(128,128);c.moveTo(128,0);c.lineTo(0,128);c.stroke();
  });
  map.wrapS=map.wrapT=T.RepeatWrapping;
  return new T.MeshStandardMaterial({map,side:T.DoubleSide,alphaTest:.27,alphaToCoverage:true,roughness:.7});
}
const fabrics=new Map();
export function netPanel(box,x,y,z,w,h,side=false,color=0x344947){
  const key=w+','+h;
  if(!fabrics.has(key)){
    const material=meshWire();
    material.map=material.map.clone();
    material.map.repeat.set(w/.115,h/.115);
    fabrics.set(key,material);
  }
  box(x,y,z,w,h,.009,color,fabrics.get(key),0,side?pi/2:0);
}

// Origin below ring centre. s points from the ring towards the baseline.
export function hoop(box,x,y,z,s,indoor=false){
  const part=(u,h,v,w,b,d,c=navy,m=steel,rx=0,g)=>
    box(x+u,y+h,z+s*v,w,b,d,c,m,0,0,s*rx,g);
  const reach=indoor?2.8:2.12;
  part(0,.16,reach,1.03,.32,1.04);
  part(0,1.44,reach,.3,2.4,.32);
  for(const u of [-.39,.39]){
    for(const v of [-.39,.39])part(u,.343,reach+v,.074,.05,.074,0xbac5c7,steel,0,round);
    part(u*.39,2.87,(reach+.49)/2,.095,.13,Math.hypot(reach-.49,.91),navy,steel,Math.atan2(.91,reach-.49));
  }
  if(indoor){
    part(0,1.26,reach,.52,2.48,.5);
    part(0,.51,reach,1.12,.99,1.11);
  }
  part(0,3.37,(reach+.46)/2,.24,.16,reach-.46);
  part(0,2.91,reach,.21,.92,.23);
  part(0,3.475,.375,1.8,1.05,.036,0xb6e4eb,glass);
  for(const a of [-1,1]){
    part(a*.89,3.475,.375,.04,1.07,.075);
    part(0,3.475+a*.51,.375,1.8,.044,.08);
    part(a*.29,3.275,.347,.036,.45,.018,white);
    part(0,3.275+a*.225,.347,.61,.036,.018,white);
  }
  part(0,3.04,.31,.16,.065,.2,0xe35222);
  part(0,3.05,0,1,1,1,0xe35222,steel,pi/2,rim);
  for(let i=0;i<12;i++)for(const j of [-1,1]){
    const a=i*pi/6,b=a+j*pi/6;
    const dx=.132*Math.cos(b)-.222*Math.cos(a),dz=.132*Math.sin(b)-.222*Math.sin(a);
    const yaw=Math.atan2(dx,dz);
    box(x+.222*Math.cos(a)+dx/2,y+2.85,z+.222*Math.sin(a)+dz/2,
      .009,Math.hypot(.4,dx,dz),.009,white,steel,0,yaw,-Math.atan2(Math.hypot(dx,dz),.4));
  }
}

export function sportType(id,type){
  if(id==='ground-40')return 'tennis';
  if(id==='ground-44'||id==='ground-45')return 'volley';
  return type;
}
export function equipment(group,barrier){
  const kit=builder(),box=kit.box;
  function court(type,{cx:x,cz:z,minZ,maxZ,minX,maxX}){
    const y=terraceHeight(x,z)+.42;
    if(type==='tennis'||type==='volley'){
      const tennis=type==='tennis',n=tennis?4:1,w=tennis?12.8:10,h=tennis?1.06:2.43;
      if(tennis){
        const post=(u,v)=>box(u,y+1.74,v,.094,3.53,.094,0x145745,steel);
        for(const s of [-1,1]){
          const end=s<0?minZ:maxZ,edge=s<0?minX:maxX;
          for(let j=0;j<=28;j++)post(minX+j*(maxX-minX)/28,end);
          netPanel(box,x,y+1.72,end,maxX-minX,3.4);
          barrier(x,end,maxX-minX,.14);
          for(const h of [.07,1.76,3.45])box(x,y+h,end,maxX-minX,.065,.065,0x22594e);
          for(const a of [-1,1]){
            const len=(maxZ-minZ)/2-1.6;
            const v=z+a*(1.6+len/2);
            for(let j=-3;j<=3;j++)post(edge,v+j*len/6);
            netPanel(box,edge,y+1.72,v,len,3.4,true);
            barrier(edge,v,.14,len);
            for(const h of [.07,1.76,3.45])box(edge,y+h,v,.065,.065,len,0x22594e);
          }
        }
      }
      for(let i=0;i<n;i++){
        const u=minX+(i+.5)*(maxX-minX)/n;
        for(const s of [-1,1]){
          box(u+s*w/2,y+h/2,z,.105,h+.09,.105,tennis?0x155344:0xb74531,steel,0,0,0,round);
          box(u+s*w/2,y+.07,z,.39,.14,.4,0x344b4c);
        }
        barrier(u,z,w+.12,.21);
        netPanel(box,u,y+h-.48,z,w,.96);
        box(u,y+h,z,w,.053,.045,white);
      }
    }else for(const s of [-1,1]){
      const v=(s<0?minZ:maxZ)-s*(.035*(maxZ-minZ)+1.575);
      hoop(box,x,y,v,s);
      barrier(x,v+s*2.12,1.03,1.04);
    }
  }
  function goals({cx:x,cz:z}){
    for(const s of [-1,1]){
      const v=z+s*52;
      const drain=x+s*33.22;
      box(drain,.386,z,.34,.012,78.8,0xaba8a0);
      for(let j=-196;j<=196;j++)box(drain,.396,z+j*.2,.25,.009,.045,0x535657);
      for(const a of [-1,1]){
        const u=x+a*3.66;
        box(u,1.64,v,.12,2.44,.12,white,steel,0,0,0,round);
        box(u,1.64,v+s*1.8,.069,2.44,.069,white);
        box(u,2.86,v+s*.9,.08,.08,1.8,white);
        netPanel(box,u,1.64,v+s*.9,1.8,2.44,true,white);
        barrier(u,v+s*.9,.2,2);
      }
      for(const d of [0,1.8])box(x,2.92,v+s*d,7.44,.12,.12,white);
      netPanel(box,x,1.64,v+s*1.8,7.32,2.44,false,white);
      box(x,2.862,v+s*.9,7.32,1.8,.009,white,fabrics.get('7.32,2.44'),0,0,pi/2);
      barrier(x,v+s*1.8,7.4,.2);
    }
  }
  return {court,goals,finish(){
    const g=kit.finish();g.name='球场器材';group.add(g);
  }};
}

export const stand=local(1612,354);
export function standFloor(x,z){
  const d=stand.x+3.5-x;
  if(d>=7&&d<=8.4&&Math.abs(z-stand.z)<=28)return 3.36;
  if(d<0||d>=7||Math.abs(z-stand.z)>1.2)return;
  return .48*Math.floor(d)+.16*(1+Math.floor(d%1*3));
}
