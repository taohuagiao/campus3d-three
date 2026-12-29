import { gait } from './gait.js';
import * as T from 'three';
import { dragonSkin, faceFront } from './dragon-skin.js';

export const DRAGON_SCALE=.94;

export function buildMilkDragon(){
  const root=new T.Group();root.name='奶龙';
  const sphere=new T.SphereGeometry(1,32,24),materials=new Map();
  const skin=new T.MeshPhysicalMaterial({
    vertexColors:true,roughness:.82,sheen:.31,sheenColor:0xffe4a6,sheenRoughness:.88
  });
  function group(parent,x,y,z){
    const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
  }
  function oval(parent,color,x,y,z,w,h,d){
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:.7}));
    const mesh=new T.Mesh(sphere,materials.get(color));
    parent.add(mesh);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);return mesh;
  }
  function bone(parent,name,x,y,z){
    const b=new T.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);return b;
  }
  const claw=0x633511;
  const torso=bone(root,'Spine',0,.43,0);
  const head=bone(torso,'Head',0,.65,0);
  for(const [y,z,r] of [[1.526,-.157,.043],[1.419,-.27,.06],[1.286,-.307,.051]]){
    const spot=oval(head,0x241c17,0,y-1.08,z,r,r,.042);
    spot.name='后脑斑点';
  }
  const tail=bone(torso,'Tail',0,-.11,-.27);
  // Taper the two dorsal scutes into the tail, then cap the tip.
  const scute=new T.LatheGeometry([[0,-.016],[.023,-.012],[.023,.001],
    [.019,.014],[.013,.023],[.007,.027],[0,.028]].map(([x,y])=>new T.Vector2(x,y)),28);
  const ochre=new T.MeshStandardMaterial({color:0x98601b,roughness:.74});
  for(const [z,y] of [[-.382,.282],[-.47,.254]]){
    const spine=new T.Mesh(scute,ochre);
    spine.position.set(0,y-.32,z+.27);
    spine.rotation.x=-.27;
    tail.add(spine);
  }
  oval(tail,0x824912,0,-.098,-.289,.027,.026,.028);
  const mouthY=1.095,mouthZ=faceFront(0,mouthY);
  const smile=new T.CatmullRomCurve3(Array.from({length:17},(_,i)=>{
    const u=i/8-1,x=.141*u,y=mouthY+.017*u*u;
    return new T.Vector3(x,y-1.08,faceFront(x,y)+.001);
  }));
  const neutral=new T.Mesh(new T.TubeGeometry(smile,48,.0032,10),new T.MeshStandardMaterial({color:0xb97b13}));
  head.add(neutral);
  const grin=group(head,0,mouthY-1.08,mouthZ);
  grin.name='搞怪表情';
  // A rounded aperture follows the protruding muzzle, with the tongue pivot
  // recessed at its base so the tip can wag freely outside the face.
  const opening=new T.PlaneGeometry(1,1,40,10);
  const vertices=opening.attributes.position;
  const smileShape=vertices.clone();
  for(let i=0;i<vertices.count;i++){
    const u=vertices.getX(i)*2,v=vertices.getY(i)*2;
    const x=.178*u,y=.05*v*Math.sqrt(1-u**6)-.007*u*u;
    const z=.006+faceFront(x,mouthY+y)-mouthZ;
    vertices.setXYZ(i,x,y,z);
    const smileY=.048*v*Math.sqrt(1-u*u)+.042*u*u;
    smileShape.setXYZ(i,x,smileY,.009+faceFront(x,mouthY+smileY)-mouthZ);
  }
  opening.morphAttributes.position=[smileShape];
  opening.computeVertexNormals();
  const mouth=new T.Mesh(opening,new T.MeshStandardMaterial({color:0x52171b,roughness:.85}));
  grin.add(mouth);
  const tongue=group(grin,0,-.013,.005);
  tongue.name='舌头';
  oval(tongue,0xff949c,0,0,.081,.133,.034,.145);
  // Colour the domed iris in polar coordinates, with a dark limbal ring,
  // fine radial fibres and a single continuous pupil surface.
  const lens=new T.SphereGeometry(1,80,56);
  const points=lens.attributes.position,tones=[];
  const ink=new T.Color(0x010602),green=new T.Color(0x537722),rim=new T.Color(0x192c0d);
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i),r=Math.hypot(x,y),a=Math.atan2(y,x);
    const fibre=.12*Math.cos(27*a)+.14*Math.sin(19*a+2*r);
    const tint=green.clone().multiplyScalar(.74-.49*y+fibre);
    tint.lerp(rim,T.MathUtils.smoothstep(r,.85,.985));
    tint.lerp(ink,1-T.MathUtils.smoothstep(r,.714,.761)).toArray(tones,tones.length);
  }
  lens.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  const glass=new T.MeshStandardMaterial({vertexColors:true,roughness:.46});
  const iris=[];
  const eyes=[],legs=[],arms=[];
  for(const s of [-1,1]){
    const eye=group(head,s*.178,.197,faceFront(.178,1.28)-.033);eyes.push(eye);
    eye.rotation.order='YXZ';eye.rotation.y=s*.412;eye.rotation.x=-.19;
    oval(eye,0xffedc0,0,0,0,.089,.08,.035);
    const pupil=group(eye,0,0,0);iris.push(pupil);
    const lensMesh=new T.Mesh(lens,glass);
    lensMesh.position.set(-s*.018,-.003,.025);
    lensMesh.scale.set(.062,.069,.021);
    pupil.add(lensMesh);
    const glint=oval(pupil,0xffffff,.013-s*.018,.001,.048,.007,.007,.004);
    glint.material.emissive.set(0xffffff);
    oval(pupil,0xf7ffd6,-.017-s*.018,-.016,.046,.0025,.0025,.003);
    const arm=bone(torso,'Arm'+s,s*.32,.36,0);arms.push(arm);
    const leg=bone(root,'Leg'+s,s*.243,.256,0);legs.push(leg);
    for(let j=-1;j<=1;j++){
      oval(arm,claw,s*(.183-.031*j),-.384+.022*Math.abs(j),-.087+j*.074,.019,.025,.022);
      oval(leg,claw,j*.087,-.231,.173-.035*Math.abs(j),.033-.006*Math.abs(j),.028,.035).rotation.y=j*.32;
    }
  }
  const body=new T.SkinnedMesh(dragonSkin(),skin);
  root.add(body);root.updateMatrixWorld(true);
  body.bind(new T.Skeleton([torso,head,tail,...arms,...legs]));
  root.scale.setScalar(DRAGON_SCALE);
  const shadow=new T.Mesh(new T.CircleGeometry(.415,48),new T.MeshBasicMaterial({color:0x39291e,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  function pose(time,stride,{pace=0,run=0,lean=0,landing=0}={},jump=0,goofy=false,action=0){
    const sin=Math.sin,cos=Math.cos;
    const {air,ground,travel,transfer,rise}=gait(stride,pace,jump);
    const funny=goofy?1:0,open=Math.max(funny,action);
    const laugh=action*(.68*sin(time*14)+.32*sin(time*18));
    const idle=1-pace,breathe=sin(time*2.4)*idle;
    const look=idle*(.094*sin(time*1.45)+.038*sin(time*2.85));
    torso.position.set(-.021*transfer,.43+.007*breathe+(.012+.013*run)*rise-.029*landing+.01*laugh,0);
    torso.scale.set(1+.018*landing,1+.007*breathe-.033*landing,1+.018*landing);
    torso.rotation.set(.036*ground+.056*run-.03*air+.06*action+.037*laugh,
      .049*travel,.048*transfer-.095*lean+.018*laugh);
    head.rotation.set(.021*breathe-.044*run-.06*air-.075*action-.028*laugh-.065*funny,
      look-.039*travel+.13*lean,-.026*transfer+.025*idle*sin(time*1.6)-.125*funny);
    neutral.visible=open<.09;
    grin.visible=!neutral.visible;
    mouth.morphTargetInfluences[0]=1-funny;
    grin.scale.y=open*(1+.13*laugh);
    tongue.position.y=goofy?-.013:-.029;
    tongue.scale.x=goofy?1:.72;
    tongue.scale.y=goofy?1:.55;
    tongue.rotation.set(.31+.042*sin(time*4)+.07*laugh,.055*sin(time*3),0);
    tongue.scale.z=goofy?.84+.06*sin(time*3):.13*action;
    // Let the tip trail the hips instead of whipping on every footfall.
    tail.rotation.y=.132*sin(time*2.1)*idle+.5*ground*sin(stride-.46)-.21*lean;
    tail.rotation.x=.054*breathe+.125*rise+.18*air-.09*landing;
    for(let i=0;i<2;i++){
      const s=2*i-1,blink=(time%5.6)-3.55;
      eyes[i].scale.y=(1-.95*(Math.exp(-((blink/.065)**2))+Math.exp(-(((blink+2.7)/.078)**2))))*(1-.51*action-.12*laugh);
      iris[i].position.set(.009*funny,.028*funny,.004*funny);
      iris[i].scale.set(1-.27*funny,1-.39*funny,1-.29*funny);
      iris[i].rotation.x=-.31*funny;
      const lift=s*transfer>0?rise:0;
      const swing=s*travel;
      const roll=-.11*swing+.074*lift;
      legs[i].rotation.x=roll+s*.28*air;
      legs[i].position.z=(.083+.038*run)*swing;
      legs[i].position.y=.256+(.051+.026*run)*lift+.046*air
        +.183*Math.abs(sin(roll))-.256*(1-cos(roll));
      arms[i].rotation.set(s*(.32+.15*run)*(travel-.15*transfer)+.038*idle*sin(time*2.1)-.12*action,
        -.035*s*breathe,s*(-.135+.012*breathe+.082*run+.55*air+.14*action+.025*laugh));
    }
  }
  pose(0,0);return {root,pose,shadow};
}
