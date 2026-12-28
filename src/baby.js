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
  const limbs=['R','L'].map(id=>({hip:part('Hip'+id),knee:part('Knee'+id),ankle:part('Ankle'+id)}));
  function pose(seconds) {
    // Upstream frog.js applies a neutral standing pose before the additive
    // laugh rotations. Do not let knee flex or hip offsets accumulate.
    limbs.forEach(({hip,knee,ankle},i)=>{
      hip.rotation.x=knee.rotation.x=ankle.rotation.x=0;
      hip.rotation.z=(2*i-1)*.018;
      hip.position.y=.292;
    });
    laugh(seconds);
  }
  pose(0);
  return {root:scene,pose};
}
