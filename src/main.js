import { loadFrog } from './baby.js';
import { createWalker, bindWalker } from './walker.js';
import { tour, panorama } from './visits.js';
import { icon, pin } from './icons.js';
import { campusPlan } from './plan.js';
import { registerCampus } from './survey.js';
import * as THREE from 'three';
import './style.css';
import { buildCampus, getBaseRing } from './campus.js';
import { TourControls } from './controls.js';
import { polygonRings, ringToLocal } from './geo.js';
import { buildTerrainMesh, createSkyDome, loadTerrain } from './terrain.js';
import { preloadCharacters } from './character-glb.js';
import { characterModels } from './companions.js';
import { createNet } from './net.js';
import { createVoice } from './voice.js';

const $ = (selector) => document.querySelector(selector);

const MODE_HINTS = {
  overview: '',
  walk: 'WASD 移动 · Shift 跑 · 空格跳 · 按住 E 大笑 · V 换视角',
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

async function setupScene(geojson, terrain, frog) {
  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    logarithmicDepthBuffer: true,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  canvas.addEventListener('webglcontextrestored',()=>{renderer.shadowMap.needsUpdate=true});
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;


  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#bdd3dd');
  scene.fog = new THREE.Fog('#deeff6', 850, 1580);

  const camera = new THREE.PerspectiveCamera(
    40,
    window.innerWidth / window.innerHeight,
    0.12,
    14000,
  );

  const sky = createSkyDome();
  sky.frustumCulled = false;
  scene.add(sky);

  const hemi = new THREE.HemisphereLight('#edf6ff', '#59664e', 1.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff1d6', 2.15);
  sun.position.set(-440, 560, 340);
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
  const touch=matchMedia('(pointer: coarse)').matches;
  const indoorLight=new THREE.AmbientLight(0xfffdf5,1.62);
  scene.add(indoorLight);

  const controls = new TourControls(camera, renderer.domElement, {
    terrain,
    obstacles: campus.obstacles,
    interactiveMeshes: campus.interactiveMeshes,
    floorAt: campus.floorAt,
    baseRingLocal,
    onModeChange: handleModeChange,
    onTransitionEnd: (mode) => applyModeUI(mode),
  });

  const walker = createWalker(controls, frog);
  scene.add(walker.root);
  const updateWalker = bindWalker(walker, controls);
  let lens = camera;
  const updatePlan = setupInterface(renderer, scene, camera, controls, campus, geojson, () => lens, walker);
  const loadingLabel = $('#loading-text');
  if (loadingLabel) loadingLabel.textContent = '正在准备角色模型…';
  await walker.preload();
  $('#loading').hidden = true;

  const net = createNet({ scene, controls, walker, camera });
  const voice = createVoice({ net, camera, controls });
  window.campus3d = { scene, camera, renderer, controls, campus, terrain, walker, net, voice };

  let redraw = true;
  const resize = () => {
    redraw=true;
    camera.aspect = window.innerWidth / window.innerHeight;
    const overviewFov = Math.max(39, Math.min(72, 360 / Math.PI * Math.atan(0.58 / camera.aspect)));
    camera.userData.overviewFov = overviewFov;
    camera.fov = controls.mode==='overview' ? overviewFov : Math.max(62,overviewFov);
    camera.updateProjectionMatrix();
    controls.resizeOverview();
    scene.fog.near = Math.max(850, controls.orbit.maxDistance - 250);
    scene.fog.far = controls.orbit.maxDistance + 650;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.65));
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', resize);
  resize();

  // Reuse the last static frame outside animated third-person walking.
  const lastView = new THREE.Matrix4();
  const lastProjection = new THREE.Matrix4();
  let lastMode, lastItem, lastLabels;
  let lastTime = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if(!$('#survey').open)controls.update(dt);
    const walking=controls.mode==='walk' && !controls.transitioning;
    if(campus.dining?.animate(dt,camera.position))redraw=true;
    let locationText='';
    for(const area of campus.interiors){
      const label=area.update(walking ? camera.position : null,camera.position.y-1.7-controls.jumpOffset);
      if(label)locationText=label;
    }
    indoorLight.visible=!!locationText;
    sun.intensity=locationText ? .78 : 2.15;
    $('#labels').style.visibility=locationText?'hidden':'';
    $('#hud').classList.toggle('indoors',!!locationText);
    if(walking){
      const text=locationText ? locationText+' · '+(touch?'拖动转向':'V 切换视角') : touch?'左侧摇杆移动 · 拖动转向':MODE_HINTS.walk;
      if($('#hud').textContent!==text)$('#hud').textContent=text;
    }
    net.update(dt);
    voice.update();
    if(net.count) redraw = true;
    if(lastMode!==controls.mode && !controls.transitioning) {
      const overviewFov=camera.userData.overviewFov;
      camera.fov=controls.mode==='overview'?overviewFov:Math.max(62,overviewFov);
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    const previousLens=lens;
    lens=updateWalker(dt);
    if (!controls.transitioning && lens===previousLens && !walker.root.visible && lastView.equals(camera.matrixWorld) && lastProjection.equals(camera.projectionMatrix)
      && lastMode === controls.mode && lastItem === selectedItem && lastLabels === labelsVisible
      && !renderer.shadowMap.needsUpdate && !redraw) return;
    redraw=false;
    lastView.copy(camera.matrixWorld);
    lastProjection.copy(camera.projectionMatrix);
    lastMode=controls.mode;
    lastItem=selectedItem;
    lastLabels=labelsVisible;
    updatePlan(controls);
    updateLabels(lens, controls);
    updateCompass(controls);
    renderer.render(scene, lens);
  });
}

