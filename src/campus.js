import {summitDeck} from './south-garden.js';
import {dressPond,dressWestLake,westLakeId} from './west-lake.js';
import {garden,turf} from './vegetation.js';
import {sportType} from './sports.js';
import { dormSpan, dormFootprint } from './dorm-access.js';
import {createStoreys} from './storeys.js';
import {entryPlan,openHall,trimEntry,buildHall,hallAccess} from './entry-halls.js';
import {openLibraryFacade,buildLobby,libraryInterior} from './library-lobby.js';
import { createDining } from './dining.js';
import { createTeaching } from './teaching.js';
import { plazaCutout, oldPlazaLayer, plazaFloor, plazaStone, buildWisdomPlaza } from './wisdom-plaza.js';
import { rearFloor } from './library-rear.js';
import { buildLibraryEntry } from './library-entry.js';
import { buildCourts, courtFloor } from './courts.js';
import { squareFloor } from './entry-square.js';
import { climb, hillLanding, squareTop, local } from './survey.js';
import { terraceHeight } from './terraces.js';
import { buildExterior, detailKit, detailed, makeBridge, shellHeight, wallColor } from './buildings.js';
import { drapeGround } from './ground-mesh.js';
import { alignWindows, buildingMaterials, createBatch, createStaircase, detailBuilding } from './architecture.js';
import { landscape, surfaces } from './landscape.js';
import * as THREE from 'three';
import {
  distanceToRing,
  pointInPolygon,
  polygonRings,
  ringBounds,
  ringToLocal,
  ringToShapePoints,
} from './geo.js';

