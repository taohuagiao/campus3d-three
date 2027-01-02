import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {glb,scheduled} from './resources.js';
import {buildingFinish,shadowReceiver,sharedReflection} from './render/finishes.js';
import { dormRange, dormImages } from './dorm-render.js';
import { LoadingManager } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildings, teachingAssets, dormAssets, diningAssets, gateAssets } from './building-registry.js';

const pending = Symbol.for('campus.building.pending');

// Only identically authored finishes are shared. Keep signs per wing.
const finishes = new Map();
const common = new Set(['floor','tile','brick','stone','sand','roof','steel','lamp','frame','glass','curtain','door','fire','dark']);
function shareFinish(node, dorm=false) {
  const mat = node.material;
  if (dorm) {
    if (mat.name.startsWith('Sign')) return;
    if (!mat.name.startsWith('Dorm/')) mat.name='Dorm/'+mat.name;
  } else if (!common.has(mat.name)&&!mat.name.startsWith('Dining/')) return;
  const slot = finishes.get(mat.name);
  if (!slot) {
    finishes.set(mat.name, { mat, count: 1 });
    return;
  }
  slot.count++;
  if (slot.mat===mat) return;
  for (const value of Object.values(mat)) if (value?.isTexture && !Object.values(slot.mat).includes(value)) {
    value.dispose();
    value.image?.close?.();
  }
  mat.dispose();
  node.material = slot.mat;
}

function release(root) {
  const resources = new Set();
  root.traverse(node => {
    if (!node.isMesh) return;
    if (node.isInstancedMesh) node.dispose();
    resources.add(node.geometry);
    for (const material of [node.material].flat()) {
      const slot = finishes.get(material.name);
      if (slot?.mat === material) {
        if (--slot.count) continue;
        finishes.delete(material.name);
      }
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture && !sharedReflection(value)) resources.add(value);
    }
  });
  for (const resource of resources) {
    resource.dispose();
    if (resource.isTexture) resource.image?.close?.();
  }
}

