import {garden} from './vegetation.js';
import * as T from 'three';
import {ringBounds} from './geo.js';
import {facade} from './facade.js';
import {builder,texture,paint,round,lit} from './indoor-kit.js';

// 04_实训楼.jpg and north gate panoramas. Bay spacing and pergola depth
// are estimates. Local Y is relative to the entrance deck, like the stairs.
const brick=new T.MeshStandardMaterial({roughness:.83});
const glazing=new T.MeshStandardMaterial({
  color:0x72969d,roughness:.26,transparent:true,opacity:.39,depthWrite:false
});
const enamel=new T.MeshStandardMaterial({metalness:.22,roughness:.49});

export function trainingFacade(plan,levels,rise){
  const {main,deck,base}=plan,ring=main[0];
  const {box,finish}=builder();
  const roof=levels*rise+.56-(deck-base);
  const {ivory,frame,stone}=facade;
  const ceramic=tiles(64,12);
  const clay=0xd18c77;
  for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    const length=Math.hypot(c-a,d-b),dx=(c-a)/length,dz=(d-b)/length;
    const angle=Math.atan2(-dz,dx);
    // Outer rings run clockwise in XZ. Split the grid at both lobby jambs.
    const part=(u,y,v,w,h,t,color,mat=brick)=>
      box(a+dx*u-dz*v,y,b+dz*u+dx*v,w,h,t,color,mat,0,angle);
    const door=(plan.x-a)*dx+(plan.z-b)*dz;
    const front=Math.abs(plan.outward(a,b))<.01&&Math.abs(plan.outward(c,d))<.01
      &&door>0&&door<length;
    const spans=front?[[0,door-plan.w],[door-plan.w,door+plan.w],[door+plan.w,length]]:[[0,length]];
    part(length/2,roof+.22,0,length,.62,.42,ivory);
    part(length/2,roof+.56,0,length,.08,.54,stone);
    const lattice=length>30;
    if(front&&plan.id===7){
      // Tiled stair volume immediately left of the department entrance.
      const core=door-5.5,finish=tiles(56,46);
      for(let l=0;l<levels;l++){
        const y=l*rise;
        part(core,y+.72,.41,6.5,1.44,.22,white,finish);
        part(core,y+rise-.56,.41,6.5,1.12,.22,white,finish);
        for(const sign of [-1,1])part(core+sign*2.4,y+rise/2+.16,.41,1.7,rise-2.56,.22,white,finish);
        part(core,y+rise/2+.16,.385,3.1,rise-2.56,.05,0x53606a);
        for(let k=-2;k<=2;k++)part(core+k*.76,y+rise/2+.16,.45,.055,rise-2.56,.09,bronze,enamel);
        part(core,y+rise-1.61,.45,3.1,.06,.09,bronze,enamel);
      }
      part(core,levels*rise+1.32,.41,6.5,2.64,.22,white,finish);
      part(door+1.86,rise-.32,.15,8.26,.7,.41,clay);
      part(door+1.86,4,.01,8.26,.21,.37,ivory);
    }
    for(const [index,[start,end]] of spans.entries()){
      const width=end-start;
      if(width<.01)continue;
      const lobby=front&&index===1;
      const count=Math.max(1,Math.round(width/7.4)),bay=width/count;
      for(let j=0;j<count;j++){
        const u=start+j*bay,mid=u+bay/2;
        if(lattice){
          part(u,roof+1.37,0,.32,1.68,.34,ivory);
          part(mid,roof+2.22,0,bay,.29,.36,ivory);
          part(mid,roof+2.22,-2.7,bay,.29,.32,ivory);
          for(let k=0;k<5;k++)part(u+k*bay/5,roof+2.22,-1.35,.16,.21,2.45,ivory);
          if(j===count-1)part(end-.16,roof+1.37,0,.32,1.68,.34,ivory);
        }
        const bottom=lobby?rise:-.3;
        part(u, (bottom+roof)/2,0,.46,roof-bottom,.68,j===0?ivory:clay);
        if(j===count-1)part(end-.17,(bottom+roof)/2,0,.34,roof-bottom,.58,ivory);
        if(!lobby)part(mid,-.11,0,bay,.38,.42,stone);
        for(let l=lobby?1:0;l<levels;l++){
          const y=l*rise;
          part(mid,y+.48,0,bay-.4,.96,.26,0xe5d1ab,ceramic);
          part(mid,y+2.04,0,bay-.4,2.16,.045,0xffffff,glazing);
          part(mid,y+3.12+(rise-3.12)/2,0,bay-.4,rise-3.12,.28,ivory);
          part(mid,y+rise-.34,.15,bay,.68,.26,clay);
          part(mid,y+.94,.13,bay-.4,.09,.29,ivory);
          for(const h of [1,2.64,3.1])part(mid,y+h,.04,bay-.4,.065,.13,frame,enamel);
          if(front&&!lobby&&bay>4){
            part(u+1.13,y+1.91,.14,1.78,3.44,.1,0x61584f);
            for(let k=0;k<30;k++)part(u+1.13,y+.28+k*.11,.22,1.78,.068,.14,0xafa294,enamel);
          }
          const panes=Math.max(2,Math.round(bay/1.27));
          for(let k=0;k<=panes;k++)
            part(u+.23+(bay-.46)*k/panes,y+2.04,.04,.065,2.16,.14,frame,enamel);
        }
      }
    }
  }
  const skin=finish();
  skin.name='实训楼 · 窗带与屋顶花架';
  for(const m of skin.children)m.castShadow=m.receiveShadow=!m.material.transparent;
  return skin;
}


