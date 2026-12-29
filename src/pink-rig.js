import { laughFace } from './laugh-face.js';
import * as T from 'three';

const {smoothstep:smooth,lerp}=T.MathUtils;

// The Blender sculpt has a single continuous surface. The forearms touch
// the waist below the shoulders, so weight painting alone stretches the
// belly into a sheet when a hand moves forward. Split the contact line in
// bind space and close the two concealed surfaces with independent weights.
const seam=[
  [.30,.202],[.35,.214],[.38,.222],[.405,.225],[.45,.228],[.52,.223],
  [.59,.211],[.656,.195],[.735,.170]
];
function armDistance(x,y,z){
  if(y<.30 || y>.735)return -1;
  let j=1;
  while(y>seam[j][0])j++;
  const [a,l]=seam[j-1],[b,r]=seam[j];
  return Math.abs(x)+.3*z*(1-smooth(y,.405,.55))-lerp(l,r,(y-a)/(b-a));
}

function skinSculpt(source){
  const {position,uv,normal}=source.attributes;
  const normals=[],n=new T.Vector3(),other=new T.Vector3();
  const vertices=[],tex=[],bones=[],weights=[],faces=[],caps=[],colors=[];
  const cache=new Map();
  function vertex(x,y,z,u,v,arm,cap=false){
    const i=vertices.length/3;
    vertices.push(x,y,z);tex.push(u,v);
    normals.push(0,1,0);
    const side=x>0?1:0;
    // Body, then a hip, knee, ankle, shoulder, elbow and hand on each side.
    const hip=1+side*6;
    if(arm){
      const influence=1-smooth(y,.59,.729);
      const forearm=1-smooth(y,.47,.568),hand=1-smooth(y,.351,.412);
      bones.push(0,hip+3,hip+4,hip+5);
      weights.push(1-influence,influence*(1-forearm),influence*(forearm-hand),influence*hand);
    }else{
      const leg=(1-smooth(y,.21,.341))*smooth(Math.abs(x),.006,.086)
        *(1-smooth(Math.abs(z),.075,.13)*smooth(y,.14,.26));
      const lower=1-smooth(y,.115,.214),foot=1-smooth(y,.044,.099);
      bones.push(0,hip,hip+1,hip+2);
      weights.push(1-leg,leg*(1-lower),leg*(lower-foot),leg*foot);
    }
    if(cap){
      const color=new T.Color(0x9e5258).lerp(new T.Color(0xe59195),smooth(y,.405,.69));
      color.toArray(colors,colors.length);
    }else{
      const blush=y>.8&&z>.04?Math.exp(-(((Math.abs(x)-.086)/.036)**2+((y-.885)/.019)**2)):0;
      colors.push(1,1-.28*blush,1-.14*blush);
    }
    return i;
  }
  function original(index,arm){
    const key=index*2+Number(arm);
    if(!cache.has(key)){
      const i=vertex(position.getX(index),position.getY(index),position.getZ(index),uv.getX(index),uv.getY(index),arm);
      cache.set(key,i);
      n.fromBufferAttribute(normal,index).toArray(normals,3*i);
    }
    return cache.get(key);
  }
  const distance=Array.from({length:position.count},(_,i)=>armDistance(position.getX(i),position.getY(i),position.getZ(i))-.007);
  const index=source.index.array;
  for(let i=0;i<index.length;i+=3){
    const tri=[index[i],index[i+1],index[i+2]];
    const inside=tri.filter(j=>distance[j]>0).length;
    if(!inside || inside===3){
      for(const j of tri)faces.push(original(j,inside===3));
      continue;
    }
    for(const arm of [false,true]){
      const polygon=[],cut=[];
      for(let k=0;k<3;k++){
        const a=tri[k],b=tri[(k+1)%3];
        if((distance[a]>0)===arm)polygon.push(original(a,arm));
        if((distance[a]>0)===(distance[b]>0))continue;
        const f=distance[a]/(distance[a]-distance[b]);
        const x=lerp(position.getX(a),position.getX(b),f);
        const y=lerp(position.getY(a),position.getY(b),f);
        const z=lerp(position.getZ(a),position.getZ(b),f);
        polygon.push(vertex(x,y,z,lerp(uv.getX(a),uv.getX(b),f),lerp(uv.getY(a),uv.getY(b),f),arm));
        n.fromBufferAttribute(normal,a).lerp(other.fromBufferAttribute(normal,b),f).normalize().toArray(normals,vertices.length-3);
        cut.push(vertex(x,y,z,0,0,arm,true));
      }
      for(let j=2;j<polygon.length;j++)faces.push(polygon[0],polygon[j-1],polygon[j]);
      const s=Math.sign(vertices[cut[0]*3]);
      // Subdivide the cap towards its centre. Long triangles spanning
      // multiple joints otherwise cut straight through a flexed elbow.
      const mid=[s*(arm?.207:.225),.542,.013];
      let prev=cut;
      for(let k=1;k<7;k++){
        const next=cut.map(i=>vertex(...mid.map((v,j)=>lerp(vertices[3*i+j],v,k/7)),0,0,arm,true));
        caps.push(...prev,next[0],prev[1],...next);
        prev=next;
      }
      caps.push(...prev,vertex(...mid,0,0,arm,true));
    }
  }
  const g=new T.BufferGeometry();
  g.setIndex(faces.concat(caps));
  g.addGroup(0,faces.length,0);g.addGroup(faces.length,caps.length,1);
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4));
  g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  // Preserve sculpt normals across UV islands and the new arm cuts.
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  return g;
}