let labelEntries = [];
let labelsVisible = true;
let selectedItem = null;

let uiMode = 'overview';
let uiFrame = 0;
function applyModeUI(mode) {
  uiMode = mode;
  document.body.dataset.mode = mode;

  setActiveMode(mode);
  const touch=matchMedia('(pointer: coarse)').matches;
  $('#hud').textContent=touch ? '左侧摇杆移动 · 拖动转向' : MODE_HINTS[mode];
  $('#joystick').hidden=!(mode!=='overview' && touch);
  $('#vertical-keys').hidden=!(mode==='fly' && touch);
  // Let the new layout settle for one frame, then push chrome back in.
  cancelAnimationFrame(uiFrame);
  uiFrame=requestAnimationFrame(()=>{uiFrame=requestAnimationFrame(()=>document.body.classList.remove('mode-pending'))});
}

// Called the moment a mode switch begins. Leaving the class on during repeated
// clicks keeps every element parked off-screen until the last transition ends.
function setActiveMode(mode) {
  document.querySelectorAll('.mode-switch button').forEach(button=>{
    button.classList.toggle('active',button.dataset.mode===mode);
    button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
  });
}

function handleModeChange(mode) {
  cancelAnimationFrame(uiFrame);
  // Button feedback is immediate; only the layout waits for the camera.
  setActiveMode(mode);
  document.body.classList.add('mode-pending');
}

