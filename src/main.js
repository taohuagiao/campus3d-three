import {request} from './resources.js';
import {mountLobby} from './net-lobby.js';
import {qualityControl} from './render/quality.js';
import {terrainTiles,splitOutdoor} from './render/batches.js';
import {shadowReceiver} from './render/finishes.js';
import {daylight} from './render/daylight.js';
import { createFpvFilm } from './fpv-tour.js';
import { createWalker, bindWalker } from './walker.js';
import { tour, panorama } from './visits.js';
import { icon, pin } from './icons.js';
import { campusPlan } from './plan.js';
import { registerCampus } from './survey.js';
import * as THREE from 'three';
import './style.css';
import { loadBuildings } from './building-loader.js';
import { campusSteps, getBaseRing } from './campus.js';
import { TourControls } from './controls.js';
import { polygonRings, ringToLocal } from './geo.js';
import { buildTerrainMesh, loadTerrain } from './terrain.js';
import { createNet } from './net.js';
import { createVoice } from './voice.js';
import { createCampusLabels } from './labels.js';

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

// Weighted startup milestones. Background GLBs have their own exact counter.
function progress(value,label) {
  $('#loading-text').textContent=label;
  $('#load-number').textContent=value+'%';
  $('#load-progress').value=value;
}

async function stage(value,label) {
  progress(value,label);
  // Give the browser a paint opportunity before synchronous geometry work.
  if (!document.hidden) await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
}

let lastReport=0;
function modelProgress(done,total,failed,bytes) {
  const now=performance.now();
  if(done!==total&&now-lastReport<150)return;
  lastReport=now;
  const badge=$('#model-progress'),complete=done===total;
  badge.hidden=complete&&!failed;
  $('#model-status').textContent=complete
    ? failed+' 栋保留基础外观'
    : '建筑细节 '+done+' / '+total+' · '+(bytes/1048576).toFixed(1)+' MiB';
  $('#retry-models').hidden=!complete||!failed;
  if(complete&&failed)badge.classList.remove('collapsed');
}

