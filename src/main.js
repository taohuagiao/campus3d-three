import * as THREE from 'three';
import './style.css';
import { CATEGORY_COLORS, buildCampus, getBaseRing } from './campus.js';
import { TourControls } from './controls.js';
import { polygonRings, ringToLocal } from './geo.js';
import { buildTerrainMesh, createSkyDome, loadTerrain } from './terrain.js';

const $ = (selector) => document.querySelector(selector);

const MODE_HINTS = {
  overview: '拖动旋转 · 滚轮缩放 · 右键平移 · 点击建筑或标签查看详情',
  walk: 'WASD 移动 · 拖动转向 · Shift 奔跑 · 空格跳跃 · Esc 返回总览',
  fly: 'WASD 飞行 · E 上升 · Q 下降 · Shift 加速 · Esc 返回总览',
};

const DEEP_LINK_ALIASES = {
  'north-gate': 'scene-11',
  'east-gate': 'scene-12',
  'west-lake': 'scene-1',
  'east-lake': 'scene-2',
  'wisdom-spring': 'scene-3',
  'wisdom-plaza': 'scene-4',
  field: 'scene-8',
  library: 'building-25',
};

function setupScene(geojson, terrain) {
  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    logarithmicDepthBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#bdd3dd');
  scene.fog = new THREE.Fog('#c6dae1', 900, 5800);

  const camera = new THREE.PerspectiveCamera(
    52,
    window.innerWidth / window.innerHeight,
    0.5,
    14000,
  );

  const sky = createSkyDome();
  sky.frustumCulled = false;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight('#edf6ff', '#59664e', 1.45);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff1d6', 2.45);
  sun.position.set(-520, 780, -360);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -700;
  sun.shadow.camera.right = 700;
  sun.shadow.camera.top = 700;
  sun.shadow.camera.bottom = -700;
  sun.shadow.camera.near = 160;
  sun.shadow.camera.far = 2200;
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.45;
  scene.add(sun, sun.target);

  const fill = new THREE.DirectionalLight('#cfe0ea', 0.36);
  fill.position.set(420, 260, 520);
  scene.add(fill);

  const baseRing = getBaseRing(geojson);
  const baseRingLocal = ringToLocal(baseRing);
  terrain.setBaseRing(baseRingLocal);
  terrain.setFootprints(
    geojson.features
      .filter((feature) => feature.properties.kind === 'building')
      .flatMap((feature) => polygonRings(feature.geometry).map((rings) => rings.map(ringToLocal))),
  );
  const terrainMesh = buildTerrainMesh(terrain, baseRing);
  scene.add(terrainMesh);

  const campus = buildCampus(geojson, terrain);
  scene.add(campus.group);

  const controls = new TourControls(camera, renderer.domElement, {
    terrain,
    obstacles: campus.obstacles,
    baseRingLocal: ringToLocal(baseRing),
    onModeChange: handleModeChange,
  });

  setupInterface(scene, camera, controls, campus);

  window.campus3d = { scene, camera, renderer, controls, campus, terrain };

  const resize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', resize);

  let lastTime = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    controls.update(dt);
    updateLabels(camera, controls);
    updateCompass(controls);
    renderer.render(scene, camera);
  });
}

let labelEntries = [];
let labelsVisible = true;
let selectedItem = null;
let selectionHelper = null;

function handleModeChange(mode) {
  document.body.dataset.mode = mode;
  document.querySelectorAll('.mode-switch button').forEach((button) => {
    button.classList.toggle('active', button.dataset.mode === mode);
  });
  const hud = $('#hud');
  if (hud) hud.textContent = MODE_HINTS[mode] || '';
  const joystick = $('#joystick');
  if (joystick) {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    joystick.classList.toggle('is-hidden', !(mode !== 'overview' && coarse));
  }
  const panel = $('#panel');
  if (panel) {
    if (mode === 'overview' && window.matchMedia('(min-width: 901px)').matches) {
      panel.classList.add('is-open');
    } else if (mode !== 'overview') {
      panel.classList.remove('is-open');
    }
  }
  if (mode !== 'overview') {
    selectedItem = null;
    $('#info-card')?.classList.add('is-hidden');
    document.querySelectorAll('.campus-label.selected').forEach((el) => {
      el.classList.remove('selected');
    });
    document.querySelectorAll('.list-item.active').forEach((el) => {
      el.classList.remove('active');
    });
    if (selectionHelper) {
      selectionHelper.removeFromParent();
      selectionHelper.geometry.dispose();
      selectionHelper.material.dispose();
      selectionHelper = null;
    }
  }
}

