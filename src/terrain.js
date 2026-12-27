import * as THREE from 'three';
import {
  distanceToRing,
  localToLonLat,
  lonLatToLocal,
  pointInRing,
  ringToLocal,
} from './geo.js';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

const CAMPUS_FLAT = -0.22;
const HILL_START = 24;
const HILL_END = 58;
const HILL_MAX = 22;
const HILL_FINE_HALF = 66;
const HILL_FINE_STEP = 3;

function hillMask(x, z, hillCenter) {
  const d = Math.hypot(x - hillCenter.x, z - hillCenter.z);
  return 1 - smoothstep(HILL_START, HILL_END, d);
}

function campusHeight(elevation, x, z, hillCenter) {
  const mask = hillMask(x, z, hillCenter);
  if (mask <= 0) return CAMPUS_FLAT;
  const top = clamp(elevation, -3.5, HILL_MAX);
  return CAMPUS_FLAT + (top - CAMPUS_FLAT) * mask;
}

function bilinear(data, width, height, bounds, pixelSize, lon, lat) {
  const fx = clamp((lon - bounds.west) / pixelSize - 0.5, 0, width - 1);
  const fy = clamp((bounds.north - lat) / pixelSize - 0.5, 0, height - 1);
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const top = data[y0 * width + x0] * (1 - tx) + data[y0 * width + x1] * tx;
  const bottom = data[y1 * width + x0] * (1 - tx) + data[y1 * width + x1] * tx;
  return top * (1 - ty) + bottom * ty;
}

export async function loadTerrain({
  metaUrl = './data/terrain.json',
  binUrl = './data/terrain.bin',
} = {}) {
  const [metaResponse, binResponse] = await Promise.all([
    fetch(metaUrl),
    fetch(binUrl),
  ]);
  if (!metaResponse.ok) throw new Error(`地形元数据加载失败 (HTTP ${metaResponse.status})`);
  if (!binResponse.ok) throw new Error(`地形高度数据加载失败 (HTTP ${binResponse.status})`);
  const meta = await metaResponse.json();
  const buffer = await binResponse.arrayBuffer();
  const width = Number(meta.width);
  const height = Number(meta.height);
  if (!Number.isInteger(width) || !Number.isInteger(height) || buffer.byteLength !== width * height * 4) {
    throw new Error('地形高度数据尺寸不符');
  }
  const data = new Float32Array(buffer);
  const bounds = meta.bounds;
  const pixelSize = Number(meta.pixelSizeDegrees);
  const referenceElevation = Number(meta.referenceElevationM) || 0;
  const highestPoint = meta.campusBase?.highestPoint;
  const hillCenter = highestPoint
    ? lonLatToLocal(highestPoint.lon, highestPoint.lat)
    : { x: 0, z: 0 };

  return {
    meta,
    width,
    height,
    bounds,
    pixelSize,
    referenceElevation,
    data,
    hillCenter,
    baseRingLocal: null,
    setBaseRing(ring) {
      this.baseRingLocal = ring;
    },
    rawAt(lon, lat) {
      return bilinear(data, width, height, bounds, pixelSize, lon, lat);
    },
    heightAt(lon, lat) {
      return bilinear(data, width, height, bounds, pixelSize, lon, lat) - referenceElevation;
    },
    heightAtLocal(x, z) {
      const { lon, lat } = localToLonLat(x, z);
      const elevation = bilinear(data, width, height, bounds, pixelSize, lon, lat) - referenceElevation;
      if (this.baseRingLocal && pointInRing(x, z, this.baseRingLocal)) {
        return campusHeight(elevation, x, z, hillCenter);
      }
      return elevation;
    },
  };
}

const LOW = new THREE.Color('#3e5a3d');
const MID = new THREE.Color('#5d6f4b');
const HIGH = new THREE.Color('#7d7d5f');
const WATER_TINT = new THREE.Color('#244a56');