async function mount(item, config, campus, renderer, images, progress, yieldFrame) {
  const parent = config.legacy ? campus.group : item.group;
  const old = config.legacy ?? parent.children.filter(node => !config.retain?.includes(node.name));
  if (config.fallback?.trim) {
    const trim = parent.getObjectByName(config.fallback.trim);
    if (trim && !old.includes(trim)) old.push(trim);
  }
  const visibility = new Map(old.map(node => [node, node.visible]));
  const previous = { entrance: item.entrance, entranceYaw: item.entranceYaw };
  const picks = campus.interactiveMeshes;
  const original = picks.filter(node => node.userData.itemId === config.id);
  let model, disposeRange;
  try {
    const loader = new GLTFLoader(new LoadingManager()).setMeshoptDecoder(MeshoptDecoder);
    images(loader.manager);
    let missing = false;
    loader.manager.onError = () => { missing = true; };
    const url=globalThis.offlineTeaching?.[config.url]??config.url;
    const bytes=await glb(url,progress);
    await yieldFrame();
    model=(await loader.parseAsync(bytes,config.url.slice(0,config.url.lastIndexOf('/')+1))).scene;
    await yieldFrame();
    const meshes = [];
    model.traverse(node => {
      if (!node.isMesh) return;
      node.userData.itemId = config.id;
      const materials = [node.material].flat();
      node.castShadow = materials.some(m => !m.transparent);
      node.receiveShadow = true;
      for (const material of materials) if (material.transparent) {
        material.depthWrite = false;
        material.forceSinglePass = true;
      }
      meshes.push(node);
    });
    if (missing || !meshes.length) throw Error('建筑资源不完整');
    if (config.dining) {
      for (const mesh of meshes) {
        const mat=mesh.material;
        if (!mat.name.startsWith('Dining/')) mat.name='Dining/'+mat.name;
      }
      const contents=item.diningContents;
      model.userData.updateRange=eye=>{
        const nearby=eye.distanceToSquared(model.position)<105*105;
        for (const floor of contents) floor.visible=nearby;
      };
      disposeRange=()=>{for(const floor of contents)floor.visible=true};
    }
    if (config.legacy || config.dorm) for (const mesh of meshes) shareFinish(mesh,config.dorm);
    for(const mesh of meshes)for(const mat of [mesh.material].flat()){
      buildingFinish(mat);
      shadowReceiver(mat);
    }
    if (config.dorm) disposeRange=dormRange(item,model,meshes);
    model.name = config.name + ' · GLB';
    model.position.set(config.x, config.elevation, config.z);
    model.rotation.y = config.yaw;
    model.scale.setScalar(config.scale);
    parent.add(model);
    model.updateWorldMatrix(true, true);
    for (const node of old) node.visible = false;
    if (config.collision) campus.interiors.unshift(config.collision);
    for (const node of original) if (picks.includes(node)) picks.splice(picks.indexOf(node), 1);
    if (config.pickable !== false) picks.push(...meshes);
    if (config.entrance) {
      item.entrance = config.entrance;
      item.entranceYaw = config.entranceYaw;
    }
    item.asset = model;
    if (config.dorm) {
      item.layout.activeLinks=config.links;
      const obstacle=campus.obstacles.indexOf(item.layout.branchObstacle);
      if(obstacle>=0)campus.obstacles.splice(obstacle,1);
      item.layout.exterior?.(true);
    }
    return () => {
      if (item.asset !== model) return;
      for (const node of meshes) if (picks.includes(node)) picks.splice(picks.indexOf(node), 1);
      picks.push(...original);
      model.removeFromParent();
      disposeRange?.();
      release(model);
      for (const [node, visible] of visibility) node.visible = visible;
      const index = campus.interiors.indexOf(config.collision);
      if (index >= 0) campus.interiors.splice(index, 1);
      Object.assign(item, previous);
      if (config.dorm) {
        delete item.layout.activeLinks;
        if(item.layout.branchObstacle)campus.obstacles.push(item.layout.branchObstacle);
        item.layout.exterior?.(false);
      }
      delete item.asset;
      delete item[pending];
      renderer.shadowMap.needsUpdate = true;
    };
  } catch (error) {
    disposeRange?.();
    if (model) release(model);
    delete item[pending];
    console.warn(config.name + '加载失败，保留原建筑', error);
  }
}

export function loadBuildings(campus, renderer, onProgress, {limit=3,score=()=>0,overview=()=>false}={}) {
  const images=dormImages();
  const assets=[...buildings, ...teachingAssets(campus), ...dormAssets(campus), ...diningAssets(campus), ...gateAssets(campus)];
  const items=assets.map(config=>config.item ?? campus.itemMap.get(config.id));
  const total=items.filter(Boolean).length;
  const sizes=new Map(),failed=new Set();
  let done=0,bytes=0,frame=Promise.resolve();
  // Only one new parse or scene attachment starts per scheduling slot.
  function yieldFrame(){
    frame=frame.then(()=>new Promise(resolve=>setTimeout(resolve,16)));
    return frame;
  }
  const report=()=>onProgress?.(done,total,failed.size,bytes);
  async function run(config){
    const item=config.item??campus.itemMap.get(config.id);
    if(!item)return;
    const progress=size=>{
      bytes+=size-(sizes.get(config)??0);
      sizes.set(config,size);
      report();
    };
    item[pending]??=mount(item,config,campus,renderer,images,progress,yieldFrame);
    const dispose=await item[pending];
    if(!dispose)failed.add(config);
    done++;
    // At rest the overview can reuse the previous frame. Coalesce static
    // shadows and redraws, but refresh immediately for walk/flight arrivals.
    if(done===total||done%8===0||!overview())renderer.shadowMap.needsUpdate=true;
    report();
    return dispose;
  }
  const ready=scheduled(assets,limit,score,run);
  let retrying=false;
  campus.retryBuildings=async()=>{
    if(retrying||done!==total||!failed.size)return;
    retrying=true;
    const retry=[...failed];
    failed.clear();
    done-=retry.length;
    report();
    try{
      const results=await ready;
      await scheduled(retry,limit,score,async config=>{
        results[assets.indexOf(config)]=await run(config);
      });
    }finally{retrying=false}
  };
  report();
  return ready;
}
