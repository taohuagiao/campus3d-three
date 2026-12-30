import * as T from 'three';

// Fit of the concentric arcs in ground-61…64 (local metres). Heights and
// paving modules are photo estimates, not surveyed elevations.
const cx=-105.4,cz=-107.6;
const start=.031,end=1.20,stageBack=61.4,stageFront=70.7,inner=74.5;
// The sidewalk is the datum. Descend towards the stage, never raise the approach.
const count=11,run=1.8,rise=.16,top=.15,base=top-count*rise,outer=inner+run*count;
// Cut the flat campus backing sheet beneath the bowl. The continuous terrain
// mesh still covers the excavation and joins it to the path at both ends.
export function plazaCutout(){
  const points=[];
  for(const r of [49,100])for(let i=0;i<=48;i++){
    const a=-.10+1.5*(r===49?i:48-i)/48;
    const [x,z]=plazaPoint(r,a);
    points.push(new T.Vector2(x,-z));
  }
  return new T.Path(points);
}
const smooth=(lo,hi,value)=>T.MathUtils.smoothstep(value,lo,hi);
export const plazaPoint=(r,a)=>[cx-r*Math.sin(a),cz-r*Math.cos(a)];
export const oldPlazaLayer=id=>/^ground-6[1-4]$/.test(id);

// Grade the earth below the treads and feather the apron into the existing
// paths. Leave the lake and the lab road outside the blend.
export function plazaGrade(x,z,original){
  if(x< -215||x> -95||z< -217||z> -114)return original;
  const r=Math.hypot(cx-x,cz-z),a=Math.atan2(cx-x,cz-z);
  const weight=smooth(52,59,r)*(1-smooth(outer+1,107,r))*
    smooth(start-.12,start-.024,a)*(1-smooth(end+.03,end+.18,a));
  const t=T.MathUtils.clamp((r-inner)/(outer-inner),0,1);
  const grade=(base-.26)*(1-t);
  return T.MathUtils.lerp(original,grade,weight);
}

export function plazaFloor(x,z){
  if(x< -201||x> -105||z< -203||z> -127)return null;
  const r=Math.hypot(cx-x,cz-z),a=Math.atan2(cx-x,cz-z);
  if(a<start||a>end||r<stageBack||r>outer)return null;
  if(r<stageFront)return base+.18;
  return base+rise*Math.max(0,Math.ceil((r-inner)/run));
}

// One repeating granite texture. UVs follow the arc, with the colour of
// each band supplied by the vertex buffer, including the vertical risers.
export function plazaStone(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  let seed=671;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  ctx.fillStyle='#777';ctx.fillRect(0,0,512,512);
  for(let j=0;j<8;j++)for(let i=0;i<8;i++){
    const v=220+Math.floor(rand()*33);
    ctx.fillStyle=`rgb(${v},${v},${v})`;
    ctx.fillRect(i*64+1,j*64+1,63,63);
  }
  for(let i=0;i<33000;i++){
    ctx.fillStyle=rand()<.53?'#462d2044':'#ffffff77';
    ctx.fillRect(rand()*512,rand()*512,rand()*2+.5,rand()*1.6+.5);
  }
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}

