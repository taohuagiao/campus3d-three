import * as THREE from 'three';

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const _v = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _roll = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();

// Authored FPV route over the six real stops of the auto tour.
// Rows are [x, y, z, cruiseSpeed(m/s)] in local metres (+x east, +z south).
// The route was verified against the built campus geometry: the lowest gap
// is the north-gate name stone (~2.5 m), the gate pass stays under 4.5 m,
// and every landmark loop clears the roofs and canopies it circles.
const ROUTE_ROWS = [
  // 1 校门外贴地进北门（门内正中大道）
  [21.4, 9.0, -410, 8], [21.4, 6.2, -394, 10], [21.4, 4.8, -374, 12], [21.4, 4.2, -352, 13], [21.4, 4.2, -336, 13],
  [21.4, 4.2, -322, 13], [21.4, 4.2, -306, 13], [21.4, 4.2, -288, 14], [21.4, 4.3, -270, 15], [21.4, 4.5, -254, 14],
  [20, 5.4, -244, 13], [14, 6.6, -238, 14], [2, 7.2, -234.5, 16],
  // 2 北侧主路向西
  [-18, 7.6, -234, 19], [-48, 7.7, -234, 22], [-80, 7.7, -234, 24], [-110, 7.8, -233, 24], [-138, 8.3, -228, 22],
  [-158, 8.8, -224, 20], [-170, 9.6, -218, 18],
  // 3 教学楼与后山之间的林荫道向南
  [-177, 11.5, -206, 18], [-174, 14, -188, 18], [-168, 17, -172, 18], [-161, 20, -154, 18], [-157, 23, -134, 18],
  [-156, 25, -114, 18], [-156, 26, -94, 18], [-156, 26, -74, 18], [-155, 25, -54, 18], [-153, 23, -34, 18],
  [-151, 23, -12, 18], [-149, 21, 8, 17],
  // 4 转向东，掠过图书馆南立面广场
  [-146, 18, 24, 15], [-141, 16, 38, 13], [-132, 14.8, 48, 12], [-116, 14, 55, 12], [-98, 13.5, 60, 12],
  [-80, 13.5, 62, 12], [-62, 13.5, 62, 12],
  // 5 墨子像环拍（顺时针，出口朝南）
  [-46, 14, 66, 12], [-32, 15, 76, 12], [-26, 15.5, 90, 12], [-30, 15.5, 104, 12], [-42, 15.5, 116, 12],
  [-56, 15.5, 121, 12], [-68, 15, 113, 12], [-74, 15, 99, 12], [-72, 14.5, 85, 12], [-68, 14, 73, 12],
  [-68, 14, 61, 12], [-76, 14, 51, 12],
  // 6 沿图书馆南立面贴面西行
  [-90, 14, 47, 13], [-106, 14, 46, 13], [-122, 14, 46, 13], [-138, 14, 47, 13], [-152, 14, 50, 13],
  // 7 西湖（向西横穿湖面）
  [-164, 14, 56, 14], [-178, 13.5, 50, 15], [-196, 13, 42, 16], [-216, 12.5, 36, 17], [-238, 12.5, 32, 18],
  [-260, 12.5, 28, 19], [-278, 13, 18, 20], [-287, 14, 2, 20], [-283, 16, -14, 20], [-268, 19, -28, 20],
  [-248, 22, -40, 20],
  // 8 上好心亭（山北侧环拍）
  [-226, 26, -52, 20], [-204, 28, -62, 20], [-182, 30, -68, 19], [-160, 32, -72, 18], [-140, 34, -78, 17],
  [-122, 36, -88, 16], [-108, 36, -102, 15], [-96, 36, -116, 14], [-80, 36, -128, 13], [-64, 36, -134, 12],
  [-48, 36, -132, 12], [-34, 36, -124, 12], [-27, 36, -110, 12], [-28, 36, -94, 12], [-34, 36, -80, 12],
  [-46, 36, -70, 12], [-60, 36, -67, 12], [-74, 36, -74, 12], [-84, 36, -86, 13], [-88, 36, -100, 14],
  [-82, 36, -116, 15], [-68, 36, -130, 16],
  // 9 东行降落宿舍区，绕五号/六号宿舍楼
  [-52, 35, -132, 18], [-30, 33, -128, 19], [-6, 31, -134, 20], [20, 30, -142, 20], [50, 29, -148, 20],
  [86, 29, -148, 20], [120, 29, -148, 20], [154, 29, -148, 20], [180, 29, -148, 20], [190, 29, -140, 18],
  [192, 29, -126, 17], [192, 29, -110, 16], [190, 29, -94, 15], [182, 29, -85, 14], [168, 29, -82, 13],
  [150, 29, -82, 13], [132, 29, -82, 13], [116, 29, -82, 13], [102, 29, -86, 13], [95, 29, -98, 13],
  [95, 29, -114, 13], [97, 29, -130, 13], [104, 29, -144, 14], [106, 30, -156, 16],
  // 10 北上宿舍西纵路，沿北侧主路东行
  [98, 31, -168, 18], [86, 32, -180, 20], [70, 33, -192, 21], [56, 34, -206, 22], [48, 35, -222, 23],
  [48, 35, -236, 23], [60, 35, -242, 24], [90, 35, -242, 25], [130, 35, -242, 26], [170, 35, -242, 26],
  [210, 35, -242, 26], [246, 35, -241, 25], [272, 34, -238, 22],
  // 11 运动场环拍，收尾爬升
  [288, 32, -228, 20], [293, 30, -212, 19], [297, 28, -194, 19], [308, 27, -176, 19], [326, 26, -163, 19],
  [348, 26, -158, 19], [370, 26, -160, 19], [388, 26, -170, 19], [399, 26, -188, 19], [403, 26, -208, 19],
  [398, 26, -228, 19], [386, 26, -246, 19], [368, 26, -258, 19], [348, 26, -263, 19], [328, 26, -258, 19],
  [311, 26, -245, 19], [302, 27, -228, 20], [304, 29, -210, 22], [316, 32, -192, 24], [334, 36, -176, 26],
  [352, 42, -162, 28],
];