async function setupScene(geojson, terrain) {
  await stage(16,'初始化三维视图');
  const canvas = $('#scene');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    logarithmicDepthBuffer: true,
  });
  const scene = new THREE.Scene();
  const light = daylight(renderer,scene);

  const camera = new THREE.PerspectiveCamera(
    40,
    window.innerWidth / window.innerHeight,
    0.12,
    14000,
  );

  const baseRing = getBaseRing(geojson);
  const baseRingLocal = ringToLocal(baseRing);
  terrain.setBaseRing(baseRingLocal);
  terrain.setFootprints(
    geojson.features
      .filter((feature) => feature.properties.kind === 'building')
      .flatMap((feature) => polygonRings(feature.geometry).map((rings) => rings.map(ringToLocal))),
  );
  await stage(23,'生成校园地形');
  const terrainMesh = buildTerrainMesh(terrain, baseRing);
  scene.add(terrainTiles(terrainMesh));

  await stage(30,'铺设校园道路与广场');
  const steps=campusSteps(geojson,terrain);
  let lastPaint=performance.now();
  let step=steps.next();
  while(!step.done) {
    if(step.value[0]>=52 || performance.now()-lastPaint>70) {
      await stage(...step.value);
      lastPaint=performance.now();
    }
    step=steps.next();
  }
  const campus=step.value;
  await stage(82,'准备漫游与导航');
  splitOutdoor(campus.group);
  scene.add(campus.group);
  const vegetation=[];
  scene.traverse(node=>{
    if(node.isLOD && node.userData.overviewLevel!=null)vegetation.push(node);
    if(node.receiveShadow && node.isMesh)for(const m of [node.material].flat())shadowReceiver(m);
  });
  // Register the promise before qualityControl subscribes. Let the first
  // render submit before starting the detailed building requests.
  const point=new THREE.Vector3();
  let startBuildings;
  campus.buildingsReady = new Promise(resolve=>{
    startBuildings=()=>resolve(loadBuildings(campus, renderer, modelProgress,{
      limit:touch?2:3,
      overview:()=>controls.mode==='overview'&&!controls.transition,
      score(config){
        const target=controls.transition?.to.position??lens.position;
        const distance=Math.hypot(config.x-target.x,config.z-target.z);
        if(config.id==='main-gate'&&controls.mode==='overview'&&!controls.transition)return -1;
        point.set(config.x,config.elevation+8,config.z).project(lens);
        const visible=Math.abs(point.x)<=1.1&&Math.abs(point.y)<=1.1&&Math.abs(point.z)<=1;
        return distance+(visible||controls.transition||distance<65?0:140);
      }
    }));
  });
  const touch=matchMedia('(pointer: coarse)').matches;

  const controls = new TourControls(camera, renderer.domElement, {
    terrain,
    obstacles: campus.obstacles,
    interactiveMeshes: campus.interactiveMeshes,
    floorAt: campus.floorAt,
    baseRingLocal,
    onModeChange: handleModeChange,
    onTransitionEnd: (mode) => applyModeUI(mode),
  });

  const walker = createWalker(controls);
  scene.add(walker.root);
  const updateWalker = bindWalker(walker, controls, true);
  let lens = camera;
  let firstFrame=true,overviewTrees;
  const {updatePlan,stepFilm,stopTour} = setupInterface(renderer, scene, camera, controls, campus, geojson, () => lens, walker);

  const net = createNet({ scene, controls, walker, camera });
  const lobby=mountLobby(net,controls,campus,stopTour);
  const voice = createVoice({ net, camera, controls });
  window.campus3d = { scene, camera, renderer, controls, campus, terrain, walker, net, voice };

  let redraw = true;
  const resizeRenderer=qualityControl(renderer,light,campus,$('#quality'));
  const resize = () => {
    redraw=true;
    camera.aspect = window.innerWidth / window.innerHeight;
    const overviewFov = Math.max(39, Math.min(72, 360 / Math.PI * Math.atan(0.58 / camera.aspect)));
    camera.userData.overviewFov = overviewFov;
    camera.fov = controls.mode==='overview' ? overviewFov : Math.max(62,overviewFov);
    camera.updateProjectionMatrix();
    controls.resizeOverview();
    resizeRenderer();
  };
  window.addEventListener('resize', resize);
  resize();

  // Reuse the last static frame outside animated third-person walking.
  const lastView = new THREE.Matrix4();
  const lastProjection = new THREE.Matrix4();
  let lastMode, lastItem, lastLayer, lastNarrow, lastIndoor, lastLabelMenu, lastToolsOpen;
  let lastTime = performance.now();
  await stage(94,'绘制校园首帧');
  renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if(!$('#survey').open && !lobby.open && !stepFilm(dt))controls.update(dt);
    const move=controls.transition;
    if(move?.mode==='walk' && move.fromMode==='fly'){
      // Follow the camera's own easing over the last 12 m, including sideways landings.
      const landing=move.to.position;
      const range=Math.min(12,move.from.position.distanceTo(landing));
      const offset=range>.01 ? camera.position.distanceTo(landing)/range
        : 1-move.elapsed/move.duration; // rotation-only switch
      document.body.style.setProperty('--walk-offset',String(Math.min(1,offset)));
    }
    const walking=controls.mode==='walk' && !controls.transitioning;
    if(campus.dining?.animate(dt,camera.position))redraw=true;
    let locationText='';
    for(const area of campus.interiors){
      const label=area.update(walking ? camera.position : null,camera.position.y-1.7-controls.jumpOffset);
      if(label)locationText=label;
    }
    $('#labels').style.visibility=locationText?'hidden':'';
    labelsHiddenIndoors=!!locationText;
    $('#hud').classList.toggle('indoors',!!locationText);
    if(walking){
      const text=locationText ? locationText+' · '+(touch?'拖动转向':'V 切换视角') : touch?'左侧摇杆移动 · 拖动转向':MODE_HINTS.walk;
      if($('#hud').textContent!==text)$('#hud').textContent=text;
    }
    if(lastMode!==controls.mode && !controls.transitioning) {
      const overviewFov=camera.userData.overviewFov;
      camera.fov=controls.mode==='overview'?overviewFov:Math.max(62,overviewFov);
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    const previousLens=lens;
    lens=updateWalker(dt);
    if(overviewTrees!==(controls.mode==='overview')){
      overviewTrees=controls.mode==='overview';
      for(const lod of vegetation){
        lod.autoUpdate=!overviewTrees;
        if(overviewTrees){
          lod.levels.forEach(({object},i)=>{object.visible=i===lod.userData.overviewLevel});
        }else lod.update(lens);
      }
      redraw=true;
    }
    if(campus.westLake?.animate(dt,lens))redraw=true;
    for(const animate of campus.ponds)if(animate(dt,lens))redraw=true;
    net.update(dt);
    voice.update();
    if(net.count) redraw = true;
    if (!controls.transitioning && lens===previousLens && !walker.root.visible && lastView.equals(camera.matrixWorld) && lastProjection.equals(camera.projectionMatrix)
      && lastMode === controls.mode && lastItem === selectedItem
      && lastLayer === labelLayer && lastNarrow === (innerWidth <= 850 || innerHeight <= 570)
      && lastToolsOpen === toolsOpen && lastIndoor === labelsHiddenIndoors && lastLabelMenu === labelMenuOpen
      && !renderer.shadowMap.needsUpdate && !redraw) return;
    redraw=false;
    lastView.copy(camera.matrixWorld);
    lastProjection.copy(camera.projectionMatrix);
    lastMode=controls.mode;
    lastItem=selectedItem;
    lastLayer=labelLayer;
    lastNarrow=innerWidth <= 850 || innerHeight <= 570;
    lastIndoor=labelsHiddenIndoors;
    lastLabelMenu=labelMenuOpen;
    lastToolsOpen=toolsOpen;
    updatePlan(controls,net);
    if(!document.body.classList.contains('filming'))updateLabels(lens, controls);
    updateCompass(controls);
    for (const item of campus.items) item.asset?.userData.updateRange?.(lens.position);
    light.update(lens);
    renderer.render(scene, lens);
    if(firstFrame){
      firstFrame=false;
      progress(100,'已可漫游');
      $('#loading').hidden=true;
      startBuildings();
      $('#retry-models').onclick=campus.retryBuildings;
      window.addEventListener('online',campus.retryBuildings);
      $('#model-status').onclick=()=>$('#model-progress').classList.toggle('collapsed');
      requestAnimationFrame(async()=>{
        await updateWalker.restore();
        const warm=()=>walker.preload();
        if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:2500});
        else setTimeout(warm,300);
      });
    }
  });
}

