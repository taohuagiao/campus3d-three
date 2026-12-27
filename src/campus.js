import * as THREE from 'three';
import {
  pointInPolygon,
  polygonRings,
  ringBounds,
  ringToLocal,
  ringToShapePoints,
} from './geo.js';

export const GROUND_STYLES = {
  base: { color: '#3c563b', offset: 0.02 },
  green: { color: '#31583c', offset: 0.08 },
  plaza: { color: '#8a8475', offset: 0.14 },
  plazaSteps: { color: '#9b9482', offset: 0.18 },
  plazaStage: { color: '#686d6a', offset: 0.22 },
  path: { color: '#a39578', offset: 0.26 },
  road: { color: '#4c5254', offset: 0.3 },
  sports: { color: '#9a5a4e', offset: 0.34 },
  track: { color: '#ac5748', offset: 0.38 },
  courtGreen: { color: '#4e8c68', offset: 0.42 },
  courtBlue: { color: '#3c73a6', offset: 0.42 },
  field: { color: '#648156', offset: 0.42 },
  water: { color: '#2c7389', offset: 0.48 },
};

export const CATEGORY_LABELS = {
  scene: '校园场景',
  dorm: '宿舍',
  canteen: '饭堂',
  venue: '场馆',
  lab: '实训楼',
  admin: '行政',
  art: '艺术',
  school: '教学楼',
  other: '其他',
};

export const CATEGORY_COLORS = {
  scene: '#4fd1c5',
  dorm: '#e0a55a',
  canteen: '#e8795a',
  venue: '#a77be0',
  lab: '#5ca8e6',
  admin: '#e2c257',
  art: '#d97ba8',
  school: '#6f9fd8',
  other: '#8d9db5',
};

