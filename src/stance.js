import { MathUtils,Quaternion,Vector3 } from 'three';
import { hipHeight } from './gait.js';

export const stanceDuration=11.155;
const smooth=MathUtils.smoothstep;
const bends=[[0,0],[.42,.14],[1.04,1.16],[1.42,.8],[2.05,-.94],[2.56,-1.01],
  [3.1,-.35],[3.47,.33],[4.04,1.14],[4.4,.68],[4.96,-1.07],[5.23,-1],[5.69,.28]];

function bendAt(t){
  for(let i=1;i<bends.length;i++){
    const [start,a]=bends[i-1],[end,b]=bends[i];
    if(t<=end)return MathUtils.lerp(a,b,smooth(t,start,end));
  }
  return .28;
}

// Animate locally. Only the airborne phase changes the direction of the feet.
export function createStance(root,limbs,body,face,moveArm){
  const inverseHip=new Quaternion(),offset=new Vector3();
  function reset(){
    root.position.set(0,0,0);
    root.rotation.y=0;
    for(const limb of limbs){
      moveArm(limb,0,0,0);
      limb.hip.position.set(limb.s*.106,.292,-.014);
      limb.ankle.rotation.set(0,0,0);
    }
    face(0,0,0);
  }
  function play(t){
    const fold=smooth(t,.12,.81)*(1-smooth(t,5.43,5.86));
    const flight=MathUtils.clamp((t-5.78)/.26,0,1);
    const arc=4*flight*(1-flight);
    const release=smooth(t,10.82,11.15);
    const squareUp=smooth(t,10.42,10.94);
    const wide=smooth(flight,0,1)*(1-release);
    const strike=smooth(t,5.81,6.08)*(1-smooth(t,10.43,10.97));
    const guard=smooth(t,5.79,6.01)*(1-smooth(t,10.55,11.09));
    const anticipation=smooth(t,5.41,5.75)*(1-smooth(t,5.75,5.91));
    const impact=smooth(t,6.01,6.12)*(1-smooth(t,6.12,6.45));
    const breath=.009*Math.sin((t-6.12)*3.15)*strike;
    const bend=bendAt(t)*(1-smooth(t,5.69,5.99));
    const pulse=.021*Math.sin(16*t)*Math.max(0,bend);
    const expression=smooth(t,.04,.33)*(1-smooth(t,5.27,5.62));
    face(t,expression,Math.exp(-(((t-8.36)/.065)**2)),t<.47);
    root.position.set(-.094*wide,.145*arc,0);
    root.rotation.y=-Math.PI/4*wide;
    const flex=.55*Math.abs(bend)+.82*anticipation+.84*wide+.32*impact+.18*arc;
    const spread=.018+.54*wide;
    const hipY=hipHeight(-.5*flex,flex,spread);
    body.position.set(-.012*wide,.315+hipY-.292+.003*Math.sin(15*t)*fold+breath*.27,-.025*anticipation-.039*bend);
    body.rotation.set(.68*bend+pulse+.053*wide+.08*impact+breath,
      .035*fold*Math.sin(2*t)+.47*strike+squareUp*(Math.PI/4*wide+.43),-.032*strike+.012*Math.sin(4*t)*fold);
    body.scale.setScalar(1);
    for(const limb of limbs){
      const {s,hip,knee,ankle}=limb;
      const palm=s<0?strike:0,fist=s>0?guard:0;
      const step=Math.max(0,-s*Math.sin(2*Math.PI*release))**2;
      const kneeAngle=flex+.32*step;
      hip.rotation.set(-.5*kneeAngle,0,s*spread);
      knee.rotation.x=kneeAngle;
      // Solve back from the planted ankle in actor space. Counter-rotate
      // the sole so that crouching cannot drag toes or heels through the ground.
      offset.copy(ankle.position).applyQuaternion(knee.quaternion).add(knee.position).applyQuaternion(hip.quaternion);
      hip.position.set(s*(.152+.107*wide),.044+.038*step,-.007-s*.139*wide).sub(offset);
      ankle.rotation.set(.1*arc,s*.16*wide,0);
      inverseHip.copy(hip.quaternion).multiply(knee.quaternion).invert();
      ankle.quaternion.premultiply(inverseHip);
      moveArm(limb,breath,.03*fold+.012*impact,fold,palm,fist);
    }
  }
  return {play,reset};
}