let labelSystem = null;
let toolsOpen = false;
let labelLayer = 'smart';
let labelMenuOpen = false;
let labelsHiddenIndoors = false;
let closeLayerMenu = () => {};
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
  if(mode==='walk' && document.body.classList.contains('returning-walk')){
    document.body.style.setProperty('--walk-offset','0');
  }
  // Let the new layout settle for one frame, then push chrome back in.
  cancelAnimationFrame(uiFrame);
  uiFrame=requestAnimationFrame(()=>{uiFrame=requestAnimationFrame(()=>document.body.classList.remove('mode-pending','returning-walk'))});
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
  document.body.style.removeProperty('--walk-offset');
  document.body.classList.toggle('returning-walk', mode==='walk' && uiMode==='fly');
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
    toolsOpen=open;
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
  let film=null;
  const marker=document.createComment('tour controls');
  autoplay.before(marker);
  function caption(text, glyph){
    autoplay.querySelector('i').innerHTML=icon(glyph);
    autoplay.querySelector('span').textContent=text;
    autoplay.title=text;
  }
  function stopTour(){
    if(!film)return;
    if(film.path){
      camera.fov=camera.userData.overviewFov;
      camera.updateProjectionMatrix();
      controls._takeControl();
    }
    film=null;
    document.body.classList.remove('filming');
    marker.after(autoplay);
    caption('自动导览','play');
  }
  function stepFilm(dt){
    if(!film || controls.transitioning || controls.mode!=='overview')return false;
    if(film.paused)return true;
    if(!film.path){
      controls.flight=null;
      controls.zoom=null;
      controls.orbit.enabled=false;
      film.path=createFpvFilm({from:{position:camera.position,target:controls.orbit.target},home:controls.home,overviewFov:camera.fov});
    }
    const {path,pose}=film;
    film.time+=dt;
    // Speed up only the high-altitude approaches; match cruise speed at both joins.
    const ramp=(t,len)=>t+(len-1)*(t-Math.sin(2*Math.PI*t)/(2*Math.PI));
    const lead=path.routeStartTime, tail=path.duration-path.routeEndTime;
    const intro=Math.min(10,lead), outro=Math.min(10,tail);
    const t=film.time, end=intro+path.routeEndTime-lead;
    const time=t<intro?intro*ramp(t/intro,lead/intro):t<end?lead+t-intro:
      path.routeEndTime+outro*ramp(Math.min(1,(t-end)/outro),tail/outro);
    path.sample(time,pose);
    camera.position.copy(pose.position);
    camera.quaternion.copy(pose.quaternion);
    controls.orbit.target.copy(pose.target);
    camera.fov=pose.fov;
    camera.updateProjectionMatrix();
    if(t>=end+outro)stopTour();
    return true;
  }
  autoplay.onclick=()=>{
    if(film)film.paused=!film.paused;
    else {
      togglePanel(false);tools(false);updateSelected(null);
      if(controls.mode!=='overview')controls.setMode('overview');
      film={time:0,pose:{},paused:false};
      document.body.append(autoplay);
      document.body.classList.add('filming');
    }
    if(film.paused)caption('继续导览','play');
    else caption('暂停导览','pause');
  };
  window.addEventListener('resize',stopTour);
  document.addEventListener('pointerdown',e=>{if(!autoplay.contains(e.target))stopTour()},true);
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
    if(labelSystem){
      for(const entry of labelSystem.entries){
        const on=entry.item===item;
        if(entry.selected!==on){
          entry.selected=on;
          entry.el.classList.toggle('selected',on);
          entry.measure=true;
        }
      }
    }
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
  setupLayerMenu();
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

  labelSystem=createCampusLabels({container:$('#labels'),items,geojson,campus,onPick:pickItem});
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
    const picked = labelSystem?.pickAt(end.x, end.y);
    if (picked) {
      pickItem(picked);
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
    'glass-south':[[375,9,90],[376,10,73]],
    'glass-side':[[358,12,82],[369,12,73]],
    'glass-room':[[369.6,5.9,70],[369.6,5.8,73.3]],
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
  document.body.classList.remove('mode-pending','returning-walk');
  if(location.hash)focusFromHash();
  return {updatePlan,stepFilm,stopTour};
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


const labelChromeSelectors=['header','.rail','.dock','#map','#info-card','#panel','.mode-switch','#walk-actions','#joystick','#vertical-keys','.aerial','#presence','#hud','.credit','#layer-menu'];
function visibleChromeRects() {
  const rects=[];
  for(const selector of labelChromeSelectors){
    for(const el of document.querySelectorAll(selector)){
      if(el.hidden)continue;
      const style=getComputedStyle(el);
      if(style.display==='none'||style.visibility==='hidden'||Number(style.opacity)===0)continue;
      const r=el.getBoundingClientRect();
      if(r.width>0&&r.height>0)rects.push({left:r.left-4,top:r.top-4,right:r.right+4,bottom:r.bottom+4});
    }
  }
  return rects;
}
function updateLabels(camera,controls) {
  if(!labelSystem)return;
  const vw=innerWidth, vh=innerHeight;
  const narrow=vw<=850||vh<=570;
  labelSystem.update(camera,controls,{
    layer:labelsHiddenIndoors?'none':labelLayer,
    chrome:visibleChromeRects(),
    selected:selectedItem,
    narrow,
  });
}

function setupLayerMenu(){
  const toggle=$('#layer-toggle'), menu=$('#layer-menu');
  if(!toggle||!menu)return;
  const titles={smart:'图层：智能标注',all:'图层：全部建筑',none:'图层：纯净地图'};
  closeLayerMenu=()=>{
    if(!labelMenuOpen)return;
    labelMenuOpen=false;
    menu.hidden=true;
    toggle.setAttribute('aria-expanded','false');
  }
  function setLayer(layer){
    labelLayer=layer;
    for(const button of menu.querySelectorAll('[data-layer]')){
      const on=button.dataset.layer===layer;
      button.classList.toggle('active',on);
      button.setAttribute('aria-checked',String(on));
    }
    toggle.classList.toggle('on',layer!=='none');
    toggle.title=titles[layer]+' · 画质设置';
    toggle.setAttribute('aria-label',toggle.title);
    closeLayerMenu();
  }
  toggle.onclick=event=>{
    event.stopPropagation();
    labelMenuOpen=!labelMenuOpen;
    menu.hidden=!labelMenuOpen;
    toggle.setAttribute('aria-expanded',String(labelMenuOpen));
  };
  menu.onclick=event=>{
    const button=event.target.closest('[data-layer]');
    if(button)setLayer(button.dataset.layer);
  };
  menu.onpointerdown=event=>event.stopPropagation();
  document.addEventListener('pointerdown',event=>{
    if(labelMenuOpen&&!event.composedPath().includes(menu)&&!event.composedPath().includes(toggle))closeLayerMenu();
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeLayerMenu()});
  window.addEventListener('resize',()=>{if(innerWidth>850&&innerHeight>570)closeLayerMenu()});
}

function updateCompass(controls) {
  const needle = $('#compass-needle');
  if (!needle) return;
  needle.style.transform = `rotate(${-controls.getHeading()}rad)`;
}

async function boot() {
  const loadingText = $('#loading-text');
  try {
    let received=0;
    const onResource=()=>{
      if(!$('#load-retry').hidden)return;
      received++;
      progress(received*5,'读取地图与地形  '+received+' / 3');
    };
    progress(1,'读取地图与地形  0 / 3');
    const [terrain, data] = await Promise.all([
      loadTerrain({onResource}),
      request('./data/campus.geojson',r=>r.json()).then(data=>{onResource();return data}),
    ]);
    const geojson = registerCampus(data);
    await setupScene(geojson, terrain);
  } catch (error) {
    console.error(error);
    loadingText.textContent = `加载失败：${error.message}`;
    $('#load-progress').hidden=true;
    $('#load-number').hidden=true;
    $('#load-retry').hidden=false;
    $('#load-retry').onclick=()=>location.reload();
  }
}

boot();
