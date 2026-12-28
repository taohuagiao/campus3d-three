import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function loadFrog(bytes) {
  const loader=new GLTFLoader();
  const {scene}=bytes ? await loader.parseAsync(bytes,'') : await loader.loadAsync('./models/frog.glb');
  const part=name=>scene.getObjectByName(name);
  const body=part('Body'), mouth=part('Mouth'), lip=part('BottomLip');
  const sides=['R','L'].map(id=>({eye:part('Eye'+id),arm:part('Shoulder'+id),hand:part('Hand'+id)}));
  // The exported mouth vertices are in Pear space, not relative to the lips.
  mouth.geometry.computeBoundingBox();
  const hinge=mouth.geometry.boundingBox.max.y;
  function pose(time,open,spread) {
    const beat=Math.sin(time*13);
    body.rotation.z=.045*beat*spread;
    body.rotation.x=-.08*open;
    body.scale.y=1+.045*open;
    mouth.scale.y=1+5*open;
    mouth.position.y=hinge*(1-mouth.scale.y);
    mouth.position.z=.012*open;
    lip.position.y=-.032*open;
    lip.position.z=.013*open;
    sides.forEach(({eye,arm,hand},i)=>{
      const side=i*2-1;
      eye.scale.y=1-.55*open;
      arm.rotation.z=side*(.07+spread*(1.86+.19*beat*side+.22*open));
      hand.rotation.z=side*(-.32+.37*beat*spread);
    });
  }
  return {root:scene,pose};
}
