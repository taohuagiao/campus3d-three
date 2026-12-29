import {bayCount} from './teaching-access.js';
import { libraryDoor } from './survey.js';
// Exterior assemblies in metres. Source photographs are local modelling references only.
import { pointInPolygon, ringBounds } from './geo.js';
import { createBatch, sign } from './architecture.js';

const ivory='#fbf6ea', cool='#eef1ed', tile='#b66750', pink='#c9826b',
  sandstone='#ddcbbb', shadow='#766961', steel='#7f939d', frame='#31434e', base='#998d82';
const glazing=['#3a5563','#4b6875','#496372','#63818b','#445962','#355565','#516775'];
export const glassColors=glazing;
const pane=n=>glazing[Math.abs(n)%glazing.length];
const libraryId='building-25';
export const detailed=p=>p.id===libraryId || p.category==='school'||p.category==='dorm';
export const shellHeight=p=>p.id===libraryId?23.6:p.height;
export const wallColor=p=>p.category==='dorm'?cool:p.category==='school'?'#e9d5bd':pink;

// Keep layers editable by function in Blender. In the browser the same shapes
// are instanced per building so distant blocks can be culled together.
export function detailKit(group,editable){
  const batches=new Map();
  const layer=name=>{
    const key=editable?name:'外立面';
    if(!batches.has(key))batches.set(key,createBatch(group,key));
    return batches.get(key);
  };
  return {layer,finish(){for(const batch of batches.values())batch.finish()}};
}

// Each wall has an along-wall coordinate u and an outward offset v, including
// courtyard walls. The sample point avoids depending on input winding order.
function sides(rings){
  const walls=[];
  for(const [r,ring] of rings.entries())for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    const x=(a+c)/2,z=(b+d)/2,length=Math.hypot(c-a,d-b);
    if(length<.15)continue;
    let ax=(c-a)/length,az=(d-b)/length;
    if(pointInPolygon(x-az*.08,z+ax*.08,rings)){ax=-ax;az=-az}
    const yaw=Math.atan2(-az,ax);
    function on(batch){
      return (u,y,v,w,h,depth,color,pitch=0,roll=0)=>{
        batch.box(x+u*ax-v*az,y,z+u*az+v*ax,w,h,depth,color,yaw,pitch,roll);
      };
    }
    walls.push({x,z,length,on,inner:r>0,nz:ax,nx:-az,yaw});
  }
  return walls;
}

function windowBay(b,u,y,w,h,index,divisions=4,v=.06){
  b(u,y,v,w,h,.12,frame);
  b(u,y,v+.07,w-.14,h-.14,.045,pane(index));
  b(u,y+h*.226,v+.114,w,.058,.059,frame);
  for(let i=1;i<divisions;i++)b(u+w*(i/divisions-.5),y,v+.115,.058,h,.067,frame);
  b(u,y-h/2-.025,v+.125,w+.16,.1,.38,ivory);
}

function roof(walls,rings,kit,h,kind){
  const {box}=kit.layer('屋面与设备');
  const {minX,maxX,minZ,maxZ}=ringBounds(rings[0]);
  for(const wall of walls){
    const b=wall.on(kit.layer('屋面与设备'));
    const l=wall.length;
    b(0,h+.38,0,l+.16,.77,.27,kind==='dorm'?cool:ivory);
    b(0,h+.79,0,l+.32,.10,.46,'#b1aba3');
    if(!(kind==='venue'&&l>100&&wall.nz>.99))b(0,h-.11,.17,l+.19,.28,.68,kind==='venue'?pink:ivory);
    if(kind==='school')b(0,h-.31,.17,l+.09,.11,.71,shadow);
    b(0,.33,.035,l,.66,.16,base);
  }
  if(maxX-minX<20)return;
  const z=minZ+5.6;
  for(const x of [minX+6.5,maxX-6.5]){
    if(![-3.4,3.4].every(dx=>[-2.8,2.8].every(dz=>pointInPolygon(x+dx,z+dz,rings))))continue;
    box(x,h+1.45,z,6.4,2.9,4.9,ivory);
    box(x,h+2.94,z,7,.24,5.6,cool);
    box(x-1.5,h+1.15,z+2.47,1.48,2.3,.11,frame);
    box(x+1.55,h+1.7,z+2.48,1.68,1.16,.11,shadow);
    for(let j=0;j<7;j++)box(x+1.55,h+1.23+j*.154,z+2.57,1.72,.062,.18,steel,0,-.28);
    for(const dx of [-1.7,1.7]){
      box(x+dx,h+3.43,z,1.42,.81,1.14,steel);
      box(x+dx,h+3.58,z+.58,1.23,.37,.04,frame);
      box(x+dx,h+3.89,z,1.52,.13,1.23,ivory);
    }
  }
}

