import {ringBounds} from './geo.js';
import * as T from 'three';
import {texture} from './indoor-kit.js';

const V=(x,y,z)=>new T.Vector3(x,y,z);
const tau=2*Math.PI;
const radial=(a,r,y)=>V(Math.cos(a)*r,y,Math.sin(a)*r);
export const seeded=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

// Six tiles: leafy spray, pinnate frond, fissured bark, palm rings, grass and distant crown.
function atlas(){
  return texture('garden-atlas',1536,1024,c=>{
    const rnd=seeded(958);
    for(let tile=0;tile<6;tile++){
      c.save();c.translate(tile%3*512,Math.floor(tile/3)*512);
      c.beginPath();c.rect(0,0,512,512);c.clip();
      if(tile===2||tile===3){
        c.fillStyle=tile===2?'#887863':'#aa967b';c.fillRect(0,0,512,512);
        for(let i=0;i<7000;i++){
          c.fillStyle=i%2?'#392c2244':'#f4e8ca31';
          c.fillRect(512*rnd(),512*rnd(),1+rnd()*6,1+rnd()*(tile===2?87:19));
        }
        if(tile===3)for(let i=0;i<16;i++){
          c.fillStyle='#493d2ba6';c.fillRect(0,i*32,512,5);
          c.fillStyle='#e3cfa2';c.fillRect(0,i*32+5,512,3);
        }
      }else if(tile===1||tile===4){
        for(let i=0;i<100;i++){
          const d=i/100,side=i%2?1:-1,grass=tile===4;
          const x=grass?40+rnd()*430:256,y=grass?510:488-d*469;
          const l=grass?rnd()*113:Math.sin(d*Math.PI)**.55*(168+45*rnd());
          const h=grass?105+330*rnd():43+95*d;
          c.fillStyle=['#aac268','#85a44b','#587a36','#628843'][i%4];
          c.beginPath();c.moveTo(x,y);
          c.quadraticCurveTo(x+side*l*.54,y-h*.94,x+side*l,y-h*.72);
          c.quadraticCurveTo(x+side*l*.54,y-h*.83+10,x+(grass?10:0),y+12);c.fill();
        }
        if(tile===1){c.fillStyle='#b3ac60';c.fillRect(252,12,8,500)}
      }else{
        const far=tile===5;
        for(let k=0;k<(far?130:36);k++){
          const a=k*2.4,r=Math.sqrt(rnd())*189,x=256+r*Math.cos(a),y=244+r*Math.sin(a);
          c.strokeStyle=far?'#44592c':'#5b532e';c.lineWidth=3;
          c.beginPath();c.moveTo(256,far?307:479);c.quadraticCurveTo(246,300,x,y);c.stroke();
          for(let j=0;j<31;j++){
            const t=rnd()*tau,b=Math.sqrt(rnd())*56;
            const u=x+Math.cos(t)*b,v=y+Math.sin(t)*b;
            const light=19+rnd()*17+(490-v)*.026;
            c.fillStyle='hsl('+(83+rnd()*32)+', '+(29+28*rnd())+'%, '+light+'%)';
            c.beginPath();c.ellipse(u,v,5+5*rnd(),8+10*rnd(),t+1,0,tau);c.fill();
          }
        }
      }
      c.restore();
    }
  });
}

