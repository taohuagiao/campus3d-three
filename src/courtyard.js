import {DodecahedronGeometry,MeshBasicMaterial} from 'three';
import {builder,paint,round,texture} from './indoor-kit.js';
const canopy=new DodecahedronGeometry(.5);

export function courtyard([north,south,third],group){
  const {box,finish}=builder();
  const x=north.west+.15,a=north.s,b=south.n,end=b-4.7;
  const iron=0x252631,brick=0xb96951,cap=0xe8e1cf;
  const pole=(x,y,z,w,h,c,rx=0,rz=0)=>box(x,y,z,w,h,w,c,paint,rz,0,rx,round);
  const solids=[];
  function fence(x,a,end,count){
    // Brick plinth, capped piers and wrought iron panels.
    const pitch=(end-a)/count;
    box(x,.19,(a+end)/2,.32,.44,end-a,brick);
    box(x,.43,(a+end)/2,.38,.09,end-a,cap);
    for(let i=0;i<=count;i++){
      const z=a+i*pitch;
      box(x,1.39,z,.39,2.82,.39,brick);
      for(const [y,w,h] of [[.24,.47,.5],[2.75,.48,.12],[2.87,.57,.12]])
        box(x,y,z,w,h,w,cap);
      if(!i)continue;
      for(const y of [.59,.88,2.02,2.28])box(x,y,z-pitch/2,.055,.052,pitch,iron);
      for(let j=1;j<16;j++){
        const u=z-j*pitch/16;
        box(x,1.48,u,.032,2.03,.032,iron);
        box(x,2.46,u,.065,.085,.065,iron,paint,0,0,Math.PI/4);
        if(j%2)for(const h of [.735,2.15])for(let k=0;k<8;k++){
          const t=k*Math.PI/4;
          box(x,h+.119*Math.cos(t),u+.119*Math.sin(t),.026,.028,.103,iron,paint,0,0,t);
        }
      }
    }
    solids.push([x-.21,a,x+.21,end]);
  }
  fence(x,a,end,4);
  // Open leaf folded towards the lawn, clear of the path.
  for(const y of [.14,2.61])box(x-1,y,end,2,.065,.065,0x756e60);
  for(let j=0;j<=14;j++)box(x-j/7,1.38,end,.035,2.5,.035,0x756e60);
  solids.push([x-2,end-.04,x,end+.04]);
  const start=south.west-3,stop=south.left;
  box((start+stop)/2,.012,b-2.1,stop-start,.055,4.18,0xd8cbb7);
  for(let i=0;i<3;i++){
    const d=1.2-i*.38;
    box((south.west+stop)/2,.012+i*.012,b-d/2,stop-south.west,.06+i*.024,d,0xb48072);
  }
  const path=x-11;
  for(let i=0;i<19;i++)box(path,.024,b-4.2-(i+.5)*.235,2.36,.064,.23,i%3?0xc69285:0xce9c88);
  for(const side of [-1,1])box(path+side*1.22,.032,b-6.43,.085,.08,4.46,cap);
  for(const [u,v,w] of [[x-4,b-12.7,.17],[x-17,b-6,.45],[x-25,b-6,.19],[x+4,a+4,.16],[x+13,b-6,.17]]){
    solids.push([u-w,v-w,u+w,v+w]);
    pole(u,2.7,v,w,5.4,0x715442);
    pole(u,.65,v,w+.025,1.35,0xe4dfce);
    for(const s of [-1,1]){
      pole(u+s*.55,1.18,v,.069,2.68,0x806348,0,s*.43);
      pole(u,1.18,v+s*.55,.069,2.68,0x806348,-s*.43);
    }
    pole(u,2.29,v,w+.19,.12,0x574634);
    for(let j=0;j<11;j++){
      const t=j*2.4,r=j%3*.78;
      box(u+Math.cos(t)*r,5.15+j%4*.42,v+Math.sin(t)*r,2.9,2.34,2.8,
        [0x608434,0x769840,0x476f36][j%3],paint,t,0,t,canopy);
    }
  }
  wisdomSquare(south,third,{box,pole,fence,solids});
  const court=finish();
  court.name='教学楼庭院 · 西门与智慧广场';
  group.add(court);
  return {blocked:(u,v,r)=>solids.some(([l,n,h,s])=>u>l-r&&u<h+r&&v>n-r&&v<s+r)};
}

