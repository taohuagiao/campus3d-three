import {garden} from './vegetation.js';
import {parkedCar} from './parked-car.js';
import * as T from 'three';
import {builder,texture,timber,shade,sign,paint,lit,round} from './indoor-kit.js';

import {pointInRing} from './geo.js';
import {mainPlan,shops,passage,mainEnd,shopEnd,link,escalator,beltZ,landingEnd,stairs,stairEntry,N,E,S,W,glazing,annex} from './dining-plan.js';
const base=.115,H=13/3,northDoor=27.5,sideDoor=51.1;
const inMain=(x,z)=>pointInRing(x,z,mainPlan);
const inside=(x,z)=>inMain(x,z)||pointInRing(x,z,shops)||pointInRing(x,z,passage)||
  (x>=shopEnd-.1&&x<=mainEnd+.1&&Math.abs(z-link)<2);
const run=3.3,width=1.65,depth=4.95;
const along=(s,x)=>s.x-x;
const onSteps=(x,z)=>stairs.find(s=>Math.abs(z-s.z)<width&&along(s,x)>0&&along(s,x)<depth);
const level=y=>Number.isFinite(y)?T.MathUtils.clamp(Math.round((y-base)/H),0,2):0;
const dark=0x292329, oak=0xc88655, pale=0xffdc9c, cream=0xf9efe4, aluminium=0xbcb3a6;
const glass=new T.MeshBasicMaterial({color:0xc4edff,transparent:true,opacity:.115,depthWrite:false});
const cone=new T.CylinderGeometry(.24,.5,1,16);
const ring=new T.TorusGeometry(.68,.022,6,48);