function entrance(wall,kit,group,title,h){
  const b=wall.on(kit.layer('门厅雨篷'));
  const width=Math.min(wall.length-1,7.4);
  b(0,h*.445,.25,width,h*.89,.56,frame);
  for(let j=0;j<6;j++){
    const u=(j-2.5)*width/6;
    b(u,h*.44,.56,width/6-.085,h*.83,.08,pane(j));
    b(u,h*.69,.63,width/6,.065,.08,steel);
    if(j===2||j===3)b(j===2?-.135:.135,1.29,.69,.05,.81,.08,ivory);
  }
  b(0,h*.89,1.73,width+1.55,.24,3.65,ivory);
  b(0,h*.89+.17,3.46,width+1.6,.29,.21,steel);
  for(const s of [-1,1])b(s*(width/2+.23),h*.445,3,.34,h*.89,.42,ivory);
  b(0,h*.89+.47,3.45,width,.72,.18,'#824431');
  sign(group,title,wall.x+wall.nx*3.56,h*.89+.46,wall.z+wall.nz*3.56,4.55,.6,wall.yaw,ivory);
}

function library(walls,kit,group){
  // The handmade facade uses its original model datum. Wall-bound details
  // already follow the registered polygon and need no extra translation.
  const x=-49.15, dx=libraryDoor.x-x, dz=libraryDoor.z-41.9;
  const anchored=name=>{
    const {box}=kit.layer(name);
    return (u,y,v,...args)=>box(u+dx,y,v+dz,...args);
  };
  for(const wall of walls){
    const b=wall.on(kit.layer('侧翼长窗'));
    const len=wall.length;
    const front=wall.nz>.99&&len>100;
    if(front)continue;
    const count=Math.max(1,Math.round((len-1)/5.1));
    const step=(len-1)/count;
    for(let f=0;f<4;f++){
      const y=f*5.65+3.02;
      for(let j=0;j<count;j++){
        const u=(j-(count-1)/2)*step;
        windowBay(b,u,y,step-.47,3.33,j+f*3,5);
      }
      b(0,y+1.76,.26,len-.5,.18,.93,ivory);
    }
  }
  const wing=anchored('侧翼柱廊');
  for(const s of [-1,1]){
    const cx=x+s*33.2;
    const width=35.6;
    for(let f=0;f<4;f++){
      const y=2.84+5.65*f;
      const w=width/6;
      for(let i=0;i<6;i++){
        const u=cx+w*(i-2.5);
        windowBay(wing,u,y+0.08,w-.58,f===3?2.95:3.75,i+3*f,5,42);
      }
      wing(cx,y+1.92,42.29,width,.13,.93,ivory);
      if(f<3)wing(cx,y-2.52,43.32,width,.32,3.07,ivory);
    }
    for(let i=-3;i<=3;i++)wing(cx+i*width/6,8.73,44.85,i%3===0?1.09:.76,17.46,1.34,ivory);
    wing(cx,17.02,43.74,width+1.12,2.05,3.87,ivory);
    wing(cx,18.13,43.74,width+1.3,.19,4.01,cool);
    const end=x+s*53.4;
    for(let j=0;j<4;j++)wing(end,j*5.65+2.86,41.99,3.06,3.43,.18,pane(2+j));

  }

  // Recessed blue curtain wall. The stepped fins fan out toward the portal.
  const b=anchored('玻璃幕墙');
  // Retain the opaque spandrels above and below the glazed atrium.
  for(const [lo,hi] of [[0,4.7],[18.7,26.78]]){
    b(x,(lo+hi)/2,42.04,25.7,hi-lo,.26,frame);
    const rows=Math.round((hi-lo)/2.15),pitch=(hi-lo)/rows;
    for(let col=-8;col<=8;col++)for(let j=0;j<rows;j++)
      b(x+col*1.47,lo+(j+.5)*pitch,42.22,1.397,pitch-.065,.13,pane(col+j+10));
  }
  const port=anchored('门廊与遮阳翼');
  const y=25.93;
  for(const s of [-1,1]){
    // Return the outer jamb at the edge of the landing, leaving access from both sides.
    port(x+s*13.26,y/2,44.05,2.61,y,5.68,ivory);
    port(x+s*11.48,4.51,44.43,1.03,.34,4.94,ivory);
    for(let j=0;j<4;j++){
      const depth=4.19-j*.9;
      port(x+s*(10.97-j*1.63),15.25,42.26+depth/2,.45,21.43,depth,cool);
      port(x+s*(10.97-j*1.63),15.25,42.32+depth,.52,21.49,.17,ivory);
    }
    for(const offset of [3.13,4.49])port(x+s*offset,18.35,42.85,.26,15.2,1.04,ivory);
    for(let i=0;i<4;i++){
      port(x+s*14.58,3.15+5.96*i,42.95,.14,3.96,1.73,frame);
      port(x+s*14.68,3.15+5.96*i,42.95,.08,3.94,.078,steel);
    }
  }
  port(x,27.54,43.81,29.15,3.22,6.16,ivory);
  port(x,29.21,43.79,29.36,.15,6.32,cool);
  port(x,24.74,35.45,28.96,2.32,13.74,ivory);
  port(x,27.48,41.5,29.12,3.4,1.9,ivory);
  // Small roof screens and mechanical vents on the recessed western service block.
  const mech=anchored('屋面与设备');
  for(const cx of [-126.9,-110.6]){
    mech(cx,24.96,4.91,3.28,2.78,4.48,ivory);
    for(const dx of [-.68,.68]){
      mech(cx+dx,27.24,4.92,.84,1.9,1.06,steel);
      for(let j=0;j<6;j++)mech(cx+dx,26.66+j*.235,5.48,.82,.115,.068,frame);
      mech(cx+dx,28.24,4.92,1.01,.12,1.23,cool);
    }
  }
  // Wide, ribbed reveals behind the freestanding fins.
  for(let j=-8;j<=8;j++)port(x+j*1.35,25.92,44.35,.04,.046,5.01,sandstone);
  sign(group,'图书馆',x+dx,27.61,46.94+dz,10.83,2.45);
  const e=anchored('门厅雨篷');
  for(const side of [-1,1])e(x+side*4.9,7.37,42.66,.64,5.34,1.28,ivory);
  e(x,9.75,42.66,10.42,.58,1.28,ivory);
  e(x,10.24,45.1,12.32,.14,5.7,'#94b9bf');
  for(let j=-4;j<=4;j++)e(x+j*1.51,10.13,45.1,.105,.21,5.91,steel);
  for(let j=0;j<=3;j++)e(x,10.16,42.52+j*1.82,12.4,.19,.12,steel);
  for(const s of [-1,1])for(const dx of [3.13,4.49]){
    e(x+s*dx,12.52,45.25,.072,.072,6.42,steel,0,Math.PI/4);
  }
}

