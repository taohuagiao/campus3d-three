import { WALK_SPEED, RUN_SPEED } from './controls.js';
import { libraryBlocked, libraryCeiling } from './library-entry.js';
import * as THREE from 'three';
import { createTransform } from './transform.js';
import { collides } from './campus.js';
import { laughAudio } from './laughter.js';

export function createWalker(controls, frog, audio=laughAudio()){
  const {camera,obstacles}=controls;
  const root=new THREE.Group();
  const transform=createTransform(root,frog);
  root.visible=false;
  const follow=camera.clone();
  const last=new THREE.Vector3(),target=new THREE.Vector3();
  let enabled=true,muted=false,laughing=false,playing=false,stride=0;
  let heading=0,previousWalk=false,time=0,followGround;
  const motion={pace:0,run:0,lean:0,landing:0};
  let airborne=false;
  const walking=()=>controls.mode==='walk';
  function syncAudio() {
    const wanted=laughing && !muted && transform.progress===1;
    if(wanted===playing)return;
    playing=wanted;
    if(playing)audio.start();
    else audio.stop();
  }
  function end(){
    laughing=false;
    syncAudio();
  }
  function begin(){
    if(!walking() || !controls.onGround || laughing)return;
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].some(k=>controls.keys.has(k))
      || Math.hypot(controls.joystick.x,controls.joystick.y)>.05)return;
    laughing=true;
    if(!muted)audio.prepare?.();
    syncAudio();
  }
  function toggleView(){end();enabled=!enabled}
  function toggleSound(){
    muted=!muted;
    if(laughing && !muted)audio.prepare?.();
    syncAudio();
  }
  function update(dt) {
    const p=camera.position;
    if(!walking()){
      end();
      if(previousWalk)transform.reset();
      previousWalk=root.visible=false;
      return camera;
    }
    if(!previousWalk) {
      last.copy(p);
      heading=controls.yaw+Math.PI;
      followGround=undefined;
      previousWalk=true;
      motion.pace=motion.run=motion.lean=motion.landing=0;
      airborne=false;
    }
    const dx=p.x-last.x,dz=p.z-last.z;
    const distance=Math.hypot(dx,dz);
    last.copy(p);
    if(distance>.0001 || !controls.onGround)end();
    time+=dt;
    const moving=distance>.0001;
    const velocity=Math.min(RUN_SPEED,distance/Math.max(dt,.001));
    const damp=THREE.MathUtils.damp;
    motion.pace=damp(motion.pace,Math.min(1,velocity/WALK_SPEED),15,dt);
    motion.run=damp(motion.run,THREE.MathUtils.smoothstep(velocity,WALK_SPEED,RUN_SPEED),12,dt);
    const landed=airborne && controls.onGround;
    airborne=!controls.onGround;
    motion.landing=landed?1:motion.landing*Math.exp(-dt*14);
    if(!airborne)stride+=dt*motion.pace*(12+5*motion.run);
    let turn=0;
    // Track travel even in first person. Looking around and transforming
    // never change the heading left by the last movement frame.
    if(moving){
      const diff=Math.atan2(dx,dz)-heading;
      turn=Math.atan2(Math.sin(diff),Math.cos(diff));
      heading+=turn*(1-Math.exp(-dt*19));
    }
    motion.lean=damp(motion.lean,Math.sin(turn)*motion.pace,10,dt);
    const progress=transform.update(dt,laughing,time,stride,velocity,controls.jumpOffset,playing?audio.elapsed?.():null,motion);
    syncAudio();
    root.visible=enabled || laughing || progress>0;
    if(!root.visible)return camera;
    const ground=controls.groundHeightAt(p.x,p.z);
    root.position.set(p.x,ground+controls.jumpOffset,p.z);
    root.rotation.y=heading;

    // Keep the logical eye at the walker. Only offset the rendering camera.
    const closeUp=THREE.MathUtils.smoothstep(progress,.03,1);
    const pitch=THREE.MathUtils.clamp(controls.pitch-.23,-1.08,.16);
    const sx=Math.sin(controls.yaw),sz=Math.cos(controls.yaw);
    const range=(3.65-1.47*closeUp)*Math.max(1,Math.min(1.36,.53/camera.aspect));
    let back=range*Math.cos(pitch);
    const requestedBack=back;
    for(let d=.24;d<back;d+=.22){
      const px=p.x+sx*d,pz=p.z+sz*d;
      if(collides(obstacles,px,pz,.15)||libraryBlocked(px,pz,ground,.15)){
        back=d-.22;
        break;
      }
    }
    // Raise the lens if backed into a wall to avoid clipping through the head.
    // Smooth small stair height changes on the lens only, never on the feet.
    if(followGround===undefined || distance>2 || Math.abs(ground-followGround)>.5)followGround=ground;
    else followGround=damp(followGround,ground,17,dt);
    target.set(p.x,followGround+controls.jumpOffset+1.26-closeUp*.39,p.z);
    const x=p.x+sx*back,z=p.z+sz*back;
    const height=Math.max(target.y-Math.tan(pitch)*back,
      controls.groundHeightAt(x,z)+.44, back<requestedBack ? target.y+Math.max(0,2.25-back) : -Infinity);
    const ceiling=libraryCeiling(x,z,ground);
    follow.position.set(x,Math.min(height,ceiling-.18),z);
    follow.projectionMatrix.copy(camera.projectionMatrix);
    follow.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    follow.lookAt(target);
    follow.updateMatrixWorld();
    return follow;
  }
  function selectAvatar(id){
    end();
    transform.select(id);
  }
  return {root,begin,end,update,toggleView,toggleSound,selectAvatar,
    get avatar(){return transform.avatar},
    get enabled(){return enabled},get laughing(){return laughing},get muted(){return muted}};
}

