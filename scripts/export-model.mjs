// Offline export for Blender. Install @napi-rs/canvas separately or set CANVAS_MODULE.
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildCampus, buildStudies, getBaseRing } from '../src/campus.js';
import { loadTerrain, buildTerrainMesh } from '../src/terrain.js';
import { polygonRings, ringToLocal } from '../src/geo.js';
import { registerCampus } from '../src/survey.js';
import { glassColors } from '../src/buildings.js';
import { views, tour } from '../src/visits.js';

const { createCanvas }=await import(process.env.CANVAS_MODULE || '@napi-rs/canvas');
globalThis.HTMLCanvasElement=createCanvas(1,1).constructor;
globalThis.document={
  createElement(){
    const canvas=createCanvas(256,256);
    // Three expects raw data only on DataTexture images.
    canvas.data=undefined;
    canvas.toBlob=(cb,type)=>cb(new Blob([canvas.toBuffer('image/png')],{type}));
    return canvas;
  },
};
globalThis.FileReader=class {
  async readAsArrayBuffer(blob) {
    this.result=await blob.arrayBuffer();
    this.onloadend?.();
  }
};

const buildingsOnly=process.argv.includes('--buildings');
const output=buildingsOnly?'exports/buildings':'exports';
fs.mkdirSync(output,{recursive:true});
const model=registerCampus(JSON.parse(fs.readFileSync('public/data/campus.geojson')));
if(!buildingsOnly)fs.writeFileSync(output+'/MMPT.geojson',JSON.stringify(model));
let campus;
if(buildingsOnly){
  campus={group:buildStudies(model.features)};
  for(const obj of campus.group.children){
    const center=new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
    center.y=0;
    for(const child of obj.children)child.position.sub(center);
    obj.position.copy(center);
  }
  campus.group.name='茂职南校区建筑';
  campus.group.userData={scope:'南校区建筑外观 · 尺度含估算'};
}else{
  const urlFor = path => 'data:application/octet-stream;base64,'+fs.readFileSync('public/data/'+path).toString('base64');
  const terrain=await loadTerrain({metaUrl:urlFor('terrain.json'),binUrl:urlFor('terrain.bin')});
  const base=getBaseRing(model);
  terrain.setBaseRing(ringToLocal(base));
  terrain.setFootprints(model.features.filter(f=>f.properties.kind==='building').flatMap(f=>polygonRings(f.geometry).map(r=>r.map(ringToLocal))));
  campus=buildCampus(model,terrain,{editable:true});
  campus.group.add(buildTerrainMesh(terrain,base));
  campus.group.userData={data:terrain.meta.sources,scope:'茂名职业技术学院南校区示意模型'};
  const shots=[['校园鸟瞰',[210,600,680],[-26,0,-52]],...tour.map(id=>[campus.itemMap.get(id).name,...views[id]])];
  fs.writeFileSync(output+'/cameras.json',JSON.stringify(shots,null,2));
}

