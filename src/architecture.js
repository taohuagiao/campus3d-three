import {glazing} from './render/glass.js';
import {facade as palette} from './facade.js';
import { terraceHeight } from './terraces.js';
import { canteenDoor } from './survey.js';
import { libraryFloor, buildLibraryEntry } from './library-entry.js';
import * as THREE from 'three';
import { ringBounds, pointInRing } from './geo.js';

// Dimensions are metres. Collect repeated parts before uploading one batch per shape.
export function createBatch(group, label='', paneColors) {
  const parts = new Map();
  const dummy = new THREE.Object3D();
  function add(shape, x, y, z, w, h, d, color, yaw = 0, pitch = 0, roll = 0, slope = 0) {
    if(shape==='box'&&paneColors?.has(color))shape='glass';
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(pitch, yaw, roll, 'YXZ');
    dummy.updateMatrix();
    if(slope)dummy.matrix.elements[9]+=slope*d;
    if (!parts.has(shape)) parts.set(shape, []);
    parts.get(shape).push([dummy.matrix.clone(), new THREE.Color(color)]);
  }
  return {
    box: (...args) => add('box', ...args),
    column: (...args) => add('column', ...args),
    crown: (...args) => add('crown', ...args),
    post: (...args) => add('post', ...args),
    finish() {
      const shapes = {
        box: new THREE.BoxGeometry(),
        post: new THREE.CylinderGeometry(0.48, 0.5, 1, 8),
        crown: new THREE.DodecahedronGeometry(0.5),
      };
      if(parts.has('column'))shapes.column=new THREE.CylinderGeometry(.5,.5,1,32);
      for (const [key, entries] of parts) {
        const mesh = new THREE.InstancedMesh(key==='glass'?shapes.box:shapes[key], key==='glass'?glazing:new THREE.MeshLambertMaterial({ flatShading: key!=='column' }), entries.length);
        mesh.castShadow = mesh.receiveShadow = key!=='glass';
        mesh.name = label || key;
        mesh.userData.layer=label;
        entries.forEach(([matrix, color], i) => {
          mesh.setMatrixAt(i, matrix);
          mesh.setColorAt(i, color);
        });
        group.add(mesh);
      }
      parts.clear();
    },
  };
}

export function sign(group, caption, x, y, z, w, h, yaw = 0, color = '#173041') {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 138px "KaiTi", "Noto Serif CJK SC", serif';
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.scale(8 / caption.length, 1);
  ctx.textBaseline = 'middle';
  [...caption].forEach((c, i) => ctx.fillText(c, (i + 0.5) * 128, 82));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true }));
  mesh.position.set(x, y, z);
  mesh.rotation.y = yaw;
  group.add(mesh);
}

const white = palette.ivory;
const stone = '#e5dbca';
const metal = '#475971';

