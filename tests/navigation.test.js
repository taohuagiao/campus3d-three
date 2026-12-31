import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { TourControls } from '../src/controls.js';

function settle(c){for(let i=0;i<120;i++)c.update(1/60)}

function fixture(t,baseRingLocal,interactiveMeshes) {
  const events = new EventTarget();
  globalThis.document = globalThis.window = events;
  const canvas = Object.assign(new EventTarget(), {
    style: {}, getRootNode: () => events,
    getBoundingClientRect: () => ({left:0,top:0,width:1200,height:800}),
  });
  const camera = new THREE.PerspectiveCamera(40,1.5,.12,14000);
  const control = new TourControls(camera,canvas,{
    terrain:{heightAtLocal:()=>0},floorAt:()=>0,obstacles:[],baseRingLocal,interactiveMeshes,
  });
  t.after(()=>{
    control.orbit.dispose();
    delete globalThis.document;
    delete globalThis.window;
  });
  return control;
}

test('自由飞行每秒前进 27 米，保留加速与升降倍率', t=>{
  const c=fixture(t);
  c.setMode('fly');settle(c);
  c.pitch=c.yaw=0;
  for(const [keys,dy,dz] of [[['KeyW'],0,-27],[['KeyW','ShiftLeft'],0,-56.7],[['KeyE'],22.95,0],[['KeyQ'],-22.95,0]]){
    c.keys=new Set(keys);
    c.camera.position.set(0,60,0);
    for(let i=0;i<60;i++)c.update(1/60);
    assert.ok(c.camera.position.distanceTo(new THREE.Vector3(0,60+dy,dz))<1e-6);
  }
});

test('触屏拖动增益仅影响平移和转向，鼠标恢复原速度', t=>{
  const c=fixture(t);
  const zoom=c.orbit.zoomSpeed;
  const send=(type,pointerType,x=0)=>c.domElement.dispatchEvent(Object.assign(new Event(type),{
    pointerType,pointerId:1,button:0,clientX:x,clientY:x,pageX:x,pageY:x
  }));
  c.domElement.setPointerCapture=c.domElement.releasePointerCapture=()=>{};
  for(const [input,gain] of [['touch',1.25],['mouse',1]]){
    c.setMode('overview');settle(c);
    send('pointerdown',input);
    assert.equal(c.orbit.panSpeed,gain);
    assert.equal(c.orbit.rotateSpeed,.65*gain);
    assert.equal(c.orbit.zoomSpeed,zoom);
    send('pointerup',input);
    for(const mode of ['walk','fly']){
      c.setMode(mode);settle(c);
      const {yaw,pitch}=c;
      send('pointerdown',input);send('pointermove',input,100);send('pointerup',input);
      assert.ok(Math.abs(yaw-c.yaw-.26*gain)<1e-6);
      assert.ok(Math.abs(pitch-c.pitch-.22*gain)<1e-6);
    }
  }
});

test('地图平移和旋转手势、指向缩放保持锚点、滚轮接管定位', t=>{
  const c = fixture(t);
  assert.equal(c.orbit.mouseButtons.LEFT, THREE.MOUSE.ROTATE);
  assert.equal(c.orbit.mouseButtons.RIGHT, THREE.MOUSE.PAN);
  assert.equal(c.orbit.touches.ONE, THREE.TOUCH.PAN);
  assert.equal(c.orbit.touches.TWO, THREE.TOUCH.DOLLY_ROTATE);
  const event = {clientX:810,clientY:446};
  const anchor = c._anchorAt(event);
  const distance = c.orbit.getDistance();
  c.focusHome();settle(c);
  c.zoomBy(.5,event);
  assert.ok(!c.flight && c.orbit.enabled);
  c.update(1/60);
  assert.ok(c.orbit.getDistance() < distance && c.orbit.getDistance() > distance*.5);
  for(let i=0;i<60;i++) c.update(1/60);
  assert.ok(Math.abs(c.orbit.getDistance()-distance*.5)<.001);
  assert.ok(c._anchorAt(event).distanceTo(anchor)<.001);
});

test('双击定位、键盘平移和按钮限距', t=>{
  const c = fixture(t);
  c.domElement.dispatchEvent(Object.assign(new Event('dblclick'),{button:0,clientX:700,clientY:450}));
  assert.ok(c.transition);
  for(let i=0;i<30;i++) c.update(1/60);
  const initial = c.orbit.target.clone();
  c.keys.add('KeyW');
  c.update(1/60);
  assert.ok(c.orbit.target.distanceTo(initial)>1);
  c.zoomBy(.001);
  assert.equal(c.zoom.distance,10);
  c.zoomBy(1000);
  assert.equal(c.zoom.distance,c.orbit.maxDistance);
});

test('极窄竖屏调整默认镜头，校园四角完整可见', t=>{
  const ring = [[-450,-300],[420,-300],[420,300],[-450,300]];
  const c = fixture(t,ring);
  c.camera.aspect = .42;
  c.camera.fov = 72;
  c.camera.updateProjectionMatrix();
  c.resizeOverview();
  c.update(1/60);
  c.camera.updateMatrixWorld();
  for (const [x,z] of ring) {
    const p = new THREE.Vector3(x,0,z).project(c.camera);
    assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<1);
  }
});

