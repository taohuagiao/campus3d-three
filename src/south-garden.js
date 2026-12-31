import * as T from 'three';
import {climb} from './survey.js';
import {terraceHeight} from './terraces.js';
import {seeded} from './vegetation.js';
import {sign} from './architecture.js';
import {texture} from './indoor-kit.js';

// MMPT scenery 41: the three openings share the stair axis. The span,
// elevation and setback are estimates relative to the mapped trail.
const [foot,landing]=climb;
const angle=Math.atan2(foot.x-landing.x,foot.z-landing.z);
const c=Math.cos(angle),s=Math.sin(angle);
function at(u,v){return [foot.x+c*u+s*(v-16),foot.z-s*u+c*(v-16)]}
export function besidePortal(x,z){
  const [a,b]=at(0,0);
  return Math.abs((x-a)*c-(z-b)*s)<9&&Math.abs((x-a)*s+(z-b)*c)<3;
}
export function portal({box},obstacles){
  const level=terraceHeight(...at(0,0))+.28;
  const ash='#c7c7c0',light='#e3e0d8',dark='#a2a6a6';
  function stone(u,y,v,w,h,d,color=ash){
    const [x,z]=at(u,v);
    box(x,level+y,z,w,h,d,color,angle);
  }
  for(const side of [-1,1]){
    for(const outer of [false,true]){
      const u=side*(outer?6.5:3.15),top=outer?5.68:6.66;
      const base=terraceHeight(...at(u,0))-level;
      stone(u,base+.28,0,1,.96,1.05,dark);
      stone(u,base+.8,0,1.07,.12,1.1,light);
      stone(u,(base+.86+top)/2,0,.76,top-base-.86,.82,light);
      stone(u,base+1.32,0,.83,.1,.89);
      obstacles.push([[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([x,z])=>at(u+x*.52,z*.54))]);
    }
  }
  for(const side of [-1,0,1]){
    const u=side*4.825,w=side?2.59:5.54,y=side?3.5:4.1;
    stone(u,y,0,w,.38,.72,light);
    if(!side){
      stone(u,y+.77,0,w,1.16,.43,ash);
      for(const face of [-1,1]){
        for(const j of [-1,1]){
          stone(u,y+.77+j*.48,face*.23,w-.2,.06,.06,dark);
          stone(u+j*(w/2-.13),y+.77,face*.23,.06,.95,.06,dark);
        }
      }
    }
    else stone(u,y+.77,0,.35,.78,.45);
    for(const end of [-1,1])for(let j=0;j<3;j++)
      stone(u+end*(w/2-.085*(j+1)),y-.25-j*.12,0,.17*(j+1),.12,.5);
    stone(u,y+1.45,0,w,.27,.73);
    stone(u,y+1.65,0,w+.06,.13,1.07,light);
    const n=side?9:18;
    for(let j=0;j<n;j++)stone(u+w*((j+.5)/n-.5),y+1.91,0,.16,.39,.84,light);
    stone(u,y+2.13,0,w,.085,.92);
  }
}

