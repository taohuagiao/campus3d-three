import {facade} from './facade.js';
import * as T from 'three';

const white=facade.ivory, trim=0xd3dad5, steel=0x394744, wood=0xe3a14c;
import { builder, texture, timber, shade, sign, paint, lit, round, cache } from './indoor-kit.js';

export function galleryPosts({a,b,door}){
  const n=Math.round((b-a)/4.4);
  return Array.from({length:n+1},(_,i)=>{
    const x=a+i*(b-a)/n;
    return Math.abs(x-door)<1.5?door+Math.sign(x-door||1)*1.55:x;
  });
}

export function makeFloor(p,f){
  const {box,finish}=builder();
  const {west,east,n,s,a,b,x0,mid,x1,hall,turn,back,H,door,index,right}=p;
  const court=index<3;
  // Keep lettering readable on the reflected courtyard wing.
  function label(text){
    const mat=sign(text);
    if(!p.reflected)return mat;
    const key='north-sign:'+text;
    if(!cache.has(key)){
      const copy=mat.clone();
      copy.map=mat.map.clone();
      copy.map.repeat.x=-1;
      copy.map.offset.x=1;
      cache.set(key,copy);
    }
    return cache.get(key);
  }
  const slab=(l,r,u,v,y)=>box((l+r)/2,y-.12,(u+v)/2,r-l,.24,v-u,0xe1e5dc);
  // Split the slab around the full stair opening, including the return landing.
  let edge=west;
  for(const t of [...p.stairs].sort((a,b)=>a.x0-b.x0)){
    slab(edge,t.x0,n,s,0);
    slab(t.x0,t.x1,n,t.back,0);
    slab(t.x0,t.x1,t.hall,s,0);
    if(!f)slab(t.x0,t.x1,t.back,t.hall,0);
    edge=t.x1;
  }
  slab(edge,east,n,s,0);
  if(f===4)slab(west,east,n,s,H);
  for(const [l,u,r,v] of p.partitions){
    const w=r-l+.18,d=v-u+.18;
    box((l+r)/2,1.98,(u+v)/2,w,3.96,d,index===0&&v===u?facade.brick:white);
    box((l+r)/2,.09,(u+v)/2,w+.018,.18,d+.018,steel);
  }
  // Glazed north wall and an open-sided south gallery.
  const end=index===0?east:x1;
  box((west+end)/2,1.97,n,end-west,3.94,.13,0xadcfd0);
  if(index===3)box((right+east)/2,1.97,n,east-right,3.94,.13,0xadcfd0);
  if(index===1){
    // South elevation facing Wisdom Square.
    const red=0x9f5141,frame=0x354348;
    box((west+b)/2,2.08,n-.19,b-west,4.2,.24,red);
    const split=p.rooms[1].hi;
    for(const r of p.rooms){
      const w=(r.hi-r.lo)/3;
      const brick=r.lo<split;
      if(!brick)box((r.hi+r.lo)/2,2.08,n-.32,r.hi-r.lo,4.2,.11,white);
      for(let i=0;i<3;i++){
        const x=r.lo+(i+.5)*w;
        if(brick&&f)box(x,.52,n-.335,w-.54,1.05,.06,0xe1c383);
        box(x,2.38,n-.4,w-.57,2.42,.12,frame);
        for(let j=0;j<5;j++){
          const d=(w-.72)/5,u=x+(j-2)*d;
          box(u,2.33,n-.48,d-.05,2.2,.05,0x698895);
          for(let k=0;k<5;k++)box(u+(k-2)*d/5,2.05,n-.52,d/5-.01,1.57,.04,
            [0x91aeba,0xa4c0c5,0x799aa9,0x94b4be,0x678696][k]);
        }
        box(x,2.9,n-.56,w-.58,.065,.06,frame);
      }
    }
    const cx=west+1.46;
    box(cx,2.1,n-.36,2.84,4.17,.12,0x527180);
    for(let j=-2;j<=2;j++)box(cx+j*.69,2.1,n-.46,.056,4.2,.08,trim);
    for(let j=0;j<4;j++)box(cx,j*1.05,n-.46,2.82,.056,.08,trim);
    box(west+3,2.1,n-.43,.48,4.2,.48,white,paint,0,0,0,round);
    if(f===4)box((west+b)/2,H,n-.52,b-west+.6,.24,1.56,white);
  }else for(const r of p.rooms){
    const width=r.hi-r.lo,bays=Math.round(width/4.35);
    box((r.lo+r.hi)/2,2.07,n-.09,width-.16,2.77,.08,0x68858f);
    for(let j=0;j<=bays*3;j++){
      const x=r.lo+width*j/(bays*3);
      box(x,2.08,n-.15,j%3 ? .065 : .26,2.91,.1,white);
    }
    box((r.lo+r.hi)/2,2.83,n-.17,width,.084,.1,white);
    box((r.lo+r.hi)/2,3.67,n-.17,width,.16,.44,facade.brick);
  }
  box(door,3.17,s-.26,2.6,.65,.085,0xffffff,label(index===3?'← 楼梯间':'楼梯间 →'),0,Math.PI);
  box(door,3.69,s-.26,.036,.46,.036,steel);
  if(index===2){
    box((west+a)/2,2.1,s,a-west,4.2,.46,white);
    for(const x of galleryPosts(p)){
      box(x,2.1,s,.46,4.2,.56,white);
      box(x,3.76,s-1.68,.38,.48,3.48,white);
    }
    if(f){
      box((a+x1)/2,.46,s,x1-a,.92,.24,white);
      box((a+x1)/2,1.14,s,x1-a,.072,.076,steel);
      for(let x=a;x<x1;x+=1.48)box(x,1,s,.041,.29,.041,steel);
    }
  }else {
    const start=index===3?right:west, end=index===3?east:x1;
    const spans=f?[[start,end]]:[[start,door-1.55],[door+1.55,end]];
    if(index===3)spans.push([west,x1]);
      for(const [l,r] of spans){
      if(court&&!f){
        for(let x=l;x<r;x+=.16)box(x,1.97,s,.022,3.94,.022,0x85857d);
        for(let y=.3;y<4;y+=.57)box((l+r)/2,y,s,r-l,.029,.036,0x989b92);
      }else box((l+r)/2,.46,s,r-l,.92,.19,court?white:0xefdfc5);
      box((l+r)/2,1,s,r-l,.09,.22,steel);
      const bays=Math.ceil((r-l)/4.6);
      if(court){
        box((l+r)/2,1.22,s,r-l,.06,.07,0x919392);
        for(let k=0;k<bays;k++)box(l+k*(r-l)/bays,3.7,s-1.72,.33,.6,3.54,white);
        for(let k=0;k<bays*3;k++)box(l+k*(r-l)/(3*bays),1.09,s,.038,.25,.04,steel);
      }
      for(let k=0;k<=bays;k++)box(l+k*(r-l)/bays,2.1,s,court?.46:.32,4.2,court?.64:.38,white);
    }
  }
  box((west+east)/2,3.72,s,east-west,.47,.46,court?white:0xf0d9b2);
  box((west+east)/2,3.93,s+.18,east-west,.14,.34,court?white:facade.brick);
  if(!f&&!court){
    box(door,3.13,s+.55,4.45,.17,1.9,white);
    box(door,2.79,s+.35,2.4,.6,.12,0xffffff,label(p.item.name));
  }
  for(const [i,r] of p.rooms.entries()){
    const {lo,hi}=r;
    if(court){
      const l=r.front+1.63,w=r.rear-l-1.64;
      const bays=Math.round(w/3.4);
      for(let j=0;j<bays;j++){
        const span=w/bays-.52,x=l+(j+.5)*w/bays;
        box(x,1.99,hall+.112,span,2.04,.054,0x506669);
        for(let k=0;k<18;k++){
          if(k===9)continue;
          box(x+span*((k+.5)/18-.5),1.86,hall+.153,span/18,1.65,.04,
            [0x94a578,0xb6c59b,0x809369][k%3]);
        }
        for(const y of [.99,2.69,3])box(x,y,hall+.196,span,.067,.062,steel);
        for(let k=0;k<=4;k++)box(x+span*(k/4-.5),2,hall+.198,.05,2,.052,steel);
      }
      for(const x of [r.front,r.rear]){
        box(x-.89,1.29,hall-.43,.09,2.57,1.02,0x405361);
        box(x,2.36,hall,2.1,.41,.09,0x435463);
      }
      box((lo+hi)/2,3.32,hall+.18,hi-lo,.064,.09,steel);
    }
    for(const x of [r.front,r.rear]){
      box(x,3.32,hall,2.25,1.28,.18,white);
      for(const side of [-1,1])box(x+side*1.1,1.34,hall,.1,2.68,.24,0x735747);
      box(x,2.64,hall,2.3,.12,.24,0x735747);
      box(x,2.98,hall+.11,1.46,.365,.06,0xffffff,label((f+1)+'0'+(i+1)+' 教室'));
    }
    box((lo+hi)/2,.37,n,hi-lo,.74,.22,white);
    if(!court)box((r.front+r.rear)/2,1.83,hall+.106,1.84,.46,.045,0xffffff,label(index===3?'← 楼梯间':'楼梯间 →'));
    box((lo+hi)/2,3.76,n,hi-lo,.4,.3,white);
    box(lo+1.07,.08,(n+hall-.35)/2,1.96,.16,hall-n-.35,0xaf7751,timber());
    box(lo+2.05,.13,(n+hall-.35)/2,.025,.055,hall-n-.35,0xffda8b);
    if(court)for(let x=lo+2;x<hi;x+=4)box(x,3.91,hall+1.75,.37,.105,.37,0xf1d69a,paint,0,0,0,round);
    else for(let x=lo+2;x<hi;x+=4)box(x,3.86,hall+1.75,1.85,.09,.24,0xf2ffff,lit);
  }
  for(const {x0,mid,x1,hall,turn,back} of p.stairs){
    const width=mid-x0,run=hall-turn;
    box(x1+.1,1.81,hall-1.1,1.74,.46,.065,0xffffff,label(p.item.name[0]+'号楼  '+(f+1)+'F'),0,Math.PI/2);
    box(x1+.1,1.81,turn,1.74,.46,.065,0xffffff,label('教学连廊'),0,Math.PI/2);
    const rail=(x,y,z,d,dy=0)=>{
      box(x,y+.99,z,.085,.085,Math.hypot(d,dy),0x78543c,paint,0,0,-Math.atan2(dy,d));
      for(let k=0;k<=8;k++)box(x,y+.49+dy*(k/8-.5),z+d*(k/8-.5),.038,.98,.038,steel);
    };
    for(const x of [x0,x1]){
      box(x,1.98,(back+hall)/2,.16,3.96,hall-back,white);
      box(x,3.99,(back+hall)/2,.16,.42,hall-back,white);
    }
    box(mid,2,back,x1-x0,4.2,.18,white);
    if(f<4){
      slab(x0,x1,back,turn,H/2);
      box(mid,3.74,back+.12,1.8,.45,.06,0xffffff,label((f+1)+'F  ↗  '+(f+2)+'F'));
      for(const side of [-1,1]){
        const x=mid+side*width/2;
        for(let i=0;i<12;i++){
          const y=(side<0?i+1:23-i)*H/24,z=hall-(i+.5)*run/12;
          box(x,y-.16,z,width,.32,run/12,0xc9d2cf);
          box(x,y+.002,z-side*.127,width-.05,.008,.036,0x738587);
        }
        rail(mid+side*.075,H/2+side*H/4,(hall+turn)/2,run,side*H/2);
      }
    }
    if(!f||f===4){
      const x=mid+(f?-.5:.5)*width;
      box(x,.52,hall,width,1.04,.14,trim);
      box(x,1.06,hall,width,.07,.18,steel);
    }
    box(mid,3.26,hall,x1-x0,1.39,.17,white);
    box(mid,2.98,hall+.11,1.8,.45,.06,0xffffff,label((f<4?'↑ 上楼  ':'')+(f?'下楼 ↓':'')));
  }
  for(const x of [x1+.15,right-.16])box(x,3.78,(n+s)/2,.25,.28,s-n,trim);
  const group=finish();
  group.position.y=p.base+f*H;
  return group;
}

