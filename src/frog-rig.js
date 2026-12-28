// revalue-o/zh1z-campus @ 41c26c7, MIT. See public/licenses/zh1z-campus.txt.
// Adapted from the shop scene in work/film/cast.js. Cache the folded sleeves
// and face per actor; only bones and transforms change during the laugh.
import { laughFace } from './laugh-face.js';
import * as T from 'three';
const {sin,cos,PI,max,min,sqrt}=Math;
export function rigFrog(root){
 const node=k=>root.getObjectByName(k),torso=node('Pear'),body=node('Body');
 const limbs=[],V=T.Vector3;
 const cols=160;
 const skin=node('Silhouette').geometry.attributes.position;
 function depth(x,y){
    let i=cols;
    while(i+cols<skin.count&&skin.getY(i)<y)i+=cols;
    const f=(y-skin.getY(i-cols))/(skin.getY(i)-skin.getY(i-cols));
    const at=j=>T.MathUtils.lerp(skin.getZ(j-cols),skin.getZ(j),f);
    const front=at(i),r=(front-at(i+cols/2))*.5;
    // Cross sections are elliptical, with more samples around the bib.
    let w=0;
    for(let j=i;j<i+cols/2;j++)w=max(w,T.MathUtils.lerp(skin.getX(j-cols),skin.getX(j),f));
    return front-r+r*sqrt(max(0,1-(x/w)**2))
 }
 const face=laughFace(torso,depth,[node('Mouth'),node('BottomLip')],[node('EyeR'),node('EyeL')]);
 for(const s of [-1,1]){
    const key=s>0?'L':'R',arm=node('Arm'+key),wrist=node('Hand'+key);
    const shoulder=arm.parent,hand=new V(s*.066,.45,.265),elbow=new V(s*.265,.536,.14);
    const path=new T.CatmullRomCurve3([hand,hand.clone().lerp(elbow,.34),elbow,elbow.clone().lerp(new V(s*.147,.615,0),.57),new V(s*.139,.621,0),new V(s*.089,.633,0)],false,'catmullrom',.46);
    const g=arm.geometry,p=g.attributes.position,normal=g.attributes.normal;
    const rest=p.array.slice(),restN=normal.array.slice(),rows=56,around=44;
    const a=new V(),t=new V(),b=new V(),v=new V(0,0,1);
    for(let i=0;i<=rows;i++){
       const u=i/rows;path.getPoint(u,a).sub(shoulder.position);path.getTangent(u,t);
       b.crossVectors(t,v).normalize();v.crossVectors(b,t).normalize();
       const r=(.026+.031*sin(min(1,u/.44)*PI/2)+.009*T.MathUtils.smoothstep(u,.46,.83))*(1-.993*T.MathUtils.smoothstep(u,.8,1));
       for(let j=0;j<around;j++){
          const theta=j*2*PI/around,cs=r*cos(theta),sn=r*sin(theta);
          p.setXYZ(i*around+j,a.x+sn*b.x+cs*v.x,a.y+sn*b.y+cs*v.y,a.z+sn*b.z+cs*v.z)
       }
    }
    // Smooth the elbow along the path, without changing the wrist anchors.
    const raw=p.array.slice();
    for(let i=1;i<rows;i++)for(let j=0;j<around*3;j++){
       const step=around*3,index=i*step+j;
       p.array[index]=.25*raw[index-step]+.5*raw[index]+.25*raw[index+step];
    }
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const folded=g.boundingSphere.clone();
    const fold=p.array.slice(),foldN=normal.array.slice();
    p.array.set(rest);normal.array.set(restN);
    g.computeBoundingSphere();
    g.boundingSphere.union(folded);
    const fingers=wrist.children.slice(1).map(mesh=>({
      mesh,position:mesh.position.clone(),rotation:mesh.rotation.clone()
    }));
    limbs.push({s,shoulder,hand:wrist,p,normal,rest,restN,fold,foldN,fingers,
       target:hand.sub(shoulder.position),start:wrist.position.clone(),rot:wrist.rotation.clone(),
       hip:node('Hip'+key),knee:node('Knee'+key),ankle:node('Ankle'+key)})
 }
 return {body,limbs,face,moveArm};
}

const reach=new T.Vector3(), aim=new T.Quaternion();
function moveArm(q,swing,spread,fold,palm=0,fist=0){
  const {s,shoulder,hand}=q;
  const weight=fold+fist;
  const arc=.128*weight*(1-weight);
  if(q.lastFold!==weight || q.lastFist!==fist){
    q.lastFist=fist;
    q.lastFold=weight;
    for(let i=0;i<q.rest.length;i++){
      q.p.array[i]=T.MathUtils.lerp(q.rest[i],q.fold[i],weight);
      q.normal.array[i]=T.MathUtils.lerp(q.restN[i],q.foldN[i],weight);
    }
    for(let i=2;i<q.rest.length;i+=3)q.p.array[i]+=arc*(1-i/q.rest.length)**2;
    // Carry the wrist end of the folded sleeve with the fist.
    for(let i=0;i<q.rest.length;i+=3){
      const w=fist*(1-T.MathUtils.smoothstep(i/q.rest.length,0,.51));
      q.p.array[i]+=.052*w;
      q.p.array[i+1]+=.166*w;
      q.p.array[i+2]-=.084*w;
    }

    q.p.needsUpdate=q.normal.needsUpdate=true;
  }
  hand.position.lerpVectors(q.start,q.target,weight);
  hand.position.z+=arc;
  // Solve the raised arm in shoulder space: forward reach, not a lateral salute.
  shoulder.rotation.set(swing,0,s*spread);
  if(palm){
    reach.set(-.153,.183+spread,.279).normalize();
    aim.setFromUnitVectors(q.start.clone().normalize(),reach);
    shoulder.quaternion.slerp(aim,palm);
  }
  if(fist){
    hand.position.x+=.052*fist;
    hand.position.y+=.166*fist;
    hand.position.z-=.084*fist;
  }
  hand.rotation.set(T.MathUtils.lerp(q.rot.x,-.2,weight)-.14*fist-.27*palm,
    q.rot.y*(1-weight),T.MathUtils.lerp(q.rot.z,-s*1.44,weight));
  if(palm){
    aim.setFromAxisAngle(reach.set(0,0,1),-2.94);
    hand.quaternion.slerp(aim.premultiply(shoulder.quaternion.clone().invert()),palm);
  }
  hand.scale.set(1+.06*palm,1,1);
  if(s<0 || q.lastGrip===fist)return;
  q.lastGrip=fist;
  for(const [index,{mesh,position,rotation}] of q.fingers.entries()){
    mesh.rotation.copy(rotation);
    mesh.position.copy(position);
    if(index===3){
      mesh.position.x+=.017*fist;
      mesh.rotation.z+=.64*fist;
    }else{
      mesh.rotation.x-=1.17*fist;
      mesh.position.y+=.016*fist;
      mesh.position.z+=.011*fist;
    }
  }
}
