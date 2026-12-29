import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = selector => document.querySelector(selector);
const canvas = $('canvas');
const select = $('select');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#eff1f4');
const camera = new THREE.PerspectiveCamera(36);
const controls = new OrbitControls(camera, canvas);
controls.maxPolarAngle = Math.PI / 2;
const sun = new THREE.DirectionalLight(0xfff1dc, 2.15);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -.00025;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.ShadowMaterial({ opacity: .2 }));
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
const grid = new THREE.GridHelper(1, 60, 0x96a3b4, 0xc9d1db);
grid.material.transparent = true;
grid.material.opacity = .55;
scene.add(grid, floor, sun, sun.target, new THREE.HemisphereLight(0xfffdfa, 0xcdd9e4, 1.95));

const modes = {
  original: null,
  white: new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, side: THREE.DoubleSide }),
  wire: new THREE.MeshBasicMaterial({ color: 0x284769, wireframe: true })
};
const directions = {
  front: [0,0,1], back: [0,0,-1], left: [-1,0,0], right: [1,0,0],
  top: [0,1,.00001], angle: [1,.75,1]
};
const size = new THREE.Vector3();
let model, view = 'angle', mode = 'original', request = 0;
const render = () => renderer.render(scene, camera);
function update() {
  renderer.shadowMap.needsUpdate = true;
  render();
}
function press(key, value) {
  for (const button of document.querySelectorAll('[data-' + key + ']')) {
    button.setAttribute('aria-pressed', String(button.dataset[key] === value));
  }
}