function curtains(){
  if(!cache.has('fabric')){
    const map=texture('fold',64,256,(ctx,w,h)=>{
      const g=ctx.createLinearGradient(0,0,0,h);
      for(const [y,c] of [[0,'#7b9058'],[.12,'#c1d998'],[.52,'#e6ffce'],[.89,'#add59e'],[1,'#80ab76']])
        g.addColorStop(y,c);
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      for(let i=0;i<64;i+=3){
        ctx.fillStyle='#3d632008';ctx.fillRect(i,0,1,h);
      }
    });
    cache.set('fabric',new T.MeshBasicMaterial({map}));
  }
  return cache.get('fabric');
}

export function distantRoom({lo,hi,n,hall,banks,rows,podium}){
  const {box,finish}=builder();
  box((lo+hi)/2,2.12,n+.25,hi-lo-.25,2.78,.08,0x9cc481);
  box(lo+.16,1.93,n+(hall-n)*.28,.12,2.4,3.65,0x15574a);
  box(lo+1.22,.76,podium,.84,1.2,1.6,trim);
  for(const {z,span} of banks)for(let i=0;i<rows;i++){
    const x=lo+4.5+i*1.08;
    box(x+.2,.67,z+span/2,.4,.23,span,wood);
    box(x+.9,.72,z+span/2,.1,.55,span,wood);
    box(x+.65,.37,z+span/2,.44,.15,span,steel);
  }
  return finish();
}

