import { profile } from './character-profile.js';
import * as T from 'three';

// Several GLB nodes share a unit sphere. Keep eye and finger colour ramps
// separate without changing the source mesh or the other instances.
function tint(mesh,shade){
  const geometry=mesh.geometry=mesh.geometry.clone();
  const p=geometry.attributes.position,colors=new Float32Array(3*p.count);
  for(let i=0;i<p.count;i++)shade(p.getX(i),p.getY(i),p.getZ(i)).toArray(colors,i*3);
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  mesh.material=mesh.material.clone();
  mesh.material.color.set(0xffffff);
  mesh.material.vertexColors=true;
}

// The side view faces right. Its depth axis passes through pixel 309.
const unit=353;
const torso=profile([
  [72,.3,320,320.6],[73,10,310,332],[78,23,297,344],[89,32,287,353],
  [104,36,279,358],[114,38,274,361],[129,42,267,354],[145,53,261,350],
  [160,64,256,352],[180,67,252,360],[200,66,250,371],[221,72,248,381],
  [244,77,247,386],[258,78,248,386],[273,76,251,383],[290,70,256,377],
  [305,62,266,365],[316,50,280,352],[324,34,296,339],[326,21,305,330],[326.5,.4,317,317.8]
]);
function depthAt(x,y){
  const [w,back,front]=torso(425-y*unit);
  return ((back+front)/2-309+(front-back)/2*Math.sqrt(Math.max(0,1-(x*unit/w)**2)))/unit;
}