export function rigPink(scene){
  const actor=scene.getObjectByName('NaiFen');
  const source=actor.children.find(child=>child.geometry?.attributes.position.count>30000);
  source.geometry.scale(.5,.5,.5);
  const geometry=skinSculpt(source.geometry);
  const paint=source.material;
  paint.vertexColors=true;
  paint.roughness=.78;
  paint.sheen=.18;
  paint.sheenColor.setHex(0xffcaca);
  const seams=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const mesh=new T.SkinnedMesh(geometry,[paint,seams]);
  mesh.name='Silhouette';
  actor.remove(source);
  source.geometry.dispose();
  actor.name='奶粉';
  const features=new T.Group();
  features.add(...actor.children.slice());
  features.scale.setScalar(.5);
  actor.scale.setScalar(1.34);
  actor.position.set(0,0,0);
  const bones=[];
  function bone(parent,name,x,y,z){
    const joint=new T.Bone();
    joint.name=name;joint.position.set(x,y,z);
    parent.add(joint);bones.push(joint);
    return joint;
  }
  const body=bone(actor,'Body',0,.315,0);
  const pear=new T.Group();
  pear.position.y=-.315;body.add(pear);pear.add(features);
  const limbs=['R','L'].map((id,i)=>{
    const s=i*2-1;
    const hip=bone(actor,'Hip'+id,s*.106,.292,-.014);
    const knee=bone(hip,'Knee'+id,s*.022,-.127,.020);
    const ankle=bone(knee,'Ankle'+id,s*.02,-.121,-.013);
    const shoulder=bone(pear,'Shoulder'+id,s*.176,.675,-.028);
    const elbow=bone(pear,'Elbow'+id,s*.258,.518,.021);
    const hand=bone(pear,'Hand'+id,s*.249,.382,.08);
    const upper=elbow.position.clone().sub(shoulder.position);
    const lower=hand.position.clone().sub(elbow.position);
    return {s,hip,knee,ankle,shoulder,elbow,hand,upper,lower};
  });
  actor.add(mesh);
  scene.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(bones));
  geometry.computeBoundingSphere();
  mesh.boundingSphere=geometry.boundingSphere.clone();
  mesh.boundingSphere.radius+=.27;
  const mouth=features.children.find(node=>node.name.includes('Mouth'));
  const eyes=features.children.filter(node=>node!==mouth);
  const glint=new T.SphereGeometry(1,16,12);
  const reflection=new T.MeshBasicMaterial({color:0xfffefa});
  for(const eye of eyes){
    const [iris,pupil]=eye.children;
    iris.material.roughness=.42;
    pupil.material.roughness=.28;
    const side=eye.name.startsWith('Left')?-1:1;
    for(const [dx,dy,r] of [[-.008,.01,.0065],[.008,-.007,.0028]]){
      const dot=new T.Mesh(glint,reflection);
      dot.name='眼睛高光';
      dot.position.set(side*.138+dx,1.871+dy,.2885-side*dx*.55+side*.001);
      dot.scale.setScalar(r);
      eye.add(dot);
    }
  }
  // Front profile sampled from the pink sculpt in unscaled torso coordinates.
  const front=[.134,.140,.148,.158,.163,.165,.164,.159];
  function depth(x,y){
    const row=T.MathUtils.clamp((y-.8)/.02,0,front.length-1);
    const z=lerp(front[Math.floor(row)],front[Math.ceil(row)],row%1);
    return z-.117+Math.sqrt(Math.max(0,.117**2-x*x));
  }
  const face=laughFace(pear,depth,[mouth],eyes,true);
  return {body,limbs,face,moveArm};
}

// Elbow and wrist targets are in torso space. Sweep the wrist around the
// abdomen on the way in, then follow the torso as it bends.
const from=new T.Vector3(),to=new T.Vector3(),goal=new T.Vector3();
function moveArm(limb,swing,spread,fold,palm=0,fist=0){
  const {s,shoulder,elbow,hand,upper,lower}=limb;
  shoulder.rotation.set(swing,0,s*spread);
  elbow.position.copy(upper).applyQuaternion(shoulder.quaternion).add(shoulder.position);
  hand.position.copy(lower).applyQuaternion(shoulder.quaternion).add(elbow.position);
  const wrap=fold+fist;
  elbow.position.lerp(goal.set(s*.244,.537+.082*fist,.095),wrap);
  hand.position.lerp(goal.set(s*(.09+.015*fist),.482+.14*fist,.215),wrap);
  hand.position.z+=.15*wrap*(1-wrap);
  elbow.position.lerp(goal.set(s*.276,.679,.131),palm);
  hand.position.lerp(goal.set(s*.302,.771,.288),palm);
  shoulder.quaternion.setFromUnitVectors(from.copy(upper).normalize(),to.subVectors(elbow.position,shoulder.position).normalize());
  elbow.quaternion.setFromUnitVectors(from.copy(lower).normalize(),to.subVectors(hand.position,elbow.position).normalize());
  hand.quaternion.copy(elbow.quaternion);
  hand.rotateX(-.24*wrap-.38*palm);
  hand.scale.set(1+.06*palm,1-.28*fist,1-.1*fist);
}