export const FPV_ROUTE = ROUTE_ROWS.map(([x, y, z, speed]) => ({ x, y, z, speed }));

export const FPV_FILM = {
  // 作者速度统一倍率（巡航段整体节奏）
  cruiseScale: 1.6,
  // 引入/收尾段：按弧长归一化给出的速度曲线参数
  leadStartSpeed: 14,
  leadPeakSpeed: 175,
  leadEndSpeed: 13,
  leadDecelFraction: 0.4,
  tailPeakSpeed: 180,
  tailEndSpeed: 9,
  tailAccelFraction: 0.34,
  // 镜头
  fovRampIn: 5.0,
  fovRampOut: 6.0,
  maxRoll: 12 * DEG,
  rollGain: 0.022,
  directionTau: 0.55,
  rollTau: 0.5,
  lookAheadSeconds: 1.0,
  minLookAhead: 14,
  maxLookAhead: 60,
  minSpeed: 1.2,
  sampleStep: 0.5,
  targetDistance: 80,
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function bezier(p0, p1, p2, p3, t, out) {
  const s = 1 - t;
  const a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, d = t * t * t;
  return out.set(
    p0.x * a + p1.x * b + p2.x * c + p3.x * d,
    p0.y * a + p1.y * b + p2.y * c + p3.y * d,
    p0.z * a + p1.z * b + p2.z * c + p3.z * d,
  );
}

// Zero-phase exponential smoothing of a vector sequence indexed by time.
function smoothVectors(values, times, tau) {
  const n = values.length;
  const forward = values.map(v => v.clone());
  for (let i = 1; i < n; i += 1) {
    const dt = Math.max(0, times[i] - times[i - 1]);
    const k = 1 - Math.exp(-dt / tau);
    forward[i].copy(forward[i - 1]).lerp(values[i], k);
    if (forward[i].lengthSq() > 1e-12) forward[i].normalize();
  }
  const out = forward.map(v => v.clone());
  for (let i = n - 2; i >= 0; i -= 1) {
    const dt = Math.max(0, times[i + 1] - times[i]);
    const k = 1 - Math.exp(-dt / tau);
    out[i].copy(out[i + 1]).lerp(forward[i], k);
    if (out[i].lengthSq() > 1e-12) out[i].normalize();
  }
  return out;
}

function smoothScalars(values, times, tau) {
  const n = values.length;
  const forward = values.slice();
  for (let i = 1; i < n; i += 1) {
    const dt = Math.max(0, times[i] - times[i - 1]);
    const k = 1 - Math.exp(-dt / tau);
    forward[i] = forward[i - 1] + (values[i] - forward[i - 1]) * k;
  }
  const out = forward.slice();
  for (let i = n - 2; i >= 0; i -= 1) {
    const dt = Math.max(0, times[i + 1] - times[i]);
    const k = 1 - Math.exp(-dt / tau);
    out[i] = out[i + 1] + (forward[i] - out[i + 1]) * k;
  }
  return out;
}

function lookAtQuaternion(position, direction, roll, out) {
  _dir.copy(direction);
  if (_dir.lengthSq() < 1e-12) _dir.set(0, 0, -1);
  _dir.normalize();
  _v.copy(position).add(_dir);
  _m.lookAt(position, _v, UP);
  out.setFromRotationMatrix(_m);
  if (roll) {
    _roll.setFromAxisAngle(Z_AXIS, roll);
    out.multiply(_roll);
  }
  return out;
}

// Sample a curve uniformly by arc length, returning positions, arc and a
// speed value per sample (speed comes from a callback on normalised arc).
function sampleCurve(curve, count, speedAt) {
  const positions = new Array(count + 1);
  const arcs = new Float64Array(count + 1);
  const speeds = new Float64Array(count + 1);
  for (let i = 0; i <= count; i += 1) {
    const u = i / count;
    positions[i] = curve.getPointAt(u);
    if (i > 0) arcs[i] = arcs[i - 1] + positions[i].distanceTo(positions[i - 1]);
  }
  const length = arcs[count];
  for (let i = 0; i <= count; i += 1) {
    speeds[i] = Math.max(0, speedAt(length > 0 ? arcs[i] / length : 0));
  }
  return { positions, arcs, speeds, length };
}

// Build the continuous film: lead-in from the live camera pose, the authored
// route over the six stops, and a tail that climbs back to the overview home
// framing. It is one arc-length parameterised path, sampled into a
// time-indexed table with smoothed look-ahead aim and proportional banking.
export function createFpvFilm({ from, home, overviewFov = 40, filmFov, options = {} } = {}) {
  const cfg = { ...FPV_FILM, ...options };
  const fromPosition = from.position.clone();
  const fromTarget = from.target.clone();
  const homePosition = home.position.clone();
  const homeTarget = home.target.clone();
  const baseFov = Number.isFinite(overviewFov) ? overviewFov : 40;
  const cruiseFov = Number.isFinite(filmFov) ? filmFov : clamp(baseFov + 20, 58, 72);

  const route = FPV_ROUTE.map(p => ({ ...p, speed: p.speed * cfg.cruiseScale }));
  const first = route[0];
  const second = route[1];
  const last = route[route.length - 1];
  const beforeLast = route[route.length - 2];
  const r0 = new THREE.Vector3(first.x, first.y, first.z);
  const r1 = new THREE.Vector3(second.x, second.y, second.z);
  const e0 = new THREE.Vector3(last.x, last.y, last.z);
  const e1 = new THREE.Vector3(beforeLast.x, beforeLast.y, beforeLast.z);

  // --- lead-in: from the live pose, descend over the campus, swing south of
  // the gate and glide in along the avenue axis, never a hairpin ---
  const fromDistance = fromPosition.distanceTo(r0);
  const forward = new THREE.Vector3().subVectors(fromTarget, fromPosition);
  if (forward.lengthSq() < 1e-9) forward.set(0, 0, -1);
  forward.normalize();
  // Descend toward the south gate along a wide, eased glide. Control points
  // are fractions of the straight line from the live pose to the exterior
  // holding point (21.4, 60, -520), with height eased so the camera keeps
  // moving forward while it drops.
  // A single quadratic-style arc: the camera leaves the overview along its
  // view direction, curves down to a holding point outside the gate, and the
  // last third is a straight glide down the avenue axis into the gate pass.
  const hold = new THREE.Vector3(21.4, 72, -512);
  const glideStart = fromPosition.clone();
  const glideControl = glideStart.clone().lerp(hold, 0.5);
  glideControl.y = THREE.MathUtils.lerp(glideStart.y, hold.y, 0.3);
  glideControl.x = THREE.MathUtils.lerp(glideStart.x, hold.x, 0.72);
  glideControl.z = THREE.MathUtils.lerp(glideStart.z, hold.z, 0.72);
  const glideCurve = new THREE.QuadraticBezierCurve3(glideStart, glideControl, hold);
  const glide = [];
  const glideSteps = 28;
  for (let i = 0; i <= glideSteps; i += 1) {
    glide.push(glideCurve.getPoint(i / glideSteps));
  }
  glide.push(new THREE.Vector3(21.4, 36, -496));
  glide.push(new THREE.Vector3(21.4, 18, -474));
  glide.push(new THREE.Vector3(21.4, 10.5, -448));
  glide.push(new THREE.Vector3(21.4, 9.2, -426));
  glide.push(r0.clone());
  const leadCurve = new THREE.CatmullRomCurve3(glide, false, 'centripetal', 0.5);
  const leadSpeedAt = s => {
    const cruise = THREE.MathUtils.lerp(cfg.leadStartSpeed, cfg.leadPeakSpeed, smoothstep(0, 0.55, s));
    const decel = smoothstep(0.7, 1, s);
    return cruise * (1 - decel) + cfg.leadEndSpeed * decel;
  };

  // --- authored route ---
  const routeCurve = new THREE.CatmullRomCurve3(
    route.map(p => new THREE.Vector3(p.x, p.y, p.z)), false, 'centripetal', 0.5,
  );

  // --- tail: climb from the last loop back to the overview home pose ---
  const tEnd = new THREE.Vector3().subVectors(e0, e1).normalize();
  const homeDistance = e0.distanceTo(homePosition);
  const q0 = e0;
  const q1 = e0.clone().addScaledVector(tEnd, clamp(homeDistance * 0.14, 45, 180));
  const q2 = new THREE.Vector3(
    THREE.MathUtils.lerp(e0.x, homePosition.x, 0.78),
    Math.max(homePosition.y * 0.62, e0.y + 200),
    THREE.MathUtils.lerp(e0.z, homePosition.z, 0.78),
  );
  const q3 = homePosition;
  const tailCurve = new THREE.CubicBezierCurve3(q0, q1, q2, q3);
  const tailSpeedAt = s => {
    const accel = smoothstep(0, cfg.tailAccelFraction, s);
    const brake = smoothstep(0.6, 1, s);
    const cruise = THREE.MathUtils.lerp(route[route.length - 1].speed, cfg.tailPeakSpeed, accel);
    return cruise * (1 - brake) + cfg.tailEndSpeed * brake;
  };

  // Sample each segment at ~0.5 m so the concatenated path keeps its shape.
  const step = cfg.sampleStep;
  const lead = sampleCurve(leadCurve, clamp(Math.ceil(leadCurve.getLength() / step), 400, 8000), leadSpeedAt);
  const main = sampleCurve(routeCurve, clamp(Math.ceil(routeCurve.getLength() / step), 800, 20000),
    s => {
      // speed indexed by normalised arc, linear between the authored rows
      const row = s * (route.length - 1);
      const i0 = Math.min(route.length - 2, Math.floor(row));
      return THREE.MathUtils.lerp(route[i0].speed, route[i0 + 1].speed, row - i0);
    });
  const tail = sampleCurve(tailCurve, clamp(Math.ceil(tailCurve.getLength() / step), 200, 6000), tailSpeedAt);

  // Speed profile along the route is tied to control-point parameter above;
  // re-express it as a smooth function of arc fraction so the pace does not
  // jump where control points are unevenly spaced.
  {
    const n = main.positions.length - 1;
    const paramArc = new Float64Array(n + 1);
    const total = main.length;
    for (let i = 0; i <= n; i += 1) paramArc[i] = main.arcs[i] / total;
    const raw = new Float64Array(n + 1);
    for (let i = 0; i <= n; i += 1) {
      const row = paramArc[i] * (route.length - 1);
      const i0 = Math.min(route.length - 2, Math.floor(row));
      raw[i] = THREE.MathUtils.lerp(route[i0].speed, route[i0 + 1].speed, row - i0);
    }
    const smoothed = smoothScalars(Array.from(raw), Array.from(paramArc, a => a * total / 20), 0.8);
    for (let i = 0; i <= n; i += 1) main.speeds[i] = Math.max(cfg.minSpeed, smoothed[i]);
  }
  for (let i = 0; i < main.speeds.length; i += 1) {
    main.speeds[i] = Math.max(cfg.minSpeed, main.speeds[i]);
  }
  for (let i = 0; i < lead.speeds.length; i += 1) lead.speeds[i] = Math.max(0, lead.speeds[i]);
  for (let i = 0; i < tail.speeds.length; i += 1) tail.speeds[i] = Math.max(cfg.minSpeed, tail.speeds[i]);

  // Concatenate the three sampled segments (drop duplicated joints).
  const positions = [];
  const arcs = [];
  const speeds = [];
  const segmentRanges = [];
  let arcBase = 0;
  const append = (segment, isFirst) => {
    const startIndex = positions.length;
    const startArc = arcBase;
    for (let i = isFirst ? 0 : 1; i < segment.positions.length; i += 1) {
      positions.push(segment.positions[i]);
      arcs.push(startArc + segment.arcs[i]);
      speeds.push(segment.speeds[i]);
    }
    arcBase = arcs[arcs.length - 1];
    segmentRanges.push({ startIndex, endIndex: positions.length - 1, startArc, endArc: arcBase });
  };
  append(lead, true);
  append(main, false);
  append(tail, false);
  const sampleCount = positions.length - 1;
  const length = arcs[sampleCount];
  const [leadRange, mainRange, tailRange] = segmentRanges;
  const routeStartArc = mainRange.startArc;
  const routeEndArc = mainRange.endArc;

  // Cumulative time from the speed profile (ds / v).
  const times = new Float64Array(sampleCount + 1);
  for (let i = 1; i <= sampleCount; i += 1) {
    const ds = arcs[i] - arcs[i - 1];
    const v = Math.max(cfg.minSpeed, 0.5 * (speeds[i - 1] + speeds[i]));
    times[i] = times[i - 1] + ds / v;
  }
  const duration = times[sampleCount];
  const routeStartTime = times[mainRange.startIndex];
  const routeEndTime = times[mainRange.endIndex];

  // Look-ahead: aim a bit ahead along the same path so turns start early.
  const rawDirs = new Array(sampleCount + 1);
  let cursor = 0;
  for (let i = 0; i <= sampleCount; i += 1) {
    const ahead = clamp(speeds[i] * cfg.lookAheadSeconds, cfg.minLookAhead, cfg.maxLookAhead);
    const goal = arcs[i] + ahead;
    if (cursor < i) cursor = i;
    while (cursor < sampleCount && arcs[cursor] < goal) cursor += 1;
    const lookPoint = positions[cursor].clone();
    const t = times[i];
    const wStart = smoothstep(0, 2.0, t);
    const tailDuration = duration - routeEndTime + 1e-6;
    const wTail = smoothstep(0, 1, (t - (routeEndTime - tailDuration * 0.2)) / Math.max(0.001, tailDuration * 0.95));
    if (wStart < 1) lookPoint.lerpVectors(fromTarget, lookPoint, wStart);
    if (wTail > 0) lookPoint.lerp(homeTarget, wTail);
    const direction = lookPoint.clone().sub(positions[i]);
    if (direction.lengthSq() < 1e-9) direction.copy(forward);
    rawDirs[i] = direction.normalize();
  }

  // Smooth the aim direction (zero-phase) so the pan is fluid, not jittery.
  const dirs = smoothVectors(rawDirs, times, cfg.directionTau);

  // Bank: proportional to lateral acceleration, faded at both ends.
  const yaw = new Float64Array(sampleCount + 1);
  for (let i = 0; i <= sampleCount; i += 1) {
    const d = dirs[i];
    yaw[i] = Math.atan2(d.x, -d.z);
  }
  for (let i = 1; i <= sampleCount; i += 1) {
    let delta = yaw[i] - yaw[i - 1];
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    yaw[i] = yaw[i - 1] + delta;
  }
  const rollRaw = new Float64Array(sampleCount + 1);
  for (let i = 0; i <= sampleCount; i += 1) {
    const a = Math.max(0, i - 1), b = Math.min(sampleCount, i + 1);
    const dt = Math.max(1e-4, times[b] - times[a]);
    const yawRate = (yaw[b] - yaw[a]) / dt;
    const fade = smoothstep(0, 4, times[i]) * smoothstep(0, 6, duration - times[i]);
    // Turning right (yawRate > 0) dips the right side: negative roll about +Z.
    rollRaw[i] = clamp(-yawRate * speeds[i] * cfg.rollGain, -cfg.maxRoll, cfg.maxRoll) * fade;
  }
  const rolls = smoothScalars(Array.from(rollRaw), times, cfg.rollTau);

  const quaternions = new Array(sampleCount + 1);
  const targets = new Array(sampleCount + 1);
  const fovs = new Float64Array(sampleCount + 1);
  for (let i = 0; i <= sampleCount; i += 1) {
    const t = times[i];
    const q = new THREE.Quaternion();
    lookAtQuaternion(positions[i], dirs[i], rolls[i], q);
    quaternions[i] = q;
    targets[i] = positions[i].clone().addScaledVector(dirs[i], cfg.targetDistance);
    const wFov = smoothstep(0, cfg.fovRampIn, t) * smoothstep(0, cfg.fovRampOut, duration - t);
    fovs[i] = baseFov + (cruiseFov - baseFov) * wFov;
  }

  // Exact endpoints: start from the live pose, finish on the overview framing.
  positions[0].copy(fromPosition);
  lookAtQuaternion(fromPosition, _a.copy(fromTarget).sub(fromPosition), 0, quaternions[0]);
  targets[0].copy(fromTarget);
  fovs[0] = baseFov;
  positions[sampleCount].copy(homePosition);
  lookAtQuaternion(homePosition, _a.copy(homeTarget).sub(homePosition), 0, quaternions[sampleCount]);
  targets[sampleCount].copy(homeTarget);
  fovs[sampleCount] = baseFov;
  rolls[0] = 0;
  rolls[sampleCount] = 0;

  function findIndex(time) {
    let lo = 0, hi = sampleCount;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (times[mid] <= time) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  const sample = (time, out = {}) => {
    const clamped = clamp(time, 0, duration);
    const i = Math.min(sampleCount - 1, findIndex(clamped));
    const span = times[i + 1] - times[i];
    const f = span > 0 ? clamp((clamped - times[i]) / span, 0, 1) : 0;
    const position = out.position ?? (out.position = new THREE.Vector3());
    const target = out.target ?? (out.target = new THREE.Vector3());
    const quaternion = out.quaternion ?? (out.quaternion = new THREE.Quaternion());
    position.lerpVectors(positions[i], positions[i + 1], f);
    target.lerpVectors(targets[i], targets[i + 1], f);
    quaternion.slerpQuaternions(quaternions[i], quaternions[i + 1], f);
    out.fov = fovs[i] + (fovs[i + 1] - fovs[i]) * f;
    out.roll = rolls[i] + (rolls[i + 1] - rolls[i]) * f;
    out.speed = speeds[i] + (speeds[i + 1] - speeds[i]) * f;
    out.progress = clamped / duration;
    return out;
  };

  // At the top of a dive the tangent can point straight down, where
  // lookAt has no stable heading. Establish the inbound heading gradually.
  const inbound = sample(routeStartTime).quaternion;
  for (let i=1; times[i]<routeStartTime; i++) {
    const k=smoothstep(0,routeStartTime,times[i]);
    quaternions[i].slerpQuaternions(quaternions[0],inbound,k);
    targets[i].set(0,0,-cfg.targetDistance).applyQuaternion(quaternions[i]).add(positions[i]);
  }
  return {
    duration,
    length,
    routeLength: routeEndArc - routeStartArc,
    routeStartTime,
    routeEndTime,
    routeStartArc,
    routeEndArc,
    baseFov,
    cruiseFov,
    leadRange,
    mainRange,
    tailRange,
    positions,
    targets,
    quaternions,
    fovs,
    rolls,
    arcs,
    times,
    speeds,
    sample,
  };
}
