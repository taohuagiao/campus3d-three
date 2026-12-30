import {lens} from './street-kit.js';
import {garden} from './vegetation.js';
import {MeshBasicMaterial} from 'three';
import {builder,paint,round,texture} from './indoor-kit.js';
import {parkedCar} from './parked-car.js';
import {local,courts} from './survey.js';
import {terraceHeight} from './terraces.js';

export function buildDormLane(group,obstacles){
  const {box,finish}=builder(),plants=garden();
  const steel=0x334657,white=0xeae9df;
  const ground=p=>terraceHeight(p.x,p.z)+.3;
  function block(x,z,w,d){
    const l=x-w/2,r=x+w/2,a=z-d/2,b=z+d/2;
    obstacles.push([[[l,a],[r,a],[r,b],[l,b],[l,a]]]);
  }
  function lamp(u,v){
    const p=local(u,v),{x,z}=p,h=ground(p);
    box(x,h+2.24,z,.126,4.48,.126,steel,paint,0,0,0,round);
    for(const y of [.8,.94,2.1,2.25])box(x,h+y,z,.14,.072,.14,white,paint,0,0,0,round);
    for(const s of [-1,1]){
      box(x+s*.38,h+4.42,z,.91,.095,.09,steel,paint,s*.33);
      box(x+s*.84,h+4.59,z,.62,.19,.62,steel,paint,0,0,0,round);
      box(x+s*.84,h+4.48,z,.52,.08,.52,0xffe6a6,lens,0,0,0,round);
    }
  }
  // Covered entrance opposite the gate on the two-court landing.
  const {x,z}=local(1287.44,440),y=courts.lower+.3;
  box(x-2,y-.15,z,4,.27,6.6,0xbebcb1);
  box(x-1.91,y+3.18,z,4.3,.24,7.1,steel);
  for(let i=0;i<24;i++)box(x-1.91,y+3.33,z-3.3+i*.285,4.2,.062,.066,0x89918c);
  for(const side of [-1,1])box(x,y+1.5,z+side*2.34,.17,3,1.28,0x233641);
  for(const i of [-2,2])box(x-.1,y+1.5,z+i*1.08,.1,3,.083,white);
  for(const s of [-1,1]){
    box(x-3.76,y+1.55,z+s*2.95,.27,3.12,.28,white);
    box(x-4,y+2.96,z+s*1.66,.1,.16,3.3,0xf08a3f);
  }
  for(let j=0;j<4;j++){
    box(x-.78,y+3.64+j*3.32,z,1.82,.69,6.45,white);
    box(x-.78,y+4.12+j*3.32,z,1.84,.075,6.47,steel);
  }
  for(const s of [-1,1])box(x-1.56,y+8.3,z+s*3.25,.37,16.6,.37,white);
  // Perpendicular bays on the high shoulder above the green service grilles.
  const start=local(1282,482),end=local(1311,482),top=ground(start);
  const width=(end.x-start.x)/6;
  for(let i=0;i<6;i++){
    const cx=start.x+(i+.5)*width;
    box(cx,top+.013,start.z,width-.012,.024,5.44,0xb36d5c);
    box(cx-width/2,top+.033,start.z,.09,.026,5.44,0xfadb65);
    if(i===0||i===4)continue;
    parkedCar((dx,dy,dz,w,h,d,c,mat,rz=0,ry=0,rx=0,geo)=>
      box(cx-dz,dy,start.z+dx,w,h,d,c,mat,rz,ry-Math.PI/2,rx,geo),
      0,0,top+.03,[0,0x223747,0x697578,0xe1e0d9,0,0x384450][i]);
    block(cx,start.z,1.9,4.52);
  }
  lamp(1282,478);lamp(1309,488);
  const arrow=texture('dorm-turn',128,128,ctx=>{
    ctx.fillStyle='#155db3';ctx.fillRect(0,0,128,128);
    ctx.strokeStyle='white';ctx.lineWidth=6;ctx.beginPath();ctx.arc(64,64,60,0,Math.PI*2);ctx.stroke();
    ctx.lineWidth=13;ctx.beginPath();ctx.moveTo(40,100);ctx.lineTo(40,49);ctx.lineTo(93,49);
    ctx.moveTo(72,27);ctx.lineTo(94,49);ctx.lineTo(72,71);ctx.stroke();
  });
  const sign=local(1280,479);
  box(sign.x,top+1.17,sign.z,.07,2.34,.07,0x87979d);
  box(sign.x,top+2.22,sign.z,.82,.05,.82,white,new MeshBasicMaterial({map:arrow}),0,-Math.PI/2,Math.PI/2,round);
  // Plant the bank above the descending lane, leaving the court gate clear.
  for(let i=0;i<67;i++){
    const v=458+i*2.16,p=local(1258,v),q=local(1260,v);
    const h=ground(p),base=ground(q)-.32;
    box(q.x-.2,base+.31,q.z,.42,.98,1.22,0xaaa899);
    box(q.x-.2,base+.82,q.z,.49,.09,1.22,0xd5cdbd);
    for(let j=0;j<2;j++)plants.bush(p.x-j*.77,h+.38+j*.31,p.z,1.83,1.42,1.92,0x547036,i);
    if(i%6===0)plants.tree(p.x,h-.2,p.z,.73,false,.62);
  }
  // Cast cover follows the local road grade.
  const cover=local(1265,520),{x:cx,z:cz}=cover;
  const tilt=-Math.atan(terraceHeight(cx,cz+.5)-terraceHeight(cx,cz-.5));
  for(const [d,h,c] of [[.66,.012,steel],[.57,.018,0x626566],[.51,.022,0x494b49]])
    box(cx,ground(cover)+h,cz,d,.016,d,c,paint,0,0,tilt,round);
  for(const v of [456,503,548,578])lamp(1271,v);
  const mesh=finish();
  mesh.name='热血运动场 · 宿舍门廊与停车带';
  group.add(mesh);
  plants.finish(group);
}
