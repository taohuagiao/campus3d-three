import { Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function characterScene(url,bytes){
  const loader=new GLTFLoader();
  // Node geometry checks have no DOM or image decoder.
  if(bytes && !globalThis.document?.createElementNS && !globalThis.createImageBitmap){
    loader.register(()=>({name:'GeometryOnly',loadTexture:async()=>new Texture()}));
  }
  const gltf=bytes?await loader.parseAsync(bytes,''):await loader.loadAsync(url);
  return gltf.scene;
}