export const GROUND_STYLES = {
  base: { color: '#aaca78', offset: 0.02 },
  green: { color: '#8bbb55', offset: 0.08 },
  plaza: { color: '#8a8475', offset: 0.14 },
  plazaSteps: { color: '#d5b79a', offset: 0.18 },
  plazaStage: { color: '#b07c61', offset: 0.22 },
  slope: { color: "#dbac94", offset: 0.291 },
  path: { color: '#ddcdb2', offset: 0.26 },
  apron: { color: '#a7a7a1', offset: 0.20 },
  sidewalk: { color: '#d0c2aa', offset: .30 },
  road: { color: '#879298', offset: 0.3 },
  sports: { color: '#cd6759', offset: 0.34 },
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

function makeFlatGeometry(rings,cut) {
  const shape = makeShape(rings);
  if (!shape) return null;
  if(cut)shape.holes.push(plazaCutout());
  const geometry = new THREE.ShapeGeometry(shape, 1);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

function buildGroundLayer(feature, group, surface, terrain, index, roadMaterial, granite) {
  const props = feature.properties;
  const style = GROUND_STYLES[props.paving ?? props.groundType];
  if (!style || props.id==='survey-power-steps' || props.id==='survey-rear-stair' || props.id==='survey-court-stairs' || props.id.startsWith('survey-entry-steps')) return;
  const square=props.id==='survey-entry';
  for (const rings of feature.pavement ?? polygonRings(feature.geometry)) {
    let geometry = makeFlatGeometry(rings,granite && props.groundType==='base');
    if (!geometry) continue;
    const bounds=ringBounds(ringToLocal(rings[0]));
    // The base remains below the sculpted terrain. Subdivide only local
    // surfaces that may span more than one elevation.
    if (!square && props.groundType!=='base' && !props.offCampus &&
        bounds.maxX>-218 && bounds.minX<260 && bounds.minZ<65 && bounds.maxZ>-340) {
      geometry = drapeGround(geometry);
    }
    const sidewalk=['survey-entry-walk','survey-lab-walk'].includes(props.id);
    const rear={'survey-rear-yard':'clay','ground-70':'concrete','survey-rear-top':'concrete'}[props.id];
    const trail=props.id==='ground-65'?'gateConcrete':props.id==='survey-gate-cross'?'gateStone':props.trailFinish;
    const paving=props.paving??props.groundType;
    const finish=trail||rear||(['sidewalk','path','apron'].includes(paving)&&!square&&!sidewalk?'pavers':null);
    const map = surface(geometry, finish || (square?'square':sidewalk?'sidewalk':sportType(props.id,paving)), bounds);
    if(trail==='steppingStone'){
      const r=ringToLocal(rings[0]),n=(r.length-1)/2;
      const line=r.slice(0,n).map(([x,z],i)=>new THREE.Vector2((x+r[2*n-1-i][0])/2,(z+r[2*n-1-i][1])/2));
      const {position,uv}=geometry.attributes;
      const point=new THREE.Vector2();
      const segments=line.slice(1).map((b,i)=>{
        const a=line[i],d=b.clone().sub(a),length=d.length();
        return {a,length,d:d.normalize()};
      });
      for(let i=0;i<position.count;i++){
        let best=Infinity,offset=0;
        for(const {a,length,d} of segments){
          point.set(position.getX(i)-a.x,position.getZ(i)-a.y);
          const u=THREE.MathUtils.clamp(point.dot(d),0,length);
          const gap=point.addScaledVector(d,-u).lengthSq();
          if(gap<best){best=gap;uv.setXY(i,.5+d.cross(point)/2.4,(offset+u)/3.3)}
          offset+=length;
        }
      }
    }
    // Keep the original width while matching pavement and height at road junctions.
    const roadPaving=style===GROUND_STYLES.road;
    const plazaMaterial=['courtBlue','courtGreen','sports','track','field'].includes(props.groundType)||square||props.id==='ground-60'||trail==='gateConcrete'||trail==='gateStone';
    const lawn=props.groundType==='base'||props.groundType==='green';
    const roadKey=finish||(roadPaving?'road':null);
    const street=['road','concrete','pavers','clay','trailBrick'].includes(roadKey);
    if(street&&!roadMaterial.has(roadKey)){
      roadMaterial.set(roadKey,new THREE.MeshStandardMaterial({
        map,bumpMap:map,bumpScale:roadKey==='road'?.028:.012,
        roughness:roadKey==='road'?.91:.83,vertexColors:true
      }));
    }
    if(street){
      const pos=geometry.attributes.position,tones=new Float32Array(pos.count*3);
      for(let j=0;j<pos.count;j++){
        const t=.95+.034*Math.sin(pos.getX(j)*.43)+.025*Math.sin(pos.getZ(j)*.57);
        tones[3*j]=tones[3*j+1]=tones[3*j+2]=t;
      }
      geometry.setAttribute('color',new THREE.BufferAttribute(tones,3));
    }
    const material=lawn?turf(geometry):street?roadMaterial.get(roadKey):
      plazaMaterial?new THREE.MeshStandardMaterial({map,roughness:.81}):
      new THREE.MeshLambertMaterial(map?{map}:{color:style.color});
    if(props.id==='ground-60'){
      const {position,uv}=geometry.attributes;
      for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/6,position.getZ(i)/6);
      material.map=granite;material.color.set('#c9ae90');
    }
    if(plazaMaterial&&material.map){
      material.bumpMap=material.map;
      material.bumpScale=.018;
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = props.name || props.id;
    const flush=roadPaving || props.groundType==='sidewalk';
    mesh.position.y = props.id==='survey-hill-circle'?hillLanding.paving:square?squareTop:style.offset + (flush?0:(index % 11)*0.0008);
    mesh.receiveShadow = true;
    group.add(mesh);
    if(props.id===westLakeId||props.id==='ground-29'||props.id==='ground-30')return mesh;
  }
}

function buildBuildingFeature(feature, group, materials, interactiveMeshes, obstacles, terrain, batch, editable, glassSample=false) {
  const props = feature.properties;
  const height = Math.max(1, Number(props.height) || 12);
  const category = props.category in CATEGORY_COLORS ? props.category : 'other';
  const interactiveId = props.kind === 'building' ? props.id : props.targetId || props.id;
  const refined=detailed(props);
  // Colour the actual utility walls without a second box sharing the roof plane.
  const wallMaterial = props.id==='building-31' ? new THREE.MeshLambertMaterial({color:'#c88372'}) :
    refined ? new THREE.MeshLambertMaterial({color:wallColor(props)}) : materials.walls.get(category);
  const roofMaterial = materials.roof;
  const materialPair = [roofMaterial, wallMaterial];
  const meshGroup = new THREE.Group();
  const outerRings = [];
  let box = new THREE.Box3();

  feature=dormFootprint(feature);
  const parts=polygonRings(feature.geometry).map(part=>part.map(ringToLocal));
  const baseBounds=ringBounds(parts[0][0]);
  const baseY=terraceHeight(baseBounds.cx,baseBounds.cz);
  const plan=entryPlan(props,parts,baseY);
  if(glassSample&&plan?.id===29)plan.glassSample=true;
  if(plan?.id===18)plan.branch=parts.find(part=>part!==plan.main);
  for (const [index,rings] of polygonRings(feature.geometry).entries()) {
    const shape = makeShape(rings);
    if (!shape) continue;
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: refined ? shellHeight(props) : height,
      bevelEnabled: false,
      curveSegments: 1,
      steps: 1,
    });
    geometry.rotateX(-Math.PI / 2);
    if(!refined)alignWindows(geometry, props.levels, height, category==='dorm');
    const mesh = new THREE.Mesh(geometry, materialPair);
    mesh.name = props.name+' · 主体';
    mesh.position.y = refined ? 0 : 0.055;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.itemId = interactiveId;
    meshGroup.add(mesh);
    interactiveMeshes.push(mesh);

    const localRing = ringToLocal(rings[0]);
    outerRings.push(localRing);
    const solid=rings.map(ringToLocal);
    if(parts[index]===plan?.main&&plan.id===30){
      // Raise only the wall quads, retaining the roof and five full window rows.
      const side=geometry.groups[1],{position,uv}=geometry.attributes;
      const sill=plan.deck-baseY+(height-.56)/props.levels-.16-mesh.position.y;
      for(let j=side.start;j<side.start+side.count;j++)if(position.getY(j)<.01){
        position.setY(j,sill);
        uv.setY(j,1);
      }
    }else if(parts[index]===plan?.main&&plan.id!==11)openHall(geometry,solid,plan,refined?0:.055);
    if(plan?.links.length){
      const side=geometry.groups[1],pos=geometry.attributes.position;
      const indices=Array.from({length:side.start},(_,i)=>i);
      for(let i=side.start;i<side.start+side.count;i+=6){
        if(Math.abs(pos.getZ(i)-pos.getZ(i+1))<.01)continue;
        if(plan.id===11&&Math.abs(pos.getZ(i)-pos.getZ(i+1))>10){
          const sill=plan.deck-baseY+(height-.56)/props.levels-mesh.position.y;
          for(let j=i;j<i+6;j++)if(pos.getY(j)<.01)pos.setY(j,sill);
        }
        for(let j=0;j<6;j++)indices.push(i+j);
      }
      side.count=indices.length-side.start;
      geometry.setIndex(indices);
    }
    if(category==='dorm'&&parts[index]===plan?.main){
      // Use the already cut shell: the lining cannot cover a gate or passage.
      const inner=new THREE.Mesh(geometry,new THREE.MeshLambertMaterial({side:THREE.BackSide,color:0xf2eee4}));
      inner.position.copy(mesh.position);
      inner.name='宿舍内侧墙面';
      meshGroup.add(inner);
    }
    if(parts[index]===plan?.main&&(plan.id===27||(category==='lab'&&solid[1]))){
      // Storeys supplies the glazed facade around the original roof.
      geometry.groups[1].count=0;
    }
    if(plan?.glassSample)geometry.groups[1].count=0;
    if(props.id==='building-25')openLibraryFacade(geometry,solid);
    // Open the ground-floor returns of the fallback shell as well as its
    // reverse-side lining. Keep the original exterior and roof triangles.
    if(solid.length>1&&(category==='dorm'||props.id==='building-25')){
      const pos=geometry.attributes.position,side=geometry.groups[1];
      const sill=category==='dorm'?.3+(height-.56)/props.levels-.18:4.54;
      for(let j=side.start;j<side.start+side.count;j+=6){
        const x=(pos.getX(j)+pos.getX(j+1))/2,z=(pos.getZ(j)+pos.getZ(j+1))/2;
        if(solid.slice(1).some(r=>distanceToRing(x,z,r)<.01))
          for(let k=j;k<j+6;k++)if(pos.getY(k)<.01)pos.setY(k,sill);
      }
    }
    if(parts[index]!==plan?.main&&props.id!=='building-25'){
      obstacles.push(solid);
      if(plan?.branch===parts[index])plan.branchObstacle=solid;
    }
    const bounds = ringBounds(localRing);
    const partBox = new THREE.Box3(
      new THREE.Vector3(bounds.minX, 0, bounds.minZ),
      new THREE.Vector3(bounds.maxX, height, bounds.maxZ),
    );
    if (box.isEmpty()) box = partBox;
    else box.union(partBox);
  }

  if (!outerRings.length) return null;
  if(plan&&!plan.indirect)buildHall(plan,props,meshGroup);
  if(refined){
    const raw=detailKit(meshGroup,editable);
    const kit={layer:key=>trimEntry(raw.layer(key),plan?.indirect?null:plan,baseY),finish:raw.finish};
    const polygons=polygonRings(feature.geometry).map(p=>p.map(ringToLocal));
    const widths=polygons.map(([r])=>{const b=ringBounds(r);return b.maxX-b.minX});
    const primary=widths.indexOf(Math.max(...widths));
    polygons.forEach((p,i)=>buildExterior(props,p,kit,meshGroup,i===primary));
    if(props.id==='building-25'){
      buildLibraryEntry(kit);
      buildLobby(meshGroup);
    }
    kit.finish();
  }else{
    const details=trimEntry(editable?createBatch(meshGroup):batch,plan,editable?baseY:0);
    polygonRings(feature.geometry).forEach((rings,i) => {
      detailBuilding(props, rings.map(ringToLocal), details, editable ? meshGroup : group, 0.055 + (editable ? 0 : baseY), i===0);
    });
    if (editable) details.finish();
  }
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
    categoryLabel: props.categoryLabel || CATEGORY_LABELS[category] || '建筑',
    color: CATEGORY_COLORS[category] || '#8d9db5',
    height,
    levels: Number(props.levels) || null,
    note: props.note || '',
    anchor: new THREE.Vector3(center.x, box.max.y + 4, center.z),
    box,
    group: meshGroup,
    layout:plan??(props.id==='building-25'?{id:25,base:baseY,deck:4.7,main:parts[0]}:null),
    ...(plan&&!plan.indirect?hallAccess(plan,props):{}),
  };
}