function wisdomSquare(north,south,{box,pole,fence,solids}){
  const west=north.west+.4,east=south.left,a=north.s,b=south.n;
  const gate=-85.06,stone=0xd4c8b2;
  const pave=(l,r,u,v,c=stone,h=.07)=>box((l+r)/2,h/2-.01,(u+v)/2,r-l,h,v-u,c);
  const l=west+6,r=east-6,top=gate+2.65,bottom=b-3.7;
  pave(west+3.1,east,gate-2.65,top);
  pave(west+3.1,l,top,b);
  pave(r,east,top,b);
  pave(l,r,bottom,b);
  pave(west+3.1,west+26,a,gate-2.65);
  pave(west,west+3.1,gate-2.65,top);
  for(const z of [top,bottom])pave(l,r,z-.09,z+.09,0x989685,.16);
  for(const u of [l,r])pave(u-.09,u+.09,top,bottom,0x989685,.16);
  for(let j=0;j<3;j++)pave(west+5.4,east,b-1.08+j*.36,b-.72+j*.36,0xb58072,.09+j*.048);
  for(const [start,end] of [[a,gate-2.75],[gate+2.75,b]]){
    fence(west,start,end,Math.round((end-start)/2.6));
    const z=start===a?end:start;
    for(const y of [.12,2.46])box(west-1.25,y,z,2.5,.058,.062,0x514e46);
    for(let j=0;j<=18;j++)box(west-j*2.5/18,1.29,z,.035,2.4,.035,0x514e46);
    solids.push([west-2.5,z-.06,west,z+.06]);
    pave(west+2.92,west+3.08,start,end,0x99988b,.17);
    for(let v=start+.9;v<end;v+=2.55){
      tree(west+1.3,v,5.8+.8*Math.sin(v),true);
      box(west+1.7,.69,v+.86,1.23,1.18,1.25,0x597e24,paint,0,v,0,canopy);
    }
  }
  function tree(u,v,h,palm){
    solids.push([u-.24,v-.24,u+.24,v+.24]);
    pole(u,h/2,v,palm?.39:.18,h,0x83705b);
    pole(u,.61,v,palm?.49:.2,1.23,palm?0xa39983:0xe4e0cd);
    for(const side of [-1,1]){
      pole(u+side*.53,1.1,v,.062,2.5,0x66513c,0,side*.45);
      pole(u,1.1,v+side*.53,.062,2.5,0x66513c,-side*.45);
    }
    if(palm){
      for(let i=0;i<12;i++){
        const t=i*2.4,up=.6+i%3*.34;
        for(let k=0;k<6;k++){
          const d=(k+.5)/6,y=up*4*d*(1-d)-d;
          box(u+Math.sin(t)*d*2.9,h+y,v+Math.cos(t)*d*2.9,
            .11+.63*Math.sin(d*Math.PI),.085,.76,i%2?0x527625:0x385f2e,
            paint,0,t,Math.atan((1-4*up*(1-2*d))/2.9));
        }
      }
    }else for(let k=0;k<7;k++){
      const t=k*2.4;
      box(u+Math.cos(t)*.8,h+.55*Math.sin(k),v+Math.sin(t)*.8,1.98,2.14,1.96,
        [0x597635,0x66843b,0x456933][k%3],paint,t,0,t,canopy);
    }
  }
  for(let i=0;i<5;i++){
    tree(l+7+i*7.3,top+2.42,3.16+i%3*.48,i===2);
    tree(l+6+i*7.5,bottom-1.54,4.4-i%2*.55,i===1);
  }
  for(let i=0;i<3;i++)tree(west+29+i*6,a+2.32,4.9,false);
  const u=l+1.35,v=top+1.07;
  const map=texture('wisdom-notice',256,384,ctx=>{
    const sky=ctx.createLinearGradient(0,0,0,384);
    sky.addColorStop(0,'#88c7e4');sky.addColorStop(.66,'#f9ffef');sky.addColorStop(1,'#4592b1');
    ctx.fillStyle=sky;ctx.fillRect(0,0,256,384);
    ctx.fillStyle='#ae3731';ctx.font='bold 32px sans-serif';
    ['为党育人','为国育才','立德树人'].forEach((line,i)=>[...line].forEach((c,j)=>ctx.fillText(c,176-i*66,82+j*73)));
  });
  for(const side of [-1,1])pole(u,1.15,v+side*.62,.06,2.3,0x807e78);
  box(u,1.48,v,.08,1.6,1.21,0xffffff,new MeshBasicMaterial({map}),0,-Math.PI/2);
  solids.push([u-.06,v-.66,u+.06,v+.66]);
}
