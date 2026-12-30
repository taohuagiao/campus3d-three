import * as THREE from 'three';
import { local, rearSteps as st } from './survey.js';
import { terraceHeight } from './terraces.js';

const base=local(st.west,st.south), corner=local(st.turn,st.wall), exit=local(st.east,st.head);
const {bottom,top,first,second}=st;
const mid=bottom+(top-bottom)*first/(first+second);
const run=(corner.x-base.x)/first, step=(corner.z-exit.z)/second;
const height=(i)=>bottom+i*(mid-bottom)/first;
const upper=(i)=>mid+i*(top-mid)/second;

export function rearFloor(x,z){
  if(x<base.x || x>exit.x || z>base.z || z<exit.z)return null;
  if(z>=corner.z)return x<corner.x ? height(Math.ceil((x-base.x)/run)) : mid;
  if(x>=corner.x)return upper(Math.ceil((corner.z-z)/step));
  return null;
}

// Irregular courses of fieldstone, shared across the two wall sections.
export function stoneMaterial(){
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#b6ab99';
  ctx.fillRect(0,0,1024,512);
  let seed=1301;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let j=0;j<8;j++){
    for(let x=0;x<1024;){
      const w=Math.min(1024-x,61+rand()*63);
      ctx.beginPath();
      for(let k=0;k<9;k++){
        const t=2*Math.PI*k/9, r=.83+.15*rand();
        ctx.lineTo(x+w*(.5+.5*r*Math.cos(t)),j*64+32+r*32*Math.sin(t));
      }
      ctx.closePath();
      ctx.fillStyle=['#71675f','#73695d','#635b53','#887665','#615d59','#877f71'][Math.floor(rand()*6)];
      ctx.fill();
      x+=w;
    }
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  return new THREE.MeshLambertMaterial({map});
}

export function buildRear(group,{box,post,garden:{bush:crown}},obstacles,tree){
  const metal='#a2afb2', limestone='#dbd5c8', granite='#ada89b';
  const block=(x1,z1,x2,z2)=>obstacles.push([[[x1,z1],[x2,z1],[x2,z2],[x1,z2],[x1,z1]]]);
  const stone=stoneMaterial();
  for(const [left,right] of [[894,st.turn],[st.east,1130]]){
    for(let u=left;u<right;u+=2){
      const x=local(u,736).x, end=local(Math.min(right,u+2),736).x;
      const width=end-x,cx=(x+end)/2;
      const y=terraceHeight(cx,local(u,734.5).z)+.13;
      const geo=new THREE.BoxGeometry(width,y+.22,.48);
      // Batter the stone face back into the bank, keeping its toe at the yard.
      geo.translate(0,(y+.22)/2,0);
      geo.applyMatrix4(new THREE.Matrix4().makeShear(0,0,0,-.135,0,0));
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,(x+width*uv.getX(i))/5,(y+.22)*uv.getY(i)/2.5);
      const wall=new THREE.Mesh(geo,stone);
      wall.name='图书馆后毛石挡墙';
      wall.position.set(cx,-.22,corner.z-.04);
      wall.castShadow=wall.receiveShadow=true;
      group.add(wall);
      box(cx,y,corner.z-.04-.135*(y+.22),width+.01,.16,.56,'#938e81');
    }
    block(local(left,736).x,corner.z-1.1,local(right,736).x,corner.z+.2);
  }
  // Close the steep return along the east edge of the courtyard. Leave
  // the flat path to the south open, but do not allow a shortcut up the bank.
  rail(exit.x+.10,base.z,bottom,exit.x+.10,local(st.east,779).z,bottom);
  // Lower flight rises east. Turn north on the square landing.
  for(let i=1;i<=first;i++){
    const x=base.x+run*(i-.5),y=height(i);
    box(x,y/2, (base.z+corner.z)/2,run+.001,y,base.z-corner.z,granite);
    box(x-run/2+.04,y+.007,(base.z+corner.z)/2,.08,.014,base.z-corner.z,limestone);
  }
  box((corner.x+exit.x)/2,mid/2,(base.z+corner.z)/2,exit.x-corner.x,mid,base.z-corner.z,granite);
  for(let i=1;i<=second;i++){
    const z=corner.z-step*(i-.5),y=upper(i);
    box((corner.x+exit.x)/2,y/2,z,exit.x-corner.x,y,step+.001,granite);
    box((corner.x+exit.x)/2,y+.007,z+step/2-.04,exit.x-corner.x,.014,.08,limestone);
  }
  function rail(x,z,y,u,v,h){
    const length=Math.hypot(u-x,v-z), count=Math.ceil(length/.34);
    const yaw=Math.atan2(z-v,u-x),roll=Math.atan2(h-y,length);
    for(let i=0;i<=count;i++){
      const t=i/count;
      post(x+t*(u-x),y+t*(h-y)+.45,z+t*(v-z),.047,1.08,.047,metal);
    }
    for(const dy of [.2,1])box((x+u)/2,(y+h)/2+dy,(z+v)/2,Math.hypot(length,h-y),.066,.07,metal,yaw,0,roll);
    block(Math.min(x,u)-.12,Math.min(z,v)-.12,Math.max(x,u)+.12,Math.max(z,v)+.12);
  }
  for(const z of [base.z,corner.z])rail(base.x,z,bottom,corner.x,z,mid);
  rail(corner.x,base.z,mid,exit.x,base.z,mid);
  rail(exit.x,base.z,mid,exit.x,corner.z,mid);
  for(const x of [corner.x,exit.x])rail(x,corner.z,mid,x,exit.z,top);

  // Flanking planting strips, concrete kerbs and lights on the upper walk.
  for(const v of [711.7,722.3]){
    for(let u=924;u<1116;u+=4){
      const {x,z}=local(u+2,v);
      const grade=terraceHeight(x,z);
      box(x,grade+.32,z,2.23,.19,.2,'#837e73');
      if(v>717)crown(x,grade+.53,z,2.5,.7,1.25,u%8?'#628543':'#78954a');
    }
  }
  for(let u=930;u<=1092;u+=12){
    for(const v of [708,726]){
      const {x,z}=local(u,v);
      tree(x,z,v<717?.96:.71);
    }
    if(u%36===30){
      const {x,z}=local(u,711);
      post(x,top+1.52,z,.13,3.65,.13,metal);
      post(x,top+3.3,z,.32,.68,.32,'#f4f0d4');
      post(x,top+3.66,z,.38,.1,.38,'#53616b');
    }
  }
  for(const u of [1038,1060,1078,1092]){
    const {x,z}=local(u,739);
    box(x,.215,z,1.7,.045,1.7,'#786e53');
    tree(x,z,.92);
    block(x-.22,z-.22,x+.22,z+.22);
  }
}