function setupInterface(scene, camera, controls, campus) {
  const labelsEl = $('#labels');
  const panel = $('#panel');
  const listEl = $('#item-list');
  const infoCard = $('#info-card');
  const splash = $('#splash');
  const loading = $('#loading');
  const searchInput = $('#search');

  const buildings = campus.items.filter((item) => item.type === 'building');
  const scenes = campus.items.filter((item) => item.type === 'scene');
  const items = campus.items;

  // labels
  labelEntries = items.map((item) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `campus-label${item.type === 'scene' ? ' scene' : ''}`;
    el.dataset.id = item.id;
    el.style.display = 'none';
    const dot = document.createElement('span');
    dot.className = 'label-dot';
    dot.style.background = item.color || CATEGORY_COLORS.scene;
    const text = document.createElement('span');
    text.textContent = item.name;
    el.append(dot, text);
    el.addEventListener('click', (event) => {
      event.stopPropagation();
      pickItem(item, controls.mode === 'overview');
    });
    labelsEl.appendChild(el);
    return { item, el };
  });

  // sidebar list
  function renderList(query = '') {
    const q = query.trim().toLowerCase();
    const matches = (item) =>
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.categoryLabel.toLowerCase().includes(q);
    listEl.replaceChildren();
    const sections = [
      ['建筑', buildings.filter(matches)],
      ['场景', scenes.filter(matches)],
    ];
    let total = 0;
    for (const [title, sectionItems] of sections) {
      if (!sectionItems.length) continue;
      total += sectionItems.length;
      const heading = document.createElement('div');
      heading.className = 'list-heading';
      heading.textContent = `${title} · ${sectionItems.length}`;
      listEl.appendChild(heading);
      for (const item of sectionItems) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'list-item';
        button.dataset.id = item.id;
        if (selectedItem?.id === item.id) button.classList.add('active');
        const dot = document.createElement('span');
        dot.className = 'item-dot';
        dot.style.background = item.color;
        const main = document.createElement('span');
        main.className = 'item-main';
        const name = document.createElement('strong');
        name.textContent = item.name;
        const meta = document.createElement('small');
        meta.textContent = item.type === 'building'
          ? `${item.categoryLabel} · 约 ${Math.round(item.height)} 米${item.levels ? ` · ${item.levels} 层` : ''}`
          : item.note;
        main.append(name, meta);
        button.append(dot, main);
        button.addEventListener('click', () => {
          pickItem(item, controls.mode === 'overview');
          if (window.matchMedia('(max-width: 900px)').matches) {
            panel.classList.remove('is-open');
          }
        });
        listEl.appendChild(button);
      }
    }
    if (!total) {
      const empty = document.createElement('div');
      empty.className = 'list-empty';
      empty.textContent = '没有找到匹配的地点';
      listEl.appendChild(empty);
    }
  }
  renderList();
  searchInput.addEventListener('input', () => renderList(searchInput.value));

  function pickItem(item, focus) {
    selectItem(item);
    if (focus && controls.mode === 'overview') controls.focusItem(item);
  }

  function selectItem(item) {
    selectedItem = item;
    document.querySelectorAll('.campus-label').forEach((el) => {
      el.classList.toggle('selected', el.dataset.id === item.id);
    });
    document.querySelectorAll('.list-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.id === item.id);
    });

    $('#info-category').textContent = item.categoryLabel;
    $('#info-name').textContent = item.name;
    const meta = item.type === 'building'
      ? `约 ${Math.round(item.height)} 米${item.levels ? ` · 约 ${item.levels} 层` : ''}`
      : '校园场景';
    $('#info-meta').textContent = meta;
    $('#info-note').textContent = item.note || (item.type === 'building' ? '点击“开始漫游”可步行浏览校园。' : '');
    infoCard.classList.remove('is-hidden');

    if (selectionHelper) {
      scene.remove(selectionHelper);
      selectionHelper.geometry.dispose();
      selectionHelper.material.dispose();
      selectionHelper = null;
    }
    if (item.type === 'building' && item.box) {
      selectionHelper = new THREE.Box3Helper(item.box.clone().expandByScalar(1.4), 0xffdf8a);
      selectionHelper.material.depthTest = false;
      selectionHelper.material.transparent = true;
      selectionHelper.material.opacity = 0.9;
      scene.add(selectionHelper);
    }
    history.replaceState(null, '', `#${encodeURIComponent(item.id)}`);
  }

  function clearSelection() {
    selectedItem = null;
    infoCard.classList.add('is-hidden');
    document.querySelectorAll('.campus-label.selected').forEach((el) => {
      el.classList.remove('selected');
    });
    document.querySelectorAll('.list-item.active').forEach((el) => {
      el.classList.remove('active');
    });
    if (selectionHelper) {
      scene.remove(selectionHelper);
      selectionHelper.geometry.dispose();
      selectionHelper.material.dispose();
      selectionHelper = null;
    }
    history.replaceState(null, '', `${location.pathname}${location.search}`);
  }
  $('#info-close').addEventListener('click', clearSelection);

  // mode buttons
  document.querySelectorAll('.mode-switch button').forEach((button) => {
    button.addEventListener('click', () => {
      controls.setMode(button.dataset.mode);
    });
  });

  $('#labels-toggle').addEventListener('click', (event) => {
    labelsVisible = !labelsVisible;
    labelsEl.classList.toggle('is-hidden', !labelsVisible);
    event.currentTarget.classList.toggle('active', labelsVisible);
  });

  $('#home-button').addEventListener('click', () => {
    if (controls.mode === 'overview') controls.focusHome();
    else controls.setMode('overview');
  });

  $('#panel-toggle').addEventListener('click', () => panel.classList.toggle('is-open'));
  $('#panel-close').addEventListener('click', () => panel.classList.remove('is-open'));

  const isDesktop = window.matchMedia('(min-width: 901px)').matches;
  if (isDesktop) panel.classList.add('is-open');

  // splash
  const hideSplash = () => splash.classList.add('is-hidden');
  $('#start-walk').addEventListener('click', () => {
    hideSplash();
    controls.setMode('walk');
  });
  $('#start-overview').addEventListener('click', () => {
    hideSplash();
    controls.setMode('overview');
  });

  // click picking in overview
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = null;
  canvasPointerEvents(controls, (start) => {
    downPos = start;
  }, (end) => {
    if (!downPos || controls.mode !== 'overview') {
      downPos = null;
      return;
    }
    const moved = Math.hypot(end.x - downPos.x, end.y - downPos.y);
    downPos = null;
    if (moved > 6) return;
    pointer.set(
      (end.x / window.innerWidth) * 2 - 1,
      -(end.y / window.innerHeight) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(campus.interactiveMeshes, false);
    if (!hits.length) return;
    const item = campus.itemMap.get(hits[0].object.userData.itemId);
    if (item) pickItem(item, true);
  });

  // joystick
  const joystickEl = $('#joystick');
  const knob = joystickEl.querySelector('.joystick-knob');
  let joyId = null;
  let joyCenter = { x: 0, y: 0 };
  const maxRadius = 36;
  const resetJoystick = () => {
    joyId = null;
    knob.style.transform = 'translate(-50%, -50%)';
    controls.setJoystick(0, 0);
  };
  const moveJoystick = (event) => {
    if (joyId !== event.pointerId) return;
    const dx = event.clientX - joyCenter.x;
    const dy = event.clientY - joyCenter.y;
    const length = Math.hypot(dx, dy);
    const k = length > maxRadius ? maxRadius / length : 1;
    const x = dx * k;
    const y = dy * k;
    knob.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
    controls.setJoystick(x / maxRadius, -y / maxRadius);
  };
  joystickEl.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    joyId = event.pointerId;
    const rect = joystickEl.getBoundingClientRect();
    joyCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    try {
      joystickEl.setPointerCapture?.(event.pointerId);
    } catch {
      // synthetic pointer events in tests may not have an active pointer id
    }
    moveJoystick(event);
  });
  joystickEl.addEventListener('pointermove', moveJoystick);
  joystickEl.addEventListener('pointerup', resetJoystick);
  joystickEl.addEventListener('pointercancel', resetJoystick);

  // deep links
  const resolveHash = () => {
    const raw = decodeURIComponent(location.hash.slice(1));
    if (!raw) return null;
    const key = raw.startsWith('visit-') ? raw.slice(6) : raw;
    const id = DEEP_LINK_ALIASES[key] || key;
    return campus.itemMap.get(id) || null;
  };
  const focusFromHash = () => {
    const item = resolveHash();
    if (!item) return false;
    selectItem(item);
    if (controls.mode === 'overview') controls.focusItem(item);
    return true;
  };
  window.addEventListener('hashchange', () => {
    if (!location.hash) return;
    hideSplash();
    focusFromHash();
  });

  handleModeChange(controls.mode);
  loading.classList.add('is-hidden');
  if (!focusFromHash()) {
    splash.classList.remove('is-hidden');
  } else {
    splash.classList.add('is-hidden');
  }
}