const models=new Map();
let material;
function plant(kind,variant,far){
  const key=kind+variant+far;
  if(models.has(key))return models.get(key);
  const rnd=seeded(214+variant*138);
  const pos=[],uv=[],colors=[],idx=[];
  function patch(tile,a,b,c,d,light,v=0,w=1){
    const j=pos.length/3;
    for(const p of [a,b,c,d]){
      pos.push(p.x,p.y,p.z);
      const ao=light*(.67+.33*Math.min(1,Math.max(0,p.y)*1.5));
      colors.push(ao,ao,ao);
    }
    for(const [x,y] of [[0,v],[1,v],[1,w],[0,w]])
      uv.push((tile%3+.005+.99*x)/3,1-(Math.floor(tile/3)+.995-.99*y)/2);
    idx.push(j,j+1,j+2,j,j+2,j+3);
  }
  function spray(tile,base,angle,width,height,lean,light){
    const dx=radial(angle+Math.PI/2,width/2,0);
    const tip=base.clone().add(radial(angle,lean,height));
    patch(tile,base.clone().sub(dx),base.clone().add(dx),tip.clone().add(dx),tip.sub(dx),light);
  }
  function wood(a,b,r,s,palm=false){
    const n=far?3:r>.14?7:4;
    const axis=b.clone().sub(a).normalize(),u=axis.clone().cross(V(0,0,1)).normalize(),v=axis.clone().cross(u);
    const dir=i=>u.clone().multiplyScalar(Math.cos(i*tau/n)).addScaledVector(v,Math.sin(i*tau/n));
    for(let i=0;i<n;i++){
      const l=dir(i),h=dir(i+1);
      patch(palm?3:2,a.clone().addScaledVector(l,r),a.clone().addScaledVector(h,r),
        b.clone().addScaledVector(h,s),b.clone().addScaledVector(l,s),.66+.28*l.y+.19*l.x);
    }
  }
  if(kind==='grass'||kind==='bush'){
    for(let i=0;i<(far?3:9);i++){
      const a=i*2.4;
      spray(kind==='grass'?4:5,radial(a,.075,0),a,.9,.85+rnd()*.27,rnd()*.48,.66+rnd()*.42);
    }
  }else if(kind==='palm'){
    const at=t=>V((variant?1:-1)*.48*Math.sin(t*2.4),7.4*t,.29*t*t);
    const n=far?2:6;
    for(let i=0;i<n;i++)wood(at(i/n),at((i+1)/n),i?.2:.33,.2,true);
    for(let i=0;i<(far?11:20);i++){
      const a=i*2.4,age=(i%5)/4,len=2.05+age*1.62+rnd()*.56;
      const m=far?3:7;
      const edge=(j,s)=>{
        const t=j/m;
        return at(1).add(radial(a,t*len,t*(3.5-age*1.3)-t*t*(1.26+age*2.5)))
          .add(radial(a+Math.PI/2,s*(.55+.23*age),s*.16*Math.sin(a)));
      };
      for(let j=0;j<m;j++)patch(1,edge(j,-1),edge(j,1),edge(j+1,1),edge(j+1,-1),.93-age*.55,j/m,(j+1)/m);
    }
  }else{
    const mid=V(.12*variant,2.43,-.09),fork=V(.23-.19*variant,3.37,.12);
    wood(V(0,-.22,0),mid,.32,.195);
    wood(mid,fork,.2,.16);
    if(!far)for(let j=0;j<5;j++){
      const a=j*2.4;
      wood(radial(a,.14,.38),radial(a,.48+rnd()*.26,-.09),.115,.024);
    }
    if(far){
      for(let i=0;i<3;i++)spray(5,V(0,2.42,0),i*1.047,7.1,5.8,0,.86);
      spray(5,V(-3.3,5.8,0),0,6.7,.3,6.6,1);
    }else{
      for(let j=0;j<10;j++){
        const a=2.4*j+rnd()*.29,t=j/10,reach=(2.68-1.75*t)*(.78+.35*rnd());
        const joint=radial(a+.48*rnd()-.24,reach*(.34+.33*rnd()),3.47+2.17*t+.51*rnd()),start=j<3?mid:fork;
        wood(start,joint,.088,.056);
        for(const side of [-1,1]){
          const angle=a+side*(.24+rnd()*.44);
          const end=radial(angle,reach,3.88+2.6*t+rnd()*.55);
          wood(joint,end,.056,.014);
          for(let k=0;k<3;k++){
            const base=end.clone().lerp(joint,.28);
            spray(0,base,angle+k*2.14,2.15+rnd(),.63+rnd()*1.78,1.04+rnd()*.73,.39+.65*t+.29*rnd());
          }
        }
      }
    }
  }
  const g=new T.BufferGeometry();
  for(const [name,data,n] of [['position',pos,3],['uv',uv,2],['color',colors,3]])
    g.setAttribute(name,new T.Float32BufferAttribute(data,n));
  g.setIndex(idx);g.computeVertexNormals();models.set(key,g);return g;
}

export function garden(){
  const cells=new Map();
  function add(kind,x,y,z,w,h,d,tint,yaw){
    const rnd=seeded(Math.floor(x*17631+z*32091));
    const variant=Math.floor(rnd()*(kind==='tree'?3:2));
    const size=Math.abs(x)>490||Math.abs(z)>365?320:112;
    const u=(Math.floor(x/size)+.5)*size,v=(Math.floor(z/size)+.5)*size;
    const id=u+':'+v;
    if(!cells.has(id))cells.set(id,{u,v,size,rows:[]});
    const mat=new T.Matrix4().makeRotationY(yaw??rnd()*tau);
    mat.scale(V(w,h,d));mat.setPosition(x-u,y,z-v);
    const color=new T.Color(tint).multiplyScalar(.86+.25*rnd());
    cells.get(id).rows.push({mat,color,kind,variant});
  }
  function tree(x,y,z,size=1,palm=false,spread=size){
    const tone=seeded(Math.floor(98451*x+71299*z))();
    add(palm?'palm':'tree',x,y,z,spread,size,spread,tone<.32?0xccebea:tone<.69?0xfffbd6:0xf1ffee);
  }
  function bush(x,y,z,w,h,d,color,yaw=0){
    const c=new T.Color(color);
    add('bush',x,y-h*.52,z,w,h,d,c.r>c.g?0xff413a:0xfff9cf,yaw);
  }
  function finish(group){
    if(!cells.size)return;
    material??=new T.MeshLambertMaterial({emissive:0x101605,map:atlas(),side:T.DoubleSide,alphaTest:.37,vertexColors:true});
    for(const {u,v,size,rows} of cells.values()){
      const lod=new T.LOD();lod.position.set(u,0,v);lod.name='绿化分区';
      for(const far of size>200?[true]:[false,true]){
        const bucket=new T.Group(),sets=new Map();
        for(const row of rows){
          if(far&&row.kind==='grass')continue;
          const geo=plant(row.kind,far?0:row.variant,far);
          if(!sets.has(geo))sets.set(geo,[]);
          sets.get(geo).push(row);
        }
        for(const [geo,list] of sets){
          const m=new T.InstancedMesh(geo,material,list.length);
          m.castShadow=!far&&['tree','palm','bush'].includes(list[0].kind);
          m.receiveShadow=m.castShadow;
          m.name='植被 · '+list[0].kind;
          list.forEach(({mat,color},i)=>{m.setMatrixAt(i,mat);m.setColorAt(i,color)});
          bucket.add(m);
        }
        lod.addLevel(bucket,far&&size<200?size*1.17:0,.1);
      }
      // Pin the lightweight canopy in overview, never the empty culling tier.
      lod.userData.overviewLevel=lod.levels.length-1;
      lod.addLevel(new T.Group(),size>200?1400:1060);
      group.add(lod);
    }
    cells.clear();
  }
  return {tree,bush,finish,grass:(x,y,z)=>add('grass',x,y,z,.66,.27,.66,0xfff9d9)};
}

