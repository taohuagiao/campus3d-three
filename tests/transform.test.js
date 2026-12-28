import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Box3 } from 'three';
import { loadFrog } from '../src/baby.js';
import { createTransform } from '../src/transform.js';

for(const fps of [30,60,120])test(`${fps} FPS 下落地、口型联动、反向过渡与复位`, async()=>{
  const frog=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  const root=new Group(),form=createTransform(root,frog);
  const step=(held,volume=0)=>form.update(1/fps,held,0,0,0,0,volume);
  for(let i=1;i<Math.ceil(.85*fps);i++)assert.ok(step(true)<1);
  assert.equal(step(true),1);
  assert.ok(Math.abs(new Box3().setFromObject(frog.root,true).min.y)<.01);
  const mouth=root.getObjectByName('Mouth');
  const quiet=mouth.scale.y;
  step(true,1);assert.ok(mouth.scale.y>quiet);
  for(let i=0;i<.3*fps;i++)step(false);
  assert.ok(Math.abs(form.progress-.5)<1e-6);
  const y=frog.root.position.y;
  assert.ok(y>.25 && y===root.getObjectByName('小芽 · 校服同学').position.y);
  for(let i=0;i<.3*fps;i++)step(false);
  assert.equal(form.progress,0);
  assert.ok(!frog.root.visible);
});