const white=0xf8f3e9,orange=0xd87922,bronze=0x645344,metal=0xa8a6a1;
const halfTurn=Math.PI/2;
function panel(key,w,h,draw){
  return new T.MeshBasicMaterial({map:texture('civil8-'+key,w,h,draw)});
}
function caption(ctx,msg,x,y,size,color='#fff'){
  ctx.textAlign='center';
  ctx.fillStyle=color;
  ctx.font='bold '+size+'px "Noto Sans CJK SC", sans-serif';
  ctx.fillText(msg,x,y);
}
function tiles(w,h){
  return new T.MeshLambertMaterial({map:texture('civil-tile'+w+'-'+h,256,512,c=>{
    c.fillStyle='#fff';c.fillRect(0,0,256,512);
    c.fillStyle='#b9b4ad';
    for(let i=0;i<w;i++)c.fillRect(i*256/w,0,6/w,512);
    for(let i=0;i<h;i++)c.fillRect(0,i*512/h,256,12/h);
  })});
}
const steps=10,run=3.4,drop=.28;
export function approach(p,x,z){
  const v=z-p.z,u=x-p.x;
  if(v<0||v>1+run||u< -2.3||u>8)return;
  const t=Math.max(0,(v-1)/run);
  return p.deck-drop*(u>5.4?t:Math.ceil(t*steps)/steps);
}

