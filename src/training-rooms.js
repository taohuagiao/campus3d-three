import * as T from 'three';
import {lit,round,paint,sign,texture} from './indoor-kit.js';
import {parkedCar} from './parked-car.js';

// Proposed zoning, not surveyed room numbers. Slots run west to east
// along the north wing, then along the south wing, then above the lobby.
const programs={
  5:[
    ['移动应用开发','网站开发实训室','物联网基础实训室','IT众创中心'],
    ['教师工作室','云计算实训室','区块链实训室','视觉传播采集','智能楼宇综合实训室']
  ],
  6:[
    ['多轴数控加工','机器人实训室','智能制造单元','汽车实训室','新能源汽车实训室','过程控制实训室'],
    ['现代电气安装','机电航海模拟']
  ],
  7:[
    ['智能环境设计','装配式实训室','室内装饰施工'],
    [null,null,null,'建筑科普馆']
  ],
  8:[
    ['化工安全','化工实体仿真','管路拆装实训','化学分析实操','气相色谱实训'],
    ['微生物实训室','化妆品技能实训','化工自动化仿真']
  ]
};

export function trainingFloor(id,rooms,level){
  const names=programs[id]?.[level]??[];
  let slot=0;
  return rooms.filter(r=>level||r.side!=='entry').map(r=>{
    const dir=['west','wc','north'].includes(r.side)?-1:1;
    const name=r.side==='wc'?'卫生间':names[slot++];
    return {...r,dir,kind:name??'实训室',equipped:!!name&&r.side!=='wc'};
  });
}

const floorFinishes=new Map();
export function trainingFinish(id,ceiling){
  const key=ceiling?'ceiling':id;
  if(!floorFinishes.has(key)){
    const map=texture('training-floor-'+key,512,512,ctx=>{
      ctx.fillStyle=ceiling?'#fffdf9':id===6?'#a8b1b5':id===8?'#b7beb2':'#e4e1d9';
      ctx.fillRect(0,0,512,512);
      if(ceiling)return;
      const step=id===6?512:128;
      ctx.fillStyle='#363e5036';
      for(let i=0;i<512;i+=step){
        ctx.fillRect(0,i,512,1);ctx.fillRect(i,0,1,512);
      }
    });
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.repeat.set(.3125,.3125);
    floorFinishes.set(key,new T.MeshStandardMaterial({
      map,side:T.DoubleSide,roughness:.68,emissive:ceiling?0x989692:0x181817
    }));
  }
  return floorFinishes.get(key);
}

const ivory=0xeceadd,metal=0x86969b,ink=0x26343e,blue=0x316789;
const accents={5:0x348695,6:0xd99b28,7:0xdb7127,8:0x268568};

