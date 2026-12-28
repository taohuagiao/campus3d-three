import * as T from 'three';

// Horizontal sections: height, half-width, back and front. +Z faces the viewer.
function profile(rows,belly=false) {
  const geom=new T.BufferGeometry(),positions=[],indices=[],colors=[];
  const width=belly?128:64,steps=(rows.length-1)*(belly?10:5);
  const curve=(i,j)=>new T.CatmullRomCurve3(rows.map(r=>new T.Vector3(r[0],r[i],r[j])),false,'catmullrom',.42);
  const size=curve(1,2),depth=curve(2,3);
  for(let i=0;i<=steps;i++) {
    const {x:y,y:w}=size.getPoint(i/steps);
    const {y:back,z:front}=depth.getPoint(i/steps);
    for(let j=0;j<width;j++) {
      const a=j*2*Math.PI/width,c=Math.cos(a),x=w*Math.sin(a);
      let z=(back+front+(front-back)*c)/2;
      const d=Math.hypot(x/.233,(y-.466)/.296);
      const patch=belly && c>0 ? 1-T.MathUtils.smoothstep(d,.89,1.1):0;
      z+=patch*.004;
      positions.push(x,y,z);
      const color=new T.Color(0xffb72e).lerp(new T.Color(0xffce44),T.MathUtils.smoothstep(y,.2,1.54));
      color.lerp(new T.Color(0xfff9ef),patch).toArray(colors,colors.length);
      const k=i*width+j,next=i*width+(j+1)%width;
      if(i<steps)indices.push(k,next,k+width,next,next+width,k+width);
    }
  }
  geom.setIndex(indices);
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geom.computeVertexNormals();
  return geom;
}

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
  const gold=0xffbd32,claw=0x653521;
  const torso=group(root,0,.43,0);
  const body=new T.Mesh(profile([
    [.108,.001,0,.002],[.125,.19,-.17,.19],[.18,.304,-.269,.295],
    [.31,.37,-.325,.41],[.46,.38,-.344,.444],[.62,.355,-.33,.39],
    [.79,.331,-.311,.30],[.95,.316,-.294,.216],[1.13,.305,-.28,.19],
    [1.29,.24,-.23,.13],[1.37,.01,-.12,-.1]
  ],true),skin);body.position.y=-.43;torso.add(body);
  const head=group(torso,0,.65,0);
  const face=new T.Mesh(profile([
    [.862,.001,.25,.252],[.884,.187,.074,.426],[.933,.293,-.077,.526],
    [1.02,.36,-.21,.589],[1.105,.379,-.263,.596],[1.20,.377,-.288,.549],
    [1.31,.367,-.287,.511],[1.414,.335,-.26,.464],[1.49,.27,-.2,.399],
    [1.552,.16,-.09,.286],[1.575,.001,.096,.098]
  ]),skin);face.position.y=-1.08;head.add(face);
  const smile=new T.CatmullRomCurve3([new T.Vector3(-.065,-.023,.593),new T.Vector3(0,-.027,.599),new T.Vector3(.065,-.023,.593)]);
  head.add(new T.Mesh(new T.TubeGeometry(smile,18,.0026,6),new T.MeshStandardMaterial({color:0xba7629})));
  const eyes=[],legs=[],arms=[];
  for(const s of [-1,1]){
    const eye=group(head,s*.161,.173,.481);eyes.push(eye);
    eye.rotation.order='YXZ';eye.rotation.y=s*.48;eye.rotation.x=-.25;
    oval(eye,0xfff8e9,0,0,0,.077,.07,.027);
    oval(eye,0x304425,-s*.006,0,.013,.064,.065,.029);
    oval(eye,0x171319,-s*.007,.006,.024,.053,.054,.025);
    oval(eye,0xffffff,.018,.023,.048,.008,.008,.006);
    const arm=group(torso,s*.278,.386,0);arms.push(arm);
    oval(arm,gold,s*.047,-.177,.007,.101,.252,.114).rotation.z=s*.24;
    for(let j=-1;j<=1;j++)oval(arm,claw,s*.095,-.418+.012*Math.abs(j),.009+j*.054,.019,.034,.019);
    const leg=group(root,s*.216,.256,0);legs.push(leg);
    oval(leg,gold,0,-.094,0,.137,.156,.154);
    oval(leg,gold,0,-.184,.04,.139,.072,.18);
    for(let j=-1;j<=1;j++)oval(leg,claw,j*.07,-.229,.199-.031*Math.abs(j),.026,.025,.034);
  }
  const tail=group(torso,0,-.096,-.21);
  const tip=new T.Mesh(profile([[0,.166,-.146,.146],[.135,.144,-.101,.154],[.29,.08,.018,.164],[.41,.037,.081,.155],[.47,.001,.153,.155]]),skin);
  tip.rotation.x=-Math.PI/2;tail.add(tip);
  const shadow=new T.Mesh(new T.CircleGeometry(.415,48),new T.MeshBasicMaterial({color:0x39291e,transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;
  function pose(time,stride,speed,jump){
    const breathe=Math.sin(time*2.65),step=Math.sin(stride)*speed,air=jump>.001;
    torso.position.y=.43+.006*breathe+.037*Math.abs(step);
    torso.rotation.set(.072*speed,.06*step,.059*step);
    head.rotation.set(.021*breathe-.09*Number(air),.048*Math.sin(time*1.65)-.065*step,-.035*step);
    tail.rotation.y=.22*Math.sin(time*2.4)+.38*step;
    tail.rotation.x=.08*breathe+.13*Math.abs(step);
    for(let i=0;i<2;i++){
      const s=2*i-1;
      eyes[i].scale.y=1-.95*Math.exp(-(((time%3.9-3.55)/.065)**2));
      legs[i].rotation.x=air?s*.65:s*.72*step;
      legs[i].position.y=.256+.078*Math.max(0,Math.cos(stride)*s)*speed;
      arms[i].rotation.set(s*.71*step,0,s*(air?1:.075+.025*breathe));
    }
  }
  pose(0,0,0,0);return {root,pose,shadow};
}
