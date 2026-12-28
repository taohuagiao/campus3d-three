// revalue-o/zh1z-campus @ 41c26c7, MIT. See public/licenses/zh1z-campus.txt.
// Adapted from the shop scene in work/film/cast.js. Cache the folded sleeves
// and face per actor; only bones and transforms change during the laugh.
import * as T from 'three';
const {sin,cos,PI,max,min,sqrt}=Math;
export function rigFrog(root){
 const node=k=>root.getObjectByName(k),torso=node('Pear'),body=node('Body');
 const grin=new T.Group();grin.name='Laugh';torso.add(grin);
 const limbs=[],lips=[],V=T.Vector3;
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
 const dark=new T.MeshStandardMaterial({color:0x351722,roughness:.58});
 // Curved tooth edge, shaded mouth interior and a domed tongue.
 for(let layer=0;layer<3;layer++){
    const n=64,rows=12;
    const g=new T.PlaneGeometry(1,1,n,rows),p=g.attributes.position;
    const colors=new Float32Array(p.count*3),closed=p.clone();
    for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++){
       const u=i/n*2-1,k=[1,.87,.72][layer],x=.068*u*k,v=j/rows;
       const top=.883+.007*(u*k)**2,bottom=top-.076*sqrt(max(0,1-u*u*k*k))*(1-.18*u*u);
       const cap=(1-u*u)**.55;
       const a=layer===2?bottom+.023*cap-.002* Math.exp(-100*u*u):top;
       const b=layer===1?top-.014*cap:bottom;
       const y=T.MathUtils.lerp(a,b,v),bulge=cap*sin(PI*v);
       const index=j*(n+1)+i;
       const z=depth(x,y)+.0016+layer*.0014+bulge*[0,.001,.0028][layer];
       p.setXYZ(index,x,y,z);
       const cx=x*.71,cy=.878+.003*(u*k)**2;
       closed.setXYZ(index,cx,cy,depth(cx,cy)+.0016+layer*.0014);
       let color;
       if(layer===0)color=new T.Color(0x280f1c).lerp(new T.Color(0x923747),v*v*cap);
       if(layer===1)color=new T.Color(0xe6c3a4).lerp(new T.Color(0xfff9eb),.35+.65*cap*sqrt(v));
       if(layer===2)color=new T.Color(0xc44665).lerp(new T.Color(0xff96a0),bulge);
       color.toArray(colors,index*3);
    }
    g.morphAttributes.position=[closed];
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    g.computeVertexNormals();
    // At the two closed corners the top and bottom rows meet. Borrow the
    // adjacent normal instead of leaving a zero vector at the seam.
    const normals=g.attributes.normal;
    for(let j=0;j<=rows;j++){
       const start=j*(n+1);
       normals.copyAt(start,normals,start+1);
       normals.copyAt(start+n,normals,start+n-1);
    }
    const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:[.82,.39,.48][layer],side:T.DoubleSide});
    const mesh=new T.Mesh(g,mat);mesh.name=['LaughMouth','Teeth','Tongue'][layer];grin.add(mesh);lips.push(mesh);
 }
 for(const s of [-1,1]){
    const key=s>0?'L':'R',eye=node('Eye'+key),arm=node('Arm'+key),wrist=node('Hand'+key);
    const lid=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([
       new V(-.027,-.002,.011),new V(0,.01,.016),new V(.027,-.003,.011)
    ]),10,.0045,5),dark);
    lid.position.copy(eye.position);lid.rotation.copy(eye.rotation);grin.add(lid);
    const shoulder=arm.parent,hand=new V(s*.083,.476,.221),elbow=new V(s*.246,.517,.117);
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
    limbs.push({s,eye,lid,shoulder,hand:wrist,p,normal,rest,restN,fold,foldN,fingers,
       target:hand.sub(shoulder.position),start:wrist.position.clone(),rot:wrist.rotation.clone(),
       hip:node('Hip'+key),knee:node('Knee'+key),ankle:node('Ankle'+key)})
 }
 const mouth=node('Mouth'),lip=node('BottomLip');
 function face(open,blink){
    grin.visible=open>.03;
    mouth.visible=lip.visible=!grin.visible;
    for(const mesh of lips)mesh.morphTargetInfluences[0]=1-open;
    for(const {eye,lid} of limbs){
       lid.visible=grin.visible && blink>.48;
       eye.visible=!lid.visible;
       eye.scale.y=grin.visible?1:1-.93*blink;
    }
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
      q.p.array[i]+=.035*w;
      q.p.array[i+1]+=.14*w;
      q.p.array[i+2]-=.04*w;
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
    hand.position.x+=.035*fist;
    hand.position.y+=.14*fist;
    hand.position.z-=.04*fist;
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