export function buildWisdomPlaza(group,batch,obstacles,map){
  const {box,post,crown}=batch;
  const pos=[],uv=[],colors=[],index=[];
  const steps=192;
  function band(r0,y0,r1,y1,color,rows,tiles,from=start,to=end){
    const offset=pos.length/3,shade=new T.Color(color);
    const segments=Math.max(2,Math.round(steps*(to-from)/(end-start)));
    for(let i=0;i<=segments;i++){
      const t=i/segments,a=from+(to-from)*t;
      for(const [r,y,v] of [[r0,y0,0],[r1,y1,rows]]){
        const [x,z]=plazaPoint(r,a);
        pos.push(x,y,z);uv.push(tiles*t/8,v/8);colors.push(shade.r,shade.g,shade.b);
      }
      const k=offset+2*i;
      if(i<segments)index.push(k,k+1,k+2,k+2,k+1,k+3);
    }
  }
  // Close the exposed flanks where the masonry meets the hillside.
  function closeSides(r0,r1,y){
    for(const a of [start,end]){
      const k=pos.length/3;
      for(const r of [r0,r1]){
        const [x,z]=plazaPoint(r,a);
        pos.push(x,y,z,x,y-.65,z);uv.push((r-r0)/6,0,(r-r0)/6,.125);
        const c=new T.Color('#928278');colors.push(c.r,c.g,c.b,c.r,c.g,c.b);
      }
      index.push(k,k+1,k+2,k+2,k+1,k+3);
    }
  }
  closeSides(stageBack,stageFront,base+.18);
  closeSides(stageFront,inner,base);
  const stone='#bdc3b7',red='#91635a',edge='#d2cabe';
  for(let i=0;i<count;i++){
    const r=inner+i*run,y=base+(i+1)*rise,tiles=Math.round(r*(end-start)/.87);
    closeSides(r,r+run,y);
    band(r,y-rise,r,y,'#79625b',1,tiles);
    band(r,y,r+.055,y,'#ded4ca',1,tiles);
    band(r+.055,y,r+.28,y,red,1,tiles);
    band(r+.28,y,r+run,y,i%2?stone:'#c6c9bb',4,tiles);
    for(const a of [.25,.60,.95]){
      // Light radial crossing strips break up the red leading edge.
      band(r,y+.004,r+.28,y+.004,edge,1,2,a-.009,a+.009);
    }
  }
  // Warm junction band and dark, cross-banded lower court.

  band(outer-.02,top+.009,outer+.32,top+.009,red,1,126);
  band(stageFront,base,inner,base,'#766e61',12,254);
  for(let i=0;i<=12;i++){
    const a=start+.005+(end-start-.01)*i/12;
    band(stageFront,base+.004,inner,base+.004,'#d3b99c',6,1,a-.004,a+.004);
  }
  band(stageBack,base+.18,stageFront-.32,base+.18,'#d4c4b4',17,146);
  for(const a of [.25,.60,.95]){
    band(stageBack,base+.187,stageFront,base+.187,'#90847b',14,1,a-.005,a+.005);
  }
  for(const r of [65.7,69.85])band(r,base+.188,r+.21,base+.188,'#93847a',1,146);
  for(let i=0;i<2;i++){
    const r=stageFront+.12+i*.14;
    band(r,base+.004,r+.083,base+.004,'#584b45',1,148);
  }
  band(stageFront-.32,base+.18,stageFront,base+.18,edge,1,146);
  band(stageFront,base+.18,stageFront,base,'#8c776b',1,146);
  // Low retaining wall with a coping. Leave the southern end open to the ridge path.
  const limit=1.09;
  band(stageBack,base+1.78,stageBack,base+.18,'#99958a',3,72,start,limit);
  band(stageBack-.52,base+1.78,stageBack,base+1.78,edge,1,72,start,limit);
  band(stageBack-.52,base-.6,stageBack-.52,base+1.78,'#928779',4,72,start,limit);
  const wall=[];
  for(let i=0;i<=48;i++)wall.push(plazaPoint(stageBack+.04,start+(limit-start)*i/48));
  for(let i=48;i>=0;i--)wall.push(plazaPoint(stageBack-.55,start+(limit-start)*i/48));
  obstacles.push([wall]);
  const g=new T.BufferGeometry();g.setIndex(index);
  for(const [name,data,n] of [['position',pos,3],['uv',uv,2],['color',colors,3]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,n));
  g.computeVertexNormals();
  const m=new T.Mesh(g,new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.017,vertexColors:true,roughness:.82,side:T.DoubleSide}));
  m.name='智慧广场 · 弧形阶梯及舞台';m.receiveShadow=m.castShadow=true;group.add(m);
  // Planting behind the stage: low shrubs and palms with splayed fronds.
  for(let i=0;i<46;i++){
    const [x,z]=plazaPoint(59.65,start+.012+i*.0227);
    crown(x,base+.85,z,2.6,2.3+.4*Math.sin(i),2.4,i%3?'#54703b':'#648048',i);
    if(i%9!==4)continue;
    post(x,base+3.22,z,.41,7.6,.41,'#96816b');
    for(let j=0;j<13;j++){
      const yaw=j*2.4+i;
      crown(x+Math.sin(yaw)*1.38,base+6.88+.42*(j%3),z+Math.cos(yaw)*1.38,
        .96,.44,3.9,j%2?'#708d42':'#49814b',yaw,.46-.28*(j%3));
    }
  }
  for(const a of [.23,.5,.78,1.0]){
    const [x,z]=plazaPoint(101,a);
    if(a===.23){
      wisdomIsland(group,obstacles,x,z,map);
      for(let i=0;i<22;i++){
        const t=i*Math.PI/11;
        crown(x+2.75*Math.cos(t),.65,z+1.27*Math.sin(t)-.61*Math.cos(t),.83,.55,.68,i%3?'#718a44':'#a2a650');
      }
    }else{
    box(x,.29,z,6.4,.32,2.1,'#b7ac99',a);
    box(x,.46,z,6,.04,1.76,'#70583f',a);
    }
    post(x,2.88,z,.39,5,.39,'#765c40');
    crown(x,6,z,6.2,5.5,6.3,'#477545',a);
    crown(x+1.8,5.5,z-.6,4.6,4.4,5.4,'#608244',a+.5);
    const planter=[[-3.2,-1],[3.2,-1],[3.2,1],[-3.2,1]].map(([u,v])=>
      [x+u*Math.cos(a)+v*Math.sin(a),z-u*Math.sin(a)+v*Math.cos(a)]);
    if(a!==.23)obstacles.push([planter]);
  }
  for(const a of [.16,.42,.68,.94]){
    const [x,z]=plazaPoint(97,a);
    post(x,3.28,z,.13,6.45,.13,'#72797a');
    box(x,6.54,z,.18,.12,1.5,'#a9ada5',a,.12);
    box(x+Math.sin(a)*.63,6.42,z+Math.cos(a)*.63,.32,.09,.66,'#ffffde',a);
    obstacles.push([[[x-.13,z-.13],[x+.13,z-.13],[x+.13,z+.13],[x-.13,z+.13]]]);
  }
}