export function trainingLobby({w,d,height:H},box,block,glass){
  const tile=tiles(10,44);
  // The glass door stays on the navigation axis. The right bay is a window.
  box(-4,H/2,-.36,4,H,.2,white,tile);
  box(-1.86,H/2,-.36,.32,H,.2,white);
  box(2.18,H/2,-.36,1,H,.2,white,tile);
  box(5.86,H/2,-.36,.32,H,.2,white);
  box(4.2,H/2,-.36,3.04,H,.045,white,glass);
  for(let j=0;j<=5;j++)box(2.68+j*.608,H/2,-.36,.06,H,.14,bronze,enamel);
  for(const y of [.06,1.15,2.58,3.84])box(4.2,y,-.36,3.04,.07,.15,bronze,enamel);
  box(0,3.39,-.35,3.4,1,.04,white,glass);
  for(let i=-2;i<=2;i++)box(i*.84,3.4,-.36,.055,1,.12,bronze);
  box(0,2.9,-.35,3.45,.08,.15,bronze);
  box(2.18,1.95,-.22,.42,2,.07,white,panel('dept',128,640,c=>{
    c.fillStyle='white';c.fillRect(0,0,128,640);
    [...'土木工程系'].forEach((s,i)=>caption(c,s,64,122+i*110,85,'#17191d'));
  }));
  box(1.9,3.95,.85,8.5,.045,2.4,white,glass);
  for(let i=0;i<=7;i++){
    const x=-2.3+i*1.2;
    box(x,3.89,.86,.065,.1,2.41,metal,enamel);
    box(x,3.73,.25,.07,.075,1.16,metal,enamel,0,0,-.26);
  }
  box(1.9,3.9,2.04,8.5,.09,.08,metal);
  box(2.85,-.16,.5,10.3,.32,1,0xbab6ae);
  for(let i=0;i<steps;i++){
    const y=-drop*(i+1)/steps,z=1+(i+.5)*run/steps;
    box(1.55,y-.04,z,7.7,.08,run/steps,0xc9c6be);
    box(1.55,y-.008,z+.165,7.7,.016,.028,0x918676);
  }
  box(6.7,-drop/2-.055,1+run/2,2.6,.11,Math.hypot(run,drop),0xb7b3aa,paint,0,0,Math.atan(drop/run));
  for(const x of [-2.3,5.4,8])box(x,-drop/2,2.7,.17,.11,3.43,0xe0dcd5,paint,0,0,Math.atan(drop/run));

  const mural=panel('museum',2048,896,c=>{
    c.fillStyle='#d57921';c.fillRect(0,0,2048,896);
    c.fillStyle='#fff5e6';c.fillRect(305,0,1438,336);c.fillRect(305,556,1438,340);
    c.fillStyle='#d57921';
    for(let i=0;i<100;i++)c.fillRect(305+i*14,0,15,20+(i*79%113));
    caption(c,'茂名职业技术学院',1024,406,48);
    caption(c,'建筑科普馆',1024,526,111);
    for(const [x,a,b] of [[156,'求 实','创 新'],[1892,'修 德','强 技']]){
      caption(c,a,x,418,76);caption(c,b,x,528,76);
    }
  });
  box(w-.11,H/2,-4.7,8.35,H-.08,.07,white,mural,0,-halfTurn);
  for(const s of [-1,1])for(const k of [-1,1])
    box(w-.19,H/2+k*.95,-4.7+s*2.92,.09,2,.2,white,paint,0,0,k*s*.24);
  function seat(x,z,n,side){
    const piece=(u,y,v,a,b,t,col)=>side?box(x-v,y,z+u,t,b,a,col):box(x+u,y,z-v,a,b,t,col);
    block(x,.2,z,side?.69:n,.37,side?n:.69,0x552a24);
    for(let i=0;i<4;i++)piece((i-1.5)*n/4,.43,0,n/4-.017,.15,.72,0x713b31);
    const count=Math.round(n/.11);
    for(let i=0;i<count;i++)piece((i+.5)*n/count-n/2,.85,-.245,n/count+.001,.74,.18,i%2?0x52202a:0xf2e2cf);
  }
  seat(w-.56,-5.12,6.85,true);seat(3.65,-.91,3.54,false);
  for(const s of [-1,1]){
    box(s*1.44,1.33,-d+.67,.04,2.66,1.35,white,glass);
    box(s*1.38,1.18,-d+1.2,.04,.76,.045,metal,enamel);
    box(s*1.53,1.36,-d+.09,.06,2.72,.05,orange);
  }
  box(0,2.73,-d+.09,3.12,.06,.05,orange);
  for(const y of [.5,3.08])box(-3.92,y,-d+.09,3.86,.07,.07,orange);
  for(const x of [-5.82,-2.02])box(x,1.79,-d+.09,.065,2.58,.07,orange);
  for(let i=0;i<4;i++)for(let j=0;j<4;j++){
    if(i===1&&!j)continue;
    const x=-5.3+i*.91,y=.88+j*.56;
    box(x,y,-d+.14,.78,.525,.065,i<2?0xa1876c:0xd7c9ac,enamel);
    for(const k of [-1,0,1])box(x,y+k*.068,-d+.176,k?.28:.49,.014,.01,bronze);
  }
  for(let i=0;i<60;i++)box(-w+.1,1.86,-.8-i*.13,.1,2.14,.08,0xbda080);
  for(const [z,width,title] of [[-1.97,2,'土木工程系8号实训楼场地名称'],[-4.98,3.75,'土木工程系'],[-7.64,1.18,'欢迎校友回家']]){
    const red=z< -7;
    box(-w+.2,1.86,z,width,1.6,.08,white,panel(title,768,512,c=>{
      c.fillStyle=red?'#a02322':'#fff';c.fillRect(0,0,768,512);
      if(red){caption(c,'欢迎校友',384,220,129);caption(c,'回家',384,368,142);return}
      c.fillStyle='#235389';c.fillRect(0,0,768,68);
      caption(c,title,384,51,44);
      for(let j=0;j<23;j++)for(let i=0;i<3;i++)c.fillRect(18+i*252,90+j*17,204+(j*17%28),7);
    }),0,halfTurn);
  }
  for(const side of [-1,1]){
    // Both leaves open into the lobby. Keep the transverse landing clear.
    box(side*1.65,1.42,-1.02,.04,2.78,1.38,white,glass);
    for(const [u,v] of [[1.65,-1.02],[1.44,-d+.67]])
      block(side*u,.014,v,.065,.028,1.38,metal);
    box(side*1.43,1.12,-1.48,.04,.74,.04,metal,enamel);
    for(const y of [.8,1.44])box(side*1.54,y,-1.48,.22,.04,.04,metal,enamel);
  }
  for(const z of [-3.3,-6.1])box(0,H-.15,z,12,.3,.24,white);
}