export function bindWalker(walker,controls){
  const laugh=document.querySelector('#laugh');
  const view=document.querySelector('#walker-view');
  const sound=document.querySelector('#laugh-sound');
  const dialog=document.querySelector('#survey');
  const avatar=document.querySelector('#avatar');
  try {walker.selectAvatar(localStorage.getItem('campus.avatar'))} catch { /* Storage may be disabled. */ }
  avatar.value=walker.avatar;
  avatar.onchange=()=>{
    walker.selectAvatar(avatar.value);
    try {localStorage.setItem('campus.avatar',walker.avatar)} catch { /* Session only. */ }
    avatar.blur();
    refresh();
  };
  let pointer=null;
  function refresh(){
    view.textContent=walker.enabled?'第一人称':'第三人称';
    sound.setAttribute('aria-pressed',String(!walker.muted));
    sound.textContent=walker.muted?'已静音':'有声';
    laugh.setAttribute('aria-pressed',String(walker.laughing));
    document.body.classList.toggle('following',walker.root.visible);
  }
  function cancel(){
    walker.end();
    pointer=null;
    refresh();
  }
  document.addEventListener('keydown',e=>{
    if(controls.mode!=='walk' || e.repeat || e.isComposing || e.ctrlKey || e.altKey || e.metaKey ||
        dialog.open || e.target.closest?.('input,textarea,select,[contenteditable]'))return;
    if(e.code==='KeyE')walker.begin();
    if(e.code==='KeyV')walker.toggleView();
  });
  document.addEventListener('keyup',e=>{if(e.code==='KeyE')cancel()});
  laugh.onpointerdown=e=>{
    if(e.button!==0 || pointer!==null)return;
    e.preventDefault();
    pointer=e.pointerId;
    laugh.setPointerCapture(pointer);
    walker.begin();
  };
  laugh.onpointerup=laugh.onlostpointercapture=laugh.onpointercancel=e=>{
    if(e.pointerId===pointer)cancel();
  };
  laugh.oncontextmenu=e=>e.preventDefault();
  laugh.onkeydown=e=>{
    if(e.key==='Enter'||e.code==='Space'){
      e.preventDefault();
      e.stopPropagation();
      if(!e.repeat)walker.begin();
    }
  };
  laugh.onkeyup=e=>{if(e.key==='Enter'||e.code==='Space')cancel()};
  laugh.onblur=cancel;
  view.onclick=()=>{walker.toggleView();refresh()};
  sound.onclick=()=>{walker.toggleSound();refresh()};
  window.addEventListener('blur',cancel);
  document.addEventListener('visibilitychange',cancel);
  document.addEventListener('focusin',e=>{if(e.target.closest('dialog,input,textarea'))cancel()});
  let lastState='';
  return dt=>{
    const active=walker.update(dt);
    const state=[walker.enabled,walker.laughing,walker.muted,walker.root.visible].join();
    if(lastState!==state){refresh();lastState=state}
    return active;
  };
}