const menus=['广式肠粉','潮汕汤粉','自选快餐','鲜肉云吞','烧腊饭','现炒小碗菜','粤式点心','营养早餐'];
const tables=[];
for(const x of [-371.9,-367.88,-363.86,-359.84,-355.82,-351.8,-347.78,-343.76,-335.49,-331.92]){
  for(const z of [32.45,35.15,37.85,40.55]){
    if(z>37&&Math.abs(x+359.5)<5)continue;
    tables.push([x,z]);
  }
}
const shopTables=[...tables];
for(const x of [-364,-368,-372,-376,-380,-388,-392,-396,-400]){
  for(const z of [45,47.8,54.9,57.65]){
    if(z>53&&x>-379||x===-400||x===-384)continue;
    shopTables.push([x,z]);
  }
}
for(const x of [-388,-392])for(const z of [34.6,37.5,40.4])shopTables.push([x,z]);
const tableBounds=list=>list.map(([x,z])=>[x-1.51,z-.89,x+1.51,z+.89]);
const parking=[[-319,32,0xd5e4eb],[-319,35.25,0x363b43],[-319,38.5,0x813435],[-314,47,0x282e38]];
const saplings=[[-309.4,21.8],[-304.6,33.5],[-300.8,40.3],[-297.6,46.3],[-305,47.1]];
const groundOnly=[
  ...parking.map(([x,z])=>[x-2.26,z-.99,x+2.26,z+.99]),
  ...saplings.map(([x,z])=>[x-.54,z-.54,x+.54,z+.54]),
  [E+2.12,21.2,E+2.7,21.76],[E+2.12,36.68,E+2.7,37.24],
  [-302.54,35.4,-302.06,36.6],
  ...tableBounds(shopTables),
  [annex-21.8,54,annex,S],[annex-5.5,47.6,annex,48.78],
];
const upstairs=[...tableBounds(tables),[mainEnd,link-2,mainEnd,link+2]];
const plazaDoor=-349.75,doorHalf=2.55;
const landingEdge=(x,z,u,v)=>z===landingEnd&&v===landingEnd||x===u&&Math.abs(x-escalator)===6;
const belowBelt=(x,feet)=>feet<base+.45&&x>=low&&x<=high&&H*(high-x)/(high-low)>2.82;
const low=escalator-3.6,high=escalator+3.6,beltSpeed=1.2;
function conveyor({x,z},feet=base){
  if(level(feet)===2||belowBelt(x,feet)||x<=low||x>=high||z<=(beltZ-1)||z>=(beltZ+1))return 0;
  return -beltSpeed;
}
const beltRails=[(beltZ-1),(beltZ+1)].map(z=>[low,z,high,z]);
const returns=[E-1.1,23.6,E,27.2];
const barriers=[
  [-375,N,-335,24.55],
  [-353,25.1,-353,27.1],[-353,27.1,-347,27.1],[-347,25.1,-347,27.1],
  [-345.5,30.05,-344.6,30.75],
  [-346.4,73.2,-341.9,75.2],
  ...[-352,-338,-327].map(u=>[u-2.73,61.5,u+2.73,62.5]),
];
// Split the perimeter at actual door jambs. The same segments drive collision and walls.
function edges(plan){
  const lines=[];
  plan.forEach(([x,z],i)=>{
    const [u,v]=plan[(i+1)%plan.length];
    const vertical=x===u;
    let opening;
    if(vertical&&x===E)opening=[northDoor,1.9];
    if(vertical&&x===annex)opening=[sideDoor,1.85];
    if(vertical&&(x===mainEnd||x===shopEnd)&&Math.min(z,v)<link)opening=[link,1.6];

    if(!opening){lines.push([x,z,u,v]);return}
    const [c,r]=opening;
    if(vertical)lines.push([x,Math.min(z,v),x,c-r],[x,c+r,x,Math.max(z,v)]);
    else lines.push([Math.min(x,u),z,c-r,z],[c+r,z,Math.max(x,u),z]);
  });
  return lines;
}
const mainWalls=edges(mainPlan);
// The stair enclosure and the partition shared by both wings are already in mainWalls.
const shopWalls=edges(shops).slice(3);
shopWalls.at(-1)[2]=mainEnd;
const linkWalls=[-2,2].map(d=>[shopEnd,link+d,mainEnd,link+d]);
const walls=[...mainWalls,...shopWalls,...linkWalls];
for(const s of stairs){
  const dir=-1;
  for(const dz of [-width,0,width]){
    const end=s.x+dir*(dz?depth:run);
    barriers.push([Math.min(s.x,end),s.z+dz,Math.max(s.x,end),s.z+dz]);
  }
  const far=s.x+dir*depth;
  barriers.push([far,s.z-width,far,s.z+width]);
}
const overLanding=(x,z)=>Math.abs(x-escalator)<=6&&z>glazing&&z<=landingEnd;
function floor(x,z,feet){
  if(level(feet)===2&&overLanding(x,z))return;
  if(!inside(x,z))return;
  if(level(feet)&&x>=mainEnd&&x<-363&&z>=glazing&&z<=47.6)return base+level(feet)*H;
  if(conveyor({x,z},feet))return base+H*(high-x)/(high-low);
  const s=onSteps(x,z);
  if(!s)return base+(inMain(x,z)?level(feet)*H:0);
  const i=Math.min(12,Math.ceil(along(s,x)*12/run));
  const up=z>s.z;
  const rise=(up?i:24-i)*H/24;
  const flight=Number.isFinite(feet)?T.MathUtils.clamp(Math.round((feet-base-rise)/H),0,1):0;
  return base+flight*H+rise;
}
function blocked(x,z,r,feet){
  if(x<W-1||x>E+33||z<15||z>76)return false;
  r=Math.min(r,.34);
  const hit=([a,b,c,d])=>x>=a-r&&x<=c+r&&z>=b-r&&z<=d+r;
  if(level(feet)===2&&overLanding(x,z+r))return true;
  if(!level(feet)){
    if(Math.abs(z-glazing)<r+.1&&Math.abs(x-escalator)<=6+r)return true;
    if(z>(beltZ-1)-r&&z<(beltZ+1)+r&&x>low&&x<high&&feet<base+.45&&!belowBelt(x,feet)&&x<high-1)return true;
  }
  if(level(feet)!==2&&!belowBelt(x,feet)&&beltRails.some(hit))return true;
  if(level(feet)===2&&hit(returns))return true;
  if(barriers.some(hit)||(level(feet)?upstairs:groundOnly).some(hit))return true;
  // The plaza entry is open only at grade; the dining doors are upstairs.
  const f=level(feet);
  const north=stairs[0];
  if((f===0||f===2)&&hit([north.x,north.z+(f?0:-width),north.x,north.z+(f?width:0)]))return true;
  if(hit([-363,glazing,f?-358:-356,glazing]))return true;
  if(f&&(hit([mainEnd,glazing,mainEnd,47.6])||hit([mainEnd,47.6,-363,47.6])))return true;
  if(!f&&hit([-356,47.6,annex,47.6]))return true;
  if(!f&&hit([-358,43.8,-358,45.45])||f===2&&hit([-358,45.45,-358,47.1]))return true;
  for(const [a,b,c,d] of walls){
    if(f&&b===glazing&&d===glazing&&Math.min(a,c)===mainEnd)continue;
    if(!f&&a===c&&(a===-356||a===annex)&&z>glazing+r&&z<47.6-r)continue;
    if(!level(feet)){
      if(a===E&&c===E&&z>stairEntry[0]+r&&z<stairEntry[1]-r)continue;
      if(landingEdge(a,b,c,d))continue;
      if(b===glazing&&d===glazing&&Math.abs(x-plazaDoor)<doorHalf-r)continue;
    }
    const dx=c-a,dz=d-b;
    const t=T.MathUtils.clamp(((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz),0,1);
    if(Math.hypot(x-a-t*dx,z-b-t*dz)<r+.09)return true;
  }
  if(level(feet)&&Math.abs(x-E)<r&&Math.abs(z-northDoor)<2.1)return true;
  return (onSteps(x,z)||conveyor({x,z},feet))&&Number.isFinite(feet)&&Math.abs(floor(x,z,feet)-feet)>.32;
}
function ceiling(x,z,feet){
  if(belowBelt(x,feet)&&z>=beltZ-1.1&&z<=beltZ+1.1)return base+H*(high-x)/(high-low)-.68;
  const y=floor(x,z,feet);
  return y==null?Infinity:y+3.45;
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
  item.diningLegacy=[];
  item.diningContents=[];
  shell.add(forecourt(item.diningLegacy),street());
  const animate=movingSteps(shell);

  for(let f=0;f<3;f++){
    const contents=restaurant(f===0,f===2);
    contents.position.y=base+f*H;
    contents.name=(f+1)+'层餐厅';
    item.diningContents.push(contents);
    shell.add(structure(f,item.diningLegacy),contents);
  }
  function update(pos,feet){
    if(!pos||!inside(pos.x,pos.z))return '';
    const f=level(feet);
    const motion=conveyor(pos,feet);
    if(motion)return '一饭堂 · 室外扶梯 · 上行';
    if(!f&&overLanding(pos.x,pos.z))return '';
    if(!f&&!inMain(pos.x,pos.z))return '1号饭堂 · 1 层 · '+(pos.z<33&&pos.x>=shopEnd?'连廊':pos.x<-377?'用餐区':'商铺区');
    return '1号饭堂 · '+(f+1)+' 层 · '+(onSteps(pos.x,pos.z)?'楼梯间':pos.z<30?'取餐区':'用餐区');
  }
  return {shell,floor,blocked,ceiling,update,conveyor,animate};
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

function structure(f,legacy){
  const baseKit=builder(),old=builder(),{finish}=baseKit,wood=timber();
  let box=baseKit.box;
  const group=new T.Group();
  function slab(plan,y,holes=false){
    const shape=new T.Shape(plan.map(([x,z])=>new T.Vector2(x,-z)));
    if(holes&&f===1)shape.holes.push(new T.Path([[low,(beltZ-1)],[high,(beltZ-1)],[high,(beltZ+1)],[low,(beltZ+1)]]
      .map(([x,z])=>new T.Vector2(x,-z))));
    const geo=new T.ExtrudeGeometry(shape,{depth:.18,bevelEnabled:false});
    geo.rotateX(-Math.PI/2);
    const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({color:0xc6af99}));
    mesh.position.y=y-.18;
    group.add(mesh);
  }
  const plan=f===2?mainPlan.filter(([,z])=>z!==landingEnd):mainPlan;
  // Cut the GLB landing out of the procedural floor, including at grade.
  const deck=plan.filter(([x,z])=>!f||z!==47.6).map(([x,z])=>[!f&&x===-356?-358:x,z]);
  // Leave the north bay to the imported stair and its landing.
  const north=stairs[0];
  const west=north.x-depth;
  const edge=north.z+width;
  const cut=deck.flatMap(([x,z])=>x===E&&z===N?
    [[west,N],[west,edge],[E,edge]]:[[x,z]]);
  slab(cut,0,f>0);
  if(!f)baseKit.box((west+north.x)/2,-.09,(edge+N)/2,depth,.18,edge-N,cream);
  if(f===2){
    // The GLB roof spans the whole west wing; keep a ceiling below it.
    const ceiling=plan.filter(([,z])=>z!==47.6);
    slab(ceiling,H-.1);
    old.box(-365.5,H-.1,45.46,19,.2,4.28,cream);
  }
  if(!f)for(const plan of [shops,passage]){slab(plan,0);slab(plan,H)}
  function wall([x,z,u,v],color=cream){
    box((x+u)/2,2.08,(z+v)/2,Math.hypot(u-x,v-z),4.16,.18,color,paint,0,Math.atan2(z-v,u-x));
  }
  for(const line of mainWalls){
    const [x,z,u,v]=line;
    if(!f&&x===E&&u===E)continue;
    if(!f&&x===-356&&u===-356)continue;
    if(f&&z===glazing&&v===glazing&&Math.min(x,u)===mainEnd)continue;

    if(z===glazing&&v===glazing&&x>escalator)continue;
    if(z===glazing&&v===glazing&&x===escalator-6)continue;
    if(landingEdge(x,z,u,v))continue;
    box=old.box;
    wall(line);
    box=baseKit.box;
  }
  if(f){
    box=old.box;
    wall([mainEnd,link-1.6,mainEnd,link+1.6]);
    wall([mainEnd,glazing,mainEnd,47.6]);
    wall([mainEnd,47.6,-363,47.6]);
    if(f===2)old.box(-369,-.09,45.46,12,.18,4.28,cream);

    wall([E,northDoor-1.9,E,northDoor+1.9]);
    box=baseKit.box;
  }else{
    for(const line of shopWalls)if(line[0]!==annex||line[2]!==annex)wall(line);
    for(const line of linkWalls)wall(line);
    connectingDoor(old.box,mainEnd);
    connectingDoor(box,shopEnd);
    box((mainEnd+shopEnd)/2,3.84,link,3.8,.08,.32,0xfff5e1,lit);
  }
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
  box=old.box;
  // Window banks flank the two outdoor landings.
  const windows=f===0?[[-356,plazaDoor-doorHalf],[plazaDoor+doorHalf,E]]:
    f===1?[[escalator+6,E],[-356,escalator-6]]:[[-356,E]];
  for(const [a,b] of windows){
    const w=b-a,c=(a+b)/2;
    box(c,.31,glazing,w,.62,.19,oak,wood);
    box(c,2.23,glazing,w,3.24,.035,0xffffff,glass);
    const panes=Math.max(1,Math.round(w/1.55));
    for(let i=0;i<=panes;i++)box(a+w*i/panes,2.22,glazing,.079,3.35,.14,aluminium);
    box(c,3.95,glazing,w,.42,.26,cream);
  }
  if(!f){
    facade(stairEntry[1],glazing,E,northDoor,true);
    box(E,2.08,(N+stairEntry[0])/2,.36,4.16,stairEntry[0]-N,cream);
    box(E,3.66,22.975,.36,1,2.35,cream);
    box(plazaDoor,3.95,glazing,doorHalf*2,.42,.26,cream);
    box(plazaDoor,3.3,glazing,doorHalf*2,.87,.045,0xffffff,glass);
    box(plazaDoor,2.86,glazing,doorHalf*2,.13,.18,aluminium);
    box(plazaDoor,3.31,glazing+.08,.073,.88,.09,aluminium);
    for(const s of [-1,1]){
      const u=plazaDoor+s*doorHalf;
      box(u,1.87,glazing,.16,3.74,.21,oak,wood);
      box(u+s*.1,1.41,glazing+.78,.05,2.76,1.56,0xffffff,glass);
      for(const h of [.06,2.76])box(u+s*.1,h,glazing+.78,.074,.09,1.56,aluminium);
      box(u+s*.1,1.41,glazing+1.54,.085,2.78,.072,aluminium);
      box(u,1.24,glazing+1.37,.045,.73,.047,dark);
    }
  }
  box=baseKit.box;
  if(f===1){
    for(const side of [-1,1]){
      const x=escalator+side*5.94;
      box(x,.57,(glazing+landingEnd)/2,.09,1.14,landingEnd-glazing,0xffffff,glass);
      box(x,1.14,(glazing+landingEnd)/2,.11,.09,landingEnd-glazing,dark);
      for(const z of [43.4,landingEnd-.06])box(x,2.07,z,.13,4.17,.13,aluminium);
    }
    const railStart=escalator-6,span=12;
    box(railStart+span/2,.56,landingEnd,span,1.12,.08,0xffffff,glass);
    box(railStart+span/2,1.13,landingEnd,span,.085,.09,dark);
    for(let i=0;i<=6;i++)box(railStart+span*i/6,.57,landingEnd,.064,1.14,.064,aluminium);
  }
  if(f===0){
    const angle=-Math.atan2(H,high-low),len=Math.hypot(H,high-low);
    box(escalator,H/2-.43,beltZ,len,.36,2,0x71838a,paint,angle);
    for(const z of [(beltZ-1),(beltZ+1)]){
      box(escalator,H/2+.45,z,len,1.04,.089,0xffffff,glass,angle);
      for(const [h,c] of [[.96,dark],[-.064,aluminium]])
        box(escalator,H/2+h,z,len,.12,.14,c,paint,angle);
    }
    box(high,.54,(beltZ+1),.13,1.08,.15,0x277f61);
  }
  if(f<2){
    box(f?low-.44:high+.44,.018,beltZ,.85,.036,1.87,0x829099);
    if(f)box(high,.54,beltZ,.12,1.08,2,aluminium);
    if(!f){
      box(high,2.86,beltZ,1.8,.43,.086,0xffffff,sign('↑ 上行'),0,Math.PI/2);
      for(const z of [(beltZ-1),(beltZ+1)])box(high,1.54,z,.06,3.08,.06,aluminium);
    }
  }
  if(f===2){
    box=old.box;
    // Louvred roof panels above the long dining hall.
    for(let i=0;i<14;i++)for(let j=0;j<5;j++){
      box(-372+i*3.03,H+.084,26.4+j*2.93,2.92,.16,2.82,0x3c4c61);
      for(const dz of [-.7,0,.7])box(-372+i*3.03,H+.17,26.4+j*2.93+dz,2.91,.02,.028,aluminium);
    }
  }
  // The GLB owns both stairs. Keep only its fallback in the legacy skin.
  for(const s of stairs){
    const mirror=(x,y,z,w,h,d,c,m,rz=0)=>old.box(2*s.x-x,y,2*s.z-z,w,h,d,c,m,-rz);
    buildSteps(mirror,s,f);
    if(!s.outdoor){
      old.box((E+s.x)/2,-.09,s.z,E-s.x,.18,4.03,cream);
      continue;
    }
    old.box(f?-360.5:-359.5,2.08,glazing,f?5:7,4.16,.18,cream);
    old.box(-357,-.09,45.45,2,.18,4.28,cream);
    if(!f)old.box(-355.5,-.07,45.45,1,.14,4.28,cream);
  }
  const skin=old.finish();legacy.push(skin);
  group.add(finish(),skin);
  group.position.y=base+f*H;return group;
}

function buildSteps(box,s,f){
  for(const side of [-1,1]){
    box(s.x+depth/2,2.06,s.z+side*width,depth,4.15,.18,cream);
    if(f===2)continue;
    for(let i=0;i<12;i++){
      const y=(side<0?i+1:23-i)*H/24,x=s.x+(i+.5)*run/12;
      box(x,y-.17,s.z+side*width/2,run/12,.34,width,0xc7b9a9);
      box(x+side*.12,y+.004,s.z+side*width/2,.04,.009,width,0x584e48);
      box(x,y+.47,s.z+side*.08,.045,.94,.045,dark);
    }
    box(s.x+run/2,H/2+side*H/4+.97,s.z+side*.08,Math.hypot(run,H/2),.08,.085,oak,paint,-side*Math.atan2(H/2,run));
  }
  box(s.x+depth,2.07,s.z,.18,4.17,width*2,cream);
  if(f<2)box(s.x+(run+depth)/2,H/2-.11,s.z,depth-run,.22,2*width,0xc7b9a9);
  if(f!==1)box(s.x,.55,s.z+(f?-1:1)*width/2,.14,1.1,width,oak,timber());
  box(s.x,3.43,s.z,2.42,.58,.12,0xffffff,sign('楼梯  '+(f+1)+'F'),0,-Math.PI/2);
}

function restaurant(ground,third){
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
  flooring(24.4,39.9,mainEnd,E);
  if(ground){flooring(glazing,S,W,-363);flooring(47.65,S,-363,annex)}
  if(ground)flooring(23.25,43.3,-391.45,shopEnd);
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
  for(let i=0;i<6;i++)stall(-372+i*6,24.55,6,menus[i],i);

  if(third){
    box(E-.55,.47,25.4,1.08,.94,3.6,aluminium);
    box(E-.55,.98,25.4,1.12,.08,3.6,cream);
    for(const z of [24.3,25.4,26.5])box(E-.55,1.03,z,.74,.04,.86,dark);
    box(E-.25,2.2,25.4,3.3,.64,.08,0xffffff,sign('餐具回收'),0,-Math.PI/2);
  }
  // Drinks fridge and stainless steel warming trolley.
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
  for(const z of [25.1,37.63])ceilingBay(mainEnd,E,z,z===25.1?5.6:10.6);
  if(ground)ceilingBay(-395,annex,55.35,8.93);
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
  for(const [a,b,z] of [[mainEnd,E,30.07],...(ground?[[-394,-364,47.7]]:[])]){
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
  for(const [x,z,w,d] of [[plazaDoor,46.42,5.35,6.2],[E+.57,northDoor,1.25,5.15]]){
    box(x,.046,z,w,.1,d,0xc9bbab);
    for(let k=-3;k<=3;k++)box(x+w*k/7,.097,z,.015,.002,d,0x93887e);
  }
  parkedCar(box,-344.15,74.2,.13,0x454659);
  box(-344.15,.055,74.2,6.1,.115,3.6,0x9c9994);
  const plants=garden();
  for(const u of [-352,-338,-327]){
    box(u,.17,62,5.45,.34,1.01,0xddc6ac);
    for(let k=-5;k<=5;k++)plants.bush(u+k*.45,.52,62,.86,.62+.08*Math.sin(k*4),.91,0x77a044,k);
    plants.tree(u,.27,62,.69,false,.54);
  }
  const group=finish();
  plants.finish(group);
  return group;
}

// The low shop wing is on the viewer's left when looking at the north entrance.
// Build it in world coordinates so the second door opens directly onto the plaza.
function forecourt(legacy){
  const baseKit=builder(),old=builder(),{finish}=baseKit;
  let box=baseKit.box;
  const tile=0xe9e9e5,frame=0x414143;
  const front=(x,z,y,w,h,d,c,m=paint)=>box(x,y,z,w,h,d,c,m,0,Math.PI/2);
  const label=(x,z,y,w,h,text,bg)=>front(x,z,y,w,h,.065,0xffffff,panel(text,false,bg));
  for(const [a,b] of [[47.6,sideDoor-1.85],[sideDoor+1.85,S]]){
    front(annex,(a+b)/2,2.2,b-a,4.35,.24,tile);
    for(let i=1;i<8;i++)front(annex+.125,(a+b)/2,i*.55,b-a,.012,.01,0xc6c8c3);
  }
  box(annex-.5,2.18,47.6,1,4.36,.16,tile);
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
  box(annex+6,.05,sideDoor,12,.11,4.65,0xbeb8ab);

  box=old.box;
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
  front(E+1.29,29.66,4.07,16.6,.34,3.05,tile);
  front(E+1.27,29.66,3.86,16.25,.09,3,0x77463b);
  for(const z of [21.48,36.96])front(E+2.41,z,2,.56,4,.59,tile);
  label(E+2.86,31,4.49,6.23,1.04,'第 一 食 堂','#982a32');
  for(const z of [30.18,34.78]){
    label(E+.38,z,2.56,3.8,.87,z<31?'欢迎光临':'一饭 · 餐厅','#9c2639');
  }
  box=baseKit.box;
  for(const [x,z,color] of parking){
    parkedCar(box,x,z,.153,color);
    for(const side of [-1,1])box(x,.154,z+side*1.49,5.17,.008,.075,cream);
  }
  const plants=garden();
  for(const [x,z] of saplings){
    plants.tree(x,.13,z,.76,false,.52);
    box(x,.73,z,.188,1.46,.188,cream,paint,0,0,0,round);
    for(let k=0;k<3;k++){
      const a=k*Math.PI*2/3;
      box(x+.44*Math.cos(a),1.09,z-.44*Math.sin(a),.069,2.09,.069,0x765639,paint,.44,a);
    }
  }
  for(const z of [35.7,36.3]){
    const shell=z<36?0x306780:0x447560;
    box(-302.3,.7,z,.47,.8,.56,shell);
    box(-302.3,.34,z,.5,.09,.57,dark);
    for(const y of [1.03,1.27])box(-302.3,y,z,.52,.04,.575,0xc2c5bd);
    for(const s of [-1,1])box(-302.3,1.17,z+s*.25,.5,.29,.058,shell);
    box(-302.3,1.14,z,.49,.21,.43,dark);
    box(-302.3,1.35,z,.59,.08,.61,0x35404a);
  }
  const group=finish();
  plants.finish(group);
  const skin=old.finish();legacy.push(skin);group.add(skin);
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
    const part=(u,y,v,sx,sy,sz,c,m=paint,shape)=>{
      // The fruit counter backs onto the landing, so keep its fixtures shallow.
      if(kind===4){v*=.38;sz*=.38}
      box(x+a*u+b*v,y,z-b*u+a*v,sx,sy,sz,c,m,0,angle,0,shape);
    };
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
  counter(annex-2.75,48.78,5.5,0,'鲜 果 · 水果捞',0xd65051,['时令鲜果','酸奶水果捞','芒果西米露'],4);

  // Perpendicular light boxes make the first stalls readable from the doorway.
  for(const [z,name,color] of [[53.14,'蜜雪冰城','#d70c28'],[49.34,'水果捞','#d65051']]){
    box(annex-4.26,2.96,z,1.68,.53,.12,0xffffff,panel(name,false,color),0,Math.PI/2);
    box(annex-4.26,3.61,z,.055,.79,.055,metal);
  }
  for(let x=annex-1;x>-377;x-=3.55){
    box(x,3.98,51.22,.21,.17,5.18,cream);
    box(x,3.84,51.22,.18,.092,2.26,0xfff8e5,lit);
  }
}

// The two openings are on opposite ends of the short connecting corridor.
function connectingDoor(box,x){
  const d=x===mainEnd?-1:1;
  box(x,3.5,link,.25,1.32,3.36,cream);
  box(x,2.84,link,.28,.14,3.36,dark);
  for(const side of [-1,1]){
    const z=link+side*1.56;
    box(x,1.42,z,.23,2.84,.12,dark);
    box(x+d*.78,1.42,z,1.52,2.7,.052,0xffffff,glass);
    box(x+d*1.53,1.42,z,.078,2.74,.085,dark);
    for(const y of [.09,1.06,2.75])box(x+d*.78,y,z,1.55,.08,.085,dark);
    box(x+d*1.35,1.26,z-side*.1,.04,.69,.04,aluminium);
  }
}

// Both banks share the same tread phase and speed as the walk controller.
function movingSteps(shell){
  const count=24,pitch=(high-low)/count;
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),paint,count*2);
  const step=new T.Object3D();
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  shell.add(mesh);
  let phase=0;
  function animate(dt,pos){
    if(Math.hypot(pos.x-escalator,pos.z-(beltZ-1))>65)return false;
    phase=(phase+dt*beltSpeed)%pitch;
    let n=0;
    for(let j=0;j<count;j++){
      const offset=(j+1)*pitch-phase;
      const x=low+offset,y=base+H*(high-x)/(high-low),z=beltZ;
      for(const edge of [false,true]){
        step.position.set(x-(edge ? .123:0),y-(edge ? .006:.16),z);
        step.scale.set(edge ? .044:pitch,edge ? .014:.32,1.86);
        step.updateMatrix();
        mesh.setMatrixAt(n++,step.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate=true;
    return true;
  }
  for(let i=0;i<mesh.count;i++)mesh.setColorAt(i,new T.Color(i%2?0xffcf36:0x485359));
  animate(0,{x:escalator,z:45});
  return animate;
}
