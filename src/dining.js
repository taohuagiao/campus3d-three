import * as T from 'three';
import {builder,texture,timber,shade,sign,paint,lit,round} from './indoor-kit.js';

// Surveyed L-shaped footprint of building 26, in campus metres.
const W=-402.07, E=-326.51, N=20.34, S=60.02, corner=-355, glazing=43.32;
const base=.115, H=13/3, stairX=-398, top=46.4, bottom=54.8;
const door=-339.5, northDoor=27.5, westDoor=-378.5;
const annex=-343, sideDoor=51.1, linkX=-362.01, linkHalf=1.5;
const inAnnex=(x,z)=>x>=corner&&x<=annex&&z>=glazing&&z<=S;
const inside=(x,z)=> (x>=-380.26&&x<=E&&z>=N&&z<=glazing) ||
  (x>=W&&x<=corner&&z>=37.16&&z<=S)||inAnnex(x,z);
const onSteps=(x,z)=>Math.abs(x-stairX)<1.45&&z>top&&z<bottom;
const level=y=>Number.isFinite(y)?T.MathUtils.clamp(Math.round((y-base)/H),0,2):0;
const dark=0x292329, oak=0xc88655, pale=0xffdc9c, cream=0xf9efe4, aluminium=0xbcb3a6;
const glass=new T.MeshBasicMaterial({color:0xc4edff,transparent:true,opacity:.115,depthWrite:false});
const cone=new T.CylinderGeometry(.24,.5,1,16);
const ring=new T.TorusGeometry(.68,.022,6,48);
const tire=new T.CylinderGeometry(.5,.5,1,24);
const menus=['广式肠粉','潮汕汤粉','自选快餐','鲜肉云吞','烧腊饭','现炒小碗菜','粤式点心','营养早餐'];
const tables=[];
for(const [start,count,rows] of [[-375.8,12,[32,34.74,37.48,40.22]],[-392,10,[49.2,51.94,54.68,57.42]]]){
  for(let i=0;i<count;i++){
    let x=start+i*3.94;
    if(start===-375.8 && i>=9)x=i===9?-335.85:i===10?-331.91:-327;
    if(Math.abs(x-door)<3||Math.abs(x-westDoor)<2.4||x> -330)continue;
    for(const z of rows)tables.push([x,z]);
  }
}
// On the ground floor the lower wing occupies the last four western table bays.
const shopTables=tables.filter(([x,z])=>!(x> -377 && z>43)&&!(x< -365&&x> -377&&z>39)).map(t=>[...t]);
// Keep the central aisle aligned with the connecting doors.
for(const table of shopTables){
  if(Math.abs(table[0]-linkX)<2)table[0]+=Math.sign(table[0]-linkX)*.58;
}
for(const x of [-350.7,-354.85,-358.96,-364.44])for(const z of [45.1,48.02])shopTables.push([x,z]);
for(const x of [-370.4,-366.5])shopTables.push([x,57.38]);
const tableBounds=list=>list.map(([x,z])=>[x-1.51,z-.89,x+1.51,z+.89]);
const parking=[[-319,32,0xd5e4eb],[-319,35.25,0x363b43],[-319,38.5,0x813435],[-314,47,0x282e38]];
const saplings=[[-309.4,21.8],[-304.6,33.5],[-300.8,40.3],[-297.6,46.3],[-305,47.1]];
const groundOnly=[
  ...parking.map(([x,z])=>[x-2.26,z-.99,x+2.26,z+.99]),
  ...saplings.map(([x,z])=>[x-.54,z-.54,x+.54,z+.54]),
  [E+2.12,24.12,E+2.7,24.68],[E+2.12,36.68,E+2.7,37.24],
  [-302.54,35.4,-302.06,36.6],
  ...tableBounds(shopTables),
  [-366,glazing-.12,linkX-linkHalf,glazing+.12],
  [linkX+linkHalf,glazing-.12,corner,glazing+.12],
  ...[-1,1].map(s=>[linkX+s*linkHalf-.09,glazing-1.53,linkX+s*linkHalf+.09,glazing]),
  [annex,glazing,annex,sideDoor-1.85],[annex,sideDoor+1.85,annex,S],
  [corner,S,annex,S],[-364.8,54,annex,S],[-348.5,glazing,annex,47.64],
  [-376.8,40.7,-373,54.3],[-373,42.9,-366,45.55],
];
const upstairs=[...tableBounds(tables),[corner,glazing,corner,S]];
const barriers=[
  [W,37.16,W,S],[W,37.16,-380.26,37.16],[-380.26,N,-380.26,37.16],
  [-380.26,N,E,24.55],[E,N,E,northDoor-1.9],[E,northDoor+1.9,E,glazing],
  [corner,glazing,door-2,glazing],[door+2,glazing,E,glazing],
  [W,S,westDoor-2,S],[westDoor+2,S,corner,S],
  [-330.35,30.6,E,40.2],[-394,37.16,-380.26,41.2],

  ...[-1,1].map(s=>[stairX+s*1.45,top,stairX+s*1.45,bottom]),
  [-353,25.1,-353,27.1],[-353,27.1,-347,27.1],[-347,25.1,-347,27.1],
  [-345.5,30.05,-344.6,30.75],[-333.4,24.55,-332.3,25.34],
  [-346.4,73.2,-341.9,75.2],
  ...[-352,-338,-327].map(u=>[u-2.73,61.5,u+2.73,62.5]),
];
function floor(x,z,feet){
  if(!inside(x,z))return;
  if(!onSteps(x,z))return base+level(feet)*H;
  const rise=Math.ceil((bottom-z)*24/(bottom-top))*H/24;
  const flight=Number.isFinite(feet)?T.MathUtils.clamp(Math.round((feet-base-rise)/H),0,1):0;
  return base+flight*H+rise;
}
function blocked(x,z,r,feet){
  if(x<W-1||x>E+33||z<N-1||z>76)return false;
  r=Math.min(r,.34);
  const hit=([a,b,c,d])=>x>=a-r&&x<=c+r&&z>=b-r&&z<=d+r;
  if(barriers.some(hit)||(level(feet)?upstairs:groundOnly).some(hit))return true;
  if(level(feet)&&((Math.abs(z-glazing)<r&&Math.abs(x-door)<2.2)||
      (Math.abs(z-S)<r&&Math.abs(x-westDoor)<2.2)||(Math.abs(x-E)<r&&Math.abs(z-northDoor)<2.1)))return true;
  return onSteps(x,z)&&Number.isFinite(feet)&&Math.abs(floor(x,z,feet)-feet)>.32;
}
function ceiling(x,z,feet){
  return inside(x,z)?floor(x,z,feet)+3.45:Infinity;
}

