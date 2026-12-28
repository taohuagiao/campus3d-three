// Bake the same procedural poses used by the client as three editable clips.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildDragon } from '../src/dragon.js';

globalThis.FileReader=class {
  async readAsArrayBuffer(blob){
    this.result=await blob.arrayBuffer();
    this.onloadend?.();
  }
};
const {root,calm,joy,pose}=buildDragon();
const shadow=root.children.find(n=>n.material?.transparent);
shadow?.removeFromParent();
const nodes=[];
root.traverse(node=>{
  if(!node.name)node.name='Part_'+nodes.length;
  nodes.push(node);
});
calm.name='Smile';
joy.name='Laugh';
function sample(t,walk,laugh){
  pose(t,walk?t*Math.PI*4:0,walk?1:0,0,laugh);
  // glTF has no visibility track. Use tiny scales for the alternate expression.
  for(const expression of [calm,joy]){
    expression.scale.setScalar(expression.visible?1:.00001);
    expression.visible=true;
  }
}
function bake(name,walk,laugh){
  const fps=60;
  const times=Array.from({length:2*fps+1},(_,i)=>i/fps);
  const tracks=[];
  for(const n of nodes)for(const attr of ['position','quaternion','scale']){
    tracks.push({n,attr,values:[]});
  }
  for(const t of times){
    sample(t===2?0:t,walk,laugh);
    for(const {n,attr,values} of tracks)values.push(...n[attr].toArray());
  }
  // Include channels changed in any clip (also the constant reset poses).
  return {name,times,tracks};
}
const clips=[bake('Idle',false,false),bake('Walk',true,false),bake('Laugh',false,true)];
const animated=clips[0].tracks.map(({values:v,n,attr},i)=>{
  const width=n[attr].toArray().length;
  return clips.some(c=>c.tracks[i].values.some((x,j)=>Math.abs(x-v[j%width])>1e-7));
});
const animations=clips.map(({name,times,tracks})=>new THREE.AnimationClip(name,2,
  tracks.flatMap(({n,attr,values},i)=>{
    if(!animated[i])return [];
    const Track=attr==='quaternion'?THREE.QuaternionKeyframeTrack:THREE.VectorKeyframeTrack;
    return [new Track(n.uuid+'.'+attr,times,values)];
  })));
sample(0,false,false);
root.updateMatrixWorld();
const bytes=await new GLTFExporter().parseAsync(root,{binary:true,animations});
mkdirSync('exports',{recursive:true});
writeFileSync('exports/ALang.glb',new Uint8Array(bytes));
console.log('ALang.glb',bytes.byteLength,'bytes');