function groundYAt(x, z, terrain) {
  return terrain ? Math.max(terraceHeight(x,z), terrain.heightAtLocal(x, z)) : 0;
}

function buildPavilion(batch, x, z, group, obstacles, interactiveMeshes, itemId) {
  const ground = terraceHeight(x,z);
  const pavilion = new THREE.Group();
  pavilion.name = '好心亭亭子';
  pavilion.position.set(x, ground, z);

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#b8b2a4', roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#9a3f32', roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#b05d35', roughness: 0.7, metalness: 0.12, side: THREE.DoubleSide });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#d8b45a', roughness: 0.45, metalness: 0.35 });

  const floor=summitDeck(pavilion,obstacles,batch,stoneMat,goldMat);

  // six red columns
  const columnGeo = new THREE.CylinderGeometry(0.25, 0.29, 3.8, 24);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const column = new THREE.Mesh(columnGeo, woodMat);
    column.position.set(Math.cos(a) * 4.0, 0.8 + 1.9, Math.sin(a) * 4.0);
    column.castShadow = true;
    pavilion.add(column);
  }

  // The eaves follow a raised hexagonal outline, with a curved lip at each tip.
  const blue = new THREE.MeshStandardMaterial({color:'#226188'});
  function eave(y,r,h) {
    const vertices=[], indices=[];
    // Alternating raised tile ribs along each of the six pitched faces.
    const divisions=2*Math.round(r/.23),count=6*divisions;
    for (let row=0;row<=6;row++) {
      const t=row/6;
      for (let k=0;k<count;k++) {
        const a=Math.floor(k/divisions)*Math.PI/3+Math.PI/6,b=a+Math.PI/3,f=(k%divisions)/divisions;
        const dx=THREE.MathUtils.lerp(Math.cos(a),Math.cos(b),f);
        const dz=THREE.MathUtils.lerp(Math.sin(a),Math.sin(b),f);
        const lift=h*(1-t)**2+0.85*(2*f-1)**4*t**4+(f===0?.12:k%2?.042:0)*t;
        vertices.push(dx*r*t,y+lift,dz*r*t);
        if (row===0) continue;
        const i=(row-1)*count+k, j=(row-1)*count+(k+1)%count;
        indices.push(i,j,i+count,j,j+count,i+count);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh=new THREE.Mesh(geo,roofMat);
    mesh.castShadow=true;
    pavilion.add(mesh);
    const trim=new THREE.Mesh(geo,goldMat);
    trim.position.y=-0.14;
    trim.material.side=THREE.DoubleSide;
    pavilion.add(trim);
    const beam=new THREE.Mesh(new THREE.CylinderGeometry(r*0.75,r*0.75,0.72,6),blue);
    beam.position.y=y-0.42;
    pavilion.add(beam);
  }
  eave(5.04,6.8,2.2);
  eave(7.05,4.25,1.75);
  const drum=new THREE.Mesh(new THREE.CylinderGeometry(2.45,2.9,1.6,6),woodMat);
  drum.position.y=6;
  pavilion.add(drum);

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

  return floor;
}

function corridor(feature, group, editable, features) {
  const bridge=new THREE.Group();
  bridge.name=feature.properties.name;
  const kit=detailKit(bridge,editable);
  const bounds=ringBounds(ringToLocal(feature.geometry.coordinates[0]));
  const members=features.filter(({properties:p})=>p.kind==='building' && p.group===feature.properties.group)
    .map(f=>ringBounds(ringToLocal(f.geometry.coordinates[0]))).sort((a,b)=>a.minZ-b.minZ);
  const spans=members.slice(1).map((next,i)=>[members[i].maxZ,next.minZ]);
  makeBridge(feature.properties,bounds,kit,spans);
  kit.finish();
  group.add(bridge);
  return bridge;
}

export function getBaseRing(geojson) {
  const base = geojson.features.find(
    (feature) => feature.properties.kind === 'ground' && feature.properties.groundType === 'base',
  );
  return base?.geometry?.coordinates?.[0] ?? [];
}

// Two stone flights above the intermediate landing. Sample the high edge
// of each tread so that the hillside cannot break through the walking line.
function hillFlights(batch){
  const [,a,b]=climb;
  const len=Math.hypot(b.x-a.x,b.z-a.z),dx=(b.x-a.x)/len,dz=(b.z-a.z)/len;
  const yaw=Math.atan2(dx,dz),half=2.28,run=.45;
  const flights=[[8,32],[44,46]].map(([start,count])=>{
    const heights=[];
    for(let i=0;i<count;i++){
      const d=start+(i+.5)*run,x=a.x+dx*d,z=a.z+dz*d;
      const y=.32+Math.max(...[-half,0,half].map(w=>terraceHeight(x+dx*run/2+w*dz,z+dz*run/2-w*dx)));
      heights.push(y);
      batch.box(x,y-.18,z,half*2,.36,run+.001,'#c9c3b4',yaw);
      batch.box(x-dx*.19,y+.004,z-dz*.19,half*2,.01,.065,'#f7f1df',yaw);
    }
    return {start,heights};
  });
  return (x,z)=>{
    const u=x-a.x,v=z-a.z;
    if(Math.abs(u*dz-v*dx)>half)return null;
    const d=u*dx+v*dz;
    for(const f of flights){
      const y=f.heights[Math.floor((d-f.start)/run)];
      if(y!=null)return y;
    }
    return null;
  };
}

// Tests and model exports consume the same pipeline synchronously.
export function buildCampus(...args) {
  const steps=campusSteps(...args);
  let step;
  do { step=steps.next(); } while(!step.done);
  return step.value;
}

export function* campusSteps(geojson, terrain, { editable=false,glassSample=false }={}) {
  const group = new THREE.Group();
  group.name = 'campus';
  const materials = buildingMaterials(Object.keys(CATEGORY_COLORS));
  const batch = createBatch(group);
  batch.garden=garden();
  const surface = surfaces();
  const roadMaterial = new Map();
  const oldStair=new THREE.Group();
  const stairBatch=createBatch(oldStair,'第二食堂 · 西梯回退');
  const steps = [createStaircase(null,true),createStaircase(stairBatch,false)];
  stairBatch.finish();
  group.add(oldStair);
  const interactiveMeshes = [];
  const items = [];
  const obstacles = [];
  const groundFeatures = [];
  const buildingFeatures = [];
  let teachingBridge,dormBridge,westLake,summitFloor;
  const ponds=[];

  for (const feature of geojson.features) {
    const kind = feature.properties.kind;
    if (kind === 'ground') groundFeatures.push(feature);
    else if (kind === 'corridor') {
      const model = corridor(feature,group,editable,geojson.features);
      if(feature.properties.category==='dorm')dormBridge=ringBounds(ringToLocal(feature.geometry.coordinates[0]));
      if(feature.properties.category==='school') teachingBridge={...feature.properties,group:model};
    }
    else if (kind === 'building') {
      buildingFeatures.push(feature);
    }
  }

  const hillFloor=groundFeatures.some(f=>f.properties.id==='survey-hill-path') ? hillFlights(batch) : null;
  const wisdom=groundFeatures.some(f=>f.properties.id==='ground-64');
  const granite=wisdom?plazaStone():null;
  if(wisdom)buildWisdomPlaza(group,batch,obstacles,granite);
  // Break depth ties at same-material road junctions and path crossings.
  for (const [index, feature] of groundFeatures.entries()) {
    if(index && index%12===0)yield [30+Math.floor(22*index/groundFeatures.length),'铺设校园道路与广场'];
    if(wisdom && oldPlazaLayer(feature.properties.id))continue;
    const layer=buildGroundLayer(feature, group, surface, terrain, index, roadMaterial, granite);
    if(layer&&feature.properties.id!==westLakeId){
      ponds.push(dressPond(layer,ringToLocal(polygonRings(feature.geometry)[0][0])));
    }else if(layer)westLake=dressWestLake(group,layer,batch.garden,obstacles);
    if (feature.properties.groundType === 'water') {
      for (const rings of polygonRings(feature.geometry)) {
        obstacles.push(rings.map(ringToLocal));
      }
    }
  }

  const indoor=!editable && buildingFeatures.filter(f=>f.properties.category==="school").length===4;
  yield [52,'搭建校园建筑'];
  for (const feature of buildingFeatures) {
    const diningHall=!editable && feature.properties.id==='building-26';
    const item = buildBuildingFeature(
      feature,
      group,
      materials,
      interactiveMeshes,
      diningHall || (indoor && feature.properties.category==="school") ? [] : obstacles,
      terrain,
      batch,
      editable || diningHall || feature.properties.id==='building-27',glassSample,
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
    summitFloor=buildPavilion(batch, local[0], local[1], group, obstacles, interactiveMeshes, feature.properties.id);
  }

  if(groundFeatures.some(f=>f.properties.id==='survey-court-stairs'))buildCourts(group,batch,obstacles);
  const dormGate=items.find(i=>i.id==="building-14");
  if(dormGate){
    const gate=local(1275,440);
    dormGate.entrance=[gate.x,gate.z];
    dormGate.entranceYaw=-Math.PI/2;
  }
  yield [62,'布置绿化与室外设施'];
  landscape(geojson, terrain, group, batch, obstacles, items);
  batch.finish();
  batch.garden.finish(group);
  const ground = groundFeatures.flatMap(f => {
    if(wisdom && oldPlazaLayer(f.properties.id))return [];
    const style=GROUND_STYLES[f.properties.paving ?? f.properties.groundType];
    return polygonRings(f.geometry).map(p => {
      const rings = p.map(ringToLocal);
      return { ...ringBounds(rings[0]), rings, y:f.properties.id==='survey-hill-circle'?hillLanding.paving:style.offset };
    });
  }).sort((a,b)=>b.y-a.y);
  const entry=groundFeatures.find(f=>f.properties.id==='survey-entry');
  const squareRings=entry?.geometry.coordinates.map(ringToLocal);
  yield [73,'生成楼层与通行区域'];
  const teaching=indoor ? createTeaching(items,group) : undefined;
  const dining=createDining(items.find(i=>i.id==='building-26'),group);
  const library=libraryInterior(items.find(i=>i.id==='building-25'));
  const one=items.find(i=>i.layout?.id===11),two=items.find(i=>i.layout?.id===12);
  if(one&&two){
    one.entrance=two.entrance;
    one.entranceYaw=two.entranceYaw;
    one.interior={position:[one.layout.links[0].x,-217],yaw:0,label:'经2号楼连廊进入'};
  }
  const seven=items.find(i=>i.layout?.id===17),eight=items.find(i=>i.layout?.id===18);
  if(seven&&eight){
    eight.entrance=seven.entrance;
    eight.entranceYaw=seven.entranceYaw;
    const {x,z}=eight.layout.passage;
    eight.interior={position:[x,z+4],yaw:Math.PI,label:'经7号楼连廊进入'};
  }
  for(const id of [15,19]){
    const a=items.find(i=>i.layout?.id===id),b=items.find(i=>i.layout?.id===id+1);
    if(!a||!b)continue;
    b.layout.gate=a.layout.gate;
    for(const i of [a,b])i.interior.position=i.layout.at(i===a?-.25:.25,-3.6);
  }
  const storeys=items.filter(item=>item.layout).map(item=>createStoreys(item,item.layout.id===25?library:item.hall));
  items.find(item=>item.id==='building-27')?.diningLegacy?.push(oldStair);
  const interiors=[teaching,dining,...storeys].filter(Boolean);
  if(dormBridge){
    const a=items.find(i=>i.layout?.id===21),b=items.find(i=>i.layout?.id===22);
    if(a&&b)interiors.push(dormSpan(a,{...dormBridge,minZ:a.box.max.z,maxZ:b.box.min.z},()=>a.asset&&b.asset));
  }
  if(eight?.layout.branch)interiors.push(dormSpan(eight,ringBounds(eight.layout.branch[0]),()=>eight.asset));
  obstacles.interiors=interiors;
  function floorAt(x,z,feet) {
    for(const area of interiors){
      const indoorY=area.floor(x,z,feet);
      if(indoorY!=null)return indoorY;
    }
    const stair=summitFloor?.(x,z)??hillFloor?.(x,z);
    if(stair!=null)return stair;
    const plaza=wisdom?plazaFloor(x,z):null;
    if(plaza!=null)return plaza;
    const rear=rearFloor(x,z);
    if(rear!=null)return rear;
    const tread=courtFloor(x,z);
    if(tread!=null)return tread;
    const raised=squareRings && squareFloor(x,z,squareRings);
    if(raised!=null)return raised;
    const layer=ground.find(g=>x>=g.minX && x<=g.maxX && z>=g.minZ && z<=g.maxZ && pointInPolygon(x,z,g.rings));
    const terrace=terraceHeight(x,z);
    const y=Math.max(Math.min(0,terrace),terrain.heightAtLocal(x,z));
    return Math.max(y, westLake?.height(x,z) || -Infinity, terrace + Math.max(layer?.y || 0, steps[0](x,z,feet), oldStair.visible?steps[1](x,z):0));
  }
  return {
    group, items, floorAt, westLake, ponds, teaching, teachingBridge, dining, interiors,
    itemMap: new Map(items.map((item) => [item.id, item])),
    obstacles,
    interactiveMeshes,
  };
}

export function collides(obstacles, x, z, radius = 0.75, feet) {
  for(const area of obstacles.interiors??[])if(area.blocked(x,z,Math.min(radius,.44),feet))return true;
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

// Construct selected architecture only, with a common zero datum and no map.
export function buildStudies(features){
  const group=new THREE.Group();
  const materials=buildingMaterials([]);
  for(const feature of features){
    if(feature.properties.kind==='corridor')corridor(feature,group,true,features);
    else if(feature.properties.kind==='building' && detailed(feature.properties)){
      buildBuildingFeature(feature,group,materials,[],[],null,null,true);
    }
  }
  return group;
}

export function indoorCeiling(obstacles,x,z,feet){
  let limit=Infinity;
  for(const area of obstacles.interiors??[])limit=Math.min(limit,area.ceiling(x,z,feet));
  return limit;
}
