import { MathUtils,Quaternion } from 'three';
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
  const inverseHip=new Quaternion();
  function reset(){
    root.position.set(0,0,0);
    root.rotation.y=0;
    for(const limb of limbs){
      moveArm(limb,0,0,0);
      limb.ankle.rotation.set(0,0,0);
    }
    face(0,0,0);
  }
  function play(t,pivot=0){
    const fold=smooth(t,.12,.81)*(1-smooth(t,5.32,5.77));
    const flight=MathUtils.clamp((t-5.73)/.29,0,1);
    const arc=4*flight*(1-flight);
    const release=smooth(t,10.49,11.14);
    const turn=smooth(flight,0,1)*(1-release);
    const wide=smooth(t,5.79,6.02)*(1-release);
    const strike=smooth(t,5.86,6.19)*(1-smooth(t,10.41,11.02));
    const guard=smooth(t,5.75,6.09)*(1-smooth(t,10.54,11.12));
    const anticipation=smooth(t,5.42,5.67)*(1-smooth(t,5.67,5.84));
    const impact=smooth(t,5.99,6.12)*(1-smooth(t,6.12,6.45));
    const breath=.009*Math.sin((t-6.12)*3.15)*strike;
    const bend=bendAt(t)*(1-smooth(t,5.69,5.99));
    const pulse=.021*Math.sin(16*t)*Math.max(0,bend);
    const expression=smooth(t,.04,.33)*(1-smooth(t,5.27,5.62));
    // Draw the guard hand in first, then open the other hand on the beat.
    face(t,expression,Math.exp(-(((t-8.36)/.065)**2)),t<.47);
    root.position.set(-.094*turn,.138*arc,0);
    root.rotation.y=-Math.PI/4*turn;
    const flex=.55*Math.abs(bend)+.76*anticipation+.53*wide+.36*impact+.18*arc;
    const spread=.018+.415*wide;
    const upper=-.5*flex;
    const hipY=hipHeight(upper,flex,spread);
    // Alternate the feet through the turn to camera and on recovery.
    const pivotStep=Math.sin(Math.PI*2*smooth(t,0,.59))*pivot
      -Math.sin(Math.PI*2*release);
    body.position.set(-.015*wide-.012*pivotStep,.315+hipY-.292+.003*Math.sin(15*t)*fold+breath*.27,0);
    body.rotation.set(.46*bend+pulse+.053*wide+.08*impact+breath,
      .035*fold*Math.sin(2*t)+.119*strike,-.032*strike+.012*Math.sin(4*t)*fold);
    body.scale.setScalar(1);
    for(const limb of limbs){
      const {s,hip,knee,ankle}=limb;
      const palm=s<0?strike:0,fist=s>0?guard:0;
      const step=Math.max(0,s*pivotStep)**2;
      const kneeAngle=flex+.32*step;
      hip.position.y=hipHeight(-.5*kneeAngle,kneeAngle,spread)+.031*step;
      hip.rotation.set(-.5*kneeAngle,0,s*spread);
      knee.rotation.x=kneeAngle;
      ankle.rotation.set(.1*arc,s*.16*wide,0);
      inverseHip.copy(hip.quaternion).multiply(knee.quaternion).invert();
      ankle.quaternion.premultiply(inverseHip);
      moveArm(limb,breath,.03*fold+.012*impact,fold,palm,fist);
    }
  }
  return {play,reset};
}