// Local v runs from the doorway towards the exterior. Keep the centre
// aisle clear on every floor. Use the same footprint for furniture and hits.
export function equipLab(id,r,kit,walls){
  const {x,z,w,d,dir,kind}=r;
  const accent=accents[id];
  const box=(u,y,v,a,h,b,color,mat,rz=0,ry=0,rx=0,geo)=>
    kit.box(x+u,y,z+dir*v,a,h,b,color,mat,rz,ry,rx,geo);
  const solid=(u,v,a,b)=>walls.push([x+u,z+dir*v,a/2,b/2]);
  const post=(u,y,v,a,h,color)=>box(u,y,v,a,h,a,color,paint,0,0,0,round);
  const far=d-1.1;
  const exhibit=kind.startsWith('建筑科普馆');
  const computer=id===5||/模拟|智能环境|自动化/.test(kind);
  const auto=kind.includes('汽车');
  const pipes=/管路|实体仿真|安全/.test(kind);
  const span=Math.min(w*.32,5.6),offset=w*.25;
  const edge=w/2-.16;
  // Keep the window band open, with the room name over the aisle.
  box(0,2.84,far,2.56,.55,.055,0xffffff,sign(kind),0,dir>0?Math.PI:0);
  for(const side of [-1,1]){
    box(side*1.08,3.23,far,.025,.34,.025,metal);
    box(side*edge,.17,d/2,.12,.28,d-.2,accent);
    for(const v of [d*.31,d*.65])box(side*offset,3.26,v,span,.065,.13,ivory,lit);
    if(id===8){
      if(side<0)box(0,.012,d/2,2,.015,d-.1,0x267b60);
      box(side*.98,.023,d/2,.068,.01,d-.1,0xeec344);
    }
  }
  if(id===5||id===8){
    box(0,3.14,d-.18,w-.4,.055,.07,metal);
    const panels=Math.ceil(w/6);
    for(let j=0;j<panels;j++)for(let i=0;i<12;i++){
      const u=w*((j+.5)/panels-.5)+(i-5.5)*.095;
      box(u,2.04,d-.18,.125,2.17,.06,i%2?0x8faa70:0xbed29f,paint,0,i%2?.38:-.38);
    }
  }
  function desk(u,v,width){
    box(u,.79,v,width,.08,.85,ivory);
    for(const s of [-1,1])box(u+s*(width/2-.13),.38,v,.12,.76,.73,metal);
    box(u,.54,v+.27,width-.21,.43,.06,accent);
  }
  function monitor(u,v){
    box(u,.85,v,.38,.04,.22,ink);
    box(u,1,v,.07,.31,.08,ink);
    box(u,1.23,v,.72,.43,.07,ink);
    box(u,1.23,v-.04,.66,.37,.02,0x225588,lit);
    box(u,1.09,v-.054,.66,.037,.01,ink);
    for(let j=0;j<3;j++)box(u-.27,1.36-j*.07,v-.055,.038,.035,.01,j?ivory:accent,lit);
    box(u,.848,v-.29,.48,.03,.17,ink);
    box(u,.47,v-.76,.5,.09,.46,ink);
    box(u,.72,v-.98,.5,.5,.06,ink);
    for(const a of [-.19,.19])for(const b of [-.17,.17])box(u+a,.23,v-.76+b,.035,.46,.035,metal);
  }
  for(const side of [-1,1]){
    const u=side*offset,v=d*.48;
    if(/楼宇|物联网|电气|过程控制/.test(kind)){
      for(const a of [d*.33,d*.68]){
        desk(u,a,span);
        box(u,1.56,a+.28,span-.1,1.5,.1,metal);
        for(const t of [-1,0,1]){
          const b=u+t*span*.31;
          box(b,1.64,a+.18,span*.26,1.16,.12,ivory);
          box(b,1.86,a+.1,span*.18,.43,.07,ink);
          for(const j of [-1,0,1])box(b+j*.24,1.36,a+.09,.11,.11,.08,j?accent:0xb84228);
        }
        solid(u,a,span,.9);
      }
    }else if(computer){
      const n=Math.max(2,Math.floor(span/1.27));
      for(let row=2.55;row<d-2.25;row+=2.1){
        desk(u,row,span);
        for(let j=0;j<n;j++)monitor(u+span*((j+.5)/n-.5),row+.12);
        solid(u,row-.35,span,1.68);
      }
    }else if(auto){
      parkedCar(box,u,v,0,side<0?0xcbd4d4:0x435667);
      solid(u,v,4.64,2.11);
      for(const s of [-1,1]){
        box(u,.015,v+s*1.64,5.8,.02,.09,accent);
        box(u+s*2.86,.015,v,.09,.02,3.3,accent);
      }
    }else if(exhibit||kind==='室内装饰施工'){
      for(let i=0;i<3;i++){
        const a=2+i*(d-4)/2;
        box(side*(edge-.08),1.68,a,.1,2.62,2.45,i===1?accent:blue);
        for(let j=0;j<6;j++)box(side*(edge-.15),.76+j*.28,a,.055,.055,1.92-j*.16,ivory);
        box(u,.39,a,1.8,.78,1,ivory);
        box(u,.82,a,1.9,.08,1.1,accent);
        for(let j=-1;j<=1;j++){
          const h=j===0?.84:.43;
          box(u+j*.43,.87+h/2,a,.36,h,.58,0xe3d5bd);
          for(let k=1;k<4;k++)box(u+j*.43,.87+h*k/4,a,.37,.035,.6,metal);
        }
        solid(u,a,1.9,1.1);
      }
    }else if(kind==='装配式实训室'||pipes){
      const a=span*.43,clr=pipes?blue:0xad3932;
      for(const s of [-1,1]){
        box(u+s*a,1.55,v,.2,3.1,.22,clr);
        box(u+s*a,.1,v,.55,.2,1.25,metal);
      }
      box(u,3.05,v,2*a+.3,.3,.26,clr);
      if(pipes){
        for(let j=-1;j<=1;j++){
          post(u+j*a*.55,1.17,v,.58,2.28,metal);
          post(u+j*a*.55,2.54,v,.09,.53,accent);
          for(const y of [.47,1.86])post(u+j*a*.55,y,v,.61,.08,ink);
          box(u+j*a*.55,1.36,v-.3,.32,.19,.02,ivory);
          box(u+j*a*.55,.57,v-.4,.09,.09,.35,accent);
          box(u,2.8,v+j*.22,2*a,.086,.085,j===0?accent:metal);
        }
        box(u,.57,v-.56,2*a,.09,.09,accent);
        box(u,.05,v,2*a,.1,1.32,ink);
      }else{
        box(u,2.8,v,.55,.34,.49,ink);
        box(u,2.28,v,.04,.79,.05,metal);
        box(u,1,v,2.7,1.78,.24,0xbabbb4);
        for(const t of [-1,1])box(u+t*.68,.06,v,.86,.12,.94,metal);
      }
      solid(u,v,2*a+.55,1.34);
      for(const s of [-1,1])box(u+s*(a+.46),.015,v,.08,.02,d-2,0xe3bc43);
    }else if(kind.includes('数控')){
      box(u,1.06,v,4.1,2.12,1.98,ivory);
      box(u,1.28,v-1,2.9,1.4,.1,ink);
      for(const s of [-1,1]){
        box(u+s*.7,1.36,v-1.06,1.24,.99,.04,blue);
        box(u+s*.12,1.15,v-1.13,.04,.46,.08,metal);
      }
      box(u+1.75,1.3,v-1,.52,1.1,.24,metal);
      box(u+1.75,1.5,v-1.13,.4,.38,.05,ink);
      solid(u,v,4.1,2.26);
    }else if(id===6){
      box(u,.5,v,3.3,1,1.8,ivory);
      box(u,1,v,3.4,.13,1.9,ink);
      for(const s of [-1,1])for(const t of [-1,1])box(u+s*1.62,1.7,v+t*.87,.08,1.4,.08,accent);
      for(const t of [-1,1])box(u,2.4,v+t*.87,3.33,.09,.08,accent);
      post(u,1.24,v,.6,.36,metal);
      box(u-.19,1.75,v,.23,.94,.28,accent,paint,.46);
      box(u+.03,2.08,v,.96,.2,.22,accent);
      post(u+.47,1.91,v,.13,.34,ink);
      box(u-1.14,1.5,v-.92,.52,.65,.18,ink);
      box(u-1.14,1.55,v-1.02,.41,.33,.03,blue,lit);
      solid(u,v,3.4,2.1);
    }else{
      for(const a of [d*.32,d*.65]){
        desk(u,a,span);
        box(u,.42,a,span-.2,.73,.74,ivory);
        box(u,.85,a,span,.075,.92,ink);
        for(let j=-1;j<=1;j++){
          const b=u+j*span*.3;
          box(b,.46,a-.38,span*.28,.64,.025,0xb7d3cd);
          box(b,.69,a-.41,.26,.035,.04,metal);
          box(b,1.15,a,.63,.55,.5,ivory);
          box(b,1.2,a-.26,.43,.2,.02,blue);
          post(b+.53,1.05,a,.13,.34,accent);
        }
        solid(u,a,span,.96);
      }
    }
  }
}