// Small clusters of folded bracts, distributed across the existing leaf sprays.
function blooms(group,rows){
  if(!rows.length)return;
  const rng=seeded(581),pos=[];
  for(let i=0;i<48;i++){
    const a=i*2.4,r=.44*Math.sqrt(rng()),x=Math.cos(a)*r,z=Math.sin(a)*r;
    const y=.81-r*r*1.42+rng()*.12;
    for(let j=0;j<3;j++){
      const t=a+j*2.094,dx=.053*Math.cos(t),dz=.053*Math.sin(t);
      pos.push(x,y,z,x+dx-dz*.5,y+.033,z+dz+dx*.5,x+dx+dz*.5,y+.06,z+dz-dx*.5);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.computeVertexNormals();
  const flowers=new T.InstancedMesh(geo,new T.MeshLambertMaterial({side:T.DoubleSide,emissive:0x310520}),rows.length);
  rows.forEach(([x,y,z,size],i)=>{
    flowers.setMatrixAt(i,new T.Matrix4().makeScale(size,size,size).setPosition(x,y,z));
    flowers.setColorAt(i,new T.Color([0xc63778,0xde438e,0xab266e,0xe462a6][i%4]));
  });
  flowers.name='登山道 · 三角梅';
  group.add(flowers);
}

export function floweringPaths(group,plants,rings,grade,vacant){
  const rnd=seeded(820),rows=[];
  for(const ring of rings){
    const n=(ring.length-1)/2;
    for(const offset of [0,n])for(let i=1;i<n;i++){
      const [x,z]=ring[offset+i-1],[u,v]=ring[offset+i];
      const len=Math.hypot(u-x,v-z);
      for(let j=.6;j<len;j+=.94){
        const size=.82+rnd()*.72,gap=.84+size*.33;
        const a=x+((u-x)*j-(v-z)*gap)/len,b=z+((v-z)*j+(u-x)*gap)/len;
        if(!vacant(a,b,.68)||Math.hypot(a-foot.x,b-foot.z)<6||rnd()<.17)continue;
        const y=grade(a,b)-.09;
        plants.bush(a,y+.52*size,b,size,size,size,0x49733e);
        if(rnd()<.76)rows.push([a,y,b,size]);
      }
    }
  }
  blooms(group,rows);
}

// South bank, outside the mapped path. The inscription is the only legible text.
export function springStone(group,plants,obstacles,grade){
  const x=-227,z=-197.1,y=grade(x,z),rng=seeded(337);
  const g=new T.SphereGeometry(1,32,18),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=p.getX(i),b=p.getY(i),d=p.getZ(i);
    p.setXYZ(i,a*1.46+.12*b,b*1.16+.13*a+.055*Math.sin(a*8+d*2),
      Math.min(.61,d*.95+.04*Math.sin(7*b+8*a)));
  }
  g.computeVertexNormals();
  const map=texture('spring-granite',512,256,ctx=>{
    ctx.fillStyle='#b4a18e';ctx.fillRect(0,0,512,256);
    for(let j=0;j<28000;j++){
      ctx.fillStyle=j%2?'#48322040':'#ffefd958';
      ctx.fillRect(rng()*512,rng()*256,rng()*3,1.4);
    }
  });
  const rock=new T.Mesh(g,new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.026,roughness:.91}));
  rock.name='智慧泉题名石';rock.position.set(x,y+.51,z);
  rock.castShadow=rock.receiveShadow=true;
  group.add(rock);
  sign(group,'智慧泉',x,y+.95,z+.618,1.46,.49,0,'#a62927');
  obstacles.push([[[x-1.3,z-.63],[x+1.3,z-.63],[x+1.3,z+.63],[x-1.3,z+.63],[x-1.3,z-.63]]]);
  for(let i=-7;i<=7;i++){
    const u=x+i*.59,v=z+.52-Math.abs(i)*.22,h=Math.abs(i)<2?.38:.68+rng()*.42;
    plants.bush(u,grade(u,v)+h*.48,v,1.1,h,.84,0x8c3735);
  }
}

