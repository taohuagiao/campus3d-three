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

test('奶龙的中立姿势保持三视图中头顶、颊宽、腹部和尾尖的比例',()=>{
  const {root}=buildMilkDragon();
  const mesh=root.getObjectByProperty('isSkinnedMesh',true);
  const {position,normal}=mesh.geometry.attributes;
  assert.ok(position.array.every(Number.isFinite));
  assert.ok(normal.array.every(Number.isFinite));
  const v=new Vector3();
  let height=0,cheek=0,belly=0,tail=0;
  root.updateMatrixWorld(true);
  for(let i=0;i<position.count;i++){
    mesh.getVertexPosition(i,v);
    height=Math.max(height,v.y);
    if(Math.abs(v.y-1.1)<.01)cheek=Math.max(cheek,v.x);
    if(Math.abs(v.y-.44)<.01)belly=Math.max(belly,v.z);
    tail=Math.min(tail,v.z);
  }
  // Compare projected landmarks at 337 image pixels per scene unit.
  assert.ok(Math.abs(height*337-532)<2);
  assert.ok(Math.abs(cheek*337-129)<2);
  assert.ok(Math.abs(belly*337-123)<2);
  assert.ok(Math.abs(-tail*337-197)<2);
});

test('奶龙同侧手脚反向摆动，普通大笑时保持正常视线',()=>{
  const {root,pose}=buildMilkDragon();
  const arm=root.getObjectByName('Arm1'),leg=root.getObjectByName('Leg1');
  const wrist=new Vector3(.18,-.38,-.08);
  const rest=arm.localToWorld(wrist.clone()).z;
  for(const phase of [Math.PI/2,Math.PI*1.5]){
    pose(0,phase,{pace:1});
    assert.ok((arm.localToWorld(wrist.clone()).z-rest)*leg.position.z<0);
  }
  pose(0,0,{},0,false,1);
  assert.ok(root.getObjectByName('舌头').scale.z<.2);
  pose(0,0,{},0,true);
  assert.ok(root.getObjectByName('舌头').scale.z>.7);
});

test('奶龙等比缩小，尾巴无斑点，后脑保留三个浅棕凸点',()=>{
  const {root}=buildMilkDragon();
  assert.deepEqual(root.scale.toArray(),[.94,.94,.94]);
  assert.equal(root.getObjectByName('Tail').children.length,0);
  const spots=root.getObjectByName('Head').children.filter(n=>n.name==='后脑斑点');
  assert.equal(spots.length,3);
  for(const spot of spots){
    assert.ok(spot.position.z<0&&spot.position.x===0);
    assert.equal(spot.material.color.getHex(),0xd79b47);
  }
});
