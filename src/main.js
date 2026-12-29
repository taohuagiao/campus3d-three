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
  document.body.classList.remove('returning-walk');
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
  document.body.classList.toggle('returning-walk', mode==='walk' && uiMode!=='overview');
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
const labelChromeSelectors=['header','.rail','.dock','#map','#info-card','#panel','.mode-switch','#walk-actions','#joystick','#vertical-keys','.aerial'];
function visibleChromeRects() {
  const rects=[];
  for(const selector of labelChromeSelectors){
    const el=document.querySelector(selector);
    if(!el||el.hidden)continue;
    const style=getComputedStyle(el);
    if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0)continue;
    const r=el.getBoundingClientRect();
    if(r.width>0&&r.height>0)rects.push({left:r.left,top:r.top,right:r.right,bottom:r.bottom});
  }
  return rects;
}
function updateLabels(camera,controls) {
  if(!labelsVisible)return;
  const vw=innerWidth, vh=innerHeight;
  const narrow=vw<=850||vh<=570;
  // Keep overview labels visible for the whole transition; they follow the
  // moving camera and only re-filter once the new mode settles.
  const overview=controls.mode==='overview' || controls.transitioning;
  const maxDistance=overview?Infinity:controls.mode==='fly'?480:130;
  const chrome=visibleChromeRects();
  const items=[];
  // Batch layout writes before measuring labels.
  for(const {el} of labelEntries) el.hidden=false;
  const clippedLabels=[];
  for (const entry of labelEntries){
    const {item,el,rank}=entry;
    const d=item.anchor.distanceTo(camera.position);
    const p=projected.copy(item.anchor).project(camera);
    const x=(p.x+1)*vw/2, y=(1-p.y)*vh/2;
    const w=el.offsetWidth||(44+item.name.length*12);
    const h=el.offsetHeight||(narrow?27:28);
    const behind=p.z>1||p.z< -1;
    const offscreen=x<-120||x>vw+120||y<-120||y>vh+120;
    const clipped=behind||offscreen||d<14||d>maxDistance;
    if(clipped){clippedLabels.push(el);continue}
    items.push({item,el,rank,x,y,w,h,selected:item===selectedItem});
  }
  for(const el of clippedLabels) el.hidden=true;
  // Selected first, then buildings before landscape points, then authored rank.
  items.sort((a,b)=>{
    if(a.selected!==b.selected)return a.selected?-1:1;
    const ab=a.item.type==='scene'?1:0, bb=b.item.type==='scene'?1:0;
    if(ab!==bb)return ab-bb;
    if(a.rank!==b.rank)return a.rank-b.rank;
    return a.item.anchor.distanceToSquared(camera.position)-b.item.anchor.distanceToSquared(camera.position);
  });
  const placed=[];
  const gap=17;
  const margin=6;
  const hit=(r,s)=>r.left<s.right&&r.right>s.left&&r.top<s.bottom&&r.bottom>s.top;
  // Does a leader segment pass through a rectangle? (Liang-Barsky clip)
  const crosses=(x1,y1,x2,y2,r,pad=2)=>{
    const left=r.left-pad,right=r.right+pad,top=r.top-pad,bottom=r.bottom+pad;
    let t0=0,t1=1;
    const dx=x2-x1,dy=y2-y1;
    for(const [p,q] of [[-dx,x1-left],[dx,right-x1],[-dy,y1-top],[dy,bottom-y1]]){
      if(p===0){if(q<0)return false;continue}
      const k=q/p;
      if(p<0){if(k>t1)return false;if(k>t0)t0=k}
      else{if(k<t0)return false;if(k<t1)t1=k}
    }
    return t0<=t1;
  };
  const leaderFor=(dx,dy,w,h)=>{
    const ax=-dx, ay=-dy;
    const cx=w/2, cy=h/2, ux=ax-cx, uy=ay-cy;
    let t=1;
    if(ux>0)t=Math.min(t,(w-cx)/ux);else if(ux<0)t=Math.min(t,-cx/ux);
    if(uy>0)t=Math.min(t,(h-cy)/uy);else if(uy<0)t=Math.min(t,-cy/uy);
    return {sx:cx+ux*t,sy:cy+uy*t,ax,ay};
  };
  const fits=(left,top,w,h,x,y,avoidLeaders)=>{
    const rect={left,top,right:left+w,bottom:top+h};
    if(left<margin||top<margin||left+w>vw-margin||top+h>vh-margin)return false;
    for(const c of chrome)if(hit(c,{left:left-4,top:top-4,right:left+w+4,bottom:top+h+4}))return false;
    for(const p of placed)if(hit(p,{left:left-3,top:top-3,right:left+w+3,bottom:top+h+3}))return false;
    if(avoidLeaders){
      const {sx,sy,ax,ay}=leaderFor(left-x,top-y,w,h);
      const gx=x+sx, gy=y+sy, px=x+ax, py=y+ay;
      for(const c of chrome)if(crosses(gx,gy,px,py,c))return false;
      for(const p of placed)if(crosses(gx,gy,px,py,p))return false;
    }
    return true;
  };
  for(const {item,el,rank,x,y,w,h,selected} of items){
    const candidates=[];
    const add=(dx,dy)=>candidates.push([dx,dy]);
    // Prefer the compact pill above the pin, then alternate sides/rows.
    add(-w/2,-h-gap); add(-w/2,gap);
    add(-w+12,-h-gap); add(-12,-h-gap);
    add(-w+12,gap); add(-12,gap);
    add(-w-gap,-h/2); add(gap,-h/2);
    for(const k of [0.55,1.05]){
      add(-w/2-w*k,-h-gap); add(-w/2+w*k,-h-gap);
      add(-w/2-w*k,gap); add(-w/2+w*k,gap);
    }
    add(-w/2,-h-gap-h-4); add(-w/2,gap+h+4);
    add(-w-gap,-h-gap); add(gap,-h-gap);
    add(-w-gap,gap); add(gap,gap);
    let chosen=null;
    for(const [dx,dy] of candidates){
      if(fits(x+dx,y+dy,w,h,x,y,true)){chosen=[dx,dy];break}
    }
    // A selected anchor can sit under fixed chrome; keep it visible nearby.
    if(!chosen&&selected){
      let best=null, bestScore=Infinity;
      for(const [dx,dy] of candidates){
        const left=x+dx, top=y+dy;
        let score=0;
        for(const c of chrome)score+=Math.max(0,Math.min(left+w,c.right)-Math.max(left,c.left))*Math.max(0,Math.min(top+h,c.bottom)-Math.max(top,c.top));
        for(const p of placed)score+=Math.max(0,Math.min(left+w,p.left+p.w)-Math.max(left,p.left))*Math.max(0,Math.min(top+h,p.top+p.h)-Math.max(top,p.top));
        if(left<margin||top<margin||left+w>vw-margin||top+h>vh-margin)score+=1e6;
        if(score<bestScore){bestScore=score;best=[dx,dy]}
      }
      chosen=best;
    }
    if(!chosen){el.hidden=true;continue}
    const [dx,dy]=chosen;
    placed.push({left:x+dx,top:y+dy,right:x+dx+w,bottom:y+dy+h,w,h});
    const {sx,sy,ax,ay}=leaderFor(dx,dy,w,h);
    const lx=ax-sx, ly=ay-sy;
    el.hidden=false;
    el.style.zIndex=selected?'3':'1';
    el.style.setProperty('--sx',sx.toFixed(1)+'px');
    el.style.setProperty('--sy',sy.toFixed(1)+'px');
    el.style.setProperty('--ax',ax.toFixed(1)+'px');
    el.style.setProperty('--ay',ay.toFixed(1)+'px');
    el.style.setProperty('--ll',Math.hypot(lx,ly).toFixed(1)+'px');
    el.style.setProperty('--la',Math.atan2(ly,lx).toFixed(3)+'rad');
    el.style.transform='translate3d('+(x+dx).toFixed(1)+'px,'+(y+dy).toFixed(1)+'px,0)';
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