// Adapt the eight-corner perspective fit from model-view.js to a centered GLB.
function fit(key) {
  view = key;
  press('view', key);
  if (!model) return;
  const dir = new THREE.Vector3(...directions[key]).normalize();
  const right = new THREE.Vector3().crossVectors(camera.up, dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right);
  const tan = Math.tan(camera.fov * Math.PI / 360);
  let distance = 0;
  for (const x of [-.5,.5]) for (const y of [-.5,.5]) for (const z of [-.5,.5]) {
    const p = new THREE.Vector3(x,y,z).multiply(size);
    distance = Math.max(distance, p.dot(dir) + 1.14 * Math.max(
      Math.abs(p.dot(up)), Math.abs(p.dot(right)) / camera.aspect
    ) / tan);
  }
  controls.target.set(0,0,0);
  camera.position.copy(dir).multiplyScalar(distance);
  controls.update();
  update();
}
controls.addEventListener('change', render);
controls.addEventListener('start', () => {
  view = null;
  press('view', null);
});
new ResizeObserver(() => {
  const {clientWidth:w, clientHeight:h} = $('main');
  if (!w || !h) return;
  renderer.setSize(w,h,false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (model && view) fit(view);
  else render();
}).observe($('main'));

const originals = new WeakMap();
function applyMode(root, key) {
  root?.traverse(obj => {
    if (!obj.isMesh) return;
    if (!originals.has(obj)) originals.set(obj, obj.material);
    obj.material = modes[key] ?? originals.get(obj);
  });
}

function dispose(root) {
  if (!root) return;
  root.removeFromParent();
  applyMode(root, "original");
  const resources = new Set();
  root.traverse(obj => {
    if (obj.geometry) resources.add(obj.geometry);
    if (obj.skeleton) resources.add(obj.skeleton);
    if (obj.isInstancedMesh) resources.add(obj);
    for (const mat of [obj.material].flat()) {
      if (!mat) continue;
      resources.add(mat);
      for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) {
    resource.dispose();
    if (resource.isTexture) resource.image?.close?.();
  }
}

function display(root, bytes, name) {
  const bounds = new THREE.Box3().setFromObject(root);
  const dimensions = bounds.getSize(new THREE.Vector3());
  const radius = dimensions.length() * .6;
  if (!Number.isFinite(radius) || radius <= 0) throw Error('模型没有有效尺寸');
  const materials = new Set();
  let triangles = 0;
  root.traverse(obj => {
    if (!obj.isMesh) return;
    obj.castShadow = obj.receiveShadow = true;
    const g = obj.geometry;
    triangles += (g.index ?? g.attributes.position).count / 3 * (obj.isInstancedMesh ? obj.count : 1);
    for (const mat of [obj.material].flat()) materials.add(mat);
  });
  dispose(model);
  model = root;
  model.position.sub(bounds.getCenter(new THREE.Vector3()));
  applyMode(model, mode);
  scene.add(model);
  size.copy(dimensions);
  grid.position.y = -size.y / 2 - radius * .0002;
  grid.scale.setScalar(3 * radius);
  floor.position.y = grid.position.y - radius * .0002;
  floor.scale.setScalar(10 * radius);
  sun.position.set(-1,.94,.5).multiplyScalar(radius * 2);
  sun.shadow.normalBias = radius * .0008;
  Object.assign(sun.shadow.camera, {
    left:-radius, right:radius, top:radius, bottom:-radius, near:radius*.01, far:6*radius
  });
  sun.shadow.camera.updateProjectionMatrix();
  camera.near = radius / 1000;
  camera.far = radius * 200;
  camera.updateProjectionMatrix();
  controls.maxDistance = radius * 100;
  controls.minDistance = radius * .01;
  $('#name').textContent = name;
  $('#size').textContent = size.toArray().map(v => v.toFixed(2)).join(' × ') + ' m';
  $('#faces').textContent = Math.round(triangles).toLocaleString('zh-CN');
  $('#materials').textContent = materials.size;
  $('#bytes').textContent = bytes >= 1048576 ? (bytes/1048576).toFixed(2)+' MB' : (bytes/1024).toFixed(1)+' KB';
  fit(view || 'angle');
}

const files = import.meta.glob(['../exports/{buildings,library}/*.glb', '!../exports/buildings/Buildings.glb'],
  { eager:true, query:'?url', import:'default' });
for (const path of Object.keys(files).sort((a,b) => a.localeCompare(b,'zh-CN',{numeric:true}))) {
  const name = path.endsWith('/Library.glb') ? '图书馆（library）' : path.split('/').pop().slice(0,-4);
  select.add(new Option(name, path));
  if (name === '图书馆') select.value = path;
}
let local;
const loader = new GLTFLoader();
function status(message) {
  $('output').textContent = message;
  $('output').hidden = !message;
}
async function load() {
  const id = ++request;
  const key = select.value;
  if (!key) return status('请拖入 GLB 文件');
  const name = select.selectedOptions[0].text;
  status('正在加载 ' + name + '…');
  let root;
  try {
    let data;
    if (key === 'local') data = await local.arrayBuffer();
    else {
      const response = await fetch(files[key], { cache:'no-store' });
      if (!response.ok) throw Error('HTTP ' + response.status);
      data = await response.arrayBuffer();
    }
    if (id !== request) return;
    root = (await loader.parseAsync(data, '')).scene;
    if (id !== request) return dispose(root);
    display(root, data.byteLength, name);
    status('');
  } catch (error) {
    if (root !== model) dispose(root);
    if (id === request) status('加载失败，请检查 GLB 文件或重新选择。' + error.message);
  }
}
function openFile(file) {
  if (!file) return;
  if (!/\.glb$/i.test(file.name)) return status('请选择 .glb 文件');
  local = file;
  select.querySelector('[value="local"]')?.remove();
  select.add(new Option(file.name, 'local', false, true));
  load();
}
window.ondragover = e => e.preventDefault();
window.ondrop = e => {
  e.preventDefault();
  openFile(e.dataTransfer.files[0]);
};
$('#open').onclick = () => $('input[type=file]').click();
$('input[type=file]').onchange = e => {
  openFile(e.target.files[0]);
  e.target.value = '';
};
select.onchange = load;
$('#reload').onclick = load;
$('#views').onclick = e => {
  if (e.target.dataset.view) fit(e.target.dataset.view);
};
$('#modes').onclick = e => {
  if (!e.target.dataset.mode) return;
  mode = e.target.dataset.mode;
  applyMode(model, mode);
  press('mode', mode);
  update();
};
$('#grid').onchange = e => {
  grid.visible = e.target.checked;
  render();
};
$('#shadow').onchange = e => {
  floor.visible = renderer.shadowMap.enabled = e.target.checked;
  update();
};
$('#toggle').onclick = e => {
  const hidden = $('#tools').hidden = !$('#tools').hidden;
  e.currentTarget.setAttribute('aria-expanded', String(!hidden));
  e.currentTarget.textContent = hidden ? '‹ 展开工具' : '收起工具 ›';
};
$('#save').onclick = () => {
  if (!model) return;
  render();
  const link = document.createElement('a');
  link.download = $('#name').textContent + '.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
};
load();