test('相机遮挡检测使用建筑网格而非步行碰撞轮廓', t=>{
  const building = new THREE.Mesh(new THREE.BoxGeometry(4,4,4));
  building.position.set(0,0,20);
  const c = fixture(t,undefined,[building]);
  const eye = new THREE.Vector3(0,0,40);
  c.bounds.overview(eye,new THREE.Vector3());
  assert.ok(eye.z < 18 && eye.z >= 10);
  assert.deepEqual(c.obstacles,[]);
});

test('步行 6 m/s、跑步 13 m/s，低帧率不跨过窄边界',t=>{
  const c=fixture(t);
  c.setMode('walk');settle(c);
  c.camera.position.set(0,1.7,0);c.walkState.position.copy(c.camera.position);c.walkState.yaw=0;c.yaw=0;
  c.keys.add('KeyW');
  for(let i=0;i<60;i++)c.update(1/60);
  assert.ok(Math.abs(c.camera.position.z+6)<1e-6);
  c.keys.add('ShiftLeft');
  for(let i=0;i<20;i++)c.update(.05);
  assert.ok(Math.abs(c.camera.position.z+19)<1e-6);
  c.bounds.walkable=(_,z)=>z>-19.2 || z<-19.5;
  c.update(.05);
  assert.ok(c.camera.position.z>-19.2);
});

test('模式切换平滑过渡：非匀速、可连续点击改目标、完成后视角正确', t=>{
  const c=fixture(t);
  const cam=c.camera;
  // Overview -> walk: starts from overview pose, ends at the walk pose.
  const overviewPose=cam.position.clone();
  c.setMode('walk');
  assert.equal(c.mode,'walk');
  assert.ok(c.transitioning && !c.orbit.enabled);
  c.update(.05);
  assert.ok(cam.position.distanceTo(overviewPose)>0.01);
  const samples=[];
  for(let i=0;i<120;i++){c.update(1/60);samples.push(cam.position.clone())}
  assert.ok(!c.transitioning && c.orbit.enabled===false);
  assert.ok(cam.position.distanceTo(new THREE.Vector3(c.walkState.position.x,c.walkState.position.y,c.walkState.position.z))>2);
  // Walk -> fly and rapid click back to walk before finishing.
  c.setMode('fly');
  c.update(.1);
  const mid=cam.position.clone();
  assert.ok(c.transitioning);
  c.setMode('walk');
  assert.ok(c.transitioning);
  // Walk target is the third-person follow pose behind the character, not the eye.
  const behind=c.transition.to.position.distanceTo(new THREE.Vector3(c.walkState.position.x,c.walkState.position.y,c.walkState.position.z));
  assert.ok(behind>2 && behind<6, 'third person distance '+behind);
  c.update(.05);
  assert.ok(cam.position.distanceTo(mid)>0.001);
  settle(c);
  assert.ok(!c.transitioning);
  // Fly -> overview -> fly rapid clicks keep a single active transition.
  c.setMode('overview');c.update(.05);c.setMode('fly');c.update(.05);c.setMode('overview');
  assert.equal(c.transition.mode,'overview');
  settle(c);
  assert.equal(c.mode,'overview');
  assert.ok(c.orbit.enabled);
});

test('总览进入漫游/飞行落在视野中心，漫游转飞行原地抬高', t=>{
  const c=fixture(t);
  const center=c.orbit.target.clone();
  c.setMode('walk');settle(c);
  assert.ok(c.walkState.position.z< -300, 'walk starts at north gate');
  c.camera.position.z+=5;
  const spot=c.camera.position.clone();
  c.setMode('fly');settle(c);
  assert.ok(Math.abs(c.flyState.position.x-spot.x)<.001 && Math.abs(c.flyState.position.z-spot.z)<.001);
  assert.ok(c.flyState.position.y>spot.y+8);
  // Returning to walk resumes where walking last ended.
  c.setMode('overview');settle(c);c.setMode('walk');settle(c);
  assert.ok(Math.abs(c.walkState.position.z-spot.z)<.001);
  c.setMode('overview');settle(c);
  c.setMode('fly');settle(c);
  assert.ok(Math.hypot(c.flyState.position.x-center.x,c.flyState.position.z-center.z)<12);
});

test('总览贴墙拉远能越过屋顶，缩放结束后不回弹',t=>{
  const building=new THREE.Mesh(new THREE.BoxGeometry(10,12,10));
  building.position.set(0,6,25);
  const c=fixture(t,undefined,[building]);
  c.orbit.target.set(0,6,0);
  c.camera.position.set(0,7,19.5);
  c.orbit.update();
  c.zoomBy(2);
  settle(c);
  assert.equal(c.zoom,null);
  assert.ok(c.orbit.getDistance()>38);
  assert.ok(c.camera.position.y>12);
});
