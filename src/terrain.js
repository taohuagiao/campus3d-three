import {turf} from './vegetation.js';
import { terraceHeight } from './terraces.js';
import { gate, streetBeds, local } from './survey.js';
import * as THREE from 'three';
import {
  distanceToRing,
  distanceToSegment,
  localToLonLat,
  lonLatToLocal,
  pointInRing,
  ringToLocal,
} from './geo.js';
import {
  PLATE,
  buildField,
  fieldBounds,
  sampleField,
  smoothstep,
} from './terrain-field.js';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const HILL_FINE_HALF = 120;
const HILL_FINE_STEP = 1.6;

// Level only the surveyed street strips. Blend back to the DEM beyond the
// pavement, leaving the campus boundary and surrounding hills unchanged.
function streetGrade(x,z,h) {
  // Increase relief only beyond the campus and fade it out on the shoreline.
  const blend=smoothstep(650,1150,Math.hypot(x,z))*smoothstep(-12,0,h);
  if(blend>0)h+=blend*(13*Math.sin(x/159+z/211)+8*Math.cos(z/83-x/127)+5*Math.sin(x/67+z/54));
  if (z>-335 && x<380) return h;
  let gap=Infinity;
  for(const {a,b,radius} of streetBeds){
    const d=distanceToSegment(x,z,a.x,a.z,b.x,b.z)-radius;
    if(d<=0)return PLATE;
    gap=Math.min(gap,d);
  }
  return PLATE+(h-PLATE)*smoothstep(0,25,gap);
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
  onResource = () => {},
  metaUrl = './data/terrain.json',
  binUrl = './data/terrain.bin',
} = {}) {
  const [metaResponse, binResponse] = await Promise.all([
    fetch(metaUrl),
    fetch(binUrl),
  ]);
  if (!metaResponse.ok) throw new Error(`地形元数据加载失败 (HTTP ${metaResponse.status})`);
  if (!binResponse.ok) throw new Error(`地形高度数据加载失败 (HTTP ${binResponse.status})`);
  const [meta,buffer] = await Promise.all([
    metaResponse.json().then(value=>{onResource();return value}),
    binResponse.arrayBuffer().then(value=>{onResource();return value}),
  ]);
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
    field: null,
    setBaseRing(ring) {
      this.baseRingLocal = ring;
      this.field = null;
    },
    setFootprints(footprints) {
      this.footprints = footprints;
      this.field = null;
    },
    rawAt(lon, lat) {
      return bilinear(data, width, height, bounds, pixelSize, lon, lat);
    },
    rawElevationLocal(x, z) {
      const { lon, lat } = localToLonLat(x, z);
      return bilinear(data, width, height, bounds, pixelSize, lon, lat) - referenceElevation;
    },
    heightAt(lon, lat) {
      const local = lonLatToLocal(lon, lat);
      return this.surfaceAtLocal(local.x, local.z);
    },
    ensureField() {
      if (this.field || !this.baseRingLocal) return this.field;
      const ring = this.baseRingLocal;
      const box = fieldBounds(ring);
      this.field = buildField({
        ...box,
        footprints: this.footprints || [],
        rawElevation: (x, z) => this.rawElevationLocal(x, z),
        inPolygon: (x, z, rings) => {
          if (!pointInRing(x, z, rings[0])) return false;
          for (let i = 1; i < rings.length; i += 1) {
            if (pointInRing(x, z, rings[i])) return false;
          }
          return true;
        },
        ringDistance: (x, z, r) => distanceToRing(x, z, r),
        insideCampus: (x, z) => pointInRing(x, z, ring),
        distanceToCampus: (x, z) => distanceToRing(x, z, ring),
        hillCenter,
      });
      return this.field;
    },
    surfaceAtLocal(x, z) {
      // Keep the approach to the north gate clear of the terrain edge blend.
      if (z < -315 && z > -382 && Math.abs(x-gate.x) < 32) return PLATE;
      const field = this.ensureField();
      if (field) {
        const sampled = sampleField(field, x, z);
        if (sampled !== null) {
          // Replace the former single hill with surveyed levels. The
          // original field still supplies the surrounding ridges.
          const rise=terraceHeight(x,z);
          if(rise!==0 || Math.hypot(x-hillCenter.x,z-hillCenter.z)<HILL_FINE_HALF)
            return PLATE+rise;
          return streetGrade(x,z,sampled);
        }
      }
      const elevation = this.rawElevationLocal(x, z);
      if (this.baseRingLocal && pointInRing(x, z, this.baseRingLocal)) {
        return PLATE;
      }
      return streetGrade(x,z,elevation);
    },
    heightAtLocal(x, z) {
      return this.surfaceAtLocal(x, z);
    },
  };
}

const LOW = new THREE.Color('#8ab969');
const MID = new THREE.Color('#82aa66');
const HIGH = new THREE.Color('#739962');
const WATER_TINT = new THREE.Color('#244a56');

export function buildTerrainMesh(terrain, baseRing) {
  terrain.setBaseRing(ringToLocal(baseRing));
  terrain.ensureField();
  const { width, height, bounds, data, hillCenter } = terrain;
  const ring = terrain.baseRingLocal;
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
  const hillMinX = -218;
  const hillMaxX = 260;
  const hillMinZ = -310;
  const hillMaxZ = 65;
  const hillXs = refineAxis(coarseX, hillMinX, hillMaxX);
  const xs = refineAxis(refineAxis(hillXs,390,520),-508,-470);
  const zs = refineAxis(refineAxis(coarseZ, hillMinZ, hillMaxZ),-435,-310);
  // Keep the triangulated embankment inside the narrow retaining wall.
  for(const v of [722,734.5,736])zs.push(local(1104,v).z);
  for(const u of [1121,1122,1128,1129])xs.push(local(u,736).x);
  // Pin terrain edges to the embankment and the two road shoulders.
  for(const u of [1160.5,1164,1168,1172.6,1174])xs.push(local(u,636).x);
  // Match the grid diagonals to u + v = 1899 at the foot of the bank.
  // Otherwise triangles straddling the toe poke through the stone facing.
  function alignCorner(axis,at){
    const first=axis.findIndex(value=>value>=at(0));
    const after=axis.findIndex(value=>value>at(10));
    axis.splice(first,after-first,...Array.from({length:11},(_,i)=>at(i)));
  }
  for(const v of [638,644,646,656])zs.push(local(1164,v).z);
  xs.sort((a,b)=>a-b);
  zs.sort((a,b)=>a-b);
  alignCorner(xs,i=>local(1250+i,636).x);
  alignCorner(zs,i=>local(1244,639+i).z);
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

      let localHeight = terrain.surfaceAtLocal(x, z);
      if (!Number.isFinite(localHeight)) localHeight = 0;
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
        if (localHeight < 0.35 && pointInRing(x,z,ring)) tempColor.copy(LOW);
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
  geometry.userData.columns=cols;
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  const material=turf(geometry);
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
      topColor: { value: new THREE.Color('#568ac3') },
      midColor: { value: new THREE.Color('#a2cbed') },
      bottomColor: { value: new THREE.Color('#dce9ee') },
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
        float h = normalize(vWorldPosition - cameraPosition).y;
        vec3 color = h > 0.18
          ? mix(midColor, topColor, smoothstep(0.18, 0.75, h))
          : mix(bottomColor, midColor, smoothstep(-0.02, 0.18, h));
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky';
  mesh.renderOrder = -10;
  return mesh;
}
