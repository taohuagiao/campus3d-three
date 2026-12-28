import { gait } from './gait.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { profile } from './character-profile.js';

const scale=160,ground=297,chin=159;
const smooth=T.MathUtils.smoothstep;
const tau=Math.PI*2;

// A patch runs left to right around the model and from crown to hem.
// The same grid supports closed rings and open, tapered hair locks.
function surface(parent,material,cols,rows,sample,wrap=false){
  const p=[],uv=[],colors=[],indices=[];
  const count=wrap?cols:cols+1;
  for(let i=0;i<=rows;i++)for(let j=0;j<count;j++){
    const [x,y,z,tint,u=0,v=0]=sample(j/cols,i/rows);
    p.push(x,y,z);uv.push(u,v);
    if(tint)tint.toArray(colors,colors.length);
    if(i && j<cols){
      const a=i*count+j,b=i*count+(j+1)%count;
      indices.push(a-count,a,b,b,b-count,a-count);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
  if(colors.length)geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  if(material.map)geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,material);
  parent.add(mesh);
  return mesh;
}

// Pixels in the supplied front and left profiles. The side-view depth
// axis passes through x=400. The face pivots just below the jaw.
const cheeks=profile([
  [72,2,395,399],[88,25,368,420],[104,30,365,427],[118,30,366,429],
  [125,29,365,427],[131,27,364,424],[139,24,368,417],[146,18,370,406],
  [151,12,373,391],[155,7,375,386],[159,.1,380,380.2]
]);
const hairline=profile([
  [63,.1,399.9,400.1],[64,8,395,406],[68,19,380,418],[76,27,368,430],
  [90,34,360,437],[104,38,358,441],[118,40,364,441],[130,39,368,439],
  [140,35,370,432],[150,28,373,422],[158,20,379,417],[162,16,388,412]
]);
const chest=profile([
  [139,9,394,408],[151,16,387,417],[163,21,377,425],[185,31,368,434],
  [211,39,362,438],[234,40.5,361,439],[253,37,366,437],
  [271,30,374,433],[282,23,383,436],[288,15,392,431],[292,.2,409,409.4]
]);

function buildHead(head){
  const face=new T.MeshStandardMaterial({color:0xffddd2,roughness:.88});
  if(typeof globalThis.document?.createElementNS==='function'){
    const map=new T.TextureLoader().load('./characters/tomori.png');
    map.colorSpace=T.SRGBColorSpace;
    face.map=face.emissiveMap=map;
    face.color.set(0x5a5a5a);
    face.emissive.set(0xf2f2f2);
  }
  const skin=new T.MeshStandardMaterial({color:0xffd5c8,roughness:.86});
  surface(head,face,112,84,(u,t)=>{
    const v=72+87*t,a=u*tau,[w,left,right]=cheeks(v);
    const x=w*Math.sin(a),front=Math.cos(a);
    const nose=1.5*Math.exp(-((x/3.6)**2+((v-131)/2.4)**2))*Math.max(0,front);
    const z=400-(left+right)/2+front*(right-left)/2+nose;
    return [x,chin-v,z,null,(99+x*1.87)/623,1-(254+(v-chin)*1.885)/351];
  },true);
  const inner=new T.MeshStandardMaterial({color:0xd49c94});
  const pearl=new T.MeshStandardMaterial({color:0xfff5ed,emissive:0x99908a});
  const sphere=new T.SphereGeometry(1,28,20);
  for(const s of [-1,1]){
    for(const [mat,x,y,z,w,h,d] of [[skin,32,128,-4,5,8,6],[inner,36,128,-3,1.7,5,3.9],[pearl,34,137,0,1.15,1.15,1.15]]){
      const mesh=new T.Mesh(sphere,mat);
      mesh.position.set(s*x,chin-y,z);
      mesh.scale.set(w,h,d);head.add(mesh);
    }
  }
  // Raised helix follows the concha at the break in the side locks.
  for(const s of [-1,1]){
    const ear=new T.Mesh(new T.TorusGeometry(5,1.02,10,40),skin);
    ear.rotation.y=s*Math.PI/2;
    ear.position.set(s*35.9,31,-3.6);
    ear.scale.y=1.26;head.add(ear);
  }
  const locks=new T.Group();
  const hair=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.66});
  const dark=new T.Color(0x241c22),light=new T.Color(0x685c60);
  function lockPoint(a,v,lift=0){
    const [w,left,right]=hairline(v),c=Math.cos(a);
    const ear=Math.exp(-(((v-131)/13)**2+((c+.09)/.185)**2));
    const x=(w+lift-9*ear)*Math.sin(a);
    const z=400-(left+right)/2+c*((right-left)/2+lift)-4*ear;
    const shine=Math.exp(-(((v-85-1.2*Math.cos(18*a))/2.35)**2))*.37;
    const tint=dark.clone().lerp(light,.16+.8*(1-smooth(v,70,154))+shine)
      .multiplyScalar(.91+.074*Math.cos(33*a)+.04*Math.cos(58*a+v*.012));
    return [x,chin-v,z,tint];
  }
  // Bob foundation with an opening around the eyes, jaw and ears.
  surface(locks,hair,144,72,(u,t)=>{
    const a=u*tau,edge=smooth(Math.cos(a),.4,.705);
    const bottom=149-54*edge+1.7*Math.sin(25*a)+1.6*Math.sin(17*a);
    return lockPoint(a,63+(bottom-63)*t*t,-.55);
  },true);
  // Main locks curve inward below the cheek. Fine outer flyaways are
  // separate ribbons so their silhouette survives a turn to the side.
  for(let j=0;j<35;j++){
    const angle=.94+j*(tau-1.88)/34,side=Math.sign(Math.sin(angle));
    const end=152+4*Math.cos(j*2.37)+3*Math.sin(j*4.32);
    surface(locks,hair,8,38,(u,t)=>{
      const v=65+(end-65)*t;
      const taper=1-.999*smooth(t,.878,1);
      const a=angle+.068*side*Math.sin(t*3.6)-.072*side*t*t+(u-.5)*.218*taper;
      const result=lockPoint(a,v,.36+1.9*Math.sin(Math.PI*u)*Math.sin(Math.PI*t*.92)+2*t**5);
      result[3].multiplyScalar(.68+.35*Math.sin(Math.PI*u)+.115*Math.sin(j*23));
      return result;
    });
  }
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      const end=[140,152,154][j];
      surface(locks,hair,7,42,(u,t)=>{
        const a=s*([1.36,1.24,.93][j]-.12*t*t)+(u-.5)*[.048,.075,.17][j]*(1-t**4);
        return lockPoint(a,74+(end-74)*t,[6,4,3][j]*Math.sin(t*1.87)**3+Math.sin(u*Math.PI));
      });
    }
  }
  // Individual asymmetric fringe tips lie in front of the textured brow.
  for(const [base,tip,width,end] of [[-.73,-.79,.29,119],[-.53,-.61,.27,108],[-.31,-.43,.25,104],
    [-.135,.028,.34,116],[.167,.15,.24,113],[.36,.272,.25,109],[.58,.69,.31,111],[.77,.88,.29,125]]){
    surface(locks,hair,12,40,(u,t)=>{
      const a=T.MathUtils.lerp(base,tip,t*t)+(u-.5)*width*(1-.999*smooth(t,.58,1));
      return lockPoint(a,65+(end-65)*t,1.3*Math.sin(Math.PI*u)*Math.sin(Math.PI*t)+.3);
    });
  }
  // The locks share one material and pivot. Batch them for walk mode.
  const bob=new T.Mesh(mergeGeometries(locks.children.map(lock=>lock.geometry)),hair);
  bob.name='Bob';
  head.add(bob);
}