export function buildTerrainMesh(terrain, baseRing) {
  const { width, height, bounds, data, referenceElevation, hillCenter } = terrain;
  const ring = ringToLocal(baseRing);
  const pixelSize = terrain.pixelSize;
  const tempColor = new THREE.Color();

  const coarseX = [];
  for (let col = 0; col < width; col += 1) {
    const lon = bounds.west + ((bounds.east - bounds.west) * col) / (width - 1);
    coarseX.push(lonLatToLocal(lon, bounds.north).x);
  }
  const coarseZ = [];
  for (let row = 0; row < height; row += 1) {
    const lat = bounds.north - ((bounds.north - bounds.south) * row) / (height - 1);
    coarseZ.push(lonLatToLocal(bounds.west, lat).z);
  }
  const refineAxis = (coords, min, max) => {
    const out = coords.filter((value) => value < min || value > max);
    const steps = Math.round((max - min) / HILL_FINE_STEP);
    for (let i = 0; i <= steps; i += 1) out.push(min + ((max - min) * i) / steps);
    out.sort((a, b) => a - b);
    return out;
  };
  const hillMinX = hillCenter.x - HILL_FINE_HALF;
  const hillMaxX = hillCenter.x + HILL_FINE_HALF;
  const hillMinZ = hillCenter.z - HILL_FINE_HALF;
  const hillMaxZ = hillCenter.z + HILL_FINE_HALF;
  const xs = refineAxis(coarseX, hillMinX, hillMaxX);
  const zs = refineAxis(coarseZ, hillMinZ, hillMaxZ);
  const cols = xs.length;
  const rows = zs.length;
  const count = cols * rows;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const indices = new Uint32Array((cols - 1) * (rows - 1) * 6);

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const i = row * cols + col;
      const x = xs[col];
      const z = zs[row];
      const { lon, lat } = localToLonLat(x, z);
      const raw = bilinear(data, width, height, bounds, pixelSize, lon, lat);
      const elevation = raw - referenceElevation;

      const insideCampus = pointInRing(x, z, ring);
      let localHeight;
      if (insideCampus) {
        localHeight = campusHeight(elevation, x, z, hillCenter);
      } else {
        const distance = distanceToRing(x, z, ring);
        const blend = smoothstep(0, 170, distance);
        localHeight = clamp(elevation, -3.5, 18) * blend - CAMPUS_FLAT * (1 - blend);
      }
      positions[i * 3] = x;
      positions[i * 3 + 1] = localHeight;
      positions[i * 3 + 2] = z;

      if (raw === 0) {
        tempColor.copy(WATER_TINT);
      } else {
        const t = clamp((localHeight + 3) / 25, 0, 1);
        if (t < 0.55) {
          tempColor.copy(LOW).lerp(MID, t / 0.55);
        } else {
          tempColor.copy(MID).lerp(HIGH, (t - 0.55) / 0.45);
        }
        if (insideCampus && localHeight < 0.35) tempColor.copy(LOW);
        const variation = 1 + 0.05 * Math.sin(x * 0.013 + z * 0.017);
        tempColor.multiplyScalar(variation);
      }
      colors[i * 3] = tempColor.r;
      colors[i * 3 + 1] = tempColor.g;
      colors[i * 3 + 2] = tempColor.b;
    }
  }

  let indexOffset = 0;
  for (let row = 0; row < rows - 1; row += 1) {
    for (let col = 0; col < cols - 1; col += 1) {
      const a = row * cols + col;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices[indexOffset] = a;
      indices[indexOffset + 1] = c;
      indices[indexOffset + 2] = b;
      indices[indexOffset + 3] = b;
      indices[indexOffset + 4] = c;
      indices[indexOffset + 5] = d;
      indexOffset += 6;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  return mesh;
}

export function createSkyDome() {
  const geometry = new THREE.SphereGeometry(9000, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#5d8fba') },
      midColor: { value: new THREE.Color('#a7c9df') },
      bottomColor: { value: new THREE.Color('#dbe7e5') },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = normalize(vWorldPosition).y;
        vec3 color = h > 0.18
          ? mix(midColor, topColor, smoothstep(0.18, 0.75, h))
          : mix(bottomColor, midColor, smoothstep(-0.08, 0.18, h));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky';
  mesh.renderOrder = -10;
  return mesh;
}
