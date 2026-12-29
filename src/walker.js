import { companions,loadCompanion,characterModels } from './companions.js';
import { preloadCharacters } from './character-glb.js';
import { WALK_SPEED, RUN_SPEED } from './controls.js';
import { libraryBlocked, libraryCeiling } from './library-entry.js';
import * as THREE from 'three';
import { createTransform } from './transform.js';
import { collides, indoorCeiling } from './campus.js';
import { stanceDuration } from './stance.js';
import { laughAudio,dragonCall } from './laughter.js';
import { FROG_SCALE } from './baby.js';

export function createWalker(controls, frog, audio=laughAudio(),call=dragonCall()){
  const {camera,obstacles}=controls;
  const root=new THREE.Group();
  const transform=createTransform(root,frog);
  root.visible=false;
  const follow=camera.clone();
  const last=new THREE.Vector3(),target=new THREE.Vector3();
  let enabled=true,muted=false,laughing=false,playing=null,stride=0;
  controls.hasWalker=true;
  controls.walkThirdPerson=enabled;
  let heading=0,previousWalk=false,time=0,followGround,indoorBack;
  const motion={pace:0,run:0,lean:0,landing:0};
  let airborne=false,landingAge=1;
  const walking=()=>controls.mode==='walk';
  let clip=null,track,framing=0;
  function stopClip(){
    if(!clip)return;
    track?.pause();
    clip.actor.stance.reset();
    transform.select(clip.avatar);
    controls.yaw=clip.yaw;
    controls.pitch=clip.pitch;
    clip=null;
  }
  function toggleClip(){
    if(clip){stopClip();return}
    if(!walking() || !controls.onGround)return;
    rise=1;
    end();
    const {yaw,pitch}=controls;
    const selected=transform.model(transform.avatar);
    const actor=selected?.stance?selected:frog;
    clip={actor,avatar:transform.avatar,time:0,yaw,pitch};
    transform.select(actor===frog?'frog':clip.avatar);
    transform.update(0,false,time,stride,0,0,null,motion);
    track??=new Audio('./audio/stance.mp3');
    track.currentTime=0;
    track.muted=muted;
    track.play().catch(()=>{}); // Silent playback remains available.
  }
  function syncAudio() {
    const wanted=(!laughing || muted) ? null : transform.isDragon() ? call : transform.progress===1 ? audio : null;
    if(wanted===playing)return;
    playing?.stop();
    playing=wanted;
    playing?.start();
  }
  function end(){
    stopClip();
    controls.laughLocked=false;
    laughing=false;
    syncAudio();
  }
  function begin(){
    if(!walking() || laughing)return;
    stopClip();
    const priority=transform.avatar==='frog' || transform.avatar==='pink';
    if(!transform.isDragon()){
      if(!controls.onGround)return;
      if(!priority && (['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].some(k=>controls.keys.has(k))
        || Math.hypot(controls.joystick.x,controls.joystick.y)>.05))return;
      if(!muted)audio.prepare?.();
    }
    controls.laughLocked=priority;
    laughing=true;
    syncAudio();
  }
  function toggleView(){end();enabled=!enabled;controls.walkThirdPerson=enabled}
  function toggleSound(){
    muted=!muted;
    if(track)track.muted=muted;
    if(laughing && !muted && !transform.isDragon())audio.prepare?.();
    syncAudio();
  }
  // Zombie rise: entering walking lifts the character out of the ground with
  // stiff sway, then settles into the normal stance.
  let rise=1;
  const easeOut=t=>1-(1-t)**3;
  // Avatar switch: sink the old model, swap, then let the new one rise.
  let swap=null;
  const SWAP_DOWN=.55, SWAP_UP=.85;
  function update(dt) {
    const p=camera.position;
    if(swap){
      swap.elapsed+=dt;
      if(!swap.swapped && swap.elapsed>=SWAP_DOWN){
        swap.swapped=true;
        transform.select(swap.target);
      }
      if(swap.elapsed>=SWAP_DOWN+SWAP_UP) swap=null;
    }
    if(controls.transitioning){
      const t=controls.transition;
      // Appear at the destination while the camera approaches, and stay put
      // until the camera has pulled away when leaving walk mode.
      if(t.mode==='walk' && controls.walkState){
        const state=controls.walkState;
        const ground=controls.groundHeightAt(state.position.x,state.position.z);
        root.visible=enabled;
        // Start rising only in the second half, once the camera is close.
        if(t.fromMode!=='walk'){
          const k=THREE.MathUtils.clamp((t.elapsed/t.duration-.6)/.4,0,1);
          rise=k;
        }
        const rp=easeOut(rise);
        const bury=(1-rp)*1.55;
        const shudder=(1-rp)*Math.sin(time*34)*.035;
        root.position.set(state.position.x,ground-bury,state.position.z);
        root.rotation.set((1-rp)*.28,state.yaw+Math.PI,shudder);
        heading=state.yaw+Math.PI;
        previousWalk=true;
        return camera;
      }
      if(t.fromMode==='walk' && root.visible){
        const ground=controls.groundHeightAt(root.position.x,root.position.z);
        root.position.y=ground+controls.jumpOffset;
        return camera;
      }
      return camera;
    }
    if(!walking()){
      end();
      if(previousWalk)transform.reset();
      previousWalk=root.visible=false;
      rise=0;
      return camera;
    }
    if(!previousWalk) {
      last.copy(p);
      heading=controls.yaw+Math.PI;
      followGround=indoorBack=undefined;
      framing=0;
      previousWalk=true;
      motion.pace=motion.run=motion.lean=motion.landing=0;
      airborne=false;
      landingAge=1;
    }
    const dx=p.x-last.x,dz=p.z-last.z;
    const distance=Math.hypot(dx,dz);
    last.copy(p);
    if((distance>.0001 || !controls.onGround) && (clip || (laughing && !transform.isDragon() && !controls.laughLocked)))end();
    time+=dt;
    const moving=distance>.0001;
    const velocity=Math.min(RUN_SPEED,distance/Math.max(dt,.001));
    const damp=THREE.MathUtils.damp;
    motion.pace=damp(motion.pace,Math.min(1,velocity/WALK_SPEED),15,dt);
    motion.run=damp(motion.run,THREE.MathUtils.smoothstep(velocity,WALK_SPEED,RUN_SPEED),12,dt);
    const landed=airborne && controls.onGround;
    airborne=!controls.onGround;
    landingAge=landed?0:landingAge+dt;
    // Knees compress after contact, then recover over a longer interval.
    motion.landing=airborne?0:THREE.MathUtils.smoothstep(landingAge,0,.072)
      *(1-THREE.MathUtils.smoothstep(landingAge,.072,.29));
    if(!airborne)stride+=dt*motion.pace*(8.25+4.15*motion.run);
    let turn=0;
    // Track travel even in first person. Looking around and transforming
    // never change the heading left by the last movement frame.
    if(moving){
      const diff=Math.atan2(dx,dz)-heading;
      turn=Math.atan2(Math.sin(diff),Math.cos(diff));
      heading+=THREE.MathUtils.clamp(turn*(1-Math.exp(-dt*16)),-8*dt,8*dt);
    }
    motion.lean=damp(motion.lean,Math.sin(turn)*motion.pace,10,dt);
    if(clip){
      // Never feed a dragged or previously tilted orbit back into the shot.
      controls.yaw=clip.yaw;
      controls.pitch=clip.pitch;
      clip.time=track.currentTime>0 && !track.paused?track.currentTime:clip.time+dt;
      if(clip.time>=stanceDuration || track.ended)stopClip();
    }
    const progress=clip?1:transform.update(dt,laughing,time,stride,velocity,controls.jumpOffset,playing?.elapsed?.() ?? null,motion);
    syncAudio();
    root.visible=enabled || !!clip || (!transform.isDragon() && (laughing || progress>0));
    if(!root.visible)return camera;
    const ground=controls.groundHeightAt(p.x,p.z);
    if(distance>.0001)rise=1;
    if(rise<1)rise=Math.min(1,rise+dt/1.25);
    const rp=easeOut(rise);
    let bury=(1-rp)*1.55;
    let tilt=(1-rp)*.28;
    let shudder=(1-rp)*Math.sin(time*34)*.035;
    if(swap){
      if(!swap.swapped){
        const k=THREE.MathUtils.clamp(swap.elapsed/SWAP_DOWN,0,1);
        bury=Math.max(bury,k*1.55);
        tilt=Math.max(tilt,k*.28);
        shudder=k*Math.sin(time*34)*.035;
      }else{
        const k=THREE.MathUtils.clamp((swap.elapsed-SWAP_DOWN)/SWAP_UP,0,1);
        const p2=easeOut(k);
        bury=Math.max(bury,(1-p2)*1.55);
        tilt=Math.max(tilt,(1-p2)*.28);
        shudder=(1-p2)*Math.sin(time*34)*.035;
      }
    }
    root.position.set(p.x,ground+controls.jumpOffset-bury,p.z);
    root.rotation.set(tilt,clip ? clip.yaw-.43 : heading,shudder);
    if(clip)clip.actor.stance.play(clip.time);
    if(rise<1 && !clip){
      // Stiff forward-reaching arms during the rise.
      root.position.y+=Math.sin(time*22)*.01*(1-rp);
    }

    // Fixed lens and subject distance throughout the take. Fit the widest
    // stance horizontally on portrait screens, leaving headroom for the jump.
    const zoom=clip || transform.isDragon()?0:THREE.MathUtils.smoothstep(progress,.03,1);
    framing=damp(framing,zoom,12,dt);
    const closeUp=framing;
    const pitch=clip ? -.105 : THREE.MathUtils.clamp(controls.pitch-.23,-1.08,.16);
    const yaw=clip?.yaw ?? controls.yaw;
    const sx=Math.sin(yaw),sz=Math.cos(yaw);
    // The frog is rendered 1.5x larger, so its follow and stance shots scale too.
    const big=(clip ? clip.avatar : transform.avatar)==='frog' ? FROG_SCALE : 1;
    const eye=1.26*big;
    const range=clip ? Math.max(2.49,2.28/camera.aspect)*big :
      (3.65-1.47*closeUp)*Math.max(1,Math.min(1.36,.53/camera.aspect))*big;
    let back=range*Math.cos(pitch);
    const requestedBack=back;
    const indoor=!clip&&Number.isFinite(indoorCeiling(obstacles,p.x,p.z,ground));
    if(indoor)back=Math.min(back,2.65);
    for(let d=.24;d<back;d+=.22){
      const px=p.x+sx*d,pz=p.z+sz*d;
      if(indoor){
        const ceiling=indoorCeiling(obstacles,px,pz,ground);
        const rayY=ground+controls.jumpOffset+eye-closeUp*.45-Math.tan(pitch)*d;
        if(rayY>ceiling-.24||rayY<controls.groundHeightAt(px,pz)+.24){
          back=d-.22;
          break;
        }
      }
      if(collides(obstacles,px,pz,.15,ground)||libraryBlocked(px,pz,ground,.15)){
        back=d-.22;
        break;
      }
    }
    // Retract immediately at a wall, but ease back out after clearing it.
    if(indoor){
      if(indoorBack!==undefined&&distance<2)back=Math.min(back,damp(indoorBack,back,8,dt));
      indoorBack=back;
    }else indoorBack=undefined;
    // Smooth small stair height changes on the lens only, never on the feet.
    if(followGround===undefined || distance>2 || Math.abs(ground-followGround)>.5)followGround=ground;
    else followGround=damp(followGround,ground,17,dt);
    if(clip)target.set(p.x-.045*sz,ground+.68*big,p.z+.045*sx);
    else target.set(p.x,followGround+controls.jumpOffset+(eye-closeUp*.45),p.z);
    const blend=indoor?THREE.MathUtils.smoothstep(back,.36,1.34):1;
    if(blend<1){
      target.y=THREE.MathUtils.lerp(p.y,target.y,blend);
      root.visible=back>.83;
    }
    const x=target.x+sx*back,z=target.z+sz*back;
    const height=Math.max(target.y-Math.tan(pitch)*back,
      controls.groundHeightAt(x,z)+.44*big, back<requestedBack && !clip && !indoor ? target.y+Math.max(0,2.25*big-back) : -Infinity);
    const ceiling=Math.min(libraryCeiling(x,z,ground),indoorCeiling(obstacles,x,z,ground));
    follow.position.set(x,Math.min(height,ceiling-.18),z);
    if(clip){
      follow.aspect=camera.aspect;
      follow.fov=Math.max(39,THREE.MathUtils.radToDeg(2*Math.atan(.83*Math.max(1,.96/camera.aspect)/Math.max(.01,back))));
      follow.updateProjectionMatrix();
    }else{
      // Keep the follow lens in sync with the active camera, including fov,
      // so mode transitions hand off without a field-of-view snap.
      follow.fov=camera.fov;
      follow.aspect=camera.aspect;
      follow.near=camera.near;
      follow.far=camera.far;
      follow.projectionMatrix.copy(camera.projectionMatrix);
      follow.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    }
    follow.lookAt(target);
    if(blend<1)follow.quaternion.slerp(camera.quaternion,1-blend);
    follow.updateMatrixWorld();
    return follow;
  }
  let selection=0;
  const loading=new Map();
  // Warm every companion model once so switching characters never waits.
  function preload(){
    return Promise.all(Object.keys(companions).map((id)=>{
      if(transform.model(id))return null;
      if(!loading.has(id))loading.set(id,loadCompanion(id)
        .then(model=>transform.add(id,model)).finally(()=>loading.delete(id)));
      return loading.get(id).catch(()=>{});
    }));
  }
  async function selectAvatar(id){
    const ticket=++selection;
    if(Object.hasOwn(companions,id) && !transform.model(id)){
      if(!loading.has(id))loading.set(id,loadCompanion(id)
        .then(model=>transform.add(id,model)).finally(()=>loading.delete(id)));
      await loading.get(id);
      if(ticket!==selection)return;
    }
    end();
    if(walking() && enabled && id!==transform.avatar && controls.mode==='walk'){
      swap={elapsed:0,swapped:false,target:id};
      rise=1;
      return;
    }
    swap=null;
    transform.select(id);
  }
  return {root,toggleClip,get inClip(){return !!clip},begin,end,update,toggleView,toggleSound,selectAvatar,preload,
    get avatar(){return clip?.avatar??transform.avatar},
    get enabled(){return enabled},get laughing(){return laughing},get muted(){return muted}};
}

export function bindWalker(walker,controls){
  const stance=document.querySelector('#stance');
  stance.onclick=()=>{walker.toggleClip();refresh()};
  const laugh=document.querySelector('#laugh');
  const view=document.querySelector('#walker-view');
  const sound=document.querySelector('#laugh-sound');
  const dialog=document.querySelector('#survey');
  const avatar=document.querySelector('#avatar');
  const label=avatar.closest('.avatar-picker')?.firstChild;
  let request=0;
  async function choose(id){
    const ticket=++request;
    avatar.value=id;
    if(label)label.textContent='加载中…';
    try{
      await walker.selectAvatar(id);
      if(ticket!==request)return;
      if(label)label.textContent='角色选择';
      try {localStorage.setItem('campus.avatar',walker.avatar)} catch { /* Session only. */ }
    }catch(error){
      if(ticket!==request)return;
      if(label)label.textContent='加载失败，请重试';
      console.error(error);
    }
    avatar.value=walker.avatar;
    refresh();
  }
  avatar.value=walker.avatar;
  try {
    const stored=localStorage.getItem('campus.avatar');
    if(stored)choose(stored);
  }catch { /* Storage may be disabled. */ }
  avatar.onchange=()=>{
    choose(avatar.value);
    avatar.blur();
  };
  let pointer=null;
  function refresh(){
    stance.setAttribute('aria-pressed',String(walker.inClip));
    stance.textContent=walker.inClip?'停止播放':'卡点起势';
    stance.title=walker.inClip?'停止播放':walker.avatar==='pink'?'播放奶粉卡点起势':'播放奶蛙卡点起势';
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
  document.addEventListener('keyup',e=>{if(e.code==='KeyE' && walker.laughing)cancel()});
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
  laugh.onblur=()=>{if(walker.laughing)cancel()};
  view.onclick=()=>{walker.toggleView();refresh()};
  sound.onclick=()=>{walker.toggleSound();refresh()};
  window.addEventListener('blur',cancel);
  document.addEventListener('visibilitychange',cancel);
  document.addEventListener('focusin',e=>{if(e.target.closest('dialog,input,textarea'))cancel()});
  let lastState='';
  return dt=>{
    const active=walker.update(dt);
    const state=[walker.avatar,walker.inClip,walker.enabled,walker.laughing,walker.muted,walker.root.visible].join();
    if(lastState!==state){refresh();lastState=state}
    return active;
  };
}