export function refineFrog(scene){
  const part=name=>scene.getObjectByName(name);
  const skin=part('Silhouette');
  const smooth=T.MathUtils.smoothstep;
  const {position:p,color:c}=skin.geometry.attributes;
  const color=new T.Color(),cream=new T.Color(0xffefd1),sun=new T.Color(0xffef5a);
  const gold=new T.Color(0xeca323),blush=new T.Color(0xef8036),cuff=new T.Color(0x483b29);
  const tone=y=>color.copy(gold).lerp(sun,smooth(y,.265,.747));
  skin.material.roughness=.83;
  skin.material.emissive.set(0x100a02);
  // Keep the original topology so laughter can sample each ring for the lips.
  for(let row=0;row<145;row++){
    const base=row*160;
    const v=72+254.5*(1+Math.cos(row*Math.PI/144))/2,y=(425-v)/unit;
    const [w,back,front]=torso(v);
    const oldFront=p.getZ(base),oldBack=p.getZ(base+80);
    let width=0;
    for(let i=base;i<base+80;i++)width=Math.max(width,p.getX(i));
    for(let i=base;i<base+160;i++){
      const x=p.getX(i)*w/width;
      const z=back+(front-back)*(p.getZ(i)-oldBack)/(oldFront-oldBack);
      p.setXYZ(i,x/unit,y,(z-309)/unit);
      const bib=1-smooth(Math.hypot(x/77,(v-249)/(v<249?75:30)),.947,1.047);
      const cheek=Math.exp(-(((Math.abs(x)-25)/14)**2+((v-113)/16)**2));
      const chin=Math.exp(-(((v-127)/19)**2+(x/38)**2));
      const armShade=Math.exp(-(((Math.abs(x)-71)/13)**2+((v-221)/56)**2));
      const facing=smooth(z,306,344);
      tone(y).lerp(cream,bib*smooth(z,311,323)).lerp(blush,(.38*cheek+.39*chin)*facing)
        .multiplyScalar(1-.21*armShade-.041*chin*facing);
      c.setXYZ(i,color.r,color.g,color.b);
    }
  }
  skin.geometry.computeVertexNormals();
  skin.geometry.computeBoundingSphere();
  for(const name of ['Mouth','BottomLip']){
    const mouth=part(name).geometry,points=mouth.attributes.position;
    for(let i=0;i<points.count;i++){
      // Nine segments plus the seam. Keep a round lip and taper both corners.
      const u=Math.floor(i/10)/28*2-1,angle=i%10*Math.PI*2/9;
      const lip=name==='BottomLip';
      const x=u*.047,r=(lip?.0039:.0021)*(1-.95*u**4);
      const y=.878+.003*u*u-(lip?.003:0)+r*Math.cos(angle);
      const z=depthAt(x,y)-(lip?.0026:0)-r*Math.sin(angle);
      points.setXYZ(i,x,y,z);
    }
    mouth.computeVertexNormals();
  }
  // Blend shading at the moving joints into the elliptical torso. Work
  // in bind space before the laugh pose caches the unfolded sleeves.
  function blendJoint(mesh,offset,isArm){
    const {normal,position}=mesh.geometry.attributes;
    const n=new T.Vector3(),surface=new T.Vector3();
    function distance(x,v,z){
      const [w,l,r]=torso(v);
      return (Math.hypot(x/w,(2*z-r-l)/(r-l))-1)*w;
    }
    for(let i=0;i<position.count;i++){
      const x=(position.getX(i)+offset.x)*unit;
      const z=(position.getZ(i)+offset.z)*unit+309;
      const v=425-(position.getY(i)+offset.y)*unit;
      if(isArm?v>207:v<290||v>325)continue;
      const strength=(1-smooth(distance(x,v,z),0,18))*(isArm?1-smooth(v,173,207):smooth(v,290,306)*(1-smooth(v,311,325)));
      surface.set(distance(x+1,v,z)-distance(x-1,v,z),
        distance(x,v-1,z)-distance(x,v+1,z),distance(x,v,z+1)-distance(x,v,z-1)).normalize();
      n.fromBufferAttribute(normal,i).lerp(surface,strength).normalize();
      normal.setXYZ(i,n.x,n.y,n.z);
    }
  }
  for(const side of ['L','R']){
    const sign=side==='L'?1:-1;
    const arm=part('Arm'+side),hand=part('Hand'+side);
    const {position:ap,color:ac}=arm.geometry.attributes;
    const shoulder=part('Shoulder'+side);
    // Wrist to collar, using the arm centre lines in both projections.
    const line=new T.CatmullRomCurve3([
      [89,289,342],[90,265,332],[90,234,318],[80,204,306],
      [65,182,303],[45,170,301],[28,160,300]
    ].map(([x,v,z])=>new T.Vector3(sign*x/unit,(425-v)/unit,(z-309)/unit).sub(shoulder.position)));
    hand.position.copy(line.getPoint(0));
    const axis=new T.Vector3(0,0,1),across=new T.Vector3();
    const radii=profile([[0,8],[.16,12.5],[.32,16],[.53,16.4],[.72,17.8],[.84,16],[1,.15]]);
    for(let row=0;row<=56;row++){
      const u=row/56,offset=line.getPoint(u);
      const tangent=line.getTangent(u);
      across.crossVectors(tangent,axis).normalize();
      axis.crossVectors(across,tangent).normalize();
      const radius=radii(u)[0]/unit*(.72+.28*smooth(u,0,.046));
      for(let i=row*44;i<(row+1)*44;i++){
        const angle=i*Math.PI/22,a=radius*Math.cos(angle)*1.22,b=radius*Math.sin(angle);
        ap.setXYZ(i,offset.x+a*axis.x+b*across.x,offset.y+a*axis.y+b*across.y,offset.z+a*axis.z+b*across.z);
        tone(ap.getY(i)+.644).lerp(cuff,1-smooth(u,.012,.139));
        ac.setXYZ(i,color.r,color.g,color.b);
      }
    }
    arm.geometry.computeVertexNormals();
    blendJoint(arm,shoulder.position,true);
    const leg=part('Leg'+side);
    const {position:pos,color:tones}=leg.geometry.attributes;
    // Sculpt each skinning ring independently, preserving ankle and knee weights.
    const legShape=profile([
      [0,48,.25,308,.25],[3,48,9,309,11],[9,47,13,310,17],
      [15,47,13,310,17],[21,47,11,308,14],[26,48,7,306,10],
      [32,46,9,305,10],[38,44,13,307,13],[45,41,17,312,19],
      [52,39,21,317,22],[58,35,25,317,26],[63,31,29,316,26],[66,30,27,316,23],[68,24,.3,315,.3]
    ]);
    const sand=new T.Color(0xb79862),thigh=new T.Color(0xffbd3f);
    for(let row=0;row<69;row++){
      const [center,width,depth,radius]=legShape(row);
      const start=row*53;
      let xMin=1,xMax=-1,zMin=1,zMax=-1;
      for(let i=start;i<start+53;i++){
        xMin=Math.min(xMin,pos.getX(i));xMax=Math.max(xMax,pos.getX(i));
        zMin=Math.min(zMin,pos.getZ(i));zMax=Math.max(zMax,pos.getZ(i));
      }
      for(let i=start;i<start+53;i++){
        const y=pos.getY(i);
        const dx=(pos.getX(i)*2-xMin-xMax)/(xMax-xMin);
        const dz=(pos.getZ(i)*2-zMin-zMax)/(zMax-zMin);
        pos.setXYZ(i,(sign*center+dx*width)/unit,y,(depth-309+radius*dz)/unit);
        color.copy(cuff).lerp(sand,smooth(y,0,.031)).lerp(thigh,smooth(y,.043,.19))
          .lerp(gold,smooth(y,.205,.298));
        tones.setXYZ(i,color.r,color.g,color.b);
      }
    }
    leg.geometry.computeVertexNormals();
    blendJoint(leg,new T.Vector3(),false);
    leg.geometry.computeBoundingSphere();
    const ankle=part('Ankle'+side);
    for(const j of [-1,1]){
      const toe=new T.Mesh(new T.SphereGeometry(1,36,24),new T.MeshStandardMaterial({roughness:.74}));
      toe.position.set(sign*(.03+j*.006),-.023,.057-j*.016);
      toe.rotation.order='YXZ';
      toe.rotation.set(.143,sign*(.66+j*.225),0);
      toe.scale.set(.020,.015,.083);
      tint(toe,(_,y,z)=>sand.clone().lerp(cuff,smooth(z,.34,1)*.74+.12*(1-y)/2));
      const toePoints=toe.geometry.attributes.position;
      for(let i=0;i<toePoints.count;i++){
        const z=toePoints.getZ(i);
        toePoints.setY(i,toePoints.getY(i)*(1-.39*z)+.19*(1-z*z));
      }
      toe.geometry.computeVertexNormals();
      ankle.add(toe);
    }
    const eye=part('Eye'+side);
    eye.position.set(sign*.059,.931,depthAt(.059,.931)-.007);
    eye.scale.set(.94,1,.66);
    const [rim,iris,pupil,shine,glint]=eye.children;
    rim.material.color.set(0x598e2c);
    tint(iris,(x,y)=>{
      const r=Math.hypot(x,y);
      const fleck=Math.cos(Math.atan2(y,x)*14)*.04;
      return new T.Color(0x54a636).lerp(new T.Color(0xa7dc51),.47-.4*y+fleck)
        .lerp(new T.Color(0x448634),T.MathUtils.smoothstep(r,.78,1));
    });
    iris.material.roughness=.72;
    pupil.material.roughness=.76;
    pupil.material.emissive.set(0x010300);
    pupil.material.color.set(0x021005);
    shine.scale.setScalar(.0013);
    glint.scale.setScalar(.0007);
    shine.material.emissive.set(0xfff9ec);
    shine.material.emissiveIntensity=.65;
    const [palm,...fingers]=part('Hand'+side).children;
    palm.material.roughness=.62;
    palm.scale.set(.026,.041,.026);
    palm.position.y=-.011;
    palm.material.color.copy(cuff);
    for(const [i,finger] of fingers.entries()){
      if(i<3){
        finger.position.x=(i-1)*.014;
        finger.position.y-=.011;
        finger.rotation.z=(i-1)*.16;
        finger.scale.x=.0101;
      }else{
        finger.rotation.z=-sign*.68;
        finger.position.x=-sign*.030;
        finger.position.y-=.006;
      }
      tint(finger,(_,y)=>new T.Color(0x493421).lerp(new T.Color(0x655339),.51-.43*y));
    }
  }
}