function setupInterface(renderer, scene, camera, controls, campus, geojson, activeLens, walker) {
  const panel=$('#panel'), info=$('#info-card'), search=$('#search');
  const directory=$('#item-list'), autoplay=$('#autoplay');
  const items=campus.items;
  document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon)});

  const more=$('#more'),utilities=$('#utilities');
  function tools(open){
    more.setAttribute('aria-expanded',String(open));
    more.innerHTML=icon(open?'close':'menu');
    if(open)togglePanel(false);
  }
  more.onclick=()=>tools(more.getAttribute('aria-expanded')!=='true');
  document.addEventListener('click',e=>{
    if(more.getAttribute('aria-expanded')!=='true'||e.composedPath().includes(more))return;
    if(!e.composedPath().includes(utilities)||e.target.closest('#stops,#autoplay,#home-button,#map,#photo'))tools(false);
  });

  const stopNames=['北门','图书馆','西湖','好心亭','运动场','宿舍区'];
  const stops=tour.map((id,i)=>{
    const button=document.createElement('button');
    button.innerHTML='<img alt="" src="'+(window.MMPT_VIEWS?.[i] || './views/'+(i+1)+'.webp')+'"><span>'+stopNames[i]+'</span>';
    button.onclick=()=>pickItem(campus.itemMap.get(id));
    $('#stops').append(button);
    return button;
  });
  let timer=null;
  function stopTour(){
    clearTimeout(timer);
    timer=null;
    autoplay.querySelector('i').innerHTML=icon('play');
    autoplay.querySelector('span').textContent='自动导览';
  }
  function advance(i){
    if(i===tour.length){reset();return}
    pickItem(campus.itemMap.get(tour[i]));
    autoplay.querySelector('i').innerHTML=icon('pause');
    autoplay.querySelector('span').textContent='暂停导览';
    stops[i].scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});
    timer=setTimeout(()=>advance(i+1),6000);
  }
  autoplay.onclick=()=>{
    if(timer!==null){stopTour();return}
    const i=tour.indexOf(selectedItem?.id);
    advance((i+1)%tour.length);
  };
  document.addEventListener('pointerdown',e=>{if(!autoplay.contains(e.target))stopTour()});
  document.addEventListener('wheel',stopTour,{capture:true,passive:true});
  document.addEventListener('keydown',e=>{if(controls.keys.has(e.code))stopTour()});
  function togglePanel(open) {
    panel.hidden=!open;
    $('#panel-toggle').setAttribute('aria-expanded',String(open));
    if(open){tools(false);search.focus();search.select()}
    else search.blur();
  }
  function updateSelected(item){
    selectedItem=item;
    for(const entry of labelEntries)entry.el.classList.toggle('selected',entry.item===item);
    stops.forEach((button,i)=>button.classList.toggle('selected',tour[i]===item?.id));
    info.hidden=!item;
    const hash=item?'#'+item.id:'';
    if(location.hash!==hash){
      try { history.replaceState(null,'',location.href.split('#')[0]+hash); }
      catch { /* The page still works in a viewer that disallows history changes. */ }
    }
  }
  function pickItem(item){
    stopTour();
    togglePanel(false);
    controls.focusItem(item);
    updateSelected(item);
    $('#info-category').textContent=item.categoryLabel;
    $('#info-name').textContent=item.name;
    const rooms=$('#room-links');
    rooms.hidden=!item.rooms?.length;
    rooms.replaceChildren(...(item.rooms??[]).map(room=>{
      const link=document.createElement('button');
      link.textContent=room.label;
      link.onclick=()=>enter('walk',true,room);
      return link;
    }));
    $('#classroom').hidden=!item.interior;
    if(item.interior)$('#classroom').textContent=item.interior.label;
    $('#info-meta').textContent=item.height?'约 '+item.height+' 米 · '+item.levels+' 层':'';
    $('#info-note').textContent=item.note.replace(/^[TV]\d+，?/,'');
    const real=panorama(item);
    $('#panorama').href=real.url;
    $('#panorama span').textContent=real.name;
  }
  function reset(){
    stopTour();togglePanel(false);updateSelected(null);controls.focusHome();
  }
  function enter(mode,inside=false,room=null){
    stopTour();togglePanel(false);
    const item=selectedItem;
    updateSelected(null);
    if(inside && walker.enabled)walker.toggleView();
    controls.setMode(mode);
    if(mode==='walk' && item)controls.walkTo(room?{...item,interior:room}:item,inside);
  }
  $('#classroom').onclick=()=>enter('walk',true);
  $('#visit').onclick=()=>enter('walk');
  $('#info-close').onclick=()=>{stopTour();updateSelected(null)};
  $('#home-button').onclick=reset;
  $('.mode-switch').querySelectorAll('button').forEach(button=>{
    button.onclick=()=>button.dataset.mode==='overview'?reset():enter(button.dataset.mode);
  });
  $('#panel-toggle').onclick=()=>togglePanel(panel.hidden);
  $('#panel-close').onclick=()=>togglePanel(false);
  $('#labels-toggle').onclick=event=>{
    labelsVisible=!labelsVisible;
    $('#labels').hidden=!labelsVisible;
    event.currentTarget.classList.toggle('on',labelsVisible);
    event.currentTarget.setAttribute('aria-pressed',String(labelsVisible));
  };
  $('#compass').onclick=()=>{
    if(controls.mode!=='overview'){controls.yaw=0;return}
    const target=controls.orbit.target;
    const offset=camera.position.clone().sub(target);
    offset.set(0,offset.y,Math.hypot(offset.x,offset.z));
    controls._flyTo(offset.add(target),target,0.6);
  };
  for (const [selector,factor] of [['#zoom-in',0.7],['#zoom-out',1.43]]){
    $(selector).onclick=()=>controls.zoomBy(factor);
  }
  $('#photo').onclick=()=>{
    renderer.render(scene,activeLens());
    const a=document.createElement('a');
    a.href=renderer.domElement.toDataURL('image/png');
    a.download='茂职南校区-'+(selectedItem?.name||'校园漫游')+'.png';
    a.click();
  };
  $('#fullscreen').hidden=!document.fullscreenEnabled;
  $('#fullscreen').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{$('#fullscreen').hidden=true}
  };
  document.addEventListener('fullscreenchange',()=>{
    const full=Boolean(document.fullscreenElement);
    $('#fullscreen').innerHTML=icon(full?'collapse':'expand');
    $('#fullscreen').title=full?'退出全屏':'全屏';
  });

  const hotspots=['building-25','scene-11','scene-8','scene-1','scene-6','building-15','scene-2','building-3','building-28','building-8','building-23','building-10'];
  const rank=item=>hotspots.includes(item.id)?hotspots.indexOf(item.id):100;
  labelEntries=[...items].sort((a,b)=>rank(a)-rank(b)).map(item=>{
    const el=document.createElement('button');
    el.hidden=true;
    el.className='campus-label';
    el.oncontextmenu=event=>event.preventDefault();
    el.dataset.id=item.id;
    el.innerHTML=pin(item);
    el.append(item.name);
    el.onclick=()=>pickItem(item);
    $('#labels').append(el);
    return {item,el,rank:rank(item)};
  });
  function renderList(){
    const q=search.value.trim().toLowerCase().replaceAll('食堂','饭堂');
    directory.replaceChildren();
    for(const item of items) {
      if(![item.name,item.categoryLabel,item.note].some(v=>v.toLowerCase().includes(q)))continue;
      const button=document.createElement('button');
      button.className='list-item';
      button.innerHTML=pin(item);
      button.append(item.name);
      const meta=document.createElement('small');
      meta.textContent=item.height?item.levels+' 层':'景点';
      button.append(meta);
      button.onclick=()=>pickItem(item);
      directory.append(button);
    }
    if(!directory.children.length)directory.textContent='没有找到这个地点';
    directory.scrollTop=0;
  }
  renderList();
  search.oninput=renderList;
  search.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing)directory.querySelector('button')?.click();
  };
  document.addEventListener('keydown',e=>{
    if($('#survey').open)return;
    if(e.key==='/'&&e.target!==search){e.preventDefault();togglePanel(true)}
    if(e.key==='Escape'){
      if(more.getAttribute('aria-expanded')==='true'){tools(false);more.focus();return}
      stopTour();
      if(!panel.hidden)togglePanel(false);
      else updateSelected(null);
    }
  });
  const updatePlan=campusPlan(geojson,campus,pickItem);
  for(const button of document.querySelectorAll('[data-key]')){
    button.onpointerdown=e=>{
      button.setPointerCapture(e.pointerId);
      controls.keys.add(button.dataset.key);
    };
    button.onlostpointercapture=()=>controls.keys.delete(button.dataset.key);
  }
  $('#scene').addEventListener('pointerdown',()=>togglePanel(false));
  // click picking in overview
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = null;
  canvasPointerEvents(controls, (start) => {
    downPos = start;
  }, (end) => {
    const start = downPos;
    downPos = null;
    if (!start) return;
    const label = labelEntries.find(({el}) => {
      if (el.hidden) return false;
      const rect = el.getBoundingClientRect();
      return end.x >= rect.left && end.x <= rect.right && end.y >= rect.top && end.y <= rect.bottom;
    });
    if (label) {
      pickItem(label.item);
      return;
    }
    if (controls.mode !== 'overview') return;
    pointer.set(
      (end.x / window.innerWidth) * 2 - 1,
      -(end.y / window.innerHeight) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(campus.interactiveMeshes, false);
    if (!hits.length) return;
    const item = campus.itemMap.get(hits[0].object.userData.itemId);
    if (item) pickItem(item);
  });

  // jump button (touch)
  const jumpButton = $('#jump');
  if (jumpButton) {
    jumpButton.onpointerdown = (event) => {
      event.preventDefault();
      event.stopPropagation();
      controls.jump();
    };
  }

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


  const courtViews={
    'power-lane':[[46.96,12.55,-60],[46.96,11.9,-140]],
    'square-end':[[18.6,6.9,-194],[19.7,6.55,-180]],
    'power-stairs':[[44.5,7.95,-40],[46.2,8.76,-53]],
    'power-downhill':[[46.5,8,-45.6],[71,7.75,-48.64]],
    'court-gate':[[45.4,11.8,-132],[51.5,10.85,-138]],
    'court-bend':[[101.8,8,-49],[90,9.45,-55]]
  };
  function focusFromHash(){
    const key=location.hash.slice(1).replace(/^visit-/,'');
    if(Object.hasOwn(courtViews,key)){
      stopTour();
      controls.setMode('overview');
      const [eye,look]=courtViews[key];
      controls._flyTo(new THREE.Vector3(...eye),new THREE.Vector3(...look),.85);
      return;
    }
    const item=campus.itemMap.get(DEEP_LINK_ALIASES[key] || key);
    if(item)pickItem(item);
    else if(!key)reset();
  }
  window.addEventListener('hashchange',focusFromHash);
  applyModeUI(controls.mode);
  document.body.classList.remove('mode-pending');
  if(location.hash)focusFromHash();
  return updatePlan;
}

