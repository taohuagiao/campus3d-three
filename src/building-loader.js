import { LoadingManager } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildings, teachingAssets } from './building-registry.js';

const pending = Symbol.for('campus.building.pending');

// Only identically authored finishes are shared. Keep signs per wing.
const finishes = new Map();
const common = new Set(['floor','tile','brick','stone','sand','roof','steel','lamp','frame','glass','curtain','door','fire','dark']);
function shareFinish(node) {
  const mat = node.material;
  if (!common.has(mat.name)) return;
  const slot = finishes.get(mat.name);
  if (!slot) {
    finishes.set(mat.name, { mat, count: 1 });
    return;
  }
  slot.count++;
  for (const value of Object.values(mat)) if (value?.isTexture) {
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
    resources.add(node.geometry);
    for (const material of [node.material].flat()) {
      const slot = finishes.get(material.name);
      if (slot?.mat === material) {
        if (--slot.count) continue;
        finishes.delete(material.name);
      }
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) {
    resource.dispose();
    if (resource.isTexture) resource.image?.close?.();
  }
}

async function mount(item, config, campus, renderer) {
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
  let model;
  try {
    const loader = new GLTFLoader(new LoadingManager());
    let missing = false;
    loader.manager.onError = () => { missing = true; };
    model = (await loader.loadAsync(globalThis.offlineTeaching?.[config.url] ?? config.url)).scene;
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
    if (config.legacy) meshes.forEach(shareFinish);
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
    renderer.shadowMap.needsUpdate = true;
    return () => {
      if (item.asset !== model) return;
      for (const node of meshes) if (picks.includes(node)) picks.splice(picks.indexOf(node), 1);
      picks.push(...original);
      model.removeFromParent();
      release(model);
      for (const [node, visible] of visibility) node.visible = visible;
      const index = campus.interiors.indexOf(config.collision);
      if (index >= 0) campus.interiors.splice(index, 1);
      Object.assign(item, previous);
      delete item.asset;
      delete item[pending];
      renderer.shadowMap.needsUpdate = true;
    };
  } catch (error) {
    if (model) release(model);
    delete item[pending];
    console.warn(config.name + '加载失败，保留原建筑', error);
  }
}

export function loadBuildings(campus, renderer) {
  return Promise.all([...buildings, ...teachingAssets(campus)].map(config => {
    const item = config.item ?? campus.itemMap.get(config.id);
    if (!item) return;
    item[pending] ??= mount(item, config, campus, renderer);
    return item[pending];
  }));
}
