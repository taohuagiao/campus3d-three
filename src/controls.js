import { CampusBounds } from './camera-bounds.js';
import { libraryBlocked, libraryCeiling } from './library-entry.js';
import { gate } from './survey.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { arrival, views } from './visits.js';
import { collides, indoorCeiling } from './campus.js';
import { fitOverview } from './overview-fit.js';

const dragGain = event => event.pointerType === 'touch' ? 1.25 : 1;
const ROTATE_SPEED = .65;
export function walkFraming(aspect, scale, closeUp=0) {
  return { eye: 1.26*scale, range: (3.65-1.47*closeUp)*clamp(.53/aspect,1,1.36)*scale };
}
const EYE_HEIGHT = 1.7;
export const WALK_SPEED = 6;
export const RUN_SPEED = 13;
const FLY_SPEED = 27;
const JUMP_SPEED = 5.1;
const GRAVITY = 15;
const OVERVIEW_ELEVATION = 70;
const OVERVIEW_MARGIN = .94;
const FALLBACK_HOME = {
  position: new THREE.Vector3(210, 600, 680),
  target: new THREE.Vector3(-26, 0, -52),
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export class TourControls {
  constructor(camera, domElement, { terrain, floorAt, obstacles, interactiveMeshes = [], baseRingLocal, onModeChange, onTransitionEnd }) {
    this.camera = camera;
    this.domElement = domElement;
    this.terrain = terrain;
    this.floorAt = floorAt;
    this.obstacles = obstacles;
    this.bounds = new CampusBounds(baseRingLocal, terrain, interactiveMeshes);
    this.baseRingLocal = baseRingLocal;
    this.zoom = null;
    this.onModeChange = onModeChange || (() => {});
    this.onTransitionEnd = onTransitionEnd || (() => {});
    this.mode = 'overview';
    this.keys = new Set();
    this.joystick = { x: 0, y: 0 };
    this.yaw = Math.PI;
    this.pitch = -0.04;
    this.laughLocked = false;
    this.jumpOffset = 0;
    this.verticalVelocity = 0;
    this.onGround = true;
    this.flight = null;
    this.lookPointerId = null;
    this.lastLookX = 0;
    this.lastLookY = 0;

    this.home = {
      position: FALLBACK_HOME.position.clone(),
      target: FALLBACK_HOME.target.clone(),
    };
    this._homeReady = false;

    this.overviewState = { position: this.home.position.clone(), target: this.home.target.clone() };
    this.transition = null;
    this.walkThirdPerson = true;
    const start = new THREE.Vector3(gate.x, this.floorAt(gate.x, gate.z - 22) + EYE_HEIGHT, gate.z - 22);
    this.walkState = { position: start.clone(), yaw: Math.PI, pitch: .05 };
    this.flyState = { position: new THREE.Vector3(gate.x, start.y + 16, gate.z - 34), yaw: Math.PI, pitch: -.22 };
    this.orbit = new OrbitControls(camera, domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.075;
    this.orbit.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    this.orbit.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    this.orbit.touches.ONE = THREE.TOUCH.PAN;
    this.orbit.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    this.orbit.screenSpacePanning = false;
    this.orbit.rotateSpeed = ROTATE_SPEED;
    this.orbit.minDistance = 10;
    this.orbit.minPolarAngle = THREE.MathUtils.degToRad(5);
    this.manualLimit = THREE.MathUtils.degToRad(75);
    this.orbit.maxPolarAngle = this.manualLimit;
    this.resizeOverview();
    this.orbit.target.copy(this.overviewState.target);
    camera.position.copy(this.overviewState.position);
    this.orbit.update();
    this._clampOverview();

    this._bindEvents();
  }

  _heightAt(x, z) {
    const y = this.terrain?.heightAtLocal?.(x, z);
    return Number.isFinite(y) ? y : 0;
  }

  _updateHome() {
    const fit = fitOverview({
      ring: this.baseRingLocal,
      aspect: this.camera.aspect,
      fov: this.camera.userData.overviewFov ?? this.camera.fov,
      heightAt: (x, z) => this._heightAt(x, z),
      elevationDeg: OVERVIEW_ELEVATION,
      margin: OVERVIEW_MARGIN,
    });
    if (fit) {
      this.home.target.set(fit.target.x, fit.target.y, fit.target.z);
      this.home.position.set(fit.position.x, fit.position.y, fit.position.z);
      // Leave room to zoom out; main.js derives fog from maxDistance, so this
      // also keeps the whole boundary clear of fog at the home framing.
      this.orbit.maxDistance = Math.max(1100, fit.distance * 1.08, fit.farDistance + 260);
    } else {
      this.home.position.copy(FALLBACK_HOME.position);
      this.home.target.copy(FALLBACK_HOME.target);
      this.orbit.maxDistance = Math.max(1100, this.home.position.distanceTo(this.home.target) * 1.08);
    }
    return fit;
  }

  resizeOverview() {
    // Fit the campus boundary for the current viewport, keeping the campus's
    // long axis vertical on portrait phones and horizontal on landscape screens.
    const hadHome = this._homeReady;
    const previousPosition = this.home.position.clone();
    const previousTarget = this.home.target.clone();
    const atHome = !hadHome || (
      this.overviewState.position.distanceTo(previousPosition) < .01 &&
      this.overviewState.target.distanceTo(previousTarget) < .01
    );
    const viewingHome = hadHome &&
      this.camera.position.distanceTo(previousPosition) < .01 &&
      this.orbit.target.distanceTo(previousTarget) < .01;
    this._updateHome();
    this._homeReady = true;
    if (atHome) {
      this.overviewState.position.copy(this.home.position);
      this.overviewState.target.copy(this.home.target);
    }
    if (viewingHome && this.mode === 'overview' && !this.transition) {
      this.camera.position.copy(this.home.position);
      this.orbit.target.copy(this.home.target);
      this.orbit.update();
    }
  }

  _takeControl() {
    this.flight = null;
    this.orbit.enabled = true;
    // Authored near-horizontal views (e.g. the gate) can rotate back up, not further down.
    const offset = this.camera.position.clone().sub(this.orbit.target);
    this.orbit.maxPolarAngle = Math.max(this.manualLimit, new THREE.Spherical().setFromVector3(offset).phi);
  }

  _anchorAt(event) {
    const rect = this.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(2*(event.clientX-rect.left)/rect.width-1, 1-2*(event.clientY-rect.top)/rect.height);
    const caster = new THREE.Raycaster();
    this.camera.updateMatrixWorld();
    caster.setFromCamera(ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0,1,0), -this.orbit.target.y);
    const point = caster.ray.intersectPlane(plane, new THREE.Vector3());
    // A sky click or grazing ray must not throw the camera across campus.
    return point && point.distanceTo(this.orbit.target) < this.orbit.getDistance()*2 ? point : this.orbit.target.clone();
  }

  zoomBy(factor, event) {
    if (this.mode !== 'overview') return;
    this._takeControl();
    const distance = (this.zoom?.distance ?? this.orbit.getDistance()) * factor;
    this.zoom = {
      distance: clamp(distance, this.orbit.minDistance, this.orbit.maxDistance),
      anchor: event ? this._anchorAt(event) : this.orbit.target.clone(),
    };
  }

  _navigate(dt) {
    const {orbit, camera, keys} = this;
    const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    const z = Number(keys.has('KeyS')) - Number(keys.has('KeyW'));
    if (x || z) {
      const delta = new THREE.Vector3(x,0,z).normalize().applyAxisAngle(camera.up, orbit.getAzimuthalAngle());
      delta.multiplyScalar(dt * orbit.getDistance() * .52);
      camera.position.add(delta);
      orbit.target.add(delta);
    }
    if (this.zoom) {
      const {distance,anchor} = this.zoom;
      const current = orbit.getDistance();
      const done = Math.abs(current-distance) < .01;
      const k = (1-distance/current) * (done ? 1 : 1-Math.exp(-19*dt));
      camera.position.lerp(anchor,k);
      orbit.target.lerp(anchor,k);
      if (done) this.zoom = null;
    }
    orbit.dampingFactor = 1-Math.exp(-7*dt);
    orbit.update();
    orbit.maxPolarAngle = Math.max(this.manualLimit, Math.min(orbit.maxPolarAngle, orbit.getPolarAngle()));
    this._clampOverview();
  }

  _bindEvents() {
    this.domElement.addEventListener('pointerdown', event => {
      if (this.mode !== 'overview') return;
      this.orbit.panSpeed = dragGain(event);
      this.orbit.rotateSpeed = ROTATE_SPEED * dragGain(event);
      this.zoom = null;
      this._takeControl();
    }, true);
    this.domElement.addEventListener('wheel', event => {
      if (this.mode !== 'overview') return;
      event.preventDefault();
      event.stopImmediatePropagation(); // replace OrbitControls' instantaneous wheel zoom
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 800 : 1;
      this.zoomBy(Math.exp(clamp(event.deltaY * unit * .0018, -.6, .6)), event);
    }, {capture:true, passive:false});
    this.domElement.addEventListener('dblclick', event => {
      if (this.mode !== 'overview' || event.button !== 0) return;
      const target = this._anchorAt(event);
      const offset = this.camera.position.clone().sub(this.orbit.target);
      offset.setLength(Math.max(this.orbit.minDistance, offset.length()*.55));
      this._flyTo(offset.add(target), target, .4);
    });
    this._onKeyDown = (event) => {
      const target = event.target;
      if (target?.closest?.('dialog[open]')) return;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)
      ) {
        return;
      }
      if (event.code === 'Escape') {
        if (this.mode !== 'overview') {
          this.setMode('overview');
          event.preventDefault();
        }
        return;
      }
      if (event.code === 'Space' && this.mode === 'walk') {
        if (this.onGround && !this.laughLocked) {
          this.verticalVelocity = JUMP_SPEED;
          this.onGround = false;
        }
        event.preventDefault();
        return;
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
        if (this.mode === 'overview') {
          if (!['KeyW','KeyA','KeyS','KeyD'].includes(event.code)) return;
          this._takeControl();
          this.zoom = null;
        }
        event.preventDefault();
        this.keys.add(event.code);
      }
    };
    this._onKeyUp = (event) => {
      this.keys.delete(event.code);
    };
    this._onBlur = () => {
      this.keys.clear();
    };

    document.addEventListener('keydown', this._onKeyDown);
    document.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);

    this._onPointerDown = (event) => {
      if (this.mode === 'overview') return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      this.lookPointerId = event.pointerId;
      this.lastLookX = event.clientX;
      this.lastLookY = event.clientY;
      try {
        this.domElement.setPointerCapture?.(event.pointerId);
      } catch {
        // synthetic pointer events in tests may not have an active pointer id
      }
    };
    this._onPointerMove = (event) => {
      if (this.lookPointerId !== event.pointerId) return;
      const dx = event.clientX - this.lastLookX;
      const dy = event.clientY - this.lastLookY;
      this.lastLookX = event.clientX;
      this.lastLookY = event.clientY;
      const gain = dragGain(event);
      this.yaw -= dx * 0.0026 * gain;
      this.pitch = clamp(this.pitch - dy * 0.0022 * gain, -1.15, 1.15);
    };
    this._onPointerUp = (event) => {
      if (this.lookPointerId !== event.pointerId) return;
      this.lookPointerId = null;
      try {
        this.domElement.releasePointerCapture?.(event.pointerId);
      } catch {
        // ignore synthetic pointer ids
      }
    };
    this.domElement.addEventListener('pointerdown', this._onPointerDown);
    this.domElement.addEventListener('pointermove', this._onPointerMove);
    this.domElement.addEventListener('pointerup', this._onPointerUp);
    this.domElement.addEventListener('pointercancel', this._onPointerUp);
  }

  groundHeightAt(x, z) {
    const feet=this.mode==='walk'?this.camera.position.y-EYE_HEIGHT-this.jumpOffset:Infinity;
    return this.floorAt(x,z,feet);
  }

  _clampOverview() {
    this.bounds.overview(this.camera.position,this.orbit.target,this.zoom?.distance > this.orbit.getDistance() - .01);
    this.camera.lookAt(this.orbit.target);
    const target = this.orbit.target;
    const minTargetY = Math.max(0, this.terrain.heightAtLocal(target.x, target.z));
    if (target.y < minTargetY) target.y = minTargetY;
    const camera = this.camera;
    const minY = this.groundHeightAt(camera.position.x, camera.position.z) + 1.8;
    if (camera.position.y < minY) {
      camera.position.y = minY;
      camera.lookAt(target);
    }
  }

  jump() {
    if (this.mode !== 'walk' || !this.onGround || this.laughLocked) return false;
    this.verticalVelocity = JUMP_SPEED;
    this.onGround = false;
    return true;
  }

  setJoystick(x, y) {
    this.joystick.x = clamp(x, -1, 1);
    this.joystick.y = clamp(y, -1, 1);
  }

  _syncCameraFromAngles() {
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  _anglesFromCamera() {
    const euler = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.yaw = euler.y;
    this.pitch = clamp(euler.x, -1.15, 1.15);
  }

  get transitioning(){ return this.transition !== null; }

  _playFov(){ return Math.max(62, this.camera.userData.overviewFov ?? this.camera.fov); }

  _poseFor(mode) {
    if (mode === 'overview') {
      const { position, target: saved } = this.overviewState;
      const eye = position.clone();
      // Match the target height _clampOverview will apply on arrival, so the
      // final frame does not re-aim the camera and cause a visible jerk.
      const target = saved.clone();
      target.y = Math.max(target.y, Math.max(0, this.terrain.heightAtLocal(target.x, target.z)));
      return { position: eye, target, fov: this.camera.userData.overviewFov ?? this.camera.fov,
        quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(eye, target, this.camera.up)) };
    }
    if (mode === 'walk' && this.walkThirdPerson) return this._thirdPersonPose(this.walkState);
    const s = mode === 'walk' ? this.walkState : this.flyState;
    return { position: s.position.clone(), yaw: s.yaw, pitch: s.pitch,
      quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(s.pitch, s.yaw, 0, 'YXZ')), fov: this._playFov() };
  }

  // Camera pose behind the walking character: matches the follow lens used in
  // third-person play so a mode change never snaps through the first-person eye.
  _thirdPersonPose(state = this.walkState) {
    const pitch = clamp(state.pitch - .23, -1.08, .16);
    const scale = this.walkScale?.() ?? 1;
    const { eye, range } = walkFraming(this.camera.aspect, scale);
    const sx = Math.sin(state.yaw), sz = Math.cos(state.yaw);
    const target = new THREE.Vector3(state.position.x, state.position.y - EYE_HEIGHT + eye, state.position.z);
    let back = range * Math.cos(pitch);
    for (let d = .24; d < back; d += .22) {
      const px = target.x + sx * d, pz = target.z + sz * d;
      if (collides(this.obstacles, px, pz, .15, state.position.y - EYE_HEIGHT) || libraryBlocked(px, pz, state.position.y - EYE_HEIGHT, .15)) {
        back = d - .22;
        break;
      }
    }
    const x = target.x + sx * back, z = target.z + sz * back;
    const blend = THREE.MathUtils.smoothstep(back,.36,1.34);
    target.y = THREE.MathUtils.lerp(state.position.y,target.y,blend);
    const feet = state.position.y - EYE_HEIGHT;
    const floor = this.floorAt(x, z, feet);
    const height = Math.min(indoorCeiling(this.obstacles,x,z,feet)-.18,
      Math.max(target.y - Math.tan(pitch) * back, floor + .44 * scale));
    const position = new THREE.Vector3(x, height, z);
    return { position, target, fov: this._playFov(),
      quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(position, target, this.camera.up))
        .slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(state.pitch,state.yaw,0,'YXZ')),1-blend) };
  }

  _startTransition(mode, pose, fromOverride = null) {
    const from = fromOverride
      ? { position: fromOverride.position.clone(), quaternion: fromOverride.quaternion.clone(), fov: fromOverride.fov }
      : { position: this.camera.position.clone(), quaternion: this.camera.quaternion.clone(), fov: this.camera.fov };
    const distance = from.position.distanceTo(pose.position);
    const angular = from.quaternion.angleTo(pose.quaternion);
    const duration = clamp(.45 + distance / 900 + angular * .28, .45, 1.35);
    if (mode === 'overview') pose.quaternion = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().lookAt(pose.position, pose.target, this.camera.up));
    this.transition = { from, to: pose, mode, fromMode: this._previousMode ?? this.mode, elapsed: 0, duration };
    this.orbit.enabled = false;
    this.flight = null;
    this.zoom = null;
  }

  _finishTransition() {
    const t = this.transition;
    this.transition = null;
    if (t.mode === 'overview') {
      this.orbit.enabled = true;
      this.camera.position.copy(t.to.position);
      this.orbit.target.copy(t.to.target);
      this.camera.lookAt(t.to.target);
      const offset=this.camera.position.clone().sub(this.orbit.target);
      this.orbit.maxPolarAngle=Math.max(this.manualLimit,new THREE.Spherical().setFromVector3(offset).phi);
      this.orbit.update();
      this._clampOverview();
    } else {
      const s = t.mode === 'walk' ? this.walkState : this.flyState;
      // The attached walker renders its own follow lens. Keep the collision
      // origin at the player's feet even when the transition ends by a door.
      const separateLens = t.mode === 'walk' && this.hasWalker;
      this.camera.position.copy(separateLens ? s.position : t.to.position);
      this.yaw = s.yaw; this.pitch = s.pitch;
      if(separateLens)this._syncCameraFromAngles();
      else this.camera.quaternion.copy(t.to.quaternion);
    }
    this.camera.fov = t.to.fov;
    this.camera.updateProjectionMatrix();
    this.onTransitionEnd(t.mode);
  }

  setMode(mode, { item = null } = {}) {
    if (mode === this.mode && !this.transition) return;
    if (mode === this.mode && this.transition && this.transition.mode === mode) return;
    if(mode!=='walk')this.followTarget=null;
    const previous = this.mode;
    // While a transition is in flight the camera is between poses, so do not
    // overwrite a mode's saved pose with a mid-air position.
    this._previousMode = previous;
    if (!this.transition) {
      if (previous === 'overview') {
        this.overviewState.position.copy(this.camera.position);
        this.overviewState.target.copy(this.orbit.target);
      } else if (previous === 'walk') {
        // Remember where the character actually stood, so returning to walk resumes there.
        this.walkState = { position: this.camera.position.clone(), yaw: this.yaw, pitch: this.pitch };
      } else {
        this.flyState = { position: this.camera.position.clone(), yaw: this.yaw, pitch: this.pitch };
      }
    }
    this.mode = mode;
    this.keys.clear();
    this.lookPointerId = null;
    this.setJoystick(0, 0);
    this.laughLocked = false;
    this.jumpOffset = 0;
    this.verticalVelocity = 0;
    this.onGround = true;

    if (mode === 'walk') {
      const mustReset = item ||
        !this.bounds.walkable(this.walkState.position.x, this.walkState.position.z) ||
        collides(this.obstacles, this.walkState.position.x, this.walkState.position.z);
      if (mustReset) {
        const [x, z] = item ? arrival(item, this.obstacles) : [gate.x, gate.z - 22];
        const yaw = item?.entrance ? (item.entranceYaw ?? 0) : item ? Math.atan2(x - item.anchor.x, z - item.anchor.z) : Math.PI;
        this.walkState = { position: new THREE.Vector3(x, this.floorAt(x, z) + EYE_HEIGHT, z), yaw, pitch: item?.entrance ? 0 : item?.height ? 0.2 : 0.05 };
      }
    } else if (mode === 'fly') {
      if (previous === 'walk' && !this.transition) {
        // Lift from behind the character; the avatar is carried ahead of the
        // camera, so it stays where it stood when flight begins.
        const p = this.walkState.position;
        const yaw = this.walkState.yaw, pitch = this.walkState.pitch;
        const ground = this.floorAt(p.x, p.z, p.y - EYE_HEIGHT);
        this.flyState = { position: new THREE.Vector3(p.x, ground + 16, p.z),
          yaw, pitch };
      } else if (previous === 'overview' && !this.transition) {
        const spot = this._landingNearTarget();
        this.flyState = { position: new THREE.Vector3(spot.x, spot.y + 22, spot.z),
          yaw: this.walkState.yaw, pitch: -.25 };
      }
      this.bounds.fly(this.flyState.position);
    }
    if (mode === 'walk' && previous === 'fly' && !item && !this.transition) {
      // Land where the flight camera was pointing: the avatar is under it.
      const yaw = this.yaw;
      const x = this.camera.position.x, z = this.camera.position.z;
      const walkable = this.bounds.walkable(x, z) && !collides(this.obstacles, x, z, .9);
      if (walkable) {
        this.walkState = { position: new THREE.Vector3(x, this.floorAt(x, z) + EYE_HEIGHT, z),
          yaw: this.yaw, pitch: clamp(this.pitch, -.25, .2) };
      }
    }
    if (mode === 'walk' && previous === 'overview' && !item && !this.transition) {
      // First entry starts at the north gate (initial walkState); later entries
      // resume at the position where walking last ended.
      const s = this.walkState;
      if (!this.bounds.walkable(s.position.x, s.position.z) || collides(this.obstacles, s.position.x, s.position.z)) {
        this.walkState = { position: new THREE.Vector3(gate.x, this.floorAt(gate.x, gate.z - 22) + EYE_HEIGHT, gate.z - 22),
          yaw: Math.PI, pitch: .05 };
      }
    }
    const leavingWalk = previous === 'walk' && mode !== 'walk' && this.walkThirdPerson && !this.transition;
    this._startTransition(mode, this._poseFor(mode), leavingWalk ? (this.lastWalkLens ?? this._thirdPersonPose()) : null);
    this.onModeChange(mode);
  }

  // A walkable point near the overview's centre of view, used when dropping
  // from the aerial camera into walking or flying without choosing a place.
  _landingNearTarget() {
    const t = this.orbit.target;
    const candidates = [[0,0],[6,0],[-6,0],[0,6],[0,-6],[10,10],[-10,10],[10,-10],[-10,-10]];
    for (const [dx,dz] of candidates) {
      const x = t.x + dx, z = t.z + dz;
      if (!this.bounds.walkable(x,z) || collides(this.obstacles,x,z,.9)) continue;
      return { x, z, y: this.floorAt(x,z) };
    }
    return { x: gate.x, z: gate.z - 22, y: this.floorAt(gate.x, gate.z - 22) };
  }

  visitPlayer(target) {
    if (!target?.allowVisit || target.mode!=='walk') return false;
    // Search outwards and check the entire short segment back to the player.
    // Never use the network height as a floor or snap through a partition.
    for (const distance of [1.9,1.25,.9]) for(let j=0;j<12;j++){
      const angle=j*Math.PI/6,dx=Math.sin(angle),dz=Math.cos(angle);
      let valid=true,feet=target.y;
      for(let i=1;i<=10;i++){
        const x=target.x+dx*distance*i/10,z=target.z+dz*distance*i/10;
        const y=this.floorAt(x,z,feet);
        if(!Number.isFinite(y)||Math.abs(y-feet)>.32||!this.bounds.walkable(x,z)||
            libraryBlocked(x,z,y)||collides(this.obstacles,x,z,.75,y)||
            Math.min(indoorCeiling(this.obstacles,x,z,y),libraryCeiling(x,z,y))<y+EYE_HEIGHT+.1){
          valid=false;
          break;
        }
        feet=y;
      }
      if(!valid)continue;
      this.setMode('walk');
      this.walkTo({interior:{position:[target.x+dx*distance,target.z+dz*distance],yaw:angle},entrance:true},true,feet);
      return true;
    }
    return false;
  }

  walkTo(item, inside=false, floorHint) {
    this.visitSequence=(this.visitSequence??0)+1;
    this.followTarget=null;
    const [x,z] = inside ? item.interior.position : item ? arrival(item, this.obstacles) : [gate.x,gate.z-22];
    this.walkState = {
      position: new THREE.Vector3(x, this.floorAt(x, z, floorHint) + EYE_HEIGHT, z),
      yaw: inside ? item.interior.yaw : item?.entrance ? (item.entranceYaw ?? 0) : item ? Math.atan2(x-item.anchor.x, z-item.anchor.z) : Math.PI,
      pitch: item?.entrance ? 0 : item?.height ? 0.2 : 0.05,
    };
    this.jumpOffset = this.verticalVelocity = 0;
    this.onGround = true;
    if (this.mode === 'walk') {
      this._startTransition('walk', this._poseFor('walk'));
      // Indoor shortcuts must not interpolate through roofs and upper floors.
      if(inside)this._finishTransition();
    }
  }

  focusHome() {
    this._updateHome();
    this.overviewState.position.copy(this.home.position);
    this.overviewState.target.copy(this.home.target);
    if (this.mode !== 'overview') this.setMode('overview');
    else this._startTransition('overview', this._poseFor('overview'));
  }

  focusItem(item) {
    let position, target;
    if (views[item.id]) {
      const [eye, look] = views[item.id];
      position = new THREE.Vector3(...eye); target = new THREE.Vector3(...look);
    } else {
      const box = item.box;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      target = new THREE.Vector3(center.x, center.y, center.z);
      const span = Math.max(size.x, size.z, size.y || 0);
      const distance = clamp((span * 1.36 + (item.height || 0)) / Math.min(1, this.camera.aspect), 55, 480);
      const direction = new THREE.Vector3(0.58, 0.78, 1).normalize();
      position = target.clone().addScaledVector(direction, distance);
    }
    if (this.mode !== 'overview') {
      this.mode='overview';
      this.orbit.enabled=true;
      this.onModeChange('overview');
    }
    this.overviewState.position.copy(position);
    this.overviewState.target.copy(target);
    this._startTransition('overview', this._poseFor('overview'));
  }

  _flyTo(destination, target, duration = 0.8) {
    if (this.mode !== 'overview') return;
    this.overviewState.position.copy(destination);
    this.overviewState.target.copy(target);
    const pose = this._poseFor('overview');
    pose.quaternion = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().lookAt(pose.position, pose.target, this.camera.up));
    const from = { position: this.camera.position.clone(), quaternion: this.camera.quaternion.clone(), fov: this.camera.fov };
    this.transition = { from, to: pose, mode: 'overview', fromMode: this._previousMode ?? this.mode, elapsed: 0, duration };
    this.orbit.enabled = false;
    this.flight = null;
    this.zoom = null;
  }

  update(dt) {
    if (this.transition) {
      const t = this.transition;
      t.elapsed += dt;
      const k = easeInOutCubic(clamp(t.elapsed / t.duration, 0, 1));
      this.camera.position.lerpVectors(t.from.position, t.to.position, k);
      this.camera.quaternion.slerpQuaternions(t.from.quaternion, t.to.quaternion, k);
      this.camera.fov = THREE.MathUtils.lerp(t.from.fov, t.to.fov, k);
      this.camera.updateProjectionMatrix();
      if (t.elapsed >= t.duration) this._finishTransition();
      return;
    }
    if (this.mode === 'overview') {
      if (this.flight) {
        this.flight.elapsed += dt;
        const t = clamp(this.flight.elapsed / this.flight.duration, 0, 1);
        const k = easeInOutCubic(t);
        this.camera.position.lerpVectors(this.flight.fromPosition, this.flight.toPosition, k);
        this.orbit.target.lerpVectors(this.flight.fromTarget, this.flight.toTarget, k);
        const arc = Math.min(120, this.flight.fromPosition.distanceTo(this.flight.toPosition)*0.24);
        this.camera.position.y += Math.sin(k*Math.PI)*arc;
        this._clampOverview();
        this.camera.lookAt(this.orbit.target);
        if (t >= 1) {
          this._takeControl();
          this.orbit.update();
          this._clampOverview();
        }
      } else {
        this._navigate(dt);
      }
      return;
    }

    const keys = this.keys;
    let forwardInput =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    let strafeInput =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    forwardInput += this.joystick.y;
    strafeInput += this.joystick.x;
    const target=this.followTarget;
    let chasing=false;
    if(target){
      if(forwardInput||strafeInput||this.mode!=='walk'||keys.has('Space'))this.followTarget=null;
      else{
        const dx=target.x-this.camera.position.x,dz=target.z-this.camera.position.z;
        const gap=Math.hypot(dx,dz);
        if(gap>24||Math.abs(target.y-this.camera.position.y+EYE_HEIGHT)>3)this.followTarget=null;
        else if(gap>1.75){
          this.yaw=Math.atan2(-dx,-dz);
          chasing=gap>5;
          forwardInput=Math.min(1,(gap-1.75)*1.5);
        }
      }
    }
    if(this.mode==='walk' && this.laughLocked)forwardInput=strafeInput=0;
    const inputLength = Math.hypot(forwardInput, strafeInput);
    if (inputLength > 1) {
      forwardInput /= inputLength;
      strafeInput /= inputLength;
    }
    const running = chasing || keys.has('ShiftLeft') || keys.has('ShiftRight');

    if (this.mode === 'walk') {
      const speed = running ? RUN_SPEED : WALK_SPEED;
      const forwardX = -Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const ride=this.obstacles.interiors?.find(area=>area.conveyor);
      const carry=ride?.conveyor(this.camera.position,this.camera.position.y-EYE_HEIGHT-this.jumpOffset) ?? 0;
      const inputX = (forwardX * forwardInput + rightX * strafeInput) * speed;
      const dx = (carry ? Math.min(0,inputX) + carry : inputX) * dt;
      const dz = (forwardZ * forwardInput + rightZ * strafeInput) * speed * dt;
      const clear=(x,z,feet)=>this.bounds.walkable(x,z) && !libraryBlocked(x,z,feet) && !collides(this.obstacles,x,z,.75,feet);
      // Keep the old collision sampling density at the faster sprint speed.
      const steps=Math.ceil(Math.hypot(dx,dz)/.2);
      const pos=this.camera.position;
      for(let i=0;i<steps;i++) {
        const x=pos.x+dx/steps,z=pos.z+dz/steps;
        const feet=pos.y-EYE_HEIGHT-this.jumpOffset;
        if(clear(x,z,feet)){pos.x=x;pos.z=z}
        else if(clear(x,pos.z,feet))pos.x=x;
        else if(clear(pos.x,z,feet))pos.z=z;
        else break;
        if(i+1<steps)pos.y=this.floorAt(pos.x,pos.z,feet)+EYE_HEIGHT+this.jumpOffset;
      }
      const feet=pos.y-EYE_HEIGHT-this.jumpOffset;

      if (!this.onGround) {
        this.verticalVelocity -= GRAVITY * dt;
        this.jumpOffset += this.verticalVelocity * dt;
        if (this.jumpOffset <= 0) {
          this.jumpOffset = 0;
          this.verticalVelocity = 0;
          this.onGround = true;
        }
      }
      const {x,z}=this.camera.position;
      const ground=this.floorAt(x,z,feet);
      const overhead=indoorCeiling(this.obstacles,x,z,feet);
      const jumpLimit=Math.max(0,Math.min(overhead,libraryCeiling(x,z,feet))-ground-EYE_HEIGHT-.16);
      if(this.jumpOffset>jumpLimit){
        this.jumpOffset=jumpLimit;
        this.verticalVelocity=Math.min(0,this.verticalVelocity);
      }
      this.camera.position.y = ground + EYE_HEIGHT + this.jumpOffset;
      this._syncCameraFromAngles();
    } else {
      const speed = (running ? FLY_SPEED * 2.1 : FLY_SPEED) * dt;
      const cosPitch = Math.cos(this.pitch);
      const forward = new THREE.Vector3(
        -Math.sin(this.yaw) * cosPitch,
        Math.sin(this.pitch),
        -Math.cos(this.yaw) * cosPitch,
      );
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      this.camera.position.addScaledVector(forward, forwardInput * speed);
      this.camera.position.addScaledVector(right, strafeInput * speed);
      const vertical =
        (keys.has('KeyE') || keys.has('Space') ? 1 : 0) -
        (keys.has('KeyQ') ? 1 : 0);
      this.camera.position.y += vertical * speed * 0.85;
      this.bounds.fly(this.camera.position);
      const minY = this.groundHeightAt(this.camera.position.x, this.camera.position.z) + 1.6;
      if (this.camera.position.y < minY) this.camera.position.y = minY;
      this._syncCameraFromAngles();
    }
  }

  getHeading() {
    const direction = new THREE.Vector3();
    this.camera.getWorldDirection(direction);
    return Math.atan2(direction.x, -direction.z);
  }
}