export function createDining(item,group){
  if(!item)return;
  item.entrance=[E+11,northDoor];
  item.entranceYaw=Math.PI/2;
  item.interior={position:[annex-1.1,sideDoor],yaw:Math.PI/2,label:'进饭堂'};
  // Keep the survey mesh for overview picking only. Doors and floors never swap.
  item.group.visible=false;
  const shell=new T.Group();
  shell.name='一饭堂 · 餐厅与临街门廊';
  group.add(shell);
  shell.add(forecourt(),street());
  const upper=restaurant(false);
  for(let f=0;f<3;f++){
    const contents=f===0?restaurant(true):f===1?upper:upper.clone();
    contents.position.y=base+f*H;
    contents.name=(f+1)+'层餐厅';
    shell.add(structure(f),contents);
  }
  function update(pos,feet){
    if(!pos||!inside(pos.x,pos.z))return '';
    const f=level(feet);
    if(!f&&pos.z>42&&pos.x>-377&&pos.x<=annex)return '1号饭堂 · 1 层 · '+(pos.x<-365?'打饭窗口':'商铺区');
    return '1号饭堂 · '+(f+1)+' 层 · '+(onSteps(pos.x,pos.z)?'楼梯间':pos.z<30?'取餐区':'用餐区');
  }
  return {shell,floor,blocked,ceiling,update};
}

const panels=new Map();
function panel(text,menu=false,bg='#9c4b28'){
  const key='dining'+text+menu+bg;
  if(panels.has(key))return panels.get(key);
  const map=texture(key,768,160,ctx=>{
    ctx.fillStyle=menu?'#fff6de':bg;ctx.fillRect(0,0,768,160);
    ctx.strokeStyle=menu?'#b68d64':'#fcc07a';ctx.lineWidth=3;ctx.strokeRect(7,7,754,146);
    ctx.textAlign='center';ctx.font='bold 86px sans-serif';
    ctx.fillStyle=menu?'#542a1a':'#fff2cb';
    ctx.fillText(text,384,111,680);
  });
  const m=new T.MeshBasicMaterial({map});
  panels.set(key,m);return m;
}