function canvasPointerEvents(controls, onDown, onUp) {
  const canvas = $('#scene');
  let start = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (controls.mode !== 'overview' || event.button !== 0) return;
    start = { x: event.clientX, y: event.clientY };
    onDown(start);
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!start) return;
    onUp({ x: event.clientX, y: event.clientY });
    start = null;
  });
  canvas.addEventListener('pointercancel', () => {
    start = null;
  });
}

function updateLabels(camera, controls) {
  if (!labelsVisible || !labelEntries.length) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const forward = new THREE.Vector3();
  camera.getWorldDirection(forward);
  const toPoint = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const maxDistance = controls.mode === 'overview' ? 4200 : controls.mode === 'fly' ? 1600 : 460;
  const placed = [];

  const ordered = [...labelEntries].sort((a, b) => {
    if (a.item.id === selectedItem?.id) return -1;
    if (b.item.id === selectedItem?.id) return 1;
    if (a.item.type === b.item.type) return 0;
    return a.item.type === 'building' ? -1 : 1;
  });

  for (const entry of ordered) {
    const { item, el } = entry;
    toPoint.subVectors(item.anchor, camera.position);
    const distance = toPoint.length();
    const visible =
      distance < maxDistance && toPoint.dot(forward) > 1 && distance > 2;
    if (!visible) {
      el.style.display = 'none';
      continue;
    }
    projected.copy(item.anchor).project(camera);
    if (projected.z < -1 || projected.z > 1) {
      el.style.display = 'none';
      continue;
    }
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;
    if (x < -80 || x > width + 80 || y < -30 || y > height + 30) {
      el.style.display = 'none';
      continue;
    }
    const isSelected = item.id === selectedItem?.id;
    const labelWidth = Math.min(150, item.name.length * 11.5 + 34);
    const rect = { x: x - labelWidth / 2, y: y - 12, w: labelWidth, h: 24 };
    if (!isSelected && placed.some((other) => (
      rect.x < other.x + other.w &&
      rect.x + rect.w > other.x &&
      rect.y < other.y + other.h &&
      rect.y + rect.h > other.y
    ))) {
      el.style.display = 'none';
      continue;
    }
    placed.push(rect);
    el.style.display = 'flex';
    el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    el.style.opacity = controls.mode === 'overview'
      ? '1'
      : String(Math.max(0.25, Math.min(1, 1 - (distance - 120) / 360)));
  }
}

function updateCompass(controls) {
  const needle = $('#compass-needle');
  if (!needle) return;
  needle.style.transform = `rotate(${-controls.getHeading()}rad)`;
}

async function boot() {
  const loadingText = $('#loading-text');
  try {
    loadingText.textContent = '正在加载校园地形…';
    const terrain = await loadTerrain();
    loadingText.textContent = '正在生成校园场景…';
    const response = await fetch('./data/campus.geojson');
    if (!response.ok) throw new Error(`校园数据加载失败 (HTTP ${response.status})`);
    const geojson = await response.json();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    setupScene(geojson, terrain);
  } catch (error) {
    console.error(error);
    loadingText.textContent = `加载失败：${error.message}`;
    const spinner = document.querySelector('.spinner');
    if (spinner) spinner.style.display = 'none';
  }
}

boot();