function canvasPointerEvents(controls, onDown, onUp) {
  const canvas = $('#scene');
  let start = null;
  canvas.addEventListener('pointerdown', (event) => {
    // A second finger (or non-primary pointer) cancels any pending tap so pinch/drag never picks.
    if (start || event.isPrimary === false) { if (start) onDown(null); start=null; return }
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    start = { x: event.clientX, y: event.clientY, id: event.pointerId, dragged: false };
    onDown(start);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!start || event.pointerId !== start.id) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) start.dragged = true;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!start || event.pointerId !== start.id) return;
    const dragged = start.dragged || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6;
    const end = { x: event.clientX, y: event.clientY };
    start = null;
    if (dragged) { onDown(null); return; }
    onUp(end);
  });
  canvas.addEventListener('pointercancel', (event) => {
    if (start && event.pointerId !== start.id) return;
    start = null;
    onDown(null);
  });
}


const projected=new THREE.Vector3();
function updateLabels(camera,controls) {
  if(!labelsVisible)return;
  const placed=[];
  const narrow=innerWidth<=850||innerHeight<=570;
  const top=narrow?(controls.mode==='walk'?165:118):135;
  // Keep overview labels visible for the whole transition; they follow the
  // moving camera and only re-filter once the new mode settles.
  const overview=controls.mode==='overview' || controls.transitioning;
  const far=overview && controls.orbit.getDistance()>465;
  for (const {item,el,rank} of labelEntries){
    const d=item.anchor.distanceTo(camera.position);
    const p=projected.copy(item.anchor).project(camera);
    const x=(p.x+1)*innerWidth/2, y=(1-p.y)*innerHeight/2;
    const w=48+item.name.length*13;
    const clipped=p.z>1||p.z< -1||x<w/2||x>innerWidth-w/2-4||y<top||y>innerHeight-(narrow?92:overview?116:85);
    const outside=far ? rank>=(narrow?4:8) : d>(overview?375:controls.mode==='fly'?480:130);
    const covered=placed.some(r=>Math.abs(y-r.y)<59&&Math.abs(x-r.x)<(w+r.w)/2+15);
    const hide=clipped||outside||covered||d<14||(selectedItem && item.id!==selectedItem.id);
    el.hidden=!!hide;
    if(hide)continue;
    placed.push({x,y,w});
    el.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,calc(-100% - 21px))';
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
    loadingText.textContent = '正在加载校园地形与角色资源…';
    const [terrain, , frog] = await Promise.all([
      loadTerrain(),
      preloadCharacters(Object.values(characterModels)),
      loadFrog(),
    ]);
    loadingText.textContent = '正在生成校园场景…';
    const response = await fetch('./data/campus.geojson');
    if (!response.ok) throw new Error(`校园数据加载失败 (HTTP ${response.status})`);
    const geojson = registerCampus(await response.json());
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await setupScene(geojson, terrain, frog);
  } catch (error) {
    console.error(error);
    loadingText.textContent = `加载失败：${error.message}`;
    const spinner = document.querySelector('.spinner');
    if (spinner) spinner.style.display = 'none';
  }
}

boot();