function structure(f){
  const {box,finish}=builder(),wood=timber();
  const slab=(l,r,a,b,y)=>box((l+r)/2,y-.12,(a+b)/2,r-l,.24,b-a,0x898080);
  const deck=y=>{
    slab(-380.26,E,N,glazing,y);
    slab(W,-380.26,37.16,glazing,y);
    slab(W,corner,glazing,top,y);
    slab(W,corner,bottom,S,y);
    slab(W,stairX-1.45,top,bottom,y);
    slab(stairX+1.45,corner,top,bottom,y);
  };
  deck(0);
  if(f===2){deck(H);slab(stairX-1.45,stairX+1.45,top,bottom,H)}
  const wall=(x,z,w,d)=>box(x,2,z,w,4.2,d,cream);
  wall((-380.26+E)/2,N,E+380.26,.23);
  wall(-380.26,28.75,.23,16.82);
  wall((W-380.26)/2,37.16,-380.26-W,.24);
  wall(W,(S+37.16)/2,.24,S-37.16);
  if(f)wall(corner,(S+glazing)/2,.24,S-glazing);
  // A local frame lets the same door assembly face the plaza or the dormitory.
  function facade(l,r,edge,entry,east=false){
    const part=(u,y,v,w,h,d,c,m=paint)=>east?
      box(edge+v,y,u,w,h,d,c,m,0,Math.PI/2):box(u,y,edge+v,w,h,d,c,m);
    part((l+r)/2,3.94,0,r-l,.42,.38,cream);
    part((l+r)/2,4.13,.2,r-l,.12,.38,0xb35839);
    for(const [a,b] of f?[[l,r]]:[[l,entry-2],[entry+2,r]]){
      const bays=Math.ceil((b-a)/4.9),width=(b-a)/bays;
      for(let i=0;i<bays;i++){
        const u=a+width*(i+.5);
        part(u,.31,0,width,.62,.18,oak,wood);
        part(u,2.16,0,width,3.1,.035,0xffffff,glass);
        for(const y of [.64,2.65,3.7])part(u,y,0,width,.068,.1,aluminium);
        for(const dx of [-.25,0,.25])part(u+width*dx,2.17,0,.053,3.14,.095,aluminium);
        if(i%2===0)for(let j=0;j<8;j++)part(u-width/2+.21+j*.055,1.99,-.18,.068,3.54,.08+j%2*.075,j%2?0x98333a:0x76252d);
      }
      for(let k=0;k<=bays;k++){
        const u=a+width*k/bays;
        part(u,1.99,0,.38,4,.41,0xad643d,wood);
        part(u,.1,0,.4,.2,.45,dark);
      }
    }
    if(f)return;
    if(!east){
      part(entry-2.42,2.89,-.24,1.02,.45,.19,dark);
      for(const h of [2.81,2.96])part(entry-2.42,h,-.35,.93,.055,.04,0x8e96ff,lit);
      part(entry+2.44,1.93,-.218,.69,.29,.045,0xffffff,panel('请勿吸烟',true));
    }
    for(const side of [-1,1]){
      const u=entry+side*1.86;
      part(u,1.32,-.79,.042,2.56,1.51,0xffffff,glass);
      for(const v of [-1.52,-.06])part(u,1.33,v,.065,2.66,.065,aluminium);
      for(const y of [.08,2.62])part(u,y,-.79,.09,.09,1.54,aluminium);
      part(u-side*.1,1.21,-1.3,.035,.69,.04,dark);
      part(entry+side,2.85,-.15,1.94,.27,.28,cream);
      for(let j=0;j<5;j++)part(entry+side,2.76+j*.035,-.299,1.85,.012,.02,0x70604d);
    }
    part(entry,3.32,0,4,.82,.04,0xffffff,glass);
    part(entry,3.16,-.12,1.08,.27,.06,0xffffff,sign('安全出口'));
    if(east)return;
    part(entry,3.54,.92,5.7,.16,2.15,cream);
    part(entry,3.58,1.99,4.1,.85,.08,0xffffff,panel('第 一 饭 堂'));
  }
  facade(corner,E,glazing,door);
  facade(W,corner,S,westDoor);
  if(!f)facade(N,glazing,E,northDoor,true);
  else wall(E,(glazing+N)/2,.19,glazing-N);
  for(const s of [-1,1]){
    box(stairX+s*1.45,1.99,(top+bottom)/2,.16,4.2,bottom-top,cream);
    if(f<2)box(stairX+s*1.31,H/2+.91,(top+bottom)/2,.075,.075,Math.hypot(H,bottom-top),dark,paint,0,0,Math.atan2(H,bottom-top));
  }
  if(f<2)for(let j=0;j<24;j++){
    const y=(j+1)*H/24,z=bottom-(j+.5)*.35;
    box(stairX,y-.17,z,2.86,.34,.35,0xc7b09a);
    box(stairX,y+.004,z+.14,2.78,.012,.04,0x644d40);
  }
  if(!f||f===2)box(stairX,.55,f?bottom:top,2.9,1.1,.15,oak,wood);
  box(stairX,3.57,bottom,2.9,.59,.11,0xffffff,sign((f+1)+'F  '+(f<2?'上楼 ↑':'三楼')));
  const g=finish();g.position.y=base+f*H;return g;
}

