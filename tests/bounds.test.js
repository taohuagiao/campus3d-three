import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Mesh, Vector3 } from 'three';
import { CampusBounds } from '../src/camera-bounds.js';
import { gate, eastGate, busStop } from '../src/survey.js';

const ring = [[-10,-10],[10,-10],[10,10],[-10,10],[-10,-10]];
test('总览软边界只限制向外移动，保留切向滑动、构图和返回速度', () => {
  const bounds = new CampusBounds(ring);
  const eye = new Vector3(132,12,0), target = new Vector3(32,0,0);
  bounds.overview(eye,target);
  eye.x += 3;
  target.x += 3;
  bounds.overview(eye,target);
  assert.ok(target.x > 32 && target.x < 35);
  eye.x = 300;
  target.x = 200;
  bounds.overview(eye,target);
  assert.equal(target.x,40);
  assert.equal(eye.x,140);
  target.z = 7;
  bounds.overview(eye,target);
  assert.equal(target.x,40);
  assert.equal(target.z,7);
  target.x -= 3;
  bounds.overview(eye,target);
  assert.equal(target.x,37);
});
test('步行保留两处校门、公交站和默认出生点', () => {
  const bounds = new CampusBounds(ring);
  assert.ok(bounds.walkable(0,0));
  assert.ok(!bounds.walkable(15,0));
  for(const p of [gate,eastGate,busStop]) assert.ok(bounds.walkable(p.x,p.z));
  assert.ok(bounds.walkable(gate.x,gate.z-22));
  assert.ok(new CampusBounds().walkable(2000,3000));
});
test('飞行外扩 50 米，按最高点与当前地面限高', () => {
  const bounds = new CampusBounds(ring, {heightAtLocal:()=>7,referenceElevation:20,
    meta:{campusBase:{highestPoint:{elevationM:41}}}});
  const p = new Vector3(0,500,-200);
  bounds.fly(p);
  assert.deepEqual(p.toArray(),[0,201,-60]);
  p.y = -2;
  bounds.fly(p);
  assert.equal(p.y,8.6);
});
test('镜头在建筑前停下，忽略屋顶以下的建筑和无高度的平面障碍', () => {
  const building = new Mesh(new BoxGeometry(10,12,10));
  building.position.set(0,6,25);
  const bounds = new CampusBounds(ring,null,[building,[ring]]);
  const eye = new Vector3(0,6,45), target = new Vector3(0,6,0);
  bounds.overview(eye,target);
  assert.equal(eye.z,19.5);
  eye.set(0,20,45);
  target.y = 20;
  bounds.overview(eye,target);
  assert.equal(eye.z,45);
});
