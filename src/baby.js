import { gait, hipHeight } from './gait.js';
import { createStance } from './stance.js';
import { characterScene } from './character-glb.js';
import { rigFrog } from './frog-rig.js';
import { laughPose } from './laugh-pose.js';

// The default avatar is drawn 1.5x larger than the source GLB.
export const FROG_SCALE = 1.5;

export async function loadFrog(bytes) {
  const scene=await characterScene('./models/frog.glb',bytes);
  scene.scale.setScalar(FROG_SCALE);
  return animate(scene,rigFrog(scene));
}

export async function loadPink(bytes) {
  const actor=await loadFrog(bytes);
  actor.root.getObjectByName('奶蛙').name='奶粉';
  const palette={Lip:0xd46085,Smile:0x582338,Glove:0x764454,Emerald:0x754581,Iris:0xc58ddd};
  actor.root.traverse(({geometry,material})=>{
    if(!material)return;
    if(palette[material.name])material.color.setHex(palette[material.name]);
    if(material.name!=='Gradient')return;
    // Shift the gold ramp to rose while retaining the pale belly and shading.
    const c=geometry.attributes.color;
    for(let i=0;i<c.count;i++){
      const r=c.getX(i),g=c.getY(i),b=c.getZ(i);
      c.setXYZ(i,r,.43*g+.57*b,.68*g+.32*b);
    }
  });
  return actor;
}

function animate(scene,{body,limbs,face:show,moveArm}){
  function face(seconds,amount,blink,breath=false){
    const open=amount*(.84+.1*Math.sin(16*seconds)+.05*Math.cos(13*seconds))*(breath?.58:1);
    const closed=breath?0:Math.max(blink*(1-amount),amount);
    show(open,closed);
  }
  function walk(time,stride,{pace=0,run=0,lean=0,landing=0}={},jump=0,amount=0,seconds=0){
    const {air,ground,travel,transfer,rise}=gait(stride,pace,jump);
    const breath=Math.sin(2.45*time)*(1-pace);
    const blink=Math.exp(-(((time%3.63-2.81)/.065)**2));
    body.position.set(-.012*transfer,.315+.003*breath+.009*rise-.016*ground-.018*landing,0);
    body.rotation.set(.037*ground+.067*run+.042*air,.044*travel+.021*breath,.032*transfer-.08*lean);
    body.scale.set(1+.014*landing,1-.026*landing+.004*breath,1+.014*landing);
    for(const limb of limbs){
      const {s,hip,knee,ankle}=limb;
      const passing=s*transfer>0?rise:0;
      const swing=(.39+.17*run)*s*travel;
      const flex=(.58+.12*s)*air+passing*(.43+.29*run)+landing*.56;
      const upper=(-.26+.19*s)*air-swing-.48*flex*(1-air);
      hip.rotation.set(upper,0,s*(.018+.125*air));
      knee.rotation.x=flex;
      ankle.rotation.set(-upper-flex+.18*passing+.12*air,0,0);
      hip.position.y=hipHeight(upper,flex,hip.rotation.z)+.038*passing+.013*air;
      moveArm(limb,s*(travel-.16*transfer)*(.27+.13*run)+.06*air,
        .067*Math.abs(travel)+.38*air+.012*breath,amount);
    }
    const t=seconds%7.75;
    if(amount)laughPose(body,limbs,t,amount);
    const resting=t>3.25 && t<4.05;
    show(amount,resting?0:Math.max(blink*(1-amount),amount));
  }
  function pose(seconds){
    walk(0,0,{},0,seconds<0?0:1,seconds);
  }
  walk(0,0);
  return {root:scene,pose,walk,stance:createStance(scene,limbs,body,face,moveArm)};
}
