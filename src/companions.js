import * as T from 'three';
import { characterScene } from './character-glb.js';
import { loadPink } from './baby.js';
import { gait } from './gait.js';

export const characterModels={
  frog:'./models/frog.glb',
  pink:'./models/pink.glb',
  little:'./models/little.glb',
  mouse:'./models/mouse.glb',
  bean:'./models/bean.glb',
  egg:'./models/egg.glb',
};

export const companions={
  pink:{name:'奶粉',height:1.34},
  little:{name:'小奶蛙',height:1.17,url:'./models/little.glb'},
  mouse:{name:'奶鼠',height:1.22,url:'./models/mouse.glb'},
  bean:{name:'奶豆',height:1.1,url:'./models/bean.glb'},
  egg:{name:'奶蛋',height:1.08,url:'./models/egg.glb'}
};
const {smoothstep:smooth}=T.MathUtils;

// The short characters have a continuous body and feet, with separate
// facial details. Keep the original local two-unit coordinate system.
function shortRig(actor,id){
  const parent=actor.children[0];
  const source=parent.children.find(o=>o.geometry.attributes.position.count>30000);
  const geometry=source.geometry;
  const mesh=new T.SkinnedMesh(geometry,source.material);
  const body=new T.Bone(),details=new T.Group();
  body.position.y=.38;
  details.position.y=-.38;
  parent.remove(source);
  details.add(...parent.children.slice());
  body.add(details);
  parent.add(mesh,body);
  const bones=[body];
  const limbs=[-1,1].map(s=>{
    const foot=new T.Bone(),arm=new T.Bone();
    foot.position.set(s*.3,0,0);
    arm.position.set(s*.48,id==='mouse'?.97:1.03,0);
    parent.add(foot);details.add(arm);
    bones.push(foot,arm);
    return {s,foot,arm};
  });
  const {position}=geometry.attributes;
  const idx=new T.Uint16BufferAttribute(new Uint16Array(position.count*4),4);
  const weights=new T.Float32BufferAttribute(new Float32Array(position.count*4),4);
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const f=1-smooth(y,.076,id==='little'?.37:.29);
    const foot=f*smooth(Math.abs(x),.01,.11);
    const arm=id==='bean'?0:smooth(Math.abs(x),.54,id==='mouse'?.69:.82)
      *(1-smooth(Math.abs(z),.20,.33))*smooth(y,.52,.68);
    const k=x>0?3:1;
    idx.setXYZW(i,0,k,k+1,0);
    weights.setXYZW(i,1-foot-arm,foot,arm,0);
  }
  geometry.setAttribute('skinIndex',idx);
  geometry.setAttribute('skinWeight',weights);
  actor.updateWorldMatrix(true,true);
  mesh.bind(new T.Skeleton(bones));
  geometry.computeBoundingSphere();
  mesh.boundingSphere=geometry.boundingSphere.clone();
  mesh.boundingSphere.radius+=.35;

  // The source mesh origins are at ground level. Rotate each feature
  // around its own centre and the tail around its attachment point.
  const features=[];
  for(const node of details.children.slice()){
    if(!node.isMesh)continue;
    const pivot=new T.Group();
    node.geometry.computeBoundingBox();
    node.geometry.boundingBox.getCenter(pivot.position);
    const kind=node.name.includes('tail')?'tail':node.name.includes('ear')?'ear':
      node.name.includes('smile')||node.name.includes('mouth')?'mouth':'eye';
    if(kind==='tail')pivot.position.set(.18,.35,-.43);
    node.position.sub(pivot.position);
    details.add(pivot);pivot.add(node);
    features.push({kind,pivot});
  }
  return {body,limbs,features};
}

export async function loadCompanion(id,bytes){
  if(id==='pink')return loadPink(bytes);
  const {name,height,url}=companions[id];
  const root=await characterScene(url,bytes),actor=root.children[0];
  root.name=name;
  actor.scale.setScalar(height/2);
  if(id==='mouse')actor.position.x=0; // Centre on the feet, excluding the tail.
  if(id==='bean')actor.rotation.y=.16; // Centre the gaze between asymmetric eyes.
  const egg=id==='egg';
  const rig=egg?null:shortRig(actor,id);
  function walk(time,stride,{pace=0,run=0,lean=0,landing=0}={},jump=0,amount=0,seconds=0){
    const {air,ground,travel,transfer,rise}=gait(stride,pace,jump);
    const chuckle=amount*Math.sin(15*seconds);
    const breath=.006*Math.sin(time*2.6)*(1-pace);
    const stretch=breath+.02*chuckle-.064*landing+.024*air;
    if(egg){
      const bounce=ground*Math.sin(stride)**2;
      actor.position.y=(.072+.045*run)*bounce+.024*amount*(1+Math.sin(15*seconds));
      actor.rotation.set(.1*ground+.095*chuckle+.09*air,.07*travel,.145*transfer-.08*lean);
      const squash=stretch+.04*bounce-.025*rise;
      actor.scale.set(1-squash/2,1+squash,1-squash/2).multiplyScalar(height/2);
      return;
    }
    const {body,limbs,features}=rig;
    body.rotation.set(.065*ground+.083*run+.14*amount+.05*chuckle,.093*travel,.067*transfer-.09*lean);
    body.position.set(-.032*transfer,.38+.044*rise+.018*chuckle-.032*landing,0);
    body.scale.set(1-stretch/2,1+stretch,1-stretch/2);
    for(const {s,foot,arm} of limbs){
      const lift=s*transfer>0?rise:0;
      foot.position.y=(.081+.034*run)*lift+.055*air;
      foot.position.z=s*((.082+.043*run)*travel+.047*air);
      foot.rotation.x=-.13*lift+.12*air;
      arm.rotation.set(.26*s*travel-.16*amount,0,s*(.16*air+.19*amount+.085*chuckle+.052*transfer));
    }
    const blink=Math.exp(-(((time%3.7-2.75)/.072)**2));
    for(const {kind,pivot} of features){
      if(kind==='eye')pivot.scale.y=1-.88*Math.max(blink,amount);
      if(kind==='mouth')pivot.scale.y=1+1.4*amount+.28*chuckle;
      if(kind==='ear')pivot.rotation.z=.055*transfer+.06*chuckle;
      if(kind==='tail')pivot.rotation.y=.09*Math.sin(3*time)+.29*travel;
    }
  }
  walk(0,0);
  return {root,walk};
}