function school(walls,kit,props,group,h){
  const n=Number(props.id.split('-')[1]);
  const rise=h/5;
  const main=walls.find(w=>w.nz>.99);
  for(const wall of walls){
    const len=wall.length;
    const b=wall.on(kit.layer('教室窗带'));
    const c=wall.on(kit.layer('开放外廊'));
    const gallery=wall.nz<-.99;
    const curved=n===4 && wall===main;
    const run=curved?len-22:len;
    const shift=curved?11:0;
    const count=Math.max(2,Math.round((run-1)/4.05));
    const w=(run-1)/count;
    if(!gallery)b(shift,h/2,.044,run,h,.13,tile);
    for(let f=0;f<5;f++){
      const y=f*rise;
      b(shift,y+2.04,.135,run-.4,3.02,.14,gallery?ivory:'#f2ddad');
      for(let j=0;j<count;j++){
        const u=shift+(j-(count-1)/2)*w;
        if(!(f===0 && wall===main && Math.abs(u)<4.69))windowBay(b,u,y+2.13,w-.18,2.32,j*5+f*2+n,4,.246);
      }
      if(gallery){
        c(0,y+.08,1.21,len,.225,2.72,ivory);
        if(f>0){
          c(0,y+.52,2.44,len,.86,.21,ivory);
          c(0,y+1.18,2.44,len,.067,.068,steel);
        }
        for(let i=-1;i<=1;i++){
          c(i*len*.35,y+1.64,.44,1.4,3.28,.22,frame);
          c(i*len*.35,y+1.48,.57,1.25,2.91,.052,sandstone);
          c(i*len*.35,y+2.19,.61,.85,.82,.063,pane(1));
          c(i*len*.35+.46,y+1.27,.68,.054,.46,.07,steel);
        }
        for(let j=0;j<count;j++){
          const u=(j-(count-1)/2)*w;
          c(u,y+rise-.208,1.44,1.02,.096,.266,cool);
          if(f>0)for(const k of [-1,0,1])c(u+k*w/3,y+1.04,2.44,.036,.279,.035,steel);
        }
      }else{
        b(shift,y+3.36,.285,run,.12,.68,ivory);
        b(shift,y+.58,.22,run,.19,.37,tile);
      }
    }
    if(gallery)c(0,h,1.22,len+.54,.48,2.91,ivory);
    for(let i=0;i<=count;i++){
      const u=shift+(i-count/2)*w;
      if(gallery)c(u,h/2,2.38,.34,h,.36,ivory);
      else if(i%3===0||i===count){
        const lo=wall===main && Math.abs(u)<4.15?rise:0;
        b(u,(h+lo)/2,.32,.49,h-lo,.62,tile);
      }
    }
    b(shift,h+.31,.44,run+.34,.37,1.41,ivory);
    if(curved){
      // Segmented bow window on the lake-facing end.
      const arc=kit.layer('弧形采光窗').box;
      const ox=wall.x-len/2;
      const point=t=>[ox+22*t,wall.z+3.35*Math.sin(t*Math.PI)+.18];
      for(let i=0;i<12;i++){
        const [a,bz]=point(i/12),[c,d]=point((i+1)/12);
        const yaw=Math.atan2(bz-d,c-a), width=Math.hypot(c-a,d-bz);
        const x=(a+c)/2,z=(bz+d)/2;
        arc(x,h/2,z,width+.032,h,.32,ivory,yaw);
        for(let j=0;j<5;j++){
          const y=rise*j+2.11;
          arc(x,y,z+.19,width,2.37,.12,pane(i+2*j),yaw);
          arc(x,y+.51,z+.28,width+.034,.063,.06,frame,yaw);
          arc(a,y,bz+.23,.083,2.38,.12,frame,yaw);
          arc(x,y-1.2,z+.23,width+.05,.15,.35,cool,yaw);
        }
        arc(x,h+.29,z,width+.26,.72,1.09,ivory,yaw);
        arc(x,h+.16,wall.z+(z-wall.z)/2,c-a+.01,.22,z-wall.z+.2,base);
      }
    }
  }
  entrance(main,kit,group,props.name,rise);
}