export function trainingCourt(p,levels,H,blocks){
  const {box,finish}=builder(),plants=garden();
  const {minX,maxX,minZ,maxZ,cx,cz}=ringBounds(p.main[1]);
  const width=maxX-minX,depth=maxZ-minZ;
  box(cx,-.09,cz,width,.18,depth,0xb9b6ad);
  for(let i=1;i<36;i++)box(cx,.001,minZ+i*depth/36,width,.002,.013,0x877e75);
  for(let i=1;i<40;i++)box(minX+i*width/40,.001,cz,.012,.002,depth,0x877e75);
  const porcelain=tiles(6,50);
  for(const s of [-1,1])for(const long of [false,true]){
    const len=long?width:depth,n=long?8:3;
    function at(u,v){return long?[minX+u,cz+s*(depth/2+v)]:[cx+s*(width/2+v),minZ+u]}
    function part(u,y,v,a,b,t,color,mat){
      const [x,z]=at(u,v);
      box(x,y,z,long?a:t,b,long?t:a,color,mat);
    }
    for(let l=1;l<=levels;l++){
      const y=l*H;
      part(len/2,y-.23,0,len,.53,.4,white);
      if(l<levels){
        part(len/2,y+.42,0,len,.8,.22,0xe09f86);
        part(len/2,y+1.05,0,len,.06,.06,metal,enamel);
        for(let j=0;j<n*4;j++)part(j*len/(n*4),y+.93,0,.04,.23,.04,metal,enamel);
      }
      for(let j=0;j<n;j++){
        const u=((s>0)===long?n-j:j)*len/n;
        part(u,y-H/2,0,.48,H,.48,white,porcelain);
        if(l===1)blocks.push([...at(u,0),.24,.24]);
      }
    }
    for(let i=0;i<n;i++){
      const u=(i+.5)*len/n;
      box(at(u,1.4)[0],H-.34,at(u,1.4)[1],.34,.08,.34,white,lit,0,0,0,round);
      part(u,H-.5,2.31,.045,.56,.045,bronze);
      part(u,H-.77,2.06,.045,.045,.54,bronze);
    }
  }
  for(const s of [-1,1])for(const x of [minX+8,maxX-9]){
    const z=cz+s*(depth/2-1.86);
    box(x,.08,z,12,.16,2.6,0x766754);
    box(x,.17,z,11.75,.04,2.36,0x534230);
    blocks.push([x,z,6,1.3]);
    for(let j=-5;j<=5;j++)plants.bush(x+j,.62,z,.99,.9,1.2,0x447040);
    plants.tree(x-2,.19,z,.77,s>0);plants.tree(x+3,.19,z,.64);
  }
  for(const x of [minX+5,minX+10,maxX-6]){
    const z=cz-1.9;
    blocks.push([x,z,1.52,1.52]);
    for(let j=0;j<5;j++){
      const a=j*Math.PI*.4;
      box(x+1.21*Math.cos(a),.225,z+1.21*Math.sin(a),.48,.45,.48,0x898071,brick,0,0,0,round);
    }
    box(x,.33,z,.69,.66,.65,0x786e60,brick,0,0,0,round);
    box(x,.72,z,1.46,.15,1.34,0xa29888,brick,0,0,0,round);
  }
  const group=finish();plants.finish(group);
  group.name='8号实训楼 · 天井与回廊';
  return group;
}
