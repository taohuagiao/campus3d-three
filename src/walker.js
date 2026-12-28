import { libraryBlocked, libraryCeiling } from './library-entry.js';
import * as THREE from 'three';
import { buildBaby } from './baby.js';
import { buildStudent } from './student.js';
import { collides } from './campus.js';
import { laughAudio } from './laughter.js';

export function createWalker(controls, audio= laughAudio()){
  const {camera,obstacles}=controls;
  const root=new THREE.Group();
  const student=buildStudent(),baby=buildBaby();
  root.add(student.root,baby.root);
  baby.root.visible=false;
  root.visible=false;
  const follow=camera.clone();
  const last=new THREE.Vector3(),target=new THREE.Vector3();
  let enabled=true,muted=false,laughing=false,elapsed=0,stride=0,closeUp=0;
  let heading=0,previousWalk=false,time=0;
  const walking=()=>controls.mode==='walk';
  function end(){
    if(laughing)audio.stop();
    laughing=false;
    baby.root.visible=false;
    student.root.visible=true;
  }
  function begin(){
    if(!walking() || !controls.onGround || laughing)return;
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].some(k=>controls.keys.has(k))
      || Math.hypot(controls.joystick.x,controls.joystick.y)>.05)return;
    laughing=true;
    student.root.visible=false;
    baby.root.visible=true;
    elapsed=0;
    if(!muted)audio.start();
  }
  function toggleView(){end();enabled=!enabled}
  function toggleSound(){
    muted=!muted;
    if(muted)audio.stop();
    else if(laughing)audio.start();
  }
  function update(dt) {
    const p=camera.position;
    if(!walking()){
      end();
      previousWalk=root.visible=false;
      return camera;
    }
    if(!previousWalk) {
      last.copy(p);
      heading=controls.yaw+Math.PI;
      closeUp=0;
      previousWalk=true;
    }
    const dx=p.x-last.x,dz=p.z-last.z;
    const distance=Math.hypot(dx,dz);
    last.copy(p);
    if(distance>.0001 || !controls.onGround)end();
    root.visible=enabled || laughing;
    if(!root.visible)return camera;
    time+=dt;
    elapsed+=dt;
    const moving=distance>.0001;
    const desired=laughing?controls.yaw:moving?Math.atan2(dx,dz):controls.yaw+Math.PI;
    const diff=desired-heading;
    heading+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-dt*(laughing?23:14)));
    const ground=controls.groundHeightAt(p.x,p.z);
    root.position.set(p.x,ground+controls.jumpOffset,p.z);
    root.rotation.y=heading;
    stride+=Math.min(distance*3.2,dt*19);
    if(laughing) {
      // Pop into the smaller form around the same foot position.
      baby.root.scale.setScalar(.84+.18*Math.sin(20*elapsed)*Math.exp(-7*elapsed));
      baby.pose(elapsed,0,0,0,true);
    } else {
      student.pose(time,stride,Math.min(1,distance/(dt*3||1)),controls.jumpOffset);
    }

    // Keep the logical eye at the walker. Only offset the rendering camera.
    closeUp+=((laughing?1:0)-closeUp)*(1-Math.exp(-dt*8));
    const pitch=THREE.MathUtils.clamp(controls.pitch-.23,-1.08,.16);
    const sx=Math.sin(controls.yaw),sz=Math.cos(controls.yaw);
    const range=(3.65-.96*closeUp)*Math.max(1,Math.min(1.36,.53/camera.aspect));
    let back=range*Math.cos(pitch);
    for(let d=.24;d<back;d+=.22){
      const px=p.x+sx*d,pz=p.z+sz*d;
      if(collides(obstacles,px,pz,.15)||libraryBlocked(px,pz,ground,.15)){
        back=d-.22;
        break;
      }
    }
    // Raise the lens if backed into a wall to avoid clipping through the head.
    target.set(p.x,root.position.y+1.26-closeUp*.36,p.z);
    const x=p.x+sx*back,z=p.z+sz*back;
    const height=Math.max(target.y-Math.tan(pitch)*back,
      controls.groundHeightAt(x,z)+.44, target.y+Math.max(0,2.25-back));
    const ceiling=libraryCeiling(x,z,ground);
    follow.position.set(x,Math.min(height,ceiling-.18),z);
    follow.projectionMatrix.copy(camera.projectionMatrix);
    follow.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    follow.lookAt(target);
    follow.updateMatrixWorld();
    return follow;
  }
  return {root,begin,end,update,toggleView,toggleSound,
    get enabled(){return enabled},get laughing(){return laughing},get muted(){return muted}};
}

export function bindWalker(walker,controls){
  const laugh=document.querySelector('#laugh');
  const view=document.querySelector('#walker-view');
  const sound=document.querySelector('#laugh-sound');
  const dialog=document.querySelector('#survey');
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
        dialog.open || e.target.closest?.('input,textarea,[contenteditable]'))return;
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
