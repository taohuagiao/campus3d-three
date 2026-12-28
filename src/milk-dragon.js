import * as T from 'three';
import { dragonSkin } from './dragon-skin.js';

export function buildMilkDragon(){
  const root=new T.Group();root.name='奶龙';
  const sphere=new T.SphereGeometry(1,28,20),materials=new Map();
  const skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.76});
  function group(parent,x,y,z){
    const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g;
  }
  function oval(parent,color,x,y,z,w,h,d){
    if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color,roughness:color===0x171319?.23:.72}));
    const mesh=new T.Mesh(sphere,materials.get(color));
    parent.add(mesh);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);return mesh;
  }
  function bone(parent,name,x,y,z){
    const b=new T.Bone();b.name=name;b.position.set(x,y,z);parent.add(b);return b;
  }
  const claw=0x653521;
  const torso=bone(root,'Spine',0,.43,0);
  const head=bone(torso,'Head',0,.65,0);
  const tail=bone(torso,'Tail',0,-.11,-.27);
  for(const [y,z,r] of [[1.47,-.181,.046],[1.355,-.269,.062],[1.226,-.302,.045]]){
    oval(head,0x95652e,0,y-1.08,z,r,r*.97,r*1.39).rotation.x=.32;
  }
  const smile=new T.CatmullRomCurve3([new T.Vector3(-.065,-.023,.596),new T.Vector3(0,-.027,.602),new T.Vector3(.065,-.023,.596)]);
  const neutral=new T.Mesh(new T.TubeGeometry(smile,18,.0026,6),new T.MeshStandardMaterial({color:0xba7629}));
  head.add(neutral);
  const grin=group(head,0,-.025,.602);
  grin.name='搞怪表情';
  // A rounded aperture follows the protruding muzzle, with the tongue pivot
  // recessed at its base so the tip can wag freely outside the face.
  const opening=new T.PlaneGeometry(1,1,40,10);
  const vertices=opening.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const u=vertices.getX(i)*2,v=vertices.getY(i)*2;
    const x=.178*u,y=.05*v*Math.sqrt(1-u**6)-.007*u*u;
    const z=.006+.302*(Math.sqrt(1-(x/.351)**2-((y-.01)/.205)**2)-1);
    vertices.setXYZ(i,x,y,z);
  }
  opening.computeVertexNormals();
  grin.add(new T.Mesh(opening,new T.MeshStandardMaterial({color:0x52171b,roughness:.85})));
  const tongue=group(grin,0,-.013,.005);
  tongue.name='舌头';
  oval(tongue,0xff949c,0,0,.081,.133,.034,.145);
  const iris=[];
  const eyes=[],legs=[],arms=[];
  for(const s of [-1,1]){
    const eye=group(head,s*.161,.173,.481);eyes.push(eye);
    eye.rotation.order='YXZ';eye.rotation.y=s*.48;eye.rotation.x=-.25;
    oval(eye,0xfff8e9,0,0,0,.077,.07,.027);
    const pupil=group(eye,0,0,0);iris.push(pupil);
    oval(pupil,0x304425,-s*.006,0,.013,.064,.065,.029);
    oval(pupil,0x171319,-s*.007,.006,.024,.053,.054,.025);
    oval(pupil,0xffffff,.018,.023,.048,.008,.008,.006);
    const arm=bone(torso,'Arm'+s,s*.32,.36,0);arms.push(arm);
    const leg=bone(root,'Leg'+s,s*.216,.256,0);legs.push(leg);
    for(let j=-1;j<=1;j++){
      oval(arm,claw,s*.18,-.405+.018*Math.abs(j),j*.048,.018,.028,.018);
      oval(leg,claw,j*.07,-.229,.199-.031*Math.abs(j),.026,.025,.034);
    }
  }
  const body=new T.SkinnedMesh(dragonSkin(),skin);
  root.add(body);root.updateMatrixWorld(true);
  body.bind(new T.Skeleton([torso,head,tail,...arms,...legs]));
  const shadow=new T.Mesh(new T.CircleGeometry(.415,48),new T.MeshBasicMaterial({color:0x39291e,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  function pose(time,stride,{pace=0,run=0,lean=0,landing=0}={},jump=0,goofy=false,action=0){
    const sin=Math.sin,cos=Math.cos;
    const funny=goofy?1:T.MathUtils.smoothstep(action,0,.65);
    const laugh=action*(.58*sin(time*29)+.42*sin(time*21));
    const air=T.MathUtils.smoothstep(jump,0,.36);
    const breathe=sin(time*2.65),ground=pace*(1-air),idle=1-pace;
    const step=sin(stride)*ground,bounce=step*step;
    const look=idle*(.135*sin(time*1.65)+.068*sin(time*3.05));
    torso.position.y=.43+.012*breathe*idle+(.036+.027*run)*bounce-.052*landing;
    torso.scale.set(1+.047*landing,1+.012*breathe*idle-.068*landing,1+.041*landing);
    torso.rotation.set((.085+.125*run)*pace-.065*air,.096*step,.086*step-.16*lean);
    head.rotation.set(.034*breathe-.073*run-.10*air+.046*ground*sin(2*stride-.65),
      look-.089*step+.21*lean,-.053*step+.041*idle*sin(time*1.6));
    neutral.visible=funny<.15;
    grin.visible=!neutral.visible;
    grin.scale.y=funny*(1+.16*action+.12*laugh);
    tongue.rotation.set(.38+.08*sin(time*4)+.21*laugh,.09*sin(time*3)+.19*action*sin(time*13),0);
    tongue.scale.z=funny*(1+.06*sin(time*3)+.19*action+.12*laugh);
    head.rotation.z-=funny*(.19+.035*sin(time*3))+.12*action*sin(time*7);
    head.rotation.x-=.11*funny+.07*laugh;
    torso.position.y+=.026*laugh;
    torso.rotation.z+=.085*action*sin(time*7);
    tail.rotation.y=.24*sin(time*2.4)*idle+.49*ground*sin(stride-.8)-.37*lean;
    tail.rotation.x=.089*breathe+.18*bounce+.26*air-.126*landing;
    for(let i=0;i<2;i++){
      const s=2*i-1;
      const blink=(time%5.6)-3.55;
      eyes[i].scale.y=1-.95*(Math.exp(-((blink/.065)**2))+Math.exp(-(((blink+2.7)/.078)**2)));
      iris[i].position.set(.012*funny,.043*funny,.006*funny);
      iris[i].scale.set(1-.47*funny,1-.67*funny,1-.42*funny);
      iris[i].rotation.x=-.49*funny;
      const swing=s*step;
      legs[i].rotation.x=(.3+.1*run)*swing+s*.38*air;
      legs[i].position.z=-(.101+.054*run)*swing;
      legs[i].position.y=.256+(.067+.035*run)*Math.max(0,cos(stride)*s)*ground
        +.058*Math.max(0,swing)+.04*air;
      arms[i].rotation.set(s*(.56+.31*run)*ground*sin(stride-.23)+.066*idle*sin(time*2.1),
        -.08*s*breathe,s*(-.09+.035*breathe+.16*run+.63*air+.29*action+.09*laugh));
    }
  }
  pose(0,0);return {root,pose,shadow};
}