// Use the ring itself to keep planting out of the water and off access paths.
export function banks(ring,east,plants,grade,vacant,line){
  const rnd=seeded(east?255:370);
  for(let i=1;i<ring.length;i++){
    const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const point=(t,r=0)=>[a[0]+dx*t+dz*r/len,a[1]+dz*t-dx*r/len];
    if(east){
      const n=Math.ceil(len/1.6);
      for(let j=0;j<n;j++)line(point(j/n),point((j+1)/n),.74,.74,.37,j%3?'#aa6551':'#b9725a');
      line(a,b,.85,.1,.77,'#d9c7af');
    }else line(a,b,.42,.57,.29,'#96927a');
    for(let d=.75;d<len;d+=1.12){
      const [x,z]=point(d/len,.94+rnd()*.36);
      if(!vacant(x,z,.72))continue;
      const h=.46+rnd()*.54;
      if(!east||rnd()<.45)plants.bush(x,grade(x,z)+h*.46,z,1.58,h,1.18,rnd()<.24?0x93353c:0x486633);
      plants.grass(x,grade(x,z),z);
    }
    for(let d=3;d<len;d+=6.2){
      const [x,z]=point(d/len,2.55);
      if(vacant(x,z,2.05))plants.tree(x,grade(x,z),z,.69+rnd()*.23,east);
    }
  }
}
// Sightline up the existing stairs meets an open side of the pavilion.
export function summitDeck(pavilion,obstacles,batch,stone,gold){
  const {x,y,z}=pavilion.position,phase=Math.atan2(landing.z-z,landing.x-x)-2*Math.PI/3;
  pavilion.rotation.y=-phase;
  const axis=Math.PI/3,apothem=Math.cos(axis/2);
  const tiers=[[9.35,.32],[5.16,.48],[4.81,.64],[4.46,.8]];
  let base=0;
  for(const [r,top] of tiers){
    const g=new T.CylinderGeometry(r,r,top-base,base?6:72);
    const slab=new T.Mesh(g,stone);
    slab.position.y=(base+top)/2;slab.receiveShadow=true;
    pavilion.add(slab);base=top;
  }
  const foot=new T.CylinderGeometry(.41,.45,.19,20);
  for(let i=0;i<6;i++){
    const a=i*axis,theta=a+phase;
    const cx=Math.cos(a+axis/2)*4,cz=Math.sin(a+axis/2)*4;
    const collar=new T.Mesh(foot,gold);collar.position.set(cx,.9,cz);pavilion.add(collar);
    const point=(u,v)=>[x+v*Math.cos(theta)-u*Math.sin(theta),z+v*Math.sin(theta)+u*Math.cos(theta)];
    const beam=(u,h,v,w,b,d,color)=>{
      const [px,pz]=point(u,v);
      batch.box(px,y+h,pz,w,b,d,color,-theta-Math.PI/2);
    };
    const barrier=(u,v,w,d)=>obstacles.push([[[-w,-d],[w,-d],[w,d],[-w,d],[-w,-d]].map(([du,dv])=>point(u+du,v+dv))]);
    barrier(2,4*apothem,.34,.34);
    const red='#813832',blue='#205283',ochre='#d3a44c';
    beam(0,4.23,3.47,4,.65,.38,blue);
    for(const h of [3.92,4.48])beam(0,h,3.47,4,.065,.42,ochre);
    for(let j=-6;j<=6;j++)beam(j*.25,4.2,3.67,.14,j%2?.21:.32,.04,j%2?'#429c94':ochre);
    for(const side of [-1,1]){
      beam(side*1.7,3.78,3.46,.6,.22,.45,blue);
      beam(side*1.86,3.57,3.46,.28,.2,.38,red);
    }
    beam(0,6.46,2.53,2.9,.9,.18,ochre);
    for(let k=-5;k<=5;k++)for(const h of [6.25,6.58])beam(k*.24,h,2.63,.15,.2,.04,'#44241e');
    if(i%3===0){
      barrier(0,3.33,1.74,.29);
      beam(0,1.24,3.31,3.6,.13,.54,red);
      beam(0,1.78,3.52,3.6,.11,.15,red);
      for(let k=-7;k<=7;k++)beam(k*.22,1.51,3.52,.067,.5,.07,red);
      for(const side of [-1,1])beam(side*1.4,1.02,3.31,.14,.44,.44,red);
    }
    // Paired floodlights, no extra real-time light sources.
    if(i%3!==2){
      const [u,v]=point(0,9.65);
      batch.column(u,y+1.88,v,.11,3.76,.11,'#adb5b8');
      for(const h of [3.34,3.72])beam(0,h,9.52,.48,.24,.18,'#384349');
      barrier(0,9.65,.09,.09);
    }
  }
  return (u,v)=>{
    const dx=u-x,dz=v-z;
    if(dx*dx+dz*dz>tiers[0][0]**2)return null;
    const theta=Math.atan2(dz,dx)-phase;
    const r=Math.hypot(dx,dz)*Math.cos(theta-axis*Math.round(theta/axis))/apothem;
    return y+(r<=4.46?.8:r<=4.81?.64:r<=5.16?.48:.32);
  };
}