function dormitory(walls,kit,props,group,h,mainPart){
  const num=Number(props.id.slice(9))-10;
  const rise=h/6;
  const front=walls.filter(w=>!w.inner && w.nz>.99).sort((a,b)=>b.length-a.length)[0];
  const facing=front?.length>=30?front:walls.filter(w=>!w.inner).sort((a,b)=>b.length-a.length)[0];
  for(const wall of walls){
    const len=wall.length;
    const bal=wall.on(kit.layer('阳台结构'));
    const win=wall.on(kit.layer('门窗'));
    const rail=wall.on(kit.layer('护栏与晾杆'));
    const trim=wall.on(kit.layer('山墙与管线'));
    const gallery=wall.inner || (num<=10 && Math.abs(wall.nz)>.9 && wall.nz*(num%2?1:-1)>.99);
    if(num<=4&&Math.abs(wall.nz)>.9)continue;
    if(num===5&&len>10&&!gallery){
      const n=Math.ceil(len/4.2);
      for(let i=0;i<n;i++){
        const width=len/n,u=(i+.5)*width-len/2;
        bal(u-width/2,rise/2,1.52,.32,rise,.38,ivory);
        bal(u,.22,1.52,width,.44,.23,ivory);
        for(let j=1;j<24;j++)rail(u-width/2+j*width/24,rise/2,1.52,.026,rise-.46,.035,'#195d40');
        for(let j=0;j<15;j++)rail(u,.44+j*(rise-.64)/14,1.52,width,.026,.04,'#226747');
      }
    }
    if(len<11 || (Math.abs(wall.nx)>.9 && !wall.inner)){
      // Nearly blank white gables. Recessed service grilles and corner downpipes.
      if(len>=11){
        trim(.5*len-.32,h/2,.116,.142,h,.142,steel);
        for(let j=0;j<6;j++)trim(.5*len-.32,j*rise+1.08,.126,.203,.123,.19,cool);
        if(len>18)for(let j=0;j<6;j++){
          const v=-len/2+2.6;
          win(v,j*rise+2.25,.065,1.08,1.38,.16,frame);
          for(let k=0;k<6;k++)win(v,j*rise+1.7+k*.22,.17,1.1,.07,.21,steel);
        }
      }
      continue;
    }
    const bays=Math.max(2,Math.round((len-1)/4.2)), width=(len-1)/bays;
    const depth=gallery?1.61:1.88;
    const accent=num>=11?'#c27b62':'#c88469';
    const entry=![4,5,7,9].includes(num)&&mainPart && facing===wall && len>13;
    const core=bays>10?Math.floor(bays*.52):-1;
    const outer=gallery?ivory:accent;
    bal(0,h-0.11,depth/2,len,.31,depth+.42,cool);
    bal(0,h+.17,depth,len,.87,.26,cool);
    for(let j=0;j<bays;j++){
      const u=(j-(bays-1)/2)*width;
      const seed=j*7+num;
      if(num===5&&wall.nz<-.9){
        win(u,rise*.48,.13,width-.22,rise*.86,.18,"#185448");
        for(let k=0;k<13;k++)rail(u,.33+k*.21,.25,width-.22,.032,.042,"#4a876e");
      }else if(!entry||Math.abs(u)>3.7)windowBay(win,u,rise*.48,width-.31,rise*.89,j+num,4);
      for(let f=1;f<6;f++){
        const y=f*rise;
        if(num===4&&wall.nz>.9&&f===1)continue;
        const code=(seed*31+f*13+j*j*5+f*f*7+j*f*2)%251;
        win(u,y+1.39,.07,width-.36,2.77,.16,frame);
        win(u-.63,y+1.39,.164,width-1.78,2.56,.09,pane(code));
        win(u+width/2-.84,y+1.38,.16,1.03,2.52,.11,code%4===0?steel:sandstone);
        win(u-.64,y+1.35,.226,.065,2.56,.058,steel);
        if(!gallery && core!==j){
          rail(u,y+rise-.55,1.23,width-.19,.048,.048,steel);
          const pigments=['#fcf2df','#53729c','#c28867','#648c84','#5f5e74','#a4514a'];
          if((num===4||num===5)&&code%6!==0){
            for(const s of [-1,1]){
              const px=u+s*1.09;
              const color=['#203046','#213c61','#e6e6dc','#475766','#657ea1'][(code+s+5)%5];
              rail(px,y+rise-1.07,1.24,.61,.95,.055,color);
              rail(px,y+rise-.74,1.24,.94,.27,.06,color);
            }
          }
          if(code%4!==0){
            const px=u+((code%5)-2)*.41;
            const color=pigments[code%6];
            const hang=code%3===0?.92:.66;
            rail(px,y+rise-.55-hang/2,1.23,.48,hang,.057,color);
            if(code%3!==0)rail(px,y+rise-.72,1.23,.77,.22,.077,color);
            if(code%7===1)rail(px-.58,y+rise-.83,1.23,.34,.59,.04,ivory);
          }
          if(code%6===2){
            const ac=wall.on(kit.layer('阳台设备'));
            const ax=u-width/2+.39;
            ac(ax,y+.67,.64,.52,.71,1.08,ivory);
            ac(ax,y+.67,1.19,.39,.52,.04,steel);
            for(let k=-2;k<=2;k++)ac(ax,y+.67+k*.095,1.23,.42,.034,.06,cool);
          }
          if(code%5===1){
            rail(u+.43,y+.89,depth+.086,.63,.55,.045,pigments[(code+2)%6]);
          }
        }
      }
    }
    for(let j=0;j<=bays;j++){
      const u=(j-bays/2)*width;
      if(!entry || Math.abs(u)>3.79)bal(u,rise/2,depth*.5,.33,rise,depth+.15,ivory);
      const joint=j===0||j===bays||j===core||j===core+1;
      const height=h-rise;
      if(!gallery||joint)bal(u,rise+height/2,depth*.5,joint?.49:.18,height,depth+.04,cool);
      bal(u,rise+height/2,depth,joint?.61:.3,height,.225,joint?cool:outer);
      if(j%4===0)trim(u+.12,rise+height/2,.36,.098,height,.098,steel);
    }
    for(let f=1;f<=5;f++){
      const y=f*rise;
      bal(0,y,depth*.5,len,.22,depth+.17,ivory);
      bal(0,y+.014,depth,len,.46,.28,f===1||f===5?cool:outer);
      if(gallery){
        bal(0,y+.48,depth,len,.81,.18,ivory);
        rail(0,y+1.09,depth,len,.061,.078,steel);
      }else{
        rail(0,y+1.15,depth,len,.062,.08,cool);
        rail(0,y+.97,depth,len,.04,.045,cool);
        rail(0,y+.36,depth,len,.05,.05,cool);
        const count=Math.ceil(len/.265);
        for(let i=0;i<count;i++)rail(-len/2+(i+.5)*len/count,y+.69,depth,.038,.93,.043,cool);
      }
    }
    if(core>0)bal((core-(bays-1)/2)*width,h*.58,depth+.17,width*.42,h*.84,.21,ivory);
  }
  if(![1,4,5,7,9].includes(num) && mainPart && facing && facing.length>13)entrance(facing,kit,group,props.name,rise);
}