function restaurant(ground){
  const {box,finish}=builder(),wood=timber();
  const post=(x,y,z,d,h,c,m=paint)=>box(x,y,z,d,h,d,c,m,0,0,0,round);
  const shadow=(x,z,w,d,y=.016)=>box(x,y,z,w,.001,d,0xffffff,shade());
  // Stagger the grain and joints of the wood-look floor tiles.
  function flooring(a,b,l,r){
    const n=Math.ceil((b-a)/.61),h=(b-a)/n;
    for(let j=0;j<n;j++){
      const z=a+(j+.5)*h;
      for(let x=l-j%3*.47;x<r;x+=1.55){
        const low=Math.max(x,l),high=Math.min(x+1.55,r);
        const colors=[0xc7906c,0xd09871,0xdaa47c,0xd69d77];
        const i=Math.floor(Math.abs(x*7+j*13))%4;
        const c=new T.Color(colors[i]);
        if(z>39&&b===glazing||z>56)c.lerp(new T.Color(0xffdda9),.28);
        box((low+high)/2,.004,z,high-low-.006,.009,h-.006,c,wood);
      }
    }
  }
  flooring(24.4,glazing,-380.26,E);
  flooring(37.16,glazing,W,-380.26);
  if(ground)flooring(glazing,S,corner,annex);
  flooring(glazing,top,W,corner);
  flooring(top,bottom,W,stairX-1.45);
  flooring(top,bottom,stairX+1.45,corner);
  flooring(bottom,S,W,corner);
  // Soft pools of daylight under the south-facing glass.
  const lightMap=texture('dining-daylight',128,256,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#fffbe100');g.addColorStop(.79,'#fffbe177');g.addColorStop(1,'#fffbe120');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  });
  const light=new T.MeshBasicMaterial({map:lightMap,transparent:true,depthWrite:false});
  for(let i=0;i<15;i++)box(-354+i*1.84,.013,39.23,1.64,.001,7.93,0xffffff,light);
  function stall(x,z,w,name,i){
    box(x,2,z-3.86,w,4,.15,0xf3e1ca);
    box(x,1.58,z-2.43,w-.17,.07,.75,aluminium);
    box(x,1.13,z-2.43,w-.17,.83,.66,0x908989);
    box(x,.54,z-.48,w,1.06,.96,oak,wood);
    box(x,.13,z+.012,w,.19,.05,dark);
    box(x,1.04,z-.37,w+.04,.105,1.14,0x504444);
    for(const s of [-1,1]){
      box(x+s*(w/2-.15),2,z-.37,.3,4,1.02,0xac5c38,wood);
      box(x+s*(w/2-.36),1.72,z-.24,.045,1.27,.05,aluminium);
    }
    box(x,1.74,z-.24,w-.6,1.16,.032,0xffffff,glass);
    box(x,1.57,z-.24,w-.6,.05,.08,aluminium);
    box(x,3.65,z-.25,w,.85,.95,oak,wood);
    box(x,3.63,z+.24,w-.38,.83,.044,0xffffff,panel(name));
    box(x,2.84,z-.14,w-.54,.88,.21,dark);
    for(let j=0;j<3;j++){
      const u=x+(j-1)*(w-.75)/3;
      box(u,2.81,z-.008,(w-.87)/3,.72,.055,cream);
      box(u,2.99,z+.027,(w-.95)/3,.29,.025,0xffffff,panel(['招牌','精选','套餐'][j]+'  ¥'+(6+(i+j)%7),true));
      // Circular bowls and garnishes on the illuminated menu cards.
      box(u,2.65,z+.035,.46,.024,.33,0x60493c,paint,0,0,Math.PI/2,round);
      box(u,2.65,z+.057,.39,.024,.275,[0xe19944,0xbe602c,0xdab576][j],lit,0,0,Math.PI/2,round);
      for(let k=0;k<6;k++)box(u+.12*Math.cos(k),2.65+.079*Math.sin(k),z+.076,.068,.053,.01,k%2?0x62a143:0xffda6a);
      box(u,1.124,z-.58,1,.07,.62,aluminium);
      box(u,1.168,z-.58,.93,.044,.54,[0x618643,0xb85724,0xe4ab45][j]);
      for(let k=0;k<5;k++)post(u,1.6+k*.032,z-2.36,.35,.03,cream);
    }
    box(x+1.42,1.32,z+.09,.34,.42,.1,dark);
    box(x+1.42,1.35,z+.15,.29,.22,.025,0x67bfbe,lit);
    shadow(x,z,w,1.3);
  }
  for(let i=0;i<8;i++)stall(-377.26+i*6,24.55,6,menus[i],i);
  for(let i=0;i<2;i++)stall(-390.6+i*6.8,41.2,6.8,menus[i],i);
  box(-328.35,2,35.4,3.65,4,9.6,oak,wood);
  box(-330.22,1.95,35.4,.14,2.11,8.68,0x715242);
  box(-330.42,.52,35.4,.82,1,8.8,0xb86b3c,wood);
  box(-330.48,1.04,35.4,.93,.09,8.9,cream);
  box(-330.25,3.42,35.4,5.12,1,.14,0xffffff,panel('一 间 · 奶 茶 铺'),0,-Math.PI/2);
  for(let j=0;j<4;j++){
    box(-330.38,2.54,33.15+j*1.5,1.36,.41,.08,0xffffff,panel(['柠檬茶','鲜奶茶','果茶','咖啡'][j],true),0,-Math.PI/2);
    for(let k=0;k<5;k++)post(-330.65,1.2,32+j*1.62+k*.19,.13,.22,cream);
  }
  // Drinks fridge and stainless steel warming trolley.
  box(-332.85,1.06,24.92,1.1,2.1,.81,0xb72a2e);
  box(-332.85,1.21,25.34,.98,1.45,.02,0x375459);
  for(let j=0;j<4;j++)for(let k=0;k<5;k++)post(-333.2+.175*k,.69+j*.32,25.38,.134,.24,[0xe54d32,0x76b499,0xfab23d][j%3]);
  const tx=-345.05,tz=30.4;
  box(tx,.79,tz,.9,.34,.65,aluminium);
  box(tx,.97,tz,.81,.02,.56,dark);
  box(tx,1.28,tz-.38,.89,.62,.045,aluminium,paint,0,0,-.29);
  box(tx,.19,tz,.88,.044,.63,aluminium);
  for(const a of [-.4,.4])for(const b of [-.27,.27]){
    post(tx+a,.4,tz+b,.035,.73,aluminium);
    post(tx+a,.06,tz+b,.095,.1,dark);
  }
  for(const x of [-353,-350,-347]){
    for(const z of x===-350?[27.1]:[25.1,27.1]){
      post(x,.49,z,.063,.97,dark);post(x,.05,z,.36,.07,dark);shadow(x,z,.66,.65);
    }
    if(x!==-350)box(x,.89,26.1,.035,.08,2,0xe4142d);
  }
  box(-350,.89,27.1,6,.08,.035,0xe4142d);

  for(const [i,[x,z]] of (ground?shopTables:tables).entries()){
    shadow(x,z,4.72,2.82);
    box(x,.786,z,3.02,.071,.82,pale,wood);
    box(x,.699,z,2.86,.11,.38,0x80553a);
    for(const s of [-1,1]){
      for(const offset of [-.75,.75])box(x+offset,.462,z+s*.703,1.43,.079,.35,0xffce91,wood);
      for(const k of [-1.27,-.21,.21,1.27]){
        post(x+k,.23,z+s*.703,.082,.43,dark);
        post(x+k,.036,z+s*.703,.184,.036,dark);
      }
      post(x+s*1.11,.376,z,.116,.73,dark);
      post(x+s*1.11,.045,z,.29,.048,dark);
    }
    if(i%5===2){
      box(x,.839,z,.58,.033,.34,aluminium);
      post(x-.12,.88,z,.24,.076,cream);
      post(x-.12,.927,z,.2,.025,0xbc6b2a);
      post(x+.12,.9,z,.165,.106,cream);
      post(x+.33,.95,z+.06,.09,.25,0xdf6052);
    }
  }

  // Recessed cassette air conditioners.
  for(const x of [-368,-353,-338]){
    box(x,3.69,26.6,1.41,.12,1.41,cream);
    box(x,3.624,26.6,1.2,.023,1.2,0x70635d);
    for(let j=-9;j<=9;j++)box(x+j*.054,3.6,26.6,.026,.03,1.05,cream);
  }
  function ceilingBay(a,b,z,width){
    const len=b-a,c=(a+b)/2;
    for(let j=0;j<width/.27;j++)box(c,3.83,z-width/2+.27*j,len,.19,.105,0xeab167,wood);
    for(let x=a+2;x<b;x+=5){
      box(x,3.706,z,.37,.047,.37,dark);
      post(x,3.665,z,.213,.046,0xfff5de,lit);
      if(x+2.5<b){
        post(x+2.5,3.55,z,.037,.54,cream);
        post(x+2.5,3.27,z,.22,.12,cream);
        for(let k=0;k<3;k++){
          const t=k*2*Math.PI/3;
          box(x+2.5+.46*Math.cos(t),3.28,z-.46*Math.sin(t),.82,.03,.144,cream,paint,0,t,.13);
        }
      }
    }
  }
  for(const z of [25.1,37.63])ceilingBay(-380,E,z,z===25.1?5.6:10.6);
  ceilingBay(-395,corner,55.35,8.93);
  function chandelier(x,z){
    post(x,3.6,z,.055,.94,dark);
    box(x,3.1,z,1,1,1,dark,paint,0,0,Math.PI/2,ring);
    for(let k=0;k<12;k++){
      const angle=k*Math.PI/6,dx=Math.cos(angle),dz=-Math.sin(angle);
      box(x+.54*dx,3.31,z+.54*dz,1.16,.026,.033,dark,paint,.39,angle);
      post(x+dx,3.42,z+dz,.035,.22,dark);
      box(x+dx,3.29,z+dz,.286,.205,.286,dark,paint,0,0,0,cone);
      post(x+dx,3.183,z+dz,.25,.018,0xfff1da,lit);
    }
  }
  for(const [a,b,z] of [[-380,E,30.07],[-394,corner,47.7]]){
    for(const s of [-1,1]){
      box((a+b)/2,3.87,z+s*2.06,b-a,.46,.29,0x726566);
      for(let x=a+1;x<b;x+=2.33){
        post(x,3.58,z+s*2.06,.18,.13,dark);
        post(x,3.51,z+s*2.06,.155,.016,0xfff7e1,lit);
      }
    }
    for(let x=a+3;x<b;x+=7.7){
      chandelier(x,z);
      box(x+1.92,3.89,z,.32,.41,3.96,0x756769);
    }
  }
  if(ground)shopWing(box);
  return finish();
}

// Keep the sight line through the door open to the real west road and dorm 11.
function street(){
  const {box,finish}=builder();
  // Stone thresholds bridge the grass verge between each door and the campus paving.
  for(const [x,z,w,d] of [[door,44.9,7.6,3.42],[westDoor,61.65,6.5,3.45],[E+.57,northDoor,1.25,5.15]]){
    box(x,.046,z,w,.1,d,0xc9bbab);
    for(let k=-3;k<=3;k++)box(x+w*k/7,.097,z,.015,.002,d,0x93887e);
  }
  parkedCar(box,-344.15,74.2,.13,0x454659);
  box(-344.15,.055,74.2,6.1,.115,3.6,0x9c9994);
  const foliage=new T.IcosahedronGeometry(.5,1);
  for(const u of [-352,-338,-327]){
    box(u,.17,62,5.45,.34,1.01,0xddc6ac);
    for(let k=-5;k<=5;k++)box(u+k*.45,.52,62,.86,.62+.08*Math.sin(k*4),.91,k%2?0x77a044:0x63954a,paint,0,k,0,foliage);
    box(u,2,62,.17,4,.17,0x88604b,paint,0,0,0,round);
    for(let k=0;k<6;k++)box(u+Math.cos(k)*.85,3.9+.44*Math.sin(2*k),62+Math.sin(k)*.78,2,2.63,2.2,k%2?0x699953:0x83ae59,paint,0,k,0,foliage);
  }
  return finish();
}

// The low shop wing is on the viewer's left when looking at the north entrance.
// Build it in world coordinates so the second door opens directly onto the plaza.
function forecourt(){
  const {box,finish}=builder();
  const tile=0xe9e9e5,frame=0x414143;
  const front=(x,z,y,w,h,d,c,m=paint)=>box(x,y,z,w,h,d,c,m,0,Math.PI/2);
  const label=(x,z,y,w,h,text,bg)=>front(x,z,y,w,h,.065,0xffffff,panel(text,false,bg));
  box((annex+corner)/2,4.32,(S+glazing)/2,annex-corner+.22,.36,S-glazing+.2,tile);
  box((annex+corner)/2,2.18,S,annex-corner,4.31,.22,tile);
  for(const [a,b] of [[glazing,sideDoor-1.85],[sideDoor+1.85,S]]){
    front(annex,(a+b)/2,2.2,b-a,4.35,.24,tile);
    for(let i=1;i<8;i++)front(annex+.125,(a+b)/2,i*.55,b-a,.012,.01,0xc6c8c3);
  }
  front(annex,sideDoor,3.93,4.05,1.15,.26,tile);
  front(annex+.57,sideDoor,3.36,5.03,.18,1.56,tile);
  front(annex+.65,sideDoor,3.23,4.45,.08,1.26,frame);
  label(annex+.21,sideDoor,3.98,3.24,.83,'一 饭 · 商 铺','#b01732');
  label(annex+.18,56.7,2.55,3.07,.77,'蜜 雪 冰 城','#d31029');
  for(const s of [-1,1]){
    front(annex,sideDoor+s*1.85,1.68,.13,3.36,.37,frame);
    front(annex-.78,sideDoor+s*1.8,1.5,.06,2.94,1.48,0xffffff,glass);
    front(annex-1.5,sideDoor+s*1.8,1.5,.07,2.94,.07,frame);
    for(const y of [.16,2.98])front(annex-.78,sideDoor+s*1.8,y,.08,.075,1.5,frame);
  }
  front(annex,sideDoor,3.03,3.64,.16,.13,frame);
  box(annex+.63,.064,sideDoor,1.35,.086,4.62,0xbeb8ab);

  // Three-storey white tile frontage, dark mullions, AC units and projecting porch.
  for(let f=1;f<=2;f++){
    const y=base+H*f;
    front(E+.11,(N+glazing)/2,y+H/2,glazing-N,H,.24,tile);
    for(const [z,w] of [[21.34,.73],[26.65,1.26],[31.32,4.39],[36.6,4.78],[41.2,3.26]]){
      front(E+.25,z,y+2.03,w+.12,2.44,.13,frame);
      front(E+.33,z,y+2.03,w,2.29,.055,0x52606a);
      const panes=Math.ceil(w/.87);
      for(let j=1;j<panes;j++)front(E+.38,z-w/2+w*j/panes,y+2.03,.049,2.35,.052,frame);
      front(E+.38,z,y+2.68,w,.062,.055,frame);
      front(E+.34,z,y+.8,w+.17,.085,.35,tile);
    }
  }
  for(const z of [29.3,34.1,39.6]){
    front(E+.57,z,8.63,1.1,.72,.6,0xbdbeb8);
    box(E+.91,8.64,z,.55,.06,.55,frame,paint,Math.PI/2,0,0,round);
    for(let i=-3;i<=3;i++)front(E+.956,z,8.64+.069*i,.54,.013,.018,tile);
  }
  front(E+1.29,30.88,4.07,14.16,.34,3.05,tile);
  front(E+1.27,30.88,3.86,13.67,.09,3,0x77463b);
  for(const z of [24.4,36.96])front(E+2.41,z,2,.56,4,.59,tile);
  label(E+2.86,31,4.49,6.23,1.04,'第 一 食 堂','#982a32');
  for(const z of [30.18,34.78]){
    label(E+.38,z,2.56,3.8,.87,z<31?'欢迎光临':'一饭 · 餐厅','#9c2639');
  }
  for(const [x,z,color] of parking){
    parkedCar(box,x,z,.153,color);
    for(const side of [-1,1])box(x,.154,z+side*1.49,5.17,.008,.075,cream);
  }
  const crown=new T.IcosahedronGeometry(.5,1);
  for(const [x,z] of saplings){
    box(x,2.23,z,.17,4.45,.17,0x79604c,paint,0,0,0,round);
    box(x,.73,z,.188,1.46,.188,cream,paint,0,0,0,round);
    for(let k=0;k<3;k++){
      const a=k*Math.PI*2/3;
      box(x+.44*Math.cos(a),1.09,z-.44*Math.sin(a),.069,2.09,.069,0x765639,paint,.44,a);
    }
    for(let k=0;k<9;k++){
      const a=2.4*k;
      box(x+Math.cos(a)*.84,4.24+.57*Math.sin(2*a),z+Math.sin(a)*.84,2.11,2.37,2.14,
        [0x466e32,0x729449,0x587b36][k%3],paint,0,a,0,crown);
    }
  }
  for(const z of [35.7,36.3]){
    box(-302.3,.76,z,.47,.92,.56,0x536273);
    box(-302.3,1.14,z,.49,.21,.43,dark);
    box(-302.3,1.35,z,.59,.08,.61,0x35404a);
  }
  const group=finish();
  group.name='第一食堂 · 北门及商铺入口';
  return group;
}

function shopWing(box){
  const wood=timber(),metal=0x514a45;
  const fruit=new T.IcosahedronGeometry(.5,1);
  const shops=[
    ['蜜雪冰城',0xd70c28,['冰鲜柠檬水','冰淇淋','奶茶']],
    ['饭 团',0xc06c27,['海苔饭团','肉松饭团','紫米饭团']],
    ['炸 串',0x882628,['炸鸡柳','掌中宝','蔬菜串']],
    ['秦岛蛋 · 蛋包饭',0x137444,['招牌蛋包饭','咖喱蛋包饭','番茄蛋包饭']],
  ];
  function counter(x,z,w,angle,name,color,menu,kind){
    const a=Math.cos(angle),b=Math.sin(angle);
    const part=(u,y,v,sx,sy,sz,c,m=paint,shape)=>box(x+a*u+b*v,y,z-b*u+a*v,sx,sy,sz,c,m,0,angle,0,shape);
    const board=(u,y,v,width,h,text,light=false)=>part(u,y,v,width,h,.04,0xffffff,
      panel(text,light,'#'+color.toString(16).padStart(6,'0')));
    part(0,1.94,-2.59,w,3.89,.13,cream);
    part(0,.51,-.42,w,1.02,.84,color);
    part(0,.15,.013,w,.12,.03,metal);
    for(let j=0;j<25;j++)part((j-12)*w/25,.57,.02,.034,.72,.038,cream);
    part(0,1.07,-.32,w,.12,1.02,cream);
    part(0,1.28,-2.14,w-.3,.86,.64,aluminium);
    for(const s of [-1,1]){
      part(s*(w/2-.09),1.99,-1.16,.18,3.99,2.82,cream);
      part(s*(w/2-.26),1.74,-.43,.045,1.31,.054,metal);
    }
    part(0,1.84,-.43,w-.52,1.05,.036,0xffffff,glass);
    part(0,3.45,-.87,w,1.12,2.36,color);
    board(0,3.39,.33,w-.18,.92,name);
    part(0,2.62,-.24,w-.28,.66,.18,metal);
    menu.forEach((text,j)=>{
      const u=(j-1)*(w-.45)/3;
      board(u,2.62,-.14,(w-.61)/3,.49,text,true);
      part(u,1.155,-.42,1.05,.065,.61,aluminium);
      if(kind===0){
        for(let k=-2;k<=2;k++){
          part(u+k*.17,1.32,-.32,.142,.259,.142,cream,paint,round);
          part(u+k*.17,1.46,-.32,.156,.032,.156,color,paint,round);
        }
      }else if(kind===2){
        for(let k=-3;k<=3;k++){
          part(u+k*.125,1.21,-.32,.021,.02,.67,0xc99664);
          for(let l=0;l<3;l++)part(u+k*.125,1.24,-.63+l*.14,.1,.09,.114,0xa54e26,paint,fruit);
        }
      }else{
        for(let k=0;k<18;k++){
          const tint=kind===4?[0xe94738,0x93b848,0xf4ab27,0x903751][(j*3+k)%4]:
            kind===1?(k%3?cream:0x243734):[0xf0b73f,0xb35626,0x7cad51][j];
          part(u+(k%6-2.5)*.147,1.23+(k%2)*.043,-.57+Math.floor(k/6)*.16,.159,.169,.162,tint,paint,fruit);
        }
      }
      for(let k=0;k<5;k++)part(u,1.74+k*.049,-2.12,.34,.05,.34,cream,paint,round);
    });
    part(w*.35,1.35,.05,.32,.41,.1,dark);
    part(w*.35,1.38,.12,.27,.23,.024,0x70b4be,lit);
    part(0,.017,0,w, .001,1.49,0xffffff,shade());
  }
  shops.forEach(([name,color,menu],i)=>counter(annex-(i+.5)*5.45,54,5.45,Math.PI,name,color,menu,i));
  counter(-345.75,47.64,5.5,0,'鲜 果 · 水果捞',0xd65051,['时令鲜果','酸奶水果捞','芒果西米露'],4);
  for(let i=0;i<2;i++)counter(-373,44.75+i*6.35,6.35,Math.PI/2,i?'自选快餐':'打饭窗口',0x975831,['荤菜','素菜','米饭'],5);
  counter(-369.5,45.55,7,0,'打 饭 窗 口',0x975831,['自选菜','米饭','汤品'],5);
  box(-373.06,2,42.42,.23,4,1.3,cream);
  connectingDoor(box);
  // Perpendicular light boxes make the first stalls readable from the doorway.
  for(const [z,name,color] of [[53.14,'蜜雪冰城','#d70c28'],[48.52,'水果捞','#d65051']]){
    box(-347.26,2.96,z,1.68,.53,.12,0xffffff,panel(name,false,color),0,Math.PI/2);
    box(-347.26,3.61,z,.055,.79,.055,metal);
  }
  for(let x=-344;x>-374;x-=3.55){
    box(x,3.98,51.22,.21,.17,5.18,cream);
    box(x,3.84,51.22,.18,.092,2.26,0xfff8e5,lit);
  }
}

function parkedCar(draw,x,z,ground,body){
  const box=(x,y,z,...args)=>draw(x,y+ground,z,...args);
  const pane=0x536775;


  box(x,.004,z,5.45,.002,2.89,0xffffff,shade());
  box(x,.755,z,4.5,.58,1.83,body);
  box(x-.21,1.259,z,2.62,.53,1.69,pane);
  box(x-.21,1.57,z,2.56,.12,1.71,body);
  for(const s of [-1,1]){
    box(x-.21+s*1.49,1.29,z,.06,.766,1.68,pane,paint,s*.65);
    box(x+.1,1.27,z+s*.856,.117,.54,.047,body);
    box(x+.91,1.16,z+s*.93,.25,.11,.28,body);
    box(x,.983,z+s*.925,3.88,.038,.029,aluminium);
    for(const k of [-1,1]){
      box(x+1.41*k,.344,z+s*.888,.685,.2,.685,dark,paint,0,0,Math.PI/2,tire);
      box(x+1.41*k,.344,z+s*.996,.406,.031,.406,aluminium,paint,0,0,Math.PI/2,tire);
      box(x+k*2.245,.816,z+s*.64,.04,.16,.39,k<0?0xd82f27:cream);
    }
  }
}

// Both glass leaves are fixed open against the restaurant side of the partition.
function connectingDoor(box){
  const frame=0x423a34,trim=0xc39a68,h=2.87;
  const z=glazing;
  for(const [l,r] of [[-366,linkX-linkHalf],[linkX+linkHalf,corner]]){
    const c=(l+r)/2,w=r-l;
    box(c,.51,z,w,1.02,.21,oak,timber());
    box(c,.105,z,w,.21,.24,frame);
    box(c,1.04,z,w,.09,.27,trim);
    box(c,1.96,z,w,1.78,.036,0xffffff,glass);
    const n=Math.ceil(w/1.4);
    for(let i=0;i<=n;i++)box(l+w*i/n,1.97,z,.065,1.8,.12,frame);
  }
  box((-366+corner)/2,3.75,z,corner+366,.71,.24,cream);
  box((-366+corner)/2,3.15,z,corner+366,.54,.036,0xffffff,glass);
  for(const y of [h,3.41])box((-366+corner)/2,y,z,corner+366,.099,.22,frame);
  box(linkX,h-.095,z,linkHalf*2,.07,.23,trim);
  box(linkX,.014,z,linkHalf*2,.01,.25,aluminium);
  for(const side of [-1,1]){
    const x=linkX+side*linkHalf;
    box(x,1.7,z,.147,3.42,.27,frame);
    box(x,h/2,z-.77,.045,h-.17,1.4,0xffffff,glass);
    for(const d of [.08,1.46])box(x,h/2,z-d,.085,h-.12,.08,frame);
    for(const y of [.12,1.04,h-.12])box(x,y,z-.76,.089,.085,1.46,frame);
    const pull=x-side*.126;
    box(pull,1.27,z-1.3,.035,.77,.035,aluminium);
    for(const y of [.92,1.62])box((x+pull)/2,y,z-1.3,.14,.035,.035,aluminium);
  }
}
