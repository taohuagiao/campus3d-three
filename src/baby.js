import { refineFrog } from './frog-detail.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { makeLaugh } from './laugh-pose.js';

export async function loadFrog(bytes) {
  const loader=new GLTFLoader();
  const {scene}=bytes ? await loader.parseAsync(bytes,'') : await loader.loadAsync('./models/frog.glb');
  const part=name=>scene.getObjectByName(name);
  // The uploaded GLB uses the full resolution grid expected by makeLaugh.
  refineFrog(scene);
  const laugh=makeLaugh(scene,false);
  const body=part('Body');
  const limbs=['R','L'].map((id,i)=>({
    s:2*i-1,hip:part('Hip'+id),knee:part('Knee'+id),ankle:part('Ankle'+id),
    eye:part('Eye'+id),shoulder:part('Shoulder'+id),hand:part('Hand'+id),arm:part('Arm'+id)
  }));
  // Both arm positions must fit the culling bounds, even after unfolding.
  laugh(0);
  laugh(-1);
  for(const {arm} of limbs){
    const folded=arm.geometry.boundingSphere.clone();
    arm.geometry.computeBoundingSphere();
    arm.geometry.boundingSphere.union(folded);
  }
  function walk(time,stride,{pace=0,run=0,lean=0,landing=0}={},jump=0){
    laugh(-1);
    const {sin,cos}=Math;
    const air=Math.min(1,jump/.21),ground=pace*(1-air);
    const step=sin(stride)*ground,breath=sin(2.9*time)*(1-pace);
    const blink=Math.exp(-(((time%3.63-2.81)/.065)**2));
    body.position.y=.315+.006*breath+.024*step*step+.023*air-.04*landing;
    body.rotation.set(.043*pace+.13*run+.08*air,.08*step+.05*breath,-.045*step-.12*lean);
    body.scale.set(1+.042*landing,1-.087*landing+.018*air+.006*breath,1+.042*landing);
    for(const {s,hip,knee,ankle,eye,shoulder,hand} of limbs){
      eye.scale.y=1-.93*blink;
      const passing=Math.max(0,s*cos(stride))*ground;
      const swing=(.47+.28*run)*s*step;
      const flex=(.78+.16*s)*air+passing*(.47+.52*run)+landing*.45;
      hip.rotation.x=(-.34+.29*s)*air-swing-.44*flex*(1-air);
      hip.rotation.z=s*(.018+.282*air);
      knee.rotation.x=flex;
      ankle.rotation.x=.2*air+swing+(.24*passing-.56*flex)*(1-air);
      // Project the two GLB leg segments onto the vertical axis for foot contact.
      const a=hip.rotation.x,b=a+flex;
      hip.position.y=.044+.127*cos(a)+.020*sin(a)+.121*cos(b)-.013*sin(b)+.049*passing+.025*air;
      shoulder.rotation.set(-.012+s*step*(.43+.26*run)+.12*air,0,s*(.07+.12*Math.abs(step)+.94*air+.025*breath));
      hand.rotation.x=.17*s*step;
    }
  }
  function pose(seconds) {
    // Upstream frog.js applies a neutral standing pose before the additive
    // laugh rotations. Do not let knee flex or hip offsets accumulate.
    limbs.forEach(({hip,knee,ankle,eye},i)=>{
      eye.scale.y=1;
      hip.rotation.x=knee.rotation.x=ankle.rotation.x=0;
      hip.rotation.z=(2*i-1)*.018;
      hip.position.y=.292;
    });
    laugh(seconds);
  }
  pose(0);
  return {root:scene,pose,walk};
}
