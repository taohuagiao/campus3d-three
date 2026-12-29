import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Vector3} from 'three';
import {buildTomori} from '../src/tomori.js';
import {companions,loadCompanion} from '../src/companions.js';
import {loadFrog,FROG_SCALE} from '../src/baby.js';

function bounds(root){
  root.updateMatrixWorld(true);
  const box=new Box3().setFromObject(root,true);
  return box.getSize(new Vector3());
}

test('高松灯的发顶、翅尖和企鹅躯干符合三视图，动作复位不漂移',()=>{
  const {root,pose}=buildTomori();
  const size=bounds(root).multiplyScalar(160);
  assert.ok(Math.abs(size.y-234)<3);
  assert.ok(Math.abs(size.x-124)<4);
  assert.ok(Math.abs(size.z-86)<6);
  const bob=root.getObjectByName('Bob');
  assert.ok(bob.geometry.attributes.position.count>12000);
  const home=bob.matrixWorld.clone();
  pose(1,1.1,{pace:1,run:1},.23);
  root.updateMatrixWorld(true);
  assert.ok(!home.equals(bob.matrixWorld));
  pose(0,0);
  root.updateMatrixWorld(true);
  assert.ok(home.equals(bob.matrixWorld));
});

test('奶蛙保留原版 GLB 体型和五官，跑跳、大笑、起势后回到原站姿',async()=>{
  const {root,walk,pose,stance}=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  walk(0,0);
  const size=bounds(root);
  const pixels=353/root.children[0].scale.x;
  assert.equal(FROG_SCALE,1.5);
  const base=size.clone().divideScalar(FROG_SCALE);
  assert.ok(Math.abs(base.y*pixels-353)<4);
  assert.ok(Math.abs(base.x*pixels-214)<5);
  const {position,normal}=root.getObjectByName('Silhouette').geometry.attributes;
  assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
  const {characterScene}=await import('../src/character-glb.js');
  const original=await characterScene('',readFileSync('public/models/frog.glb').buffer);
  const raw=original.getObjectByName('Silhouette');
  assert.deepEqual(position.array,raw.geometry.attributes.position.array);
  assert.deepEqual(root.getObjectByName('Silhouette').geometry.attributes.color.array,raw.geometry.attributes.color.array);
  assert.equal(root.getObjectByName('Silhouette').material.roughness,raw.material.roughness);
  assert.ok(root.getObjectByName('EyeL') && root.getObjectByName('Mouth'));
  walk(1,1,{pace:1,run:1},.3);
  pose(2);
  stance.play(7);
  stance.reset();
  walk(0,0);
  assert.ok(size.distanceTo(bounds(root))<1e-5);
});

test('步行支撑脚贴地，摆动脚抬起，左右半周期交换',async()=>{
  const frog=await loadFrog(readFileSync('public/models/frog.glb').buffer);
  const ankle=id=>frog.root.getObjectByName('Ankle'+id).getWorldPosition(new Vector3()).y;
  frog.walk(0,0);
  const ground=ankle('L');
  for(const phase of [0,Math.PI]){
    frog.walk(phase,phase,{pace:1});
    const support=phase?'L':'R',swing=phase?'R':'L';
    assert.ok(Math.abs(ankle(support)-ground)<.001);
    assert.ok(ankle(swing)>ground+.035);
  }
});

for(const [id,{name,height}] of Object.entries(companions)){
  test(name+' 加载后脚底贴地，移动和大笑有动作，复位无漂移',async()=>{
    const {root,walk}=await loadCompanion(id,readFileSync('public/models/'+id+'.glb').buffer);
    const home=bounds(root);
    assert.ok(Math.abs(home.y-height)<.012);
    assert.ok(Math.abs(new Box3().setFromObject(root,true).min.y)<.012);
    for(const frame of [[1,1,{pace:1,run:1}],[2,0,{},.46],[3,0,{},0,1,1.2]]){
      walk(...frame);
      const size=bounds(root);
      assert.ok(size.toArray().every(Number.isFinite));
      assert.ok(size.distanceTo(home)>.001);
    }
    walk(0,0);
    assert.ok(bounds(root).distanceTo(home)<1e-5);
  });
}

test('奶蛙和奶粉起势时只有跳转阶段离地，落地后脚掌贴地',async()=>{
  for(const id of ['frog','pink']){
    const bytes=readFileSync('public/models/'+id+'.glb').buffer;
    const actor=id==='frog'?await loadFrog(bytes):await loadCompanion(id,bytes);
    const bottom=t=>{
      actor.stance.play(t);
      actor.root.updateMatrixWorld(true);
      return new Box3().setFromObject(actor.root,true).min.y;
    };
    for(const t of [0,1,5.6,6.3,7])assert.ok(Math.abs(bottom(t))<.002,id+' '+t);
    assert.ok(bottom(5.88)>.11);
    actor.stance.reset();
    actor.walk(0,0);
    assert.ok(actor.root.position.length()<1e-6);
  }
});

test('起势：胸前收拳，掌向前上方，落地到收势前脚踝不滑动',async()=>{
  for(const id of ['frog','pink']){
    const bytes=readFileSync(`public/models/${id}.glb`).buffer;
    const actor=id==='frog'?await loadFrog(bytes):await loadCompanion(id,bytes);
    const point=name=>actor.root.getObjectByName(name).getWorldPosition(new Vector3());
    const ankles=()=>['L','R'].map(side=>point('Ankle'+side));
    actor.stance.play(6.05);
    const support=ankles();
    actor.stance.play(6);
    assert.ok(point("HandR").y>point("HandL").y,id+" 6s");
    for(const t of [6.12,6.4,7,8.36,9.75,10.4]){
      actor.stance.play(t);
      ankles().forEach((p,i)=>assert.ok(p.distanceTo(support[i])<1e-5,id+' '+t));
      if(t<6.4)continue;
      const palm=point('HandR'),fist=point('HandL');
      assert.ok(palm.y>fist.y+.1 && palm.x<fist.x-.28,id);
      const local=actor.root.getObjectByName('Body');
      assert.ok(local.worldToLocal(palm).z>local.worldToLocal(point('ShoulderR')).z+.14);
    }
  }
});