export function buildExterior(props,rings,kit,group,mainPart){
  const walls=sides(rings),h=shellHeight(props);
  roof(walls,rings,kit,h,props.category);
  if(props.id===libraryId)library(walls,kit,group);
  else if(props.category==='school')school(walls,kit,props,group,h);
  else dormitory(walls,kit,props,group,h,mainPart);
}

// Only the open spans need decks. Do not run the bridge through classrooms.
export function makeBridge(props,bounds,kit,spans){
  const b=kit.layer('连廊楼板').box;
  const r=kit.layer('连廊栏杆').box;
  const teaching=props.category==='school';
  const floors=teaching?5:6;
  const {cx,minX,maxX}=bounds;
  for(const [a,d] of spans){
    const n=teaching?bayCount(d-a):Math.ceil((d-a)/5.2);
    const w=maxX-minX;
    for(let j=1;j<=floors;j++){
      const y=j*props.height/floors;
      b(cx,y-.105,(a+d)/2,w,.31,d-a,ivory);
      for(const x of [minX+.1,maxX-.1]){
        r(x,y+.39,(a+d)/2,.19,.81,d-a,ivory);
        r(x,y+1.06,(a+d)/2,.06,.069,d-a,steel);
        for(let k=0;k<n*3;k++)r(x,y+.902,a+(k+.5)*(d-a)/(n*3),.048,.33,.048,steel);
      }
    }
    for(let j=0;j<=n;j++)for(const x of [minX+.26,maxX-.26]){
      b(x,props.height/2,a+(d-a)*j/n,.55,props.height,.55,ivory);
    }
  }
}
