import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Box3 } from 'three';
import { loadFrog } from '../src/baby.js';
import { createTransform } from '../src/transform.js';

for(const fps of [30,60,120])test(`${fps} FPS 下落地、捧腹换气、反向过渡与复位`, async()=>{
  const frog=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  const root=new Group(),form=createTransform(root,frog);
  const step=(held,seconds=0)=>form.update(1/fps,held,0,0,0,0,seconds);
  for(let i=1;i<Math.ceil(.35*fps);i++)assert.ok(step(true)<1);
  assert.equal(step(true),1);
  assert.ok(Math.abs(new Box3().setFromObject(frog.root,true).min.y)<.01);
  const node=name=>root.getObjectByName(name);
  assert.ok(node('Laugh').visible && !node('Mouth').visible);
  step(true,2.08);
  const flex=node('KneeR').rotation.x;
  assert.ok(flex>.65 && !node('EyeR').visible && node('Body').rotation.x>.5);
  step(true,3.6);
  assert.ok(node('EyeR').visible && node('Body').rotation.x<0);
  step(true,2.08+7.75);
  assert.ok(Math.abs(flex-node('KneeR').rotation.x)<1e-6);
  const half=Math.round(.125*fps);
  for(let i=0;i<half;i++)step(false);
  assert.ok(Math.abs(form.progress-(1-half/(.25*fps)))<1e-6);
  assert.ok(Math.abs(flex-node('KneeR').rotation.x)<1e-6);
  const y=frog.root.position.y;
  assert.ok(y>.19 && y===root.getObjectByName('奶龙').position.y);
  for(let i=half+1;i<Math.ceil(.25*fps);i++)assert.ok(step(false)>0);
  assert.equal(step(false),0);
  assert.ok(!frog.root.visible);
  for(const [speed,jump] of [[6,0],[0,.01]]){
    for(let i=0;i<Math.ceil(.35*fps);i++)step(true);
    form.update(1/fps,false,0,0,speed,jump,0);
    for(let i=2;i<Math.ceil(.15*fps);i++)assert.ok(step(false)>0);
    assert.equal(step(false),0);
  }
});

test('近景笑脸曲面无无效法线，虹膜与手套不污染共享网格',async()=>{
  const {root}=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  for(const name of ['LaughMouth','Teeth','Tongue']){
    const {position,normal,color}=root.getObjectByName(name).geometry.attributes;
    assert.ok(position.count>700 && color.count===position.count);
    for(let i=0;i<normal.count;i++){
      assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-5);
    }
  }
  const [rim,iris]=root.getObjectByName('EyeL').children;
  const [palm,finger]=root.getObjectByName('HandR').children;
  assert.ok(iris.geometry.attributes.color && finger.geometry.attributes.color);
  assert.notEqual(iris.geometry,rim.geometry);
  assert.notEqual(finger.geometry,palm.geometry);
});
