import * as THREE from 'three';
import { polygonRings, ringToLocal } from './geo.js';

const TEXT_COLORS = {
  dorm: '#6a45c2',
  school: '#1c5bc8',
  lab: '#0d72b8',
  canteen: '#cf4a2b',
  venue: '#7c3fc4',
  admin: '#9a6800',
  art: '#b23a78',
  scene: '#0a8078',
  other: '#52657c',
};

const REGION_COLOR = '#255c68';
const ROAD_COLOR = '#566675';

const HOTSPOTS = [
  'building-25', 'scene-11', 'scene-8', 'scene-1', 'scene-6',
  'building-15', 'scene-2', 'building-3', 'building-28', 'building-8',
  'building-23', 'building-10',
];
const RANK = new Map(HOTSPOTS.map((id, index) => [id, index]));

const CORE_BUILDINGS = new Set([
  'building-25', 'building-26', 'building-27', 'building-28',
  'building-29', 'building-30', 'building-31',
]);
const CORE_SCENES = new Set([
  'scene-1', 'scene-2', 'scene-4', 'scene-6', 'scene-8', 'scene-11', 'scene-12',
]);

const FAR_DISTANCE = 620;
const NEAR_DISTANCE = 300;
const ROAD_MIN_PIXELS = 68;
const MARGIN = 4;

const projected = new THREE.Vector3();
const projectedB = new THREE.Vector3();


function dormNumber(item) {
  const match = /^building-(\d+)$/.exec(item.id);
  if (!match) return 99;
  const index = Number(match[1]);
  if (index >= 11 && index <= 20) return index - 10;
  if (index >= 21 && index <= 24) return index - 10;
  return 99;
}

function shortName(item) {
  const name = item.name;
  if (item.type !== 'building') return name;
  if (item.category === 'dorm') return name.replace(/号宿舍楼$/, '号宿');
  if (item.category === 'school') return name.replace(/号教学楼$/, '号教');
  if (item.category === 'lab') return name.replace(/号实训楼$/, '号实');
  if (item.category === 'canteen') return name.replace(/号饭堂$/, '号饭');
  if (name === '体育活动中心') return '体育中心';
  if (name === '学术交流中心') return '交流中心';
  if (name === '高层次人才过渡房') return '过渡房';
  if (name === '总配电房') return '配电房';
  return name;
}

function colorFor(item) {
  return TEXT_COLORS[item.category] || item.color || TEXT_COLORS.other;
}

function roadLine(feature) {
  const rings = polygonRings(feature.geometry);
  if (!rings.length) return null;
  const points = ringToLocal(rings[0]);
  if (points.length < 3) return null;
  let cx = 0;
  let cz = 0;
  for (const [x, z] of points) { cx += x; cz += z; }
  cx /= points.length;
  cz /= points.length;
  let xx = 0;
  let xz = 0;
  let zz = 0;
  for (const [x, z] of points) {
    const dx = x - cx;
    const dz = z - cz;
    xx += dx * dx;
    xz += dx * dz;
    zz += dz * dz;
  }
  const angle = 0.5 * Math.atan2(2 * xz, xx - zz);
  const ux = Math.cos(angle);
  const uz = Math.sin(angle);
  let min = Infinity;
  let max = -Infinity;
  for (const [x, z] of points) {
    const t = (x - cx) * ux + (z - cz) * uz;
    if (t < min) min = t;
    if (t > max) max = t;
  }
  if (!Number.isFinite(min) || !Number.isFinite(max) || max - min < 8) return null;
  return { cx, cz, ux, uz, min, max };
}