export function furnish(room){
  const {lo,hi,n,hall,podium,banks,rows}=room;
  const {box,finish}=builder();
  const grain=timber(),depth=hall-n,length=hi-lo,c=(n+hall)/2;
  const metal=0x232d31;
  const shadow=(x,z,w,d,y=.008)=>box(x,y,z,w,.001,d,0xffffff,shade());
  const drum=(x,y,z,d,h,color,angle=0)=>box(x,y,z,d,h,d,color,paint,angle,0,0,round);
  // Grout, cloth folds and narrow strips of daylight between curtain panels.
  box((lo+hi)/2,.001,c,length,.001,depth,0x969e91);
  const nx=Math.ceil(length/.85),nz=Math.ceil(depth/.85);
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
    box(lo+(i+.5)*length/nx,.002,n+(j+.5)*depth/nz,length/nx-.009,.004,depth/nz-.009,
      j<2?0xdde2d1:0xc4c7b8);
  }
  const panels=Math.round(length/4.6),bay=length/panels;
  for(let k=0;k<panels;k++){
    const u=lo+k*bay;
    box(u+bay/2,2.12,n+.12,bay,2.78,.04,0xf1fffa,lit);
    box(u,2,n+.2,.3,4,.31,white);
    box(u+bay/2,3.54,n+.29,bay,.05,.055,steel);
    for(let j=0;j<56;j++){
      const x=u+.18+(bay-.36)*(j+.5)/56;
      const wave=j%2?1:-1;
      box(x,2.125,n+.29,(bay-.36)/56*1.34,2.78+Math.sin(j*1.5)*.026,.014,
        wave>0?0xe1f9c4:0xb5daa4,curtains(),0,wave*.68);
    }
  }
  for(const {z,span,seats} of banks){
    const pitch=span/seats;
    for(let i=0;i<rows;i++){
      const x=lo+4.5+i*1.08;
      box(x+.205,.77,z+span/2,.41,.055,span,0xfbc67c,grain);
      box(x+.04,.723,z+span/2,.052,.037,span,0x945d2a);
      box(x+.04,.51,z+span/2,.047,.48,span,wood,grain);
      box(x+.68,.32,z+span/2,.1,.09,span,metal);
      for(let j=0;j<=seats;j++){
        const v=z+j*pitch;
        if(j%2===0||j===seats){
          box(x+.2,.39,v,.075,.72,.068,metal);
          box(x+.43,.045,v,.88,.064,.095,metal);
        }
        box(x+.74,.37,v,.076,.7,.064,metal);
        box(x+.74,.695,v,.44,.053,.065,wood,grain);
        if(j===seats)continue;
        const u=v+pitch/2;
        shadow(x+.51,u,1.78,pitch*2.65);
        box(x+.685,.443,u,.44,.072,pitch-.08,0xcb873d,grain);
        box(x+.94,.97,u,.078,.11,pitch-.084,0xffc067,grain,-.13);
        box(x+.875,.52,u,.07,.08,pitch-.084,0xc48139,grain,-.13);
        for(let s=0;s<7;s++)box(x+.906,.742,u+(s-3)*(pitch-.09)/7,.041,.41,(pitch-.09)/7-.019,
          [0xd6a043,0xf9bd64,0xeeb052][(j+s+i)%3],grain,-.144);
      }
    }
  }
  // Sliding chalkboard, projection panel, chalk ledge and classroom speakers.
  const board=c-depth*.22;
  box(lo+.137,1.93,board,.085,2.42,3.72,steel);
  for(const dy of [-.58,.58])box(lo+.2,1.93+dy,board,.064,1.1,3.58,0x15574a);
  box(lo+.26,.725,board,.24,.045,3.8,trim);
  box(lo+.28,.77,board+.52,.07,.052,.18,0xd5ac75);
  box(lo+.136,2.02,c+2.04,.06,2.84,4.62,0xb1bdb7);
  box(lo+.179,2.02,c+2.04,.04,2.76,4.54,0xfaffff);
  box(lo+.22,3.5,c+2.04,.18,.13,4.75,white);
  for(const z of [n+.67,hall-.67]){
    box(lo+.24,3.15,z,.26,.48,.31,trim);
    drum(lo+.38,3.09,z,.215,.03,steel,Math.PI/2);
  }
  const px=lo+1.22;
  shadow(px,podium,1.85,2.8,.167);
  box(px,.66,podium,.72,.98,1.38,0xb3bfbc);
  box(px,1.18,podium,.86,.35,1.59,trim);
  box(px,1.374,podium,.86,.048,1.59,0xf2a14e,grain);
  box(px,1.404,podium,.48,.02,.78,steel);
  for(let j=-9;j<=9;j++)box(px+.365,.32,podium+j*.062,.014,.112,.012,steel);
  drum(px+.36,.875,podium,.21,.03,0x6f807e,Math.PI/2);
  // Concrete beams, suspended twin tubes, three-blade fans and projector.
  for(let k=0;k<panels;k++){
    const x=lo+(k+.5)*bay;
    box(x-bay/2,3.75,c,.31,.42,depth,white);
    for(let j=0;j<4;j++){
      const z=n+(j+.5)*depth/4;
      for(const offset of [-.62,.62])box(x+offset,3.6,z,.017,.72,.017,trim);
      box(x,3.24,z,1.72,.067,.21,trim);
      for(const off of [-.058,.058])box(x,3.18,z+off,1.69,.048,.044,0xf1ffff,lit);
    }
    for(const z of [n+depth*.25,n+depth*.75]){
      drum(x,3.54,z,.036,.83,trim);
      drum(x,3.135,z,.264,.125,white);
      for(let j=0;j<3;j++){
        const angle=j*2*Math.PI/3+k;
        box(x+.49*Math.cos(angle),3.145,z-.49*Math.sin(angle),.78,.028,.135,0xe6e6d8,paint,0,angle,.14);
      }
    }
  }
  const x=lo+5.3,z=c+2;
  drum(x,3.48,z,.05,.96,trim);
  box(x,2.99,z,.42,.17,.48,white);
  drum(x-.213,2.99,z-.117,.114,.07,metal,Math.PI/2);
  for(let i=0;i<5;i++)box(x,2.94+i*.025,z+.243,.32,.011,.009,steel);
  return finish();
}