// Bake transforms and per-instance colours for readers without instancing extensions.
// Building assemblies remain separate editable parents in the exported hierarchy.
// For orthogonal parts use 8 shared corners. Omitting normals requests flat
// face normals in glTF and preserves watertight, independently editable solids.
const glassPalette=new Set(glassColors.map(v=>new THREE.Color(v).getHex()));
const masonry=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.81});
const windowGlass=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.17,metalness:.27});
masonry.name='彩色构件';
windowGlass.name='蓝灰镀膜玻璃';
function compactBoxes(m){
  const src=m.geometry;
  const corners=[],lookup=[];
  for(let i=0;i<src.attributes.position.count;i++){
    const p=new THREE.Vector3().fromBufferAttribute(src.attributes.position,i);
    let idx=corners.findIndex(v=>v.equals(p));
    if(idx<0)idx=corners.push(p)-1;
    lookup.push(idx);
  }
  const tri=Array.from(src.index.array,v=>lookup[v]);
  const pos=new Float32Array(m.count*24),color=new Float32Array(pos.length);
  const ix=new (m.count*8>65535?Uint32Array:Uint16Array)(m.count*36);
  const mat=new THREE.Matrix4(),p=new THREE.Vector3(),c=new THREE.Color();
  let opaqueEnd=0,glassStart=ix.length;
  for(let i=0;i<m.count;i++){
    m.getMatrixAt(i,mat);
    m.getColorAt(i,c);
    for(let j=0;j<8;j++){
      p.copy(corners[j]).applyMatrix4(mat).toArray(pos,24*i+3*j);
      c.toArray(color,24*i+3*j);
    }
    const glass=glassPalette.has(c.getHex());
    if(glass)glassStart-=36;
    const offset=glass?glassStart:opaqueEnd;
    for(let k=0;k<36;k++)ix[offset+k]=8*i+tri[k];
    if(!glass)opaqueEnd+=36;
  }
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.BufferAttribute(pos,3));
  geom.setAttribute('color',new THREE.BufferAttribute(color,3));
  geom.setIndex(new THREE.BufferAttribute(ix,1));
  const materials=[];
  if(opaqueEnd){geom.addGroup(0,opaqueEnd,0);materials.push(masonry)}
  if(glassStart<ix.length){geom.addGroup(glassStart,ix.length-glassStart,materials.length);materials.push(windowGlass)}
  const mesh=new THREE.Mesh(geom,materials);
  mesh.name=m.parent.name+' · '+m.name;
  mesh.position.copy(m.position);
  mesh.userData={components:m.count,layer:m.userData.layer};
  m.parent.add(mesh);
  m.removeFromParent();
}
function expand(m) {
  if(m.userData.layer && m.geometry.type==='BoxGeometry')return compactBoxes(m);
  const {position,normal}=m.geometry.attributes;
  const index=m.geometry.index, n=position.count;
  const pos=new Float32Array(m.count*n*3), norm=new Float32Array(pos.length), color=new Float32Array(pos.length);
  const ix=index?new Uint32Array(m.count*index.count):null;
  const mat=new THREE.Matrix4(),vec=new THREE.Vector3(),normalMat=new THREE.Matrix3(),col=new THREE.Color();
  for(let i=0;i<m.count;i++){
    m.getMatrixAt(i,mat);
    normalMat.getNormalMatrix(mat);
    m.getColorAt(i,col);
    for(let j=0;j<n;j++){
      const start=(i*n+j)*3;
      vec.fromBufferAttribute(position,j).applyMatrix4(mat).toArray(pos,start);
      vec.fromBufferAttribute(normal,j).applyNormalMatrix(normalMat).toArray(norm,start);
      col.toArray(color,start);
    }
    if(ix)for(let j=0;j<index.count;j++) ix[i*index.count+j]=index.getX(j)+n*i;
  }
  const geom=new THREE.BufferGeometry();
  for (const [key,array] of Object.entries({position:pos,normal:norm,color})) geom.setAttribute(key,new THREE.BufferAttribute(array,3));
  if(ix)geom.setIndex(new THREE.BufferAttribute(ix,1));
  const mesh=new THREE.Mesh(geom,new THREE.MeshStandardMaterial({vertexColors:true}));
  mesh.name=m.parent===campus.group?({box:'道路及设施',crown:'绿化及雕塑',post:'树干与立柱'})[m.name]:m.parent.name+' · 立面';
  if(m.userData.layer){
    mesh.name=m.parent.name+' · '+m.name;
    mesh.position.copy(m.position);
    mesh.userData={components:m.count,layer:m.userData.layer};
  }
  m.parent.add(mesh);
  m.removeFromParent();
}
const instances=[];
const materials=new Map();
function convert(mat) {
  if(mat.isMeshStandardMaterial)return mat;
  if(!materials.has(mat)) materials.set(mat,new THREE.MeshStandardMaterial({color:mat.color,map:mat.map,side:mat.side,transparent:mat.transparent}));
  return materials.get(mat);
}
campus.group.traverse(m=>{
  if(!m.isMesh)return;
  if(m.isInstancedMesh)instances.push(m);
  else m.material=Array.isArray(m.material)?m.material.map(convert):convert(m.material);
});
instances.forEach(expand);
async function exportObject(obj,file){
  const bytes=await new GLTFExporter().parseAsync(obj,{binary:true});
  fs.writeFileSync(output+'/'+file,new Uint8Array(bytes));
  console.log(file,bytes.byteLength,'bytes');
}
await exportObject(campus.group,buildingsOnly?'Buildings.glb':'MMPT.glb');
if(buildingsOnly){
  for(const obj of [...campus.group.children]){
    const model=obj.clone();
    model.position.set(0,0,0);
    model.updateMatrixWorld(true);
    await exportObject(model,model.name+'.glb');
  }
}