// The island and inscribed boulder in scenery/03 and official/07.
// Build the inscription into the stone's longitude UVs so it follows the face.
function wisdomIsland(group,obstacles,x,z,map){
  const island=new T.Group();
  island.name='智慧广场 · 题名石树池';
  island.position.set(x,.14,z);
  island.rotation.y=.23;
  group.add(island);
  for(const [radius,height,y,color] of [[1,.31,.11,0xc2a993],[1.025,.083,.304,0xe0cbb4],[.94,.04,.34,0x6b593d]]){
    const geo=new T.CylinderGeometry(radius,radius,height,72);
    geo.scale(3.65,1,1.94);
    const uv=geo.attributes.uv;
    for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*4,uv.getY(j)*.16);
    const rim=new T.Mesh(geo,new T.MeshStandardMaterial({map,color,roughness:.79}));
    rim.position.y=y;
    rim.castShadow=rim.receiveShadow=true;
    island.add(rim);
  }
  const canvas=document.createElement('canvas');
  canvas.width=2048;canvas.height=768;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#bc8759';ctx.fillRect(0,0,2048,768);
  for(let j=0;j<74000;j++){
    ctx.fillStyle=j%2?'#62331830':'#ffdd9938';
    ctx.fillRect(j*157.71%2048,Math.sin(j*8.1)*384+384,1+j%8,1+j%5);
  }
  ctx.font='bold 140px "KaiTi","Noto Serif CJK SC",serif';
  ctx.textAlign='center';ctx.fillStyle='#9d2323';
  [...'智慧广场'].forEach((ch,i)=>ctx.fillText(ch,1024,202+145*i));
  const skin=new T.CanvasTexture(canvas);skin.colorSpace=T.SRGBColorSpace;
  const vertices=[],uv=[],index=[];
  const tiers=[[0,1.05,.04],[.5,1.01,0],[1.53,.74,-.03],[2.02,.52,.03],[2.26,.24,.01],[2.32,0,.11]];
  tiers.forEach(([y,r,shift],j)=>{
    for(let i=0;i<=32;i++){
      const a=(i/16-1)*Math.PI,k=vertices.length/3;
      const radius=r*(1+.041*Math.cos(5*a+j)+.032*Math.sin(9*a-j));
      vertices.push(Math.sin(a)*radius+shift,y+.042*r*Math.cos(3*a+j),Math.cos(a)*radius*.72);
      uv.push(i/32,y/2.32);
      if(j&&i)index.push(k-34,k-33,k,k-34,k,k-1);
    }
  });
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(index);geo.computeVertexNormals();
  const rock=new T.Mesh(geo,new T.MeshStandardMaterial({map:skin,bumpMap:skin,bumpScale:.012,roughness:.88}));
  rock.position.set(1.32,.34,.31);rock.castShadow=rock.receiveShadow=true;
  island.add(rock);
  const ring=[];
  for(let i=0;i<=40;i++){
    const a=i*Math.PI/20,u=3.68*Math.cos(a),v=1.98*Math.sin(a);
    ring.push([x+u*Math.cos(.23)+v*Math.sin(.23),z-u*Math.sin(.23)+v*Math.cos(.23)]);
  }
  obstacles.push([ring]);
}