// Tile on a world-space grid. Vertex tint carries the slow colour variation.
let lawn;
export function turf(geometry){
  const p=geometry.attributes.position,uv=new Float32Array(p.count*2),tones=new Float32Array(p.count*3);
  const tint=geometry.attributes.color;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    uv[2*i]=x/5;uv[2*i+1]=z/5;
    const a=.92+.06*Math.sin(x*.32+z*.18)+.05*Math.cos(x*.07-z*.24);
    tones[3*i]=a*(tint?.getX(i)??.39);
    tones[3*i+1]=a*(tint?.getY(i)??.55);
    tones[3*i+2]=a*(tint?.getZ(i)??.19);
  }
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
  geometry.setAttribute('color',new T.BufferAttribute(tones,3));
  if(!lawn){
    const map=texture('lawn',512,512,c=>{
      const rnd=seeded(731);
      c.fillStyle='#c1ceae';c.fillRect(0,0,512,512);
      for(let i=0;i<79000;i++){
        const x=rnd()*512,y=rnd()*512;
        c.strokeStyle=['#6b854644','#fef6c632','#a4aa6b51','#63764a33'][i%4];
        c.lineWidth=.55+rnd()*1.42;
        c.beginPath();c.moveTo(x,y);c.lineTo(x+6*rnd()-3,y-rnd()*7);c.stroke();
      }
    });
    map.wrapS=map.wrapT=T.RepeatWrapping;
    lawn=new T.MeshStandardMaterial({vertexColors:true,map,bumpMap:map,bumpScale:.013,roughness:.97});
  }
  return lawn;
}

// Trim only the width normal to nearby walls, once when placing the campus.
// Keep the root, height, instance batches and LOD switching distances intact.
export function fitCanopies(group,items){
  const walls=items.flatMap(item=>(item.footprints??[]).flatMap(rings=>
    rings.map(ring=>({ring,...ringBounds(ring)}))));
  const matrix=new T.Matrix4(),world=new T.Matrix4(),inverse=new T.Matrix4();
  const radii=new Map();
  group.traverse(mesh=>{
    if(!mesh.isInstancedMesh||!['植被 · tree','植被 · palm'].includes(mesh.name))return;
    mesh.updateWorldMatrix(true,false);
    inverse.copy(mesh.matrixWorld).invert();
    const geo=mesh.geometry;
    if(!radii.has(geo)){
      const pos=geo.attributes.position;
      let r=0;
      for(let i=0;i<pos.count;i++)r=Math.max(r,Math.hypot(pos.getX(i),pos.getZ(i)));
      radii.set(geo,r);
    }
    const radius=radii.get(geo);
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      world.multiplyMatrices(mesh.matrixWorld,matrix);
      const e=world.elements,x=e[12],z=e[14];
      const rx=radius*Math.hypot(e[0],e[8]),rz=radius*Math.hypot(e[2],e[10]);
      let sx=1,sz=1;
      for(const wall of walls){
        if(x+rx+1<wall.minX||x-rx-1>wall.maxX||z+rz+1<wall.minZ||z-rz-1>wall.maxZ)continue;
        const {ring}=wall;
        for(let j=1;j<ring.length;j++){
          const [a,b]=ring[j-1],[c,d]=ring[j];
          const dx=Math.max(Math.min(a,c)-x,x-Math.max(a,c),0);
          const dz=Math.max(Math.min(b,d)-z,z-Math.max(b,d),0);
          if(dx>rx+.65||dz>rz+.65)continue;
          if(dx/rx>dz/rz)sx=Math.min(sx,Math.max(.05,dx-.65)/rx);
          else sz=Math.min(sz,Math.max(.05,dz-.65)/rz);
        }
      }
      if(sx===1&&sz===1)continue;
      e[0]*=sx;e[8]*=sx;e[2]*=sz;e[10]*=sz;
      mesh.setMatrixAt(i,matrix.multiplyMatrices(inverse,world));
    }
  });
}