function facade(category) {
  const dorm = category === 'dorm';
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  function rect(color, ...bounds) {
    ctx.fillStyle = color;
    ctx.fillRect(...bounds);
  }
  rect(({ school: '#f7ebd9', lab: '#cc8265', dorm: '#d88e68', venue: '#c77c60',
    canteen: '#f5ddbb', admin: '#d59279' })[category] || stone, 0, 0, 256, 256);
  const inset = dorm ? 15 : 26;
  const bottom = dorm ? 231 : 198;
  rect('#884f3e55', 0, 0, 256, 24);
  rect('#fffbf3', inset - 6, 31, 268 - inset * 2, bottom - 26);
  rect('#314558', inset, 36, 256 - inset * 2, bottom - 36);
  const glazing = ctx.createLinearGradient(0, 40, 0, bottom);
  glazing.addColorStop(0, '#294153');
  glazing.addColorStop(0.52, '#56778a');
  glazing.addColorStop(1, '#91b6bf');
  rect(glazing, inset + 6, 41, 244 - inset * 2, bottom - 47);
  for (let i = 1; i < 4; i++) {
    const x = inset + (256 - inset * 2) * i / 4;
    rect('#293d49', x - 3, 38, 6, bottom - 40);
    rect('#eef6f4', x, 38, 2, bottom - 40);
  }
  rect('#253a46', inset, 84, 256 - inset * 2, 5);
  rect('#ffffff', inset - 8, bottom, 272 - inset * 2, 5);
  rect('#3e22234d', inset - 6, bottom + 5, 268 - inset * 2, 6);
  if (dorm) {
    rect('#354753', 0, 160, 256, 5);
    for (let i = 0; i < 256; i += 11) rect('#e2ebe9', i, 165, 3, 70);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const wall=new THREE.MeshLambertMaterial({map});
  wall.userData.windowTexture=!dorm;
  return wall;
}

export function buildingMaterials(categories) {
  return {
    walls: new Map(categories.map(c => [c, facade(c)])),
    roof: new THREE.MeshLambertMaterial({ color: '#c6c7be' }),
  };
}

// ExtrudeGeometry emits two triangles per side. Map whole bays to each wall,
// including the return walls of courtyards, with the floor line at integer v.
export function alignWindows(geometry, levels, height, dorm) {
  const { position, uv } = geometry.attributes;
  const sides = geometry.groups[1];
  for (let i = sides.start; i < sides.start + sides.count; i += 6) {
    const x = position.getX(i), z = position.getZ(i);
    const dx = position.getX(i + 1) - x, dz = position.getZ(i + 1) - z;
    const length = Math.hypot(dx, dz) || 1;
    const bays = Math.max(1, Math.round(length / (dorm ? 3.6 : 4.4)));
    for (let j = i; j < i + 6; j++) {
      const u = ((position.getX(j) - x) * dx + (position.getZ(j) - z) * dz) / (length * length);
      uv.setXY(j, u * bays, position.getY(j) * levels / height);
    }
  }
}

export function detailBuilding(props, rings, batch, group, base, first) {
  if(['building-5','building-6','building-7','building-8'].includes(props.id)&&first)return;
  const { box } = batch;
  const { height: h, levels, category, id } = props;
  const dorm = category === 'dorm';
  const lab = category === 'lab';
  const glazed=lab||id==='building-27';
  const roof = base + h;
  const { cx, cz, minX, maxX, minZ, maxZ } = ringBounds(rings[0]);
  if(id==='building-31'){
    const w=maxX-minX,d=maxZ-minZ;
    box(cx,base-.65,cz,w+.12,1.4,d+.12,'#80796d');
    for(const y of [h*.55,h*.8])for(let j=1;j<=5;j++){
      const z=minZ+j*d/6;
      box(maxX+.08,base+y,z,.1,.98,1.47,'#493d37');
      for(let k=-2;k<=2;k++)box(maxX+.15,base+y+k*.16,z,.09,.075,1.32,'#77736c');
    }
    for(const s of [-1,1]){
      box(maxX-2+s*.56,base+1.32,maxZ+.1,1.1,2.64,.12,'#a9a9a4');
      box(maxX-2+s*.12,base+1.3,maxZ+.22,.055,.38,.07,'#4d504f');
    }
    box(maxX-2,base-.52,maxZ+.74,3.9,1.26,1.48,'#b1a99b');
    for(const dx of [-7,-2.35,2.35,7]){
      box(cx+dx,base+1.56,minZ-.13,3.15,3.12,.32,'#607271');
      for(let j=0;j<6;j++)box(cx+dx,base+.4+j*.39,minZ-.31,2.84,.1,.09,'#899996');
      box(cx+dx,base+3.22,minZ-.39,3.65,.21,1.12,white);
    }
  }
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = ring[i - 1], [c, d] = ring[i];
      const len = Math.hypot(c - a, d - b);
      if (len < 1) continue;
      const angle = Math.atan2(b - d, c - a);
      const x = (a + c) / 2, z = (b + d) / 2;
      const edge = (y, depth, tone, height) => box(x, y, z, len + 0.25, height, depth, tone, angle);
      if(id==='building-28'){
        // Keep the pilasters and sill on the exterior side of the court lining.
        const side=pointInRing(x+Math.sin(angle)*.2,z+Math.cos(angle)*.2,ring)?-1:1;
        const trim=(u,y,w,h,d,color)=>{
          const v=side*(d/2-.025);
          box(x+u*Math.cos(angle)+v*Math.sin(angle),y,z-u*Math.sin(angle)+v*Math.cos(angle),w,h,d,color,angle);
        };
        edge(roof-.17,1.65,white,.54);
        edge(roof+.29,.4,stone,.46);
        trim(0,base+.42,len,.84,.22,stone);
        trim(0,base+h/2,len,.32,.35,white);
        const n=Math.ceil(len/10);
        for(let j=0;j<n;j++)trim(len*((j+.5)/n-.5),base+h/2,.44,h,.35,white);
        continue;
      }
      if(id==='building-31'){
        edge(roof-.26,1.18,'#aa5335',.66);
        edge(roof+.36,.88,'#c76743',.68);
        edge(roof+.74,1.04,'#e28b5f',.12);
        edge(base+.32,.65,stone,.64);
        continue;
      }
      if(glazed){
        // Use the same deck heights and bay count as the transparent palette.
        const rise=lab?(h-.56)/levels:4.25;
        const deck=lab?base+.245:base+.095;
        const top=deck+levels*rise;
        if(top<roof)edge((top+roof)/2,.38,white,roof-top+.02);
        edge(roof+.15,.59,white,.65);
        edge(roof-.28,.83,palette.brick,.26);
        if(ring===rings[0])edge(deck+.18,.42,palette.stone,.54);
        for(let j=1;j<levels;j++){
          const y=deck+j*rise;
          edge(y-.1,.72,palette.brick,.43);
          edge(y+.16,.84,white,.1);
        }
        const count=Math.ceil(len/1.55);
        for(let j=0;j<count;j+=6){
          const t=j/count;
          box(a+(c-a)*t,base+h/2,b+(d-b)*t,.44,h,.94,white,angle);
        }
        continue;
      }
      edge(roof - 0.22, 1.5, white, 0.57);
      edge(roof + 0.4, 0.47, stone, 0.86);
      edge(roof + 0.87, 0.62, white, 0.14);
      const raised=id==='building-30';
      const start=raised?(h-.56)/levels-.095:0;
      if(!raised)edge(base + 0.58, 0.45, '#a39e92', 1.16);
      if (len < 11) continue;
      for (let j = 1; j < levels; j++) {
        const y = base + h * j / levels;
        edge(y, dorm ? 1.75 : 0.85, white, dorm ? 0.47 : 0.33);
        if (dorm) edge(y + 0.85, 1.65, '#f1decd', 0.17);
      }
      const bays = Math.round(len / (dorm ? 3.6 : 4.4));
      const step = dorm ? 2 : 3;
      for (let j = 0; j < bays; j += step) {
        box(a + (c-a)*j/bays, base+(h+start)/2, b + (d-b)*j/bays, dorm ? 0.5 : 0.86, h-start, dorm ? 1.9 : 1.2, white, angle);
      }
    }
  }
  if (lab || !first || maxX - minX < 18) return;
  // Entry halls already own the doors. The longest footprint edge can
  // face a different street, and cannot establish a second entrance.
  if (id === 'building-27') {
    const {x,z}=canteenDoor;
    for(const s of [-1,1]){
      box(x-.4,base+6.4,z+s*2.14,1,4.2,.88,white);
      box(x-.92,base+6.4,z+s*2.14,.06,3.9,.14,palette.brass);
    }
    box(x-1.8, base+8.8, z, 5, 0.5, 14, white);
    box(x-4.25,base+9.19,z,.34,.98,13.9,palette.fascia);
    for(const y of [8.72,9.66])box(x-4.45,base+y,z,.07,.06,14,palette.brass);
    sign(group,'第二食堂',x-4.48,base+9.19,z,5.2,.78,-Math.PI/2,'#fffdf7');
  }
  // Place access housings only where the roof is solid.
  const rz = minZ + 5;
  for (const rx of [minX + 6, maxX - 6]) {
    if (!rings.every((r,i) => [rx-3.5,rx+3.5].every(px => [rz-2.5,rz+2.5].every(pz => pointInRing(px,pz,r) === (i===0))))) continue;
    box(rx, roof+1.2, rz, 7, 2.4, 5, stone);
    box(rx, roof+2.5, rz, 7.6, 0.36, 5.6, white);
    box(rx, roof+1.1, rz+2.53, 1.5, 2.2, 0.1, metal);
  }
}