export function createCampusLabels({ container, items, geojson, campus, onPick }) {
  const itemEntries = [];
  const regionEntries = [];
  const roadEntries = [];
  let narrow = null;
  let placed = [];
  let chrome = [];
  let lastZoom = '';

  const groundY = (x, z) => {
    try {
      const value = campus?.floorAt?.(x, z);
      return Number.isFinite(value) ? value : 0;
    } catch {
      return 0;
    }
  };

  for (const item of items) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'campus-label off';
    el.dataset.id = item.id;
    el.dataset.kind = item.type;
    el.style.setProperty('--label-color', colorFor(item));
    el.oncontextmenu = (event) => event.preventDefault();
    el.onclick = (event) => { event.stopPropagation(); onPick(item); };
    el.onpointerenter = () => el.classList.add('hover');
    el.onpointerleave = () => el.classList.remove('hover');
    const textEl = document.createElement('span');
    textEl.className = 'label-text';
    textEl.textContent = item.name;
    el.append(textEl);
    container.append(el);
    itemEntries.push({
      item,
      el,
      textEl,
      text: item.name,
      selected: false,
      w: 0,
      h: 0,
      measure: true,
      placed: false,
      lastOffset: null,
      rank: RANK.has(item.id) ? RANK.get(item.id) : 100,
    });
  }

  const regionDefs = [
    { id: 'region-teach', name: '教学区', match: (item) => item.category === 'school' },
    { id: 'region-lab', name: '实训区', match: (item) => item.category === 'lab' },
    { id: 'region-dorm', name: '宿舍区', match: (item) => item.category === 'dorm' && dormNumber(item) <= 10 },
    { id: 'region-west', name: '西区宿舍', match: (item) => item.category === 'dorm' && dormNumber(item) > 10 && dormNumber(item) < 99 },
    { id: 'region-sport', name: '运动区', match: (item) => item.id === 'scene-8' || item.id === 'scene-9' || item.id === 'building-28' },
  ];
  for (const def of regionDefs) {
    const members = items.filter(def.match);
    if (!members.length) continue;
    let x = 0;
    let y = 0;
    let z = 0;
    for (const item of members) { x += item.anchor.x; y += item.anchor.y; z += item.anchor.z; }
    x /= members.length;
    y /= members.length;
    z /= members.length;
    const el = document.createElement('div');
    el.className = 'campus-label region off';
    el.dataset.region = def.id;
    el.style.setProperty('--label-color', REGION_COLOR);
    const textEl = document.createElement('span');
    textEl.className = 'label-text';
    textEl.textContent = def.name;
    el.append(textEl);
    container.append(el);
    regionEntries.push({
      el,
      textEl,
      text: def.name,
      anchor: new THREE.Vector3(x, y, z),
      w: 0,
      h: 0,
      measure: true,
      placed: false,
      lastOffset: null,
    });
  }

  for (const feature of geojson?.features ?? []) {
    const props = feature.properties;
    if (props.kind !== 'ground' || props.groundType !== 'road' || !props.name) continue;
    const line = roadLine(feature);
    if (!line) continue;
    const a = new THREE.Vector3(
      line.cx + line.ux * line.min,
      groundY(line.cx + line.ux * line.min, line.cz + line.uz * line.min) + 1.4,
      line.cz + line.uz * line.min,
    );
    const b = new THREE.Vector3(
      line.cx + line.ux * line.max,
      groundY(line.cx + line.ux * line.max, line.cz + line.uz * line.max) + 1.4,
      line.cz + line.uz * line.max,
    );
    const el = document.createElement('div');
    el.className = 'road-label off';
    el.style.setProperty('--label-color', ROAD_COLOR);
    el.textContent = props.name;
    container.append(el);
    roadEntries.push({
      el,
      text: props.name,
      a,
      b,
      w: 0,
      h: 0,
      measure: true,
      placed: false,
      lastOffset: null,
    });
  }

  function measure(entry) {
    entry.w = entry.el.offsetWidth || 40;
    entry.h = entry.el.offsetHeight || 16;
    entry.measure = false;
  }

  function hide(entry) {
    if (entry.placed) {
      entry.placed = false;
      entry.el.classList.add('off');
    } else if (!entry.el.classList.contains('off')) {
      entry.el.classList.add('off');
    }
    entry.lastOffset = null;
  }

  function outside(left, top, w, h) {
    const rect = { left, top, right: left + w, bottom: top + h };
    for (const c of chrome) {
      if (c.left < rect.right && c.right > rect.left && c.top < rect.bottom && c.bottom > rect.top) return false;
    }
    for (const p of placed) {
      if (p.left < rect.right && p.right > rect.left && p.top < rect.bottom && p.bottom > rect.top) return false;
    }
    return true;
  }

  function candidatesFor(w, h) {
    const g = 3;
    const list = [
      [-w / 2, -h - g], [-w / 2, g],
      [g, -h / 2], [-w - g, -h / 2],
      [-w / 2 - w * 0.45, -h - g], [-w / 2 + w * 0.45, -h - g],
      [-w / 2 - w * 0.45, g], [-w / 2 + w * 0.45, g],
      [-w + 6, -h - g], [-6, -h - g], [-w + 6, g], [-6, g],
      [g, -h - g], [-w - g, -h - g], [g, g], [-w - g, g],
      [-w / 2, -h * 2 - g - 3], [-w / 2, h + g + 3],
      [g, -h / 2 - h], [-w - g, -h / 2 - h], [g, h / 2], [-w - g, h / 2],
      [-w / 2 - w * 0.9, -h / 2], [-w / 2 + w * 0.9, -h / 2],
    ];
    return list;
  }

  function update(camera, controls, { layer = 'smart', chrome: chromeInput = [], selected = null, narrow: isNarrow = false } = {}) {
    if (layer === 'none') {
      for (const entry of itemEntries) hide(entry);
      for (const entry of regionEntries) hide(entry);
      for (const entry of roadEntries) hide(entry);
      return;
    }

    if (narrow !== isNarrow) {
      narrow = isNarrow;
      for (const entry of [...itemEntries, ...regionEntries, ...roadEntries]) entry.measure = true;
    }

    const vw = innerWidth;
    const vh = innerHeight;
    const overview = controls.mode === 'overview' || controls.transitioning;
    const distance = overview ? camera.position.distanceTo(controls.orbit.target) : 0;
    // Small hysteresis so a zoom hovering at a threshold does not flicker
    // between far and near tiers.
    let zoom;
    if (!overview) zoom = 'play';
    else if (distance > (lastZoom === 'far' ? FAR_DISTANCE - 40 : FAR_DISTANCE)) zoom = 'far';
    else if (distance > (lastZoom === 'near' ? NEAR_DISTANCE - 30 : NEAR_DISTANCE)) zoom = 'mid';
    else zoom = 'near';
    lastZoom = zoom;
    const smart = layer === 'smart';
    const maxDistance = overview ? Infinity : controls.mode === 'fly' ? 480 : 130;

    const pending = [];
    let needsRead = false;
    chrome = chromeInput;

    for (const entry of itemEntries) {
      const { item } = entry;
      const building = item.type === 'building';
      const scene = item.type === 'scene';
      const isSelected = item === selected;
      let active = false;
      let text = item.name;
      let priority = 2;

      if (!overview) {
        active = true;
        priority = scene ? 1 : 0;
      } else if (layer === 'all') {
        active = building;
        if (building && zoom === 'far' && !isSelected) text = shortName(item);
        priority = 0;
      } else if (zoom === 'far') {
        if (building) {
          if (CORE_BUILDINGS.has(item.id)) {
            active = true;
            priority = 1;
            text = item.category === 'canteen' ? shortName(item) : item.name;
          } else if (item.category === 'dorm' || item.category === 'school' || item.category === 'lab') {
            active = true;
            priority = 2;
            text = shortName(item);
          } else {
            active = true;
            priority = 1;
            text = shortName(item);
          }
        } else if (scene) {
          active = CORE_SCENES.has(item.id);
          priority = 3;
        }
      } else {
        active = true;
        priority = scene ? 1 : 0;
      }

      if (isSelected) {
        active = true;
        text = item.name;
        priority = -1;
      }

      if (entry.selected !== isSelected) {
        entry.selected = isSelected;
        entry.el.classList.toggle('selected', isSelected);
        entry.measure = true;
      }
      if (entry.text !== text) {
        entry.text = text;
        entry.textEl.textContent = text;
        entry.measure = true;
      }
      if (entry.measure) needsRead = true;

      entry.active = active;
      entry.priority = priority;
      entry.isSelected = isSelected;
    }

    const regionsOn = smart && overview && zoom === 'far';
    for (const entry of regionEntries) {
      entry.active = regionsOn;
      if (entry.measure) needsRead = true;
    }

    const roadsOn = smart && overview && zoom !== 'far';
    for (const entry of roadEntries) {
      entry.active = roadsOn;
      if (entry.measure) needsRead = true;
    }

    // Batch layout reads before any placement writes.
    if (needsRead) {
      for (const entry of itemEntries) if (entry.measure) measure(entry);
      for (const entry of regionEntries) if (entry.measure) measure(entry);
      for (const entry of roadEntries) if (entry.measure) measure(entry);
    }

    const addPending = (entry, x, y, w, h, priority, rank, isSelected, extra = null) => {
      pending.push({ entry, x, y, w, h, priority, rank, isSelected, dist: 0, extra });
    };

    for (const entry of itemEntries) {
      if (!entry.active) { hide(entry); continue; }
      const { item } = entry;
      const d = item.anchor.distanceTo(camera.position);
      projected.copy(item.anchor).project(camera);
      const behind = projected.z > 1 || projected.z < -1;
      const x = (projected.x + 1) * vw / 2;
      const y = (1 - projected.y) * vh / 2;
      const offscreen = x < -140 || x > vw + 140 || y < -140 || y > vh + 140;
      if (behind || offscreen || d < 14 || d > maxDistance) {
        hide(entry);
        continue;
      }
      addPending(entry, x, y, entry.w, entry.h, entry.priority, entry.rank, entry.isSelected);
      pending[pending.length - 1].dist = d;
    }

    for (const entry of regionEntries) {
      if (!entry.active) { hide(entry); continue; }
      projected.copy(entry.anchor).project(camera);
      const behind = projected.z > 1 || projected.z < -1;
      const x = (projected.x + 1) * vw / 2;
      const y = (1 - projected.y) * vh / 2;
      if (behind || x < -120 || x > vw + 120 || y < -120 || y > vh + 120) {
        hide(entry);
        continue;
      }
      addPending(entry, x, y, entry.w, entry.h, 0, 50, false);
    }

    for (const entry of roadEntries) {
      if (!entry.active) { hide(entry); continue; }
      projected.copy(entry.a).project(camera);
      projectedB.copy(entry.b).project(camera);
      if (projected.z > 1 || projected.z < -1 || projectedB.z > 1 || projectedB.z < -1) {
        hide(entry);
        continue;
      }
      const ax = (projected.x + 1) * vw / 2;
      const ay = (1 - projected.y) * vh / 2;
      const bx = (projectedB.x + 1) * vw / 2;
      const by = (1 - projectedB.y) * vh / 2;
      const length = Math.hypot(bx - ax, by - ay);
      if (length < ROAD_MIN_PIXELS) { hide(entry); continue; }
      let angle = Math.atan2(by - ay, bx - ax);
      if (angle > Math.PI / 2) angle -= Math.PI;
      else if (angle < -Math.PI / 2) angle += Math.PI;
      const x = (ax + bx) / 2;
      const y = (ay + by) / 2;
      if (x < -80 || x > vw + 80 || y < -80 || y > vh + 80) { hide(entry); continue; }
      const cos = Math.abs(Math.cos(angle));
      const sin = Math.abs(Math.sin(angle));
      const bw = entry.w * cos + entry.h * sin;
      const bh = entry.w * sin + entry.h * cos;
      addPending(entry, x, y, bw, bh, 2, 200, false, { angle, rw: entry.w, rh: entry.h });
    }

    pending.sort((a, b) => {
      if (a.isSelected !== b.isSelected) return a.isSelected ? -1 : 1;
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.rank !== b.rank) return a.rank - b.rank;
      return a.dist - b.dist;
    });

    placed = [];

    const fits = (left, top, w, h) => {
      if (left < MARGIN || top < MARGIN || left + w > vw - MARGIN || top + h > vh - MARGIN) return false;
      return outside(left, top, w, h);
    };

    for (const item of pending) {
      const { entry, x, y, w, h, isSelected, extra } = item;
      if (extra) {
        // Road labels rotate around their centre.
        const left = x - w / 2;
        const top = y - h / 2;
        if (fits(left, top, w, h)) {
          placed.push({ left, top, right: left + w, bottom: top + h });
          entry.placed = true;
          entry.el.classList.remove('off');
          entry.el.style.zIndex = '1';
          entry.el.style.transform = `translate3d(${(x - extra.rw / 2).toFixed(1)}px,${(y - extra.rh / 2).toFixed(1)}px,0) rotate(${extra.angle.toFixed(3)}rad)`;
        } else {
          hide(entry);
        }
        continue;
      }
      const candidates = candidatesFor(w, h);
      let chosen = null;
      if (entry.lastOffset) {
        const [dx, dy] = entry.lastOffset;
        if (fits(x + dx, y + dy, w, h)) chosen = entry.lastOffset;
      }
      if (!chosen) {
        for (const [dx, dy] of candidates) {
          if (fits(x + dx, y + dy, w, h)) { chosen = [dx, dy]; break; }
        }
      }
      if (!chosen && isSelected) {
        let best = null;
        let bestScore = Infinity;
        for (const [dx, dy] of candidates) {
          const left = x + dx;
          const top = y + dy;
          let score = 0;
          for (const c of chrome) {
            score += Math.max(0, Math.min(left + w, c.right) - Math.max(left, c.left)) *
              Math.max(0, Math.min(top + h, c.bottom) - Math.max(top, c.top));
          }
          for (const p of placed) {
            score += Math.max(0, Math.min(left + w, p.right) - Math.max(left, p.left)) *
              Math.max(0, Math.min(top + h, p.bottom) - Math.max(top, p.top));
          }
          if (left < MARGIN || top < MARGIN || left + w > vw - MARGIN || top + h > vh - MARGIN) score += 1e6;
          if (score < bestScore) { bestScore = score; best = [dx, dy]; }
        }
        chosen = best;
      }
      if (!chosen) { hide(entry); continue; }
      const [dx, dy] = chosen;
      entry.lastOffset = chosen;
      const left = x + dx;
      const top = y + dy;
      placed.push({ left, top, right: left + w, bottom: top + h });
      entry.placed = true;
      entry.el.classList.remove('off');
      entry.el.style.zIndex = isSelected ? '4' : item.priority === 0 ? '2' : '1';
      entry.el.style.transform = `translate3d(${left.toFixed(1)}px,${top.toFixed(1)}px,0)`;
    }
  }

  function pickAt(x, y) {
    let found = null;
    for (const entry of itemEntries) {
      if (!entry.placed) continue;
      const rect = entry.el.getBoundingClientRect();
      if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) continue;
      if (entry.isSelected) return entry.item;
      found = entry.item;
    }
    return found;
  }

  return { entries: itemEntries, update, pickAt };
}
