import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3,Vector4 } from 'three';
import { buildMilkDragon } from '../src/milk-dragon.js';

test('奶龙皮肤只有一个连通分量，无开口或非流形边，蒙皮权重归一',()=>{
  const {root}=buildMilkDragon();
  const {geometry:g}=root.getObjectByProperty('isSkinnedMesh',true);
  const edges=new Map(),count=g.attributes.position.count;
  const neighbors=Array.from({length:count},()=>[]);
  for(let i=0;i<g.index.count;i++){
    const a=g.index.getX(i),b=g.index.getX(i%3===2?i-2:i+1);
    const key=Math.min(a,b)*count+Math.max(a,b);
    edges.set(key,(edges.get(key)??0)+1);
    neighbors[a].push(b);
  }
  for(const n of edges.values())assert.equal(n,2);
  const visited=new Set([0]);
  for(const a of visited)for(const b of neighbors[a])visited.add(b);
  assert.equal(visited.size,count);
  const weights=new Vector4();
  for(let i=0;i<count;i++){
    weights.fromBufferAttribute(g.attributes.skinWeight,i);
    assert.ok(Math.abs(weights.manhattanLength()-1)<1e-5);
  }
});

test('跑步与腾空时骨骼驱动连续皮肤，复位不累积变形',()=>{
  const {root,pose}=buildMilkDragon();
  const mesh=root.getObjectByProperty('isSkinnedMesh',true);
  function tip(){
    root.updateMatrixWorld(true);
    let min=0;const v=new Vector3();
    for(let i=0;i<mesh.geometry.attributes.position.count;i++)min=Math.min(min,mesh.getVertexPosition(i,v).z);
    return min;
  }
  const rest=tip();
  pose(1,1.5,{pace:1,run:1});
  assert.ok(Math.abs(rest-tip())>.01);
  const right=root.getObjectByName('Arm1'),left=root.getObjectByName('Arm-1');
  pose(2,1.5,{pace:1},0);
  const standing=right.rotation.z;
  pose(2,1.5,{pace:1},.7);
  assert.ok(right.rotation.z-standing>.5);
  assert.equal(left.rotation.z,-right.rotation.z);
  pose(0,0);assert.equal(tip(),rest);
});
