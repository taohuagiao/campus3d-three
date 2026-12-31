import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SnapshotBuffer,
  MIN_DELAY_MS,
  MAX_DELAY_MS,
  MAX_EXTRAPOLATE_MS,
  lerpAngle,
} from '../src/interp.js';

test('转角插值跨越 ±π 走最短弧，不绕远路', () => {
  const mid = lerpAngle(Math.PI - 0.2, -Math.PI + 0.2, 0.5);
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 1e-9);
  assert.ok(Math.abs(lerpAngle(0.1, 0.5, 0.5) - 0.3) < 1e-9);
  assert.ok(Math.abs(lerpAngle(-0.2, 0.2, 0.5)) < 1e-9);
  // 反向也保持最短弧。
  assert.ok(Math.abs(Math.abs(lerpAngle(-Math.PI + 0.1, Math.PI - 0.1, 0.5)) - Math.PI) < 1e-9);
});

test('短快照缓冲按抖动自适应，延迟限制在 35~100ms', () => {
  const buffer = new SnapshotBuffer();
  assert.equal(buffer.delay, MIN_DELAY_MS);
  for (let i = 0; i < 40; i++) {
    // 稳定 80ms 传输延迟：抖动为 0，保持最低延迟。
    buffer.push({ x: i * 0.1, z: 0, ts: 1000 + i * 50 }, 1080 + i * 50);
  }
  assert.ok(Math.abs(buffer.delay - MIN_DELAY_MS) < 0.01);

  const jittery = new SnapshotBuffer();
  let recv = 5000;
  for (let i = 0; i < 60; i++) {
    // 同一服务端时间戳节奏，到达时间忽早忽晚。
    recv += 50 + (i % 2 ? 70 : -20);
    jittery.push({ x: i * 0.1, z: 0, ts: 2000 + i * 50 }, recv);
  }
  assert.ok(jittery.delay > MIN_DELAY_MS);
  assert.ok(jittery.delay <= MAX_DELAY_MS);

  const extreme = new SnapshotBuffer();
  for (let i = 0; i < 80; i++) {
    extreme.push({ x: i, z: 0, ts: 3000 + i * 50 }, 3100 + i * 50 + (i % 2 ? 400 : 0));
  }
  assert.equal(extreme.delay, MAX_DELAY_MS);
});

test('缓冲按播放时刻插值，渲染位置平滑且不超前于最新快照', () => {
  const buffer = new SnapshotBuffer({ minDelay: 50 });
  buffer.push({ x: 0, z: 0, ry: 0, speed: 5, ts: 1000 }, 1000);
  buffer.push({ x: 1, z: 0, ry: Math.PI - 0.1, speed: 5, ts: 1050 }, 1050);
  // 到达后立刻取，播放时刻是 1000，正好落在第一条。
  const start = buffer.sample(1050);
  assert.equal(start.x, 0);
  assert.equal(start.ry, 0);
  // 25ms 后播放时刻 1025，落在两条之间中点。
  const mid = buffer.sample(1075);
  assert.ok(Math.abs(mid.x - 0.5) < 1e-6);
  assert.ok(Math.abs(mid.ry - (Math.PI - 0.1) / 2) < 1e-6);
  // 50ms 后播放时刻 1050，达到最新快照。
  const end = buffer.sample(1100);
  assert.ok(Math.abs(end.x - 1) < 1e-6);
});

test('快照断档时短外推，上限 120ms，静止不外推', () => {
  const buffer = new SnapshotBuffer({ minDelay: 35 });
  buffer.push({ x: 0, z: 0, speed: 6, ts: 1000 }, 1000);
  buffer.push({ x: 0.3, z: 0, speed: 6, ts: 1050 }, 1050);
  // 距最新快照 100ms：播放时刻落后 35ms，需要外推 65ms。
  const extrapolated = buffer.sample(1150);
  assert.ok(extrapolated.x > 0.3);
  assert.ok(Math.abs(extrapolated.x - (0.3 + 0.3 * (65 / 50))) < 1e-6);
  // 断档很久也只外推到 120ms。
  const capped = buffer.sample(5000);
  assert.ok(Math.abs(capped.x - (0.3 + 0.3 * (MAX_EXTRAPOLATE_MS / 50))) < 1e-6);

  const idle = new SnapshotBuffer({ minDelay: 35 });
  idle.push({ x: 1, z: 1, speed: 0, ts: 1000 }, 1000);
  idle.push({ x: 1, z: 1, speed: 0, ts: 1050 }, 1050);
  assert.equal(idle.sample(5000).x, 1);
});

test('传送重置缓冲并立即快照，旧轨迹不会拉回', () => {
  const buffer = new SnapshotBuffer();
  buffer.push({ x: 0, z: 0, ts: 1000 }, 1000);
  buffer.push({ x: 0.5, z: 0, ts: 1050 }, 1050);
  const result = buffer.push({ x: 120, z: -80, ry: 1.2, ts: 1100 }, 1100);
  assert.equal(result.accepted, true);
  assert.equal(result.teleported, true);
  assert.equal(buffer.size, 1);
  assert.equal(buffer.sample(1110).x, 120);
  assert.equal(buffer.sample(1110).z, -80);

  const flagged = new SnapshotBuffer();
  flagged.push({ x: 0, z: 0, ts: 1000 }, 1000);
  assert.equal(flagged.push({ x: 0.1, z: 0, teleport: true, ts: 1050 }, 1050).teleported, true);
  assert.equal(flagged.size, 1);
});

test('旧时间戳被忽略，缺少 ts 时回退本地时钟', () => {
  const buffer = new SnapshotBuffer();
  assert.equal(buffer.push({ x: 0, z: 0, ts: 1000 }, 1000).accepted, true);
  assert.equal(buffer.push({ x: 9, z: 0, ts: 900 }, 1100).accepted, false);
  assert.equal(buffer.size, 1);

  const local = new SnapshotBuffer();
  assert.equal(local.push({ x: 0, z: 0 }, 2000).accepted, true);
  assert.equal(local.push({ x: 1, z: 0 }, 2050).accepted, true);
  assert.equal(local.size, 2);
  // 35ms 延迟，2075 的播放时刻为 2040，落在 2000~2050 的 80% 处。
  assert.ok(Math.abs(local.sample(2075).x - 0.8) < 1e-6);
});

test('同毫秒的批量消息不放大位移，步行外推不穿楼',()=>{
  const b=new SnapshotBuffer();
  const pose={mode:'walk',speed:6,x:0,y:4,z:0,ts:1000};
  b.push(pose,1000);
  b.push({...pose,x:.5},1000);
  assert.equal(b.sample(1200).x,.5);
  b.push({...pose,x:2,y:4.3,ts:1050},1050);
  const estimate=b.sample(1220);
  assert.ok(estimate.x<=2.72);
  assert.equal(estimate.y,4.3);
});
