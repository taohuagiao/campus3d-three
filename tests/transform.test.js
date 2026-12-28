import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Box3 } from 'three';
import { loadFrog, loadPink } from '../src/baby.js';
import { createTransform } from '../src/transform.js';

for(const fps of [30,60,120])test(`${fps} FPS 下落地、捧腹换气、反向过渡与复位`, async()=>{
  const frog=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  const root=new Group(),form=createTransform(root,frog);
  form.select('frog');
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
  assert.ok(frog.root.position.y===0 && !node('奶龙').visible);
  for(let i=half+1;i<Math.ceil(.25*fps);i++)assert.ok(step(false)>0);
  assert.equal(step(false),0);
  assert.ok(frog.root.visible && !node('Laugh').visible);
  for(const [speed,jump] of [[6,0],[0,.01]]){
    for(let i=0;i<Math.ceil(.35*fps);i++)step(true);
    form.update(1/fps,false,0,0,speed,jump,0);
    for(let i=2;i<Math.ceil(.15*fps);i++)assert.ok(step(false)>0);
    assert.equal(step(false),0);
  }
});

test('两种角色共用笑口、牙齿、舌头和换气节奏',async()=>{
  const {root}=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  const pink=await loadPink(readFileSync('public/models/pink.glb').buffer);
  for(const name of ['LaughMouth','Teeth','Tongue']){
    const {position,normal}=root.getObjectByName(name).geometry.attributes;
    const other=pink.root.getObjectByName(name).geometry.attributes.position;
    assert.ok(position.count>700 && other.count===position.count);
    for(let i=0;i<position.count;i++){
      assert.equal(position.getX(i),other.getX(i));
      assert.equal(position.getY(i),other.getY(i));
      assert.ok(Number.isFinite(other.getZ(i)));
    }
    for(let i=0;i<normal.count;i++){
      assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-5);
    }
  }
  const frog=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  for(const actor of [frog,pink]){
    const node=name=>actor.root.getObjectByName(name);
    for(const time of [2.08,3.6,4.5,9.83]){
      actor.pose(time);
      assert.ok(node('Laugh').visible);
      assert.equal(node('LidR').visible,time!==3.6);
      assert.equal(node('LidL').visible,time!==3.6);
      assert.equal(node('Tongue').morphTargetInfluences[0],0);
    }
    actor.walk(0,0);
    assert.ok(!node('Laugh').visible);
  }
});

test('卡点起势在跳转后分掌握拳，退出时清除位移和脚踝旋转',async()=>{
  const frog=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  const node=name=>frog.root.getObjectByName(name);
  const relaxed=node('HandL').position.clone();
  frog.stance.play(1);
  assert.ok(node('Laugh').visible && node('Body').rotation.x>.5);
  frog.stance.play(5.89);
  assert.ok(frog.root.position.y>.1);
  frog.stance.play(7);
  assert.ok(!node('Laugh').visible);
  assert.ok(Math.abs(frog.root.rotation.y+Math.PI/4)<1e-6);
  assert.ok(node('HandL').children[1].rotation.x<-.9);
  frog.stance.reset();
  frog.walk(0,0);
  assert.equal(frog.root.position.length(),0);
  assert.equal(node('AnkleL').rotation.z,0);
  assert.ok(node('HandL').position.equals(relaxed));
  assert.equal(node('HandL').scale.y,1);
});

test('大笑松开时从当前姿势平顺恢复，手腕和身体不跳帧',async()=>{
  const frog=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  const form=createTransform(new Group(),frog);
  form.select('frog');
  const body=frog.root.getObjectByName('Body'),hand=frog.root.getObjectByName('HandL');
  form.update(.35,true,0,0,0,0,2.08);
  let lastAngle=body.rotation.x;
  const lastHand=hand.position.clone();
  for(let i=0;i<15;i++){
    form.update(1/60,false,0,0,0,0,null);
    assert.ok(Math.abs(lastAngle-body.rotation.x)<.07);
    assert.ok(lastHand.distanceTo(hand.position)<.03);
    assert.equal(frog.root.position.y,0);
    lastAngle=body.rotation.x;
    lastHand.copy(hand.position);
  }
  assert.equal(form.progress,0);
  assert.ok(Math.abs(body.rotation.x)<.001);
});

test('大笑第一帧切换为奶蛙，松开即恢复原角色且不改变选择',async()=>{
  const frog=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  const root=new Group(),form=createTransform(root,frog);
  const extra={root:new Group(),walk(...args){assert.equal(args[4]??0,0)}};
  form.add('extra',extra);
  const tomori=root.getObjectByName('高松灯');
  for(const [id,selected] of [['tomori',tomori],['extra',extra.root]]){
    form.select(id);
    assert.ok(selected.visible && !frog.root.visible);
    form.update(1/60,true,0,0,0,0,null);
    assert.ok(frog.root.visible && !selected.visible);
    form.update(.35,true,0,0,0,0,2.08);
    assert.ok(frog.root.getObjectByName('Laugh').visible);
    assert.equal(form.avatar,id);
    form.update(1/60,false,0,0,0,0,null);
    assert.ok(selected.visible && !frog.root.visible);
    assert.equal(form.avatar,id);
  }
});


test('奶粉按住大笑、松开和移动打断均不切换奶蛙',async()=>{
  const frog=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  const pink=await loadPink(readFileSync('public/models/pink.glb').buffer);
  const form=createTransform(new Group(),frog);
  form.add('pink',pink);
  form.select('pink');
  const body=pink.root.getObjectByName('Body');
  for(const speed of [0,6]){
    for(let i=0;i<45;i++){
      form.update(1/60,i<25,0,0,i<25?0:speed,0,2.08);
      assert.ok(pink.root.visible && !frog.root.visible);
      assert.equal(form.avatar,'pink');
      if(i===24)assert.ok(body.rotation.x>.45);
    }
    assert.equal(form.progress,0);
    assert.ok(Math.abs(body.rotation.x)<.01);
  }
});

test('原角色叫声、大笑及松开不触发光效，临时变身及回变仍有光效',async()=>{
  const root=new Group();
  const form=createTransform(root,await loadFrog(readFileSync('public/models/frog.glb').buffer));
  form.add('pink',await loadPink(readFileSync('public/models/pink.glb').buffer));
  const fx=root.children.find(group=>group.children.some(item=>item.isSprite));
  for(const id of ['tomori','frog','pink','goofy','dragon']){
    form.select(id);
    for(const held of [true,true,false]){
      form.update(.18,held,0,0,0,0,null);
      assert.equal(fx.visible,id==='tomori',id);
    }
    form.update(.25,false,0,0,0,0,null);
    assert.equal(fx.visible,false);
  }
});