export function buildTomori(){
  const root=new T.Group(),body=new T.Group(),head=new T.Group();
  root.name='高松灯';
  root.add(body);body.add(head);
  body.position.y=.12;head.position.y=(ground-chin)/scale-.12;
  head.scale.setScalar(1/scale);
  buildHead(head);
  const black=new T.Color(0x29282b),ivory=new T.Color(0xfff1e3);
  const plumage=new T.MeshStandardMaterial({vertexColors:true,roughness:.9});
  surface(body,plumage,96,96,(u,t)=>{
    const a=u*tau,v=139+t*153,[w,left,right]=chest(v);
    const border=.56-.84*smooth(v,170,279);
    const tint=black.clone().lerp(ivory,smooth(Math.cos(a),border-.065,border+.065));
    tint.multiplyScalar(.77+.23*smooth(v,153,174)-.27*smooth(v,254,291));
    return [w*Math.sin(a)/scale,(ground-v)/scale-.12,(400-(left+right)/2+Math.cos(a)*(right-left)/2)/scale,tint];
  },true);
  const limbs=[];
  const wingProfile=profile([[0,2,4,0],[.16,7,11,-1],[.42,7,15,-6],[.71,5,13,-16],[.9,3,7,-27],[1,.1,.1,-33]]);
  for(const s of [-1,1]){
    const wing=new T.Group();
    wing.position.set(s*.082,(ground-153)/scale-.12,0);
    body.add(wing);
    surface(wing,plumage,40,48,(u,t)=>{
      const [w,d,z]=wingProfile(t),a=u*tau;
      return [(Math.sin(a)*w+s*(3*t*t+1.6*Math.sin(Math.PI*t)))/scale,-t*.641,(z+Math.cos(a)*d)/scale,black];
    },true);
    const foot=new T.Group();root.add(foot);
    const russet=new T.Color(0xa44c1c),tip=new T.Color(0x542309);
    const pad=new T.Mesh(new T.SphereGeometry(1,32,18),new T.MeshStandardMaterial({color:0x8b411a}));
    pad.scale.set(.066,.05,.092);
    pad.position.set(0,-.008,.045);
    foot.add(pad);
    for(let j=-1;j<=1;j++){
      const toe=surface(foot,plumage,28,26,(u,t)=>{
        const a=u*tau,r=Math.sin(t*Math.PI)**.72;
        const x=Math.sin(a)*r*7.6,y=11-21*t,z=2+39*t*t+Math.cos(a)*r*13;
        return [x/scale,y/scale,z/scale,russet.clone().lerp(tip,smooth(t,.67,1))];
      },true);
      toe.rotation.y=j*.415;
    }
    limbs.push({wing,foot,s});
  }
  function pose(time,stride,{pace=0,run=0,lean=0,landing=0}={},jump=0,laugh=0){
    const {air,travel,transfer,rise,ground}=gait(stride,pace,jump);
    const breath=Math.sin(time*2.35)*(1-pace);
    const chuckle=laugh*Math.sin(time*13.2)*(.65+.35*Math.sin(time*3));
    body.position.set(-.035*transfer,.12+.012*rise+.004*breath-.021*landing+.006*chuckle,0);
    body.rotation.set(.038*ground+.05*run+.067*laugh+.034*chuckle,.052*travel,.065*transfer-.08*lean);
    head.rotation.set(-.075*laugh+.015*breath-.018*chuckle,
      .065*Math.sin(time*1.35)*(1-pace)-.04*travel,-.038*transfer+.017*chuckle);
    for(const {wing,foot,s} of limbs){
      const lift=s*transfer>0?rise:0;
      const swing=s*(travel-.16*transfer);
      wing.rotation.set((.19+.09*run)*swing-.1*air,0,
        s*(.459+.46*air+.076*run+.105*laugh+.036*chuckle+.013*breath));
      // Keep the heel tucked underneath the body, even on a running stride.
      foot.position.set(s*.129,.0625+(.044+.021*run)*lift+.018*air,-.018+s*(.09+.029*run)*travel);
      foot.rotation.set(-.12*s*travel-.13*air+.12*lift,s*.22,0);
    }
  }
  pose(0,0);
  return {root,pose};
}
