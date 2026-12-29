import { Texture } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Raw GLB bytes are cached per URL so each character can be built as many
// times as needed (local walker, remote players) without re-downloading.
const byteCache=new Map();
const pending=new Map();

export function loadCharacterBytes(url){
  if(byteCache.has(url))return byteCache.get(url);
  if(!pending.has(url)){
    const request=fetch(url).then(async(response)=>{
      if(!response.ok)throw new Error(`角色资源加载失败 ${url} (HTTP ${response.status})`);
      const buffer=await response.arrayBuffer();
      byteCache.set(url,buffer);
      pending.delete(url);
      return buffer;
    }).catch((error)=>{
      pending.delete(url);
      throw error;
    });
    pending.set(url,request);
  }
  return pending.get(url);
}

export function preloadCharacters(urls){
  return Promise.all([...new Set(urls)].map(loadCharacterBytes));
}

export async function characterScene(url,bytes){
  const loader=new GLTFLoader();
  // Node geometry checks have no DOM or image decoder.
  if(bytes && !globalThis.document?.createElementNS && !globalThis.createImageBitmap){
    loader.register(()=>({name:'GeometryOnly',loadTexture:async()=>new Texture()}));
  }
  const data=bytes ?? await loadCharacterBytes(url);
  const gltf=await loader.parseAsync(data,'');
  return gltf.scene;
}