function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeShape(rings) {
  const points = ringToShapePoints(rings[0]);
  if (points.length < 3) return null;
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  for (let h = 1; h < rings.length; h += 1) {
    const holePoints = ringToShapePoints(rings[h]);
    if (holePoints.length < 3) continue;
    const hole = new THREE.Path();
    hole.moveTo(holePoints[0][0], holePoints[0][1]);
    for (let i = 1; i < holePoints.length; i += 1) {
      hole.lineTo(holePoints[i][0], holePoints[i][1]);
    }
    hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}

function makeFlatGeometry(rings) {
  const shape = makeShape(rings);
  if (!shape) return null;
  const geometry = new THREE.ShapeGeometry(shape, 1);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

function createFacadeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ece9e0';
  ctx.fillRect(0, 0, 128, 128);

  // subtle concrete grain
  for (let i = 0; i < 190; i += 1) {
    const shade = 220 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${shade},${shade - 3},${shade - 8},0.28)`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }

  // floor slab lines
  ctx.fillStyle = 'rgba(128,125,117,0.42)';
  ctx.fillRect(0, 0, 128, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(0, 5, 128, 2);

  // window bay: frame + glass + mullions
  ctx.fillStyle = '#3b4650';
  ctx.fillRect(18, 22, 92, 84);
  const glass = ctx.createLinearGradient(0, 26, 0, 102);
  glass.addColorStop(0, '#7f9bab');
  glass.addColorStop(0.55, '#486375');
  glass.addColorStop(1, '#2f4554');
  ctx.fillStyle = glass;
  ctx.fillRect(23, 27, 82, 74);

  ctx.fillStyle = 'rgba(230,239,242,0.38)';
  ctx.beginPath();
  ctx.moveTo(26, 29);
  ctx.lineTo(60, 29);
  ctx.lineTo(31, 99);
  ctx.lineTo(26, 99);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#3b4650';
  ctx.fillRect(62, 27, 4, 74);
  ctx.fillRect(23, 62, 82, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(18, 104, 92, 3);
  ctx.fillStyle = 'rgba(40,45,48,0.25)';
  ctx.fillRect(18, 107, 92, 3);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function lighten(hex, amount) {
  return new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), amount);
}

function createBuildingMaterials() {
  const facade = createFacadeTexture();
  const walls = new Map();
  const roofs = new Map();
  for (const [category, hex] of Object.entries(CATEGORY_COLORS)) {
    walls.set(
      category,
      new THREE.MeshStandardMaterial({
        map: facade,
        color: lighten(hex, 0.62),
        roughness: 0.86,
        metalness: 0.0,
      }),
    );
    roofs.set(
      category,
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex).lerp(new THREE.Color('#706a62'), 0.68),
        roughness: 0.92,
        metalness: 0.0,
      }),
    );
  }
  return { walls, roofs, facade };
}

function buildGroundLayer(feature, group, waterMaterial) {
  const props = feature.properties;
  const style = GROUND_STYLES[props.groundType];
  if (!style) return;
  const isWater = props.groundType === 'water';
  const material = isWater
    ? waterMaterial
    : new THREE.MeshStandardMaterial({
        color: style.color,
        roughness: 0.95,
        metalness: 0.0,
      });
  for (const rings of polygonRings(feature.geometry)) {
    const geometry = makeFlatGeometry(rings);
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = props.name || props.id;
    mesh.position.y = style.offset;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (props.groundType === 'courtGreen' || props.groundType === 'courtBlue') {
      const edges = new THREE.EdgesGeometry(geometry, 25);
      const lineMaterial = new THREE.LineBasicMaterial({
        color: '#eef2ea',
        transparent: true,
        opacity: 0.72,
      });
      const lines = new THREE.LineSegments(edges, lineMaterial);
      lines.position.y = style.offset + 0.012;
      group.add(lines);
    }
  }
}

function buildBuildingFeature(feature, group, materials, interactiveMeshes, obstacles, terrain) {
  const props = feature.properties;
  const height = Math.max(1, Number(props.height) || 12);
  const category = props.category in CATEGORY_COLORS ? props.category : 'other';
  const interactiveId = props.kind === 'building' ? props.id : props.targetId || props.id;
  const wallMaterial = materials.walls.get(category);
  const roofMaterial = materials.roofs.get(category);
  const materialPair = [roofMaterial, wallMaterial];
  const meshGroup = new THREE.Group();
  const outerRings = [];
  let box = new THREE.Box3();

  for (const rings of polygonRings(feature.geometry)) {
    const shape = makeShape(rings);
    if (!shape) continue;
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      curveSegments: 1,
      steps: 1,
    });
    geometry.rotateX(-Math.PI / 2);
    const uv = geometry.getAttribute('uv');
    if (uv) {
      for (let i = 0; i < uv.count; i += 1) {
        uv.setXY(i, uv.getX(i) / 4.2, uv.getY(i) / 3.35);
      }
      uv.needsUpdate = true;
    }
    const mesh = new THREE.Mesh(geometry, materialPair);
    mesh.position.y = 0.055;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.itemId = interactiveId;
    meshGroup.add(mesh);
    interactiveMeshes.push(mesh);

    const localRing = ringToLocal(rings[0]);
    outerRings.push(localRing);
    obstacles.push(rings.map(ringToLocal));
    const bounds = ringBounds(localRing);
    const partBox = new THREE.Box3(
      new THREE.Vector3(bounds.minX, 0, bounds.minZ),
      new THREE.Vector3(bounds.maxX, height, bounds.maxZ),
    );
    if (box.isEmpty()) box = partBox;
    else box.union(partBox);
  }

  if (!outerRings.length) return null;
  const baseBounds = ringBounds(outerRings[0]);
  const baseY = terrain ? terrain.heightAtLocal(baseBounds.cx, baseBounds.cz) : 0;
  meshGroup.position.y = baseY;
  box.translate(new THREE.Vector3(0, baseY, 0));
  meshGroup.name = props.name || props.id;
  group.add(meshGroup);
  if (props.kind !== 'building') return null;

  const center = box.getCenter(new THREE.Vector3());
  return {
    id: props.id,
    name: props.name || props.id,
    type: props.kind === 'building' ? 'building' : props.kind,
    category,
    categoryLabel: CATEGORY_LABELS[category] || '建筑',
    color: CATEGORY_COLORS[category] || '#8d9db5',
    height,
    levels: Number(props.levels) || null,
    note: props.note || '',
    anchor: new THREE.Vector3(center.x, box.max.y + 4, center.z),
    box,
    group: meshGroup,
  };
}

function groundYAt(x, z, terrain) {
  return terrain ? Math.max(0, terrain.heightAtLocal(x, z)) : 0;
}

function buildPavilion(terrain, x, z, group, obstacles, interactiveMeshes, itemId) {
  const ground = terrain ? Math.max(0, terrain.heightAtLocal(x, z)) : 0;
  const pavilion = new THREE.Group();
  pavilion.name = '好心亭亭子';
  pavilion.position.set(x, ground, z);

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#b8b2a4', roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#9a3f32', roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#b98a3e', roughness: 0.7, metalness: 0.12, side: THREE.DoubleSide });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d8b45a', roughness: 0.45, metalness: 0.35 });

  // stone plinth + steps
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.6, 0.8, 8), stoneMat);
  plinth.position.y = 0.4;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  pavilion.add(plinth);

  // six red columns
  const columnGeo = new THREE.CylinderGeometry(0.28, 0.34, 3.8, 8);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const column = new THREE.Mesh(columnGeo, woodMat);
    column.position.set(Math.cos(a) * 4.0, 0.8 + 1.9, Math.sin(a) * 4.0);
    column.castShadow = true;
    pavilion.add(column);
  }

  // top ring beam
  const beam = new THREE.Mesh(new THREE.TorusGeometry(4.0, 0.2, 6, 24), woodMat);
  beam.rotation.x = Math.PI / 2;
  beam.position.y = 4.66;
  pavilion.add(beam);

  // double-eave hip roof with upturned corners
  const makeEave = (radius, height, radialSegments) => {
    const geometry = new THREE.ConeGeometry(radius, height, radialSegments, 1, true);
    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      if (y < 0) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, z);
        const lift = (r / radius) ** 2 * 0.55;
        pos.setY(i, y + lift);
      }
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  const lowerRoof = new THREE.Mesh(makeEave(6.8, 2.0, 8), roofMat);
  lowerRoof.position.y = 5.85;
  lowerRoof.castShadow = true;
  pavilion.add(lowerRoof);
  const eaveTrim = new THREE.Mesh(new THREE.TorusGeometry(6.75, 0.09, 5, 32), goldMat);
  eaveTrim.rotation.x = Math.PI / 2;
  eaveTrim.position.y = 4.92;
  pavilion.add(eaveTrim);

  const upperRoof = new THREE.Mesh(makeEave(4.1, 1.7, 8), roofMat);
  upperRoof.position.y = 7.75;
  upperRoof.castShadow = true;
  pavilion.add(upperRoof);
  const upperTrim = new THREE.Mesh(new THREE.TorusGeometry(4.05, 0.07, 5, 32), goldMat);
  upperTrim.rotation.x = Math.PI / 2;
  upperTrim.position.y = 6.93;
  pavilion.add(upperTrim);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.85, 0.45, 8), roofMat);
  topCap.position.y = 8.7;
  pavilion.add(topCap);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), goldMat);
  finial.position.y = 9.05;
  pavilion.add(finial);
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.2, 6), goldMat);
  spire.position.y = 9.75;
  pavilion.add(spire);

  pavilion.traverse((mesh) => {
    if (mesh.isMesh) {
      mesh.userData.itemId = itemId;
      interactiveMeshes.push(mesh);
    }
  });
  group.add(pavilion);

  // octagonal obstacle footprint
  const footprint = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    footprint.push([x + Math.cos(a) * 5.4, z + Math.sin(a) * 5.4]);
  }
  obstacles.push([footprint]);
  return pavilion;
}

function buildTrees(groundFeatures, baseRing, terrain, group) {
  const greenPolygons = [];
  const blockedPolygons = [];
  for (const feature of groundFeatures) {
    const type = feature.properties.groundType;
    for (const rings of polygonRings(feature.geometry)) {
      const local = rings.map(ringToLocal);
      if (type === 'green') greenPolygons.push(local);
      else if (type !== 'base' && type !== 'water') blockedPolygons.push(local);
    }
  }
  const baseLocal = ringToLocal(baseRing);
  const rng = makeRng(20261228);
  const trees = [];

  function blocked(x, z) {
    for (const rings of blockedPolygons) {
      if (pointInPolygon(x, z, rings)) return true;
    }
    return false;
  }

  // trees in the two green areas
  for (const rings of greenPolygons) {
    const bounds = ringBounds(rings[0]);
    let placed = 0;
    let attempts = 0;
    while (placed < 90 && attempts < 1800) {
      attempts += 1;
      const x = bounds.minX + rng() * (bounds.maxX - bounds.minX);
      const z = bounds.minZ + rng() * (bounds.maxZ - bounds.minZ);
      if (!pointInPolygon(x, z, rings)) continue;
      if (blocked(x, z)) continue;
      placed += 1;
      trees.push({ x, y: 0, z, scale: 0.72 + rng() * 0.7, tone: rng() });
    }
  }

  // a soft belt of trees just outside the campus boundary
  const campusBounds = ringBounds(baseLocal);
  let outerPlaced = 0;
  let outerAttempts = 0;
  while (outerPlaced < 85 && outerAttempts < 1800) {
    outerAttempts += 1;
    const x = campusBounds.minX - 80 + rng() * (campusBounds.maxX - campusBounds.minX + 160);
    const z = campusBounds.minZ - 80 + rng() * (campusBounds.maxZ - campusBounds.minZ + 160);
    if (pointInPolygon(x, z, [baseLocal])) continue;
    const y = terrain ? terrain.heightAtLocal(x, z) : 0;
    if (y < -0.5) continue;
    outerPlaced += 1;
    trees.push({ x, y, z, scale: 0.9 + rng() * 0.8, tone: rng() });
  }

  const trunkGeometry = new THREE.CylinderGeometry(0.3, 0.48, 4.2, 6);
  trunkGeometry.translate(0, 2.1, 0);
  const canopyGeometry = new THREE.IcosahedronGeometry(2.8, 1);
  canopyGeometry.translate(0, 5.9, 0);

  const trunkMaterial = new THREE.MeshStandardMaterial({ color: '#5b4534', roughness: 1 });
  const canopyMaterial = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.94,
    flatShading: true,
  });

  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, trees.length);
  const canopies = new THREE.InstancedMesh(canopyGeometry, canopyMaterial, trees.length);
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  canopies.castShadow = true;
  canopies.receiveShadow = true;

  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const colorA = new THREE.Color('#35613d');
  const colorB = new THREE.Color('#59804e');

  trees.forEach((tree, i) => {
    position.set(tree.x, tree.y, tree.z);
    quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), tree.tone * Math.PI * 2);
    scale.setScalar(tree.scale);
    matrix.compose(position, quaternion, scale);
    trunks.setMatrixAt(i, matrix);
    canopies.setMatrixAt(i, matrix);
    canopies.setColorAt(i, colorA.clone().lerp(colorB, tree.tone));
  });
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  group.add(trunks, canopies);
}

export function getBaseRing(geojson) {
  const base = geojson.features.find(
    (feature) => feature.properties.kind === 'ground' && feature.properties.groundType === 'base',
  );
  return base?.geometry?.coordinates?.[0] ?? [];
}

export function buildCampus(geojson, terrain) {
  const group = new THREE.Group();
  group.name = 'campus';
  const materials = createBuildingMaterials();
  const interactiveMeshes = [];
  const items = [];
  const obstacles = [];
  const groundFeatures = [];
  const buildingFeatures = [];

  for (const feature of geojson.features) {
    const kind = feature.properties.kind;
    if (kind === 'ground') groundFeatures.push(feature);
    else if (kind === 'building' || kind === 'corridor' || kind === 'stairs') {
      buildingFeatures.push(feature);
    }
  }

  const waterMaterial = new THREE.MeshStandardMaterial({
    color: GROUND_STYLES.water.color,
    roughness: 0.16,
    metalness: 0.2,
    transparent: true,
    opacity: 0.9,
  });

  for (const feature of groundFeatures) {
    buildGroundLayer(feature, group, waterMaterial);
    if (feature.properties.groundType === 'water') {
      for (const rings of polygonRings(feature.geometry)) {
        obstacles.push(rings.map(ringToLocal));
      }
    }
  }

  for (const feature of buildingFeatures) {
    const item = buildBuildingFeature(
      feature,
      group,
      materials,
      interactiveMeshes,
      obstacles,
      terrain,
    );
    if (item) items.push(item);
  }

  for (const feature of geojson.features) {
    if (feature.properties.kind !== 'scene') continue;
    const props = feature.properties;
    const [lon, lat] = feature.geometry.coordinates;
    const local = ringToLocal([[lon, lat]])[0];
    const baseY = groundYAt(local[0], local[1], terrain);
    items.push({
      id: props.id,
      name: props.name,
      type: 'scene',
      category: 'scene',
      categoryLabel: CATEGORY_LABELS.scene,
      color: CATEGORY_COLORS.scene,
      height: null,
      levels: null,
      note: props.note || '',
      anchor: new THREE.Vector3(local[0], baseY + 5, local[1]),
      baseY,
      box: new THREE.Box3(
        new THREE.Vector3(local[0] - 8, baseY, local[1] - 8),
        new THREE.Vector3(local[0] + 8, baseY + 8, local[1] + 8),
      ),
    });
  }

  for (const feature of geojson.features) {
    if (feature.properties.kind !== 'scene') continue;
    if (feature.properties.name !== '好心亭') continue;
    const [lon, lat] = feature.geometry.coordinates;
    const local = ringToLocal([[lon, lat]])[0];
    buildPavilion(terrain, local[0], local[1], group, obstacles, interactiveMeshes, feature.properties.id);
  }

  buildTrees(groundFeatures, getBaseRing(geojson), terrain, group);

  // soft ring markers for scene points of interest
  const ringGeometry = new THREE.RingGeometry(2.2, 3.1, 24);
  ringGeometry.rotateX(-Math.PI / 2);
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: '#ffe7a3',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  for (const item of items) {
    if (item.type !== 'scene') continue;
    if (item.name === '好心亭') continue;
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.position.set(item.anchor.x, item.baseY + 0.18, item.anchor.z);
    group.add(ring);
  }

  return {
    group,
    items,
    itemMap: new Map(items.map((item) => [item.id, item])),
    obstacles,
    interactiveMeshes,
  };
}

export function collides(obstacles, x, z, radius = 0.75) {
  const offsets = [
    [0, 0],
    [radius, 0],
    [-radius, 0],
    [0, radius],
    [0, -radius],
  ];
  for (const [ox, oz] of offsets) {
    const px = x + ox;
    const pz = z + oz;
    for (const rings of obstacles) {
      if (pointInPolygon(px, pz, rings)) return true;
    }
  }
  return false;
}
