import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { pointInRing } from './geo.js';
import { collides } from './campus.js';

const EYE_HEIGHT = 1.7;
const WALK_SPEED = 4.4;
const RUN_SPEED = 9.5;
const FLY_SPEED = 18;
const JUMP_SPEED = 5.1;
const GRAVITY = 15;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export class TourControls {
  constructor(camera, domElement, { terrain, obstacles, baseRingLocal, onModeChange }) {
    this.camera = camera;
    this.domElement = domElement;
    this.terrain = terrain;
    this.obstacles = obstacles;
    this.baseRingLocal = baseRingLocal;
    this.onModeChange = onModeChange || (() => {});
    this.mode = 'overview';
    this.keys = new Set();
    this.joystick = { x: 0, y: 0 };
    this.yaw = Math.PI;
    this.pitch = -0.04;
    this.jumpOffset = 0;
    this.verticalVelocity = 0;
    this.onGround = true;
    this.flight = null;
    this.lookPointerId = null;
    this.lastLookX = 0;
    this.lastLookY = 0;

    this.overviewState = {
      position: new THREE.Vector3(320, 390, 520),
      target: new THREE.Vector3(-10, 0, 10),
    };

    this.orbit = new OrbitControls(camera, domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.075;
    this.orbit.minDistance = 55;
    this.orbit.maxDistance = 2100;
    this.orbit.minPolarAngle = 0.16;
    this.orbit.maxPolarAngle = Math.PI * 0.48;
    this.orbit.target.copy(this.overviewState.target);
    camera.position.copy(this.overviewState.position);
    this.orbit.update();
    this._clampOverview();

    this._bindEvents();
  }

  _bindEvents() {
    this._onKeyDown = (event) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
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
        if (this.onGround) {
          this.verticalVelocity = JUMP_SPEED;
          this.onGround = false;
        }
        event.preventDefault();
        return;
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'].includes(event.code)) {
        if (this.mode !== 'overview') event.preventDefault();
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
      this.yaw -= dx * 0.0026;
      this.pitch = clamp(this.pitch - dy * 0.0022, -1.15, 1.15);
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
    if (pointInRing(x, z, this.baseRingLocal)) return 0;
    return Math.max(0, this.terrain.heightAtLocal(x, z));
  }

  _clampOverview() {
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

  setMode(mode) {
    if (mode === this.mode) return;
    const previous = this.mode;

    if (previous === 'overview') {
      this.overviewState.position.copy(this.camera.position);
      this.overviewState.target.copy(this.orbit.target);
    }

    this.mode = mode;
    this.keys.clear();
    this.flight = null;
    this.jumpOffset = 0;
    this.verticalVelocity = 0;
    this.onGround = true;

    if (mode === 'overview') {
      this.orbit.enabled = true;
      this.camera.position.copy(this.overviewState.position);
      this.orbit.target.copy(this.overviewState.target);
      this.orbit.update();
      this._clampOverview();
    } else {
      this.orbit.enabled = false;
      if (mode === 'walk') {
        if (previous === 'overview' || previous === 'fly') {
          if (previous === 'overview') {
            this.yaw = Math.PI;
            this.pitch = -0.04;
            const x = 10;
            const z = -310;
            this.camera.position.set(x, this.groundHeightAt(x, z) + EYE_HEIGHT, z);
          } else {
            this._anglesFromCamera();
            const g = this.groundHeightAt(this.camera.position.x, this.camera.position.z);
            this.camera.position.y = g + EYE_HEIGHT;
          }
        }
      } else if (mode === 'fly') {
        this._anglesFromCamera();
      }
      this._syncCameraFromAngles();
    }
    this.onModeChange(mode);
  }

  resetCurrentMode() {
    if (this.mode === 'overview') {
      this.focusHome();
      return;
    }
    if (this.mode === 'walk') {
      const x = 10;
      const z = -310;
      this.yaw = Math.PI;
      this.pitch = -0.04;
      this.camera.position.set(x, this.groundHeightAt(x, z) + EYE_HEIGHT, z);
      this._syncCameraFromAngles();
      this.jumpOffset = 0;
      this.verticalVelocity = 0;
      this.onGround = true;
    }
  }

  focusHome() {
    this._flyTo(this.overviewState.position, this.overviewState.target, 0.9);
  }

  focusItem(item) {
    const box = item.box;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const target = new THREE.Vector3(center.x, Math.min(center.y, item.height ? item.height * 0.45 : 4), center.z);
    const span = Math.max(size.x, size.z, size.y || 0);
    const distance = clamp(span * 2.3 + (item.height || 0) * 1.4, 70, 480);
    const direction = new THREE.Vector3(0.58, 0.78, 1).normalize();
    const destination = target.clone().addScaledVector(direction, distance);
    if (this.mode !== 'overview') {
      this.setMode('overview');
    }
    this._flyTo(destination, target, 0.85);
  }

  _flyTo(destination, target, duration = 0.8) {
    this.flight = {
      fromPosition: this.camera.position.clone(),
      fromTarget: this.orbit.target.clone(),
      toPosition: destination.clone(),
      toTarget: target.clone(),
      elapsed: 0,
      duration,
    };
    this.orbit.enabled = false;
  }

  update(dt) {
    if (this.mode === 'overview') {
      if (this.flight) {
        this.flight.elapsed += dt;
        const t = clamp(this.flight.elapsed / this.flight.duration, 0, 1);
        const k = easeInOutCubic(t);
        this.camera.position.lerpVectors(this.flight.fromPosition, this.flight.toPosition, k);
        this.orbit.target.lerpVectors(this.flight.fromTarget, this.flight.toTarget, k);
        this.camera.lookAt(this.orbit.target);
        if (t >= 1) {
          this.flight = null;
          this.orbit.enabled = true;
          this.orbit.update();
          this._clampOverview();
        }
      } else {
        this.orbit.update();
        this._clampOverview();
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
    const inputLength = Math.hypot(forwardInput, strafeInput);
    if (inputLength > 1) {
      forwardInput /= inputLength;
      strafeInput /= inputLength;
    }
    const running = keys.has('ShiftLeft') || keys.has('ShiftRight');

    if (this.mode === 'walk') {
      const speed = running ? RUN_SPEED : WALK_SPEED;
      const forwardX = -Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const dx = (forwardX * forwardInput + rightX * strafeInput) * speed * dt;
      const dz = (forwardZ * forwardInput + rightZ * strafeInput) * speed * dt;
      const currentX = this.camera.position.x;
      const currentZ = this.camera.position.z;
      const nextX = currentX + dx;
      const nextZ = currentZ + dz;
      if (!collides(this.obstacles, nextX, nextZ, 0.75)) {
        this.camera.position.x = nextX;
        this.camera.position.z = nextZ;
      } else {
        if (!collides(this.obstacles, nextX, currentZ, 0.75)) this.camera.position.x = nextX;
        else if (!collides(this.obstacles, currentX, nextZ, 0.75)) this.camera.position.z = nextZ;
      }

      if (!this.onGround) {
        this.verticalVelocity -= GRAVITY * dt;
        this.jumpOffset += this.verticalVelocity * dt;
        if (this.jumpOffset <= 0) {
          this.jumpOffset = 0;
          this.verticalVelocity = 0;
          this.onGround = true;
        }
      }
      const ground = this.groundHeightAt(this.camera.position.x, this.camera.position.z);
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