export function createStaircase(batch, librarySteps) {
  if(librarySteps){
    if(batch)buildLibraryEntry({layer:()=>batch});
    return libraryFloor;
  }
  const width=8, depth=12.7, x=canteenDoor.x-depth, z=canteenDoor.z;
  const rise=4.2, count=24, run=depth;
  const step = run/count;
  const heightAt = (px,pz) => {
    const v=px-x, u=pz-z;
    return Math.abs(u) <= width/2 && v >= 0 && v <= depth
      ? 0.2 + Math.min(count,Math.ceil(v/step))*rise/count : 0;
  };
  if(!batch)return heightAt;
  const base=terraceHeight(canteenDoor.x,canteenDoor.z);
  const box=(u,h,v,...args)=>batch.box(u,h+base,v,...args);
  const yaw=-Math.PI/2;
  const at = (u, y, v, ...args) => box(x+v, y, z+u, ...args, yaw);
  for (let i = 1; i <= count; i++) {
    const h = 0.2 + rise*i/count;
    const v = (i-0.5)*step;
    at(0, h/2, v, width, h, step+0.01, '#cbb7a7');
    at(0, h, v-step/2, width, 0.04, 0.07, white);
    for (const s of [-1,1]) {
      at(s*(width/2-.6), h/2+0.25, v, 1, h+0.5, step, stone);
      at(s*(width/2-.6), h+0.53, v, .8, 0.35, step, '#65963e');
      at(s*(width/2-1.2), h+0.56, v, 0.09, 1.1, 0.09, white);
    }
  }
  for (const s of [-1,1]) {
    const u = s*(width/2-1.2);
    box(x+run/2, 1.4+rise/2, z+u,
      0.14, 0.14, Math.hypot(run,rise), white, yaw, Math.atan2(rise,run));
  }
  return heightAt;
}
