import {link as diningLink,stairs as diningStairs} from '../src/dining-plan.js';
import { registerCampus, pixelToLonLat, lonLatToPixel, libraryDoor, canteenDoor } from '../src/survey.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildCampus, collides, getBaseRing } from '../src/campus.js';
import { ringToLocal, polygonRings } from '../src/geo.js';
import { loadTerrain } from '../src/terrain.js';
import { arrival, tour, panorama } from '../src/visits.js';

const geo=registerCampus(JSON.parse(readFileSync('public/data/campus.geojson')));
const urlFor = path => 'data:application/octet-stream;base64,'+readFileSync('public/data/'+path).toString('base64');
const terrain=await loadTerrain({metaUrl:urlFor('terrain.json'),binUrl:urlFor('terrain.bin')});
terrain.setBaseRing(ringToLocal(getBaseRing(geo)));
terrain.setFootprints(geo.features.filter(f=>f.properties.kind==='building').flatMap(f=>polygonRings(f.geometry).map(r=>r.map(ringToLocal))));
const context = new Proxy({}, {get:()=>()=>context});
globalThis.document={createElement:()=>({getContext:()=>context})};
const campus=buildCampus(geo,terrain);
delete globalThis.document;

test('44 个地点均有可行走的落点',()=>{
  assert.equal(campus.itemMap.size,44);
  for (const item of campus.items) {
    const [x,z]=arrival(item,campus.obstacles);
    assert.ok(!collides(campus.obstacles,x,z),item.name);
    assert.ok(Number.isFinite(campus.floorAt(x,z)),item.name);
  }
});
test('导览节点与实景索引均有效',()=>{
  for (const id of tour) {
    const item=campus.itemMap.get(id);
    assert.ok(item);
    assert.notEqual(panorama(item).url,panorama().url);
  }
});
test('图书馆台阶逐步上升，外廊下可通行，湖面不可通行',()=>{
  let previous=0;
  for(let z=libraryDoor.z+18.6;z>libraryDoor.z;z-=0.2){
    const y=campus.floorAt(libraryDoor.x,z);
    assert.ok(y>=previous&&y-previous<=0.4);
    previous=y;
  }
  assert.ok(previous>4.4);
  assert.ok(campus.floorAt(canteenDoor.x-.2,canteenDoor.z)>4);
  assert.equal(collides(campus.obstacles,-224,-114),false);
  assert.equal(collides(campus.obstacles,-168,85),true);
});
test('顶点、纹理坐标和实例变换均为有限值',()=>{
  const bounds=new THREE.Box3().setFromObject(campus.group);
  assert.ok(!bounds.isEmpty());
  campus.group.traverse(obj=>{
    if(!obj.isMesh)return;
    for(const attr of Object.values(obj.geometry.attributes))assert.ok(attr.array.every(Number.isFinite));
    if(obj.isInstancedMesh)assert.ok(obj.instanceMatrix.array.every(Number.isFinite));
  });
});

import { TourControls } from '../src/controls.js';
import { pointInPolygon,ringBounds } from '../src/geo.js';
import { views } from '../src/visits.js';
import { gate, track, statue, pavilion, eastGate, climb, hillLanding } from '../src/survey.js';

test('卫星坐标往返、实景锚点与地标模型共用位置',()=>{
  for (const [x,y] of [[0,0],[1994,1523],[1120,140],[979,566],[994,915],[1708,356],[1828,774]]) {
    const [u,v]=lonLatToPixel(...pixelToLonLat(x,y));
    assert.ok(Math.hypot(x-u,y-v)<1e-6);
  }
  for(const [id,p] of [[11,gate],[12,eastGate],[8,track],[6,pavilion],[5,statue]]){
    const anchor=campus.itemMap.get('scene-'+id).anchor;
    assert.ok(Math.hypot(anchor.x-p.x,anchor.z-p.z)<0.001);
  }
  const source=JSON.parse(readFileSync('public/data/campus.geojson'));
  assert.deepEqual(geo,registerCampus(source));
  const ground=geo.features.filter(f=>f.properties.kind==='ground').map(f=>f.properties.id);
  assert.equal(ground.length,185);
  assert.ok(ground.includes("survey-canteen-parking"));
  assert.deepEqual(ground.filter(id=>id.startsWith('survey-gate-yard')).sort(),
    ['survey-gate-yard-1','survey-gate-yard1']);
  assert.deepEqual(ground.filter(id=>id.startsWith('survey-gate-bed')).sort(),
    ['survey-gate-bed-1-195','survey-gate-bed1-193','survey-gate-bed1-240.5']);
  assert.equal(new Set(geo.features.map(f=>f.properties.id)).size,geo.features.length);
});

function orient([x,y],[u,v],[a,b]){return (u-x)*(b-y)-(v-y)*(a-x)}
function crosses(a,b,c,d){
  return orient(a,b,c)*orient(a,b,d)<-1e-6 && orient(c,d,a)*orient(c,d,b)<-1e-6;
}
const polygons=geo.features.flatMap(f=>polygonRings(f.geometry).map(p=>({rings:p.map(ringToLocal),...f.properties})));
test('轮廓均闭合且边界不自交',()=>{
  for(const f of polygons)for(const ring of f.rings){
    assert.deepEqual(ring[0],ring.at(-1));
    for(let i=1;i<ring.length;i++)for(let j=i+2;j<ring.length;j++){
      assert.ok(!crosses(ring[i-1],ring[i],ring[j-1],ring[j]),f.name);
    }
  }
});

const routes=polygons.filter(p=>['road','path','slope'].includes(p.groundType));
function intersects(p,q){
  const [a]=p.rings, [b]=q.rings;
  return a.some(v=>pointInPolygon(...v,q.rings)) ||
    b.some(v=>pointInPolygon(...v,p.rings)) ||
    a.some((v,i)=>i&&b.some((w,j)=>j&&crosses(v,a[i-1],w,b[j-1])));
}
test('校道、步道和山径位于校界内，不穿楼、不入水',()=>{
  const base=polygons.find(p=>p.groundType==='base');
  const obstacles=polygons.filter(p=>p.kind==='building'||p.groundType==='water');
  const conflicts=[];
  for(const route of routes){
    if(!route.offCampus && !route.rings[0].every(v=>pointInPolygon(...v,base.rings)))conflicts.push(route.name+' / 校界');
    for(const obj of obstacles)if(intersects(route,obj))conflicts.push(route.name+' / '+obj.name);
  }
  assert.deepEqual(conflicts,[]);
});

test('从北门可沿铺装路网到达全部路段，包括山脚花园步道',()=>{
  const pending=new Set([...routes,...polygons.filter(p=>['plaza','apron'].includes(p.groundType)||p.id==='survey-power-steps')]);
  const start=routes.find(p=>p.id==='ground-2');
  const queue=[start];
  pending.delete(start);
  for(const p of queue)for(const q of pending){
    if(intersects(p,q)){
      pending.delete(q);
      queue.push(q);
    }
  }
  assert.deepEqual([...pending].map(p=>p.id),[]);
});

test('山腰红砖路接四教，绕开智慧广场，三角岔口和山脚支路连通',()=>{
  const link=(a,b)=>intersects(...[a,b].map(id=>polygons.find(p=>p.id===id)));
  for(const id of ['ground-60','ground-61','ground-62','ground-63','ground-64','survey-lower'])
    assert.ok(!link('survey-ridge',id),id);
  for(const id of ['teach','summit','summit-fork','meadow','power-stone','power-ridge'])
    assert.ok(link('survey-ridge','survey-'+id),id);
  assert.ok(link('survey-summit','survey-summit-fork'));
  assert.ok(link('survey-summit-library','ground-70'));
  for(const id of ['lower-fork','lower-link','class-link'])assert.ok(link('survey-lower','survey-'+id),id);
});

test('山路中心线沿途可通行，亭基除外',()=>{
  for(const p of routes.filter(p=>p.id.startsWith('survey-') && p.groundType==='slope' && !/circle|pad/.test(p.id))){
    const [r]=p.rings,n=(r.length-1)/2;
    const mid=r.slice(0,n).map(([x,z],i)=>new THREE.Vector2((x+r[2*n-1-i][0])/2,(z+r[2*n-1-i][1])/2));
    for(let i=1;i<n;i++){
      const a=mid[i-1],b=mid[i],steps=Math.ceil(a.distanceTo(b)/.25);
      for(let j=0;j<=steps;j++){
        const {x,y:z}=a.clone().lerp(b,j/steps);
        if(Math.hypot(x-pavilion.x,z-pavilion.z)<6.2)continue;
        assert.ok(!collides(campus.obstacles,x,z,.75),`${p.id} ${x},${z}`);
      }
    }
  }
});

test('实景图中的场景编号与南校区全景索引相符',async t=>{
  const {existsSync}=await import('node:fs');
  const file='reference/pano-720yun/scenes.json';
  if(!existsSync(file))return t.skip('本地全景索引未随软件包分发');
  const source=JSON.parse(readFileSync(file));
  for(const item of campus.items){
    const id=new URL(panorama(item).url).searchParams.get('scene_id');
    assert.ok(source.some(p=>p.scene_id===id && p.group.startsWith('南校区')),item.name);
  }
});

test('真实 OrbitControls 依次飞入六个机位，切换步行、飞行后复位',()=>{
  const events=new EventTarget();
  const canvas=Object.assign(new EventTarget(),{style:{},getRootNode:()=>events});
  const camera=new THREE.PerspectiveCamera(42,16/9,0.12,14000);
  globalThis.document=events;
  globalThis.window=events;
  try{
    const c=new TourControls(camera,canvas,{terrain,baseRingLocal:terrain.baseRingLocal,interactiveMeshes:campus.interactiveMeshes,obstacles:campus.obstacles,floorAt:campus.floorAt});
    for(const item of campus.items) assert.ok(c.bounds.walkable(...arrival(item,campus.obstacles)),item.id);
    const tick=()=>{for(let i=0;i<90;i++)c.update(1/60)};
    for(const id of tour){
      const item=campus.itemMap.get(id);
      c.focusItem(item);
      tick();
      assert.ok(camera.position.distanceTo(new THREE.Vector3(...views[id][0]))<0.01,id);
      assert.ok(!c.flight && c.orbit.enabled);
      c.setMode('walk');
      c.walkTo(item);
      tick();
      assert.ok(!collides(campus.obstacles,camera.position.x,camera.position.z));
      const y=camera.position.y;
      c.setMode('fly');
      c.keys.add('KeyE');
      tick();
      assert.ok(camera.position.y>y);
    }
    c.focusHome();tick();
    assert.ok(camera.position.distanceTo(c.home.position)<0.01);
    c.orbit.dispose();
  }finally{
    delete globalThis.document;
    delete globalThis.window;
  }
});

import { createWalker,bindWalker } from '../src/walker.js';
import { loadFrog } from '../src/baby.js';
const frogBytes=readFileSync('public/models/frog.glb').buffer;
import { laughAudio } from '../src/laughter.js';

test('步行视角跟随角色，大笑时保持原落点与朝向，松开和飞行结束动作',async ()=>{
  const camera=new THREE.PerspectiveCamera(62,16/9,.12,14000);
  const controls={camera,mode:'walk',keys:new Set(),onGround:true,joystick:{x:0,y:0},
    pitch:.05,yaw:Math.PI,obstacles:campus.obstacles,groundHeightAt:campus.floorAt,jumpOffset:0};
  const actions=[];
  const w=createWalker(controls,await loadFrog(frogBytes),{start:()=>actions.push('play'),stop:()=>actions.push('stop')});
  for(const item of campus.items){
    const [x,z]=arrival(item,campus.obstacles);
    camera.position.set(x,campus.floorAt(x,z)+1.7,z);
    const eye=camera.position.clone();
    const active=w.update(.016);
    assert.notEqual(active,camera);
    assert.ok(!collides(campus.obstacles,active.position.x,active.position.z,.1),item.name);
    assert.ok(camera.position.equals(eye));
  }
  const initial=camera.position.clone();
  const heading=w.root.rotation.y;
  for(const id of ['frog','dragon']){
    const before=w.update(1/60).clone();
    await w.selectAvatar(id);
    for(let i=0;i<100;i++){
      const lens=w.update(1/60);
      assert.ok(lens.position.distanceTo(before.position)<1e-5);
      assert.ok(lens.quaternion.angleTo(before.quaternion)<1e-5);
    }
    assert.equal(w.avatar,id);
    assert.equal(w.root.getObjectByName('奶蛙').parent.visible,id==='frog');
    assert.equal(w.root.rotation.y,heading);
    assert.ok(camera.position.equals(initial));
  }
  const baby=w.root.getObjectByName('奶蛙').parent;
  const dragon=w.root.getObjectByName('奶龙');
  assert.ok(dragon.visible && !baby.visible);
  await w.selectAvatar('frog');
  for(let i=0;i<100;i++)w.update(1/60);
  w.begin();w.begin();
  for(let i=0;i<11;i++)w.update(1/60);
  assert.ok(!dragon.visible && baby.visible && baby.position.y===0);
  assert.deepEqual(actions,[]);
  assert.equal(w.avatar,'frog');
  w.end();w.update(.001);
  assert.ok(baby.visible && !dragon.visible);
  w.begin();
  for(let i=0;i<32;i++)w.update(1/60);
  assert.deepEqual(actions,['play']);
  assert.ok(!dragon.visible && baby.visible && baby.getObjectByName('Laugh').visible);
  assert.ok(w.laughing);
  assert.equal(w.root.rotation.y,heading);
  assert.ok(camera.position.equals(initial));
  w.end();
  w.update(.016);
  assert.ok(!w.laughing);
  assert.deepEqual(actions,['play','stop']);
  for(let i=0;i<16;i++){camera.position.x+=.04;w.update(1/60)}
  assert.ok(baby.visible && !dragon.visible);
  w.begin();w.end();
  assert.ok(baby.visible && !dragon.visible);
  w.begin();
  controls.onGround=false;
  controls.jumpOffset=.24;
  w.end();w.update(.016);
  assert.ok(!w.laughing);
  controls.onGround=true;
  controls.jumpOffset=0;
  w.toggleView();
  assert.equal(w.update(.016),camera);
  assert.ok(!w.root.visible);
  w.begin();
  assert.notEqual(w.update(.016),camera);
  controls.mode='fly';
  assert.equal(w.update(.016),camera);
  assert.ok(!w.root.visible && !w.laughing);
  assert.deepEqual(actions,['play','stop']);
});

test('第三人称自由环视，停止、变身、换角度观察和回变都不自动转向',async ()=>{
  const camera=new THREE.PerspectiveCamera(62,16/9,.12,14000);
  camera.position.set(0,1.7,0);
  const controls={camera,mode:'walk',keys:new Set(),onGround:true,joystick:{x:0,y:0},
    pitch:.33,yaw:0,obstacles:[],groundHeightAt:()=>0,jumpOffset:0};
  const w=createWalker(controls,await loadFrog(frogBytes),{start(){},stop(){}});
  await w.selectAvatar('frog');
  const tick=()=>w.update(1/60);
  tick();
  for(let i=0;i<40;i++){camera.position.x+=.05;tick()}
  const heading=w.root.rotation.y;
  assert.ok(Math.abs(heading-Math.PI/2)<.001);
  controls.yaw=-.8;
  const before=tick().quaternion.clone();
  const check=(frames,angle)=>{
    for(let i=0;i<frames;i++){
      const lens=tick();
      assert.equal(w.root.rotation.y,heading);
      assert.ok(lens.quaternion.angleTo(angle)<1e-6);
    }
  };
  check(30,before);
  w.begin();check(60,before);
  controls.yaw=1.2;
  const side=tick().quaternion.clone();
  assert.ok(side.angleTo(before)>1);
  check(30,side);
  w.end();check(50,side);
  camera.position.z-=.1;
  assert.notEqual(tick(),camera);
  assert.notEqual(w.root.rotation.y,heading);
  assert.equal(controls.yaw,1.2);
});

test('按住 E 或触屏按钮触发，松开、失焦与切后台停止，输入框和飞行模式禁用',async ()=>{
  const button=()=>Object.assign(new EventTarget(),{setAttribute(){},setPointerCapture(){},closest(){return null}});
  const doc=button(),win=button(),laugh=button(),sound=button(),dialog=button();
  doc.querySelector=key=>({'#laugh':laugh,'#laugh-sound':sound,'#survey':dialog}[key]||button());
  doc.body={classList:{toggle(){}}};
  globalThis.document=doc;globalThis.window=win;
  try{
    const controls={camera:new THREE.PerspectiveCamera(),mode:'walk',keys:new Set(),onGround:true,
      joystick:{x:0,y:0},pitch:0,yaw:0,obstacles:[],groundHeightAt:()=>0,jumpOffset:0};
    let playing=false;
    const walker=createWalker(controls,await loadFrog(frogBytes),{start(){playing=true},stop(){playing=false}});
    const update=bindWalker(walker,controls);
    await walker.selectAvatar('frog');
    const key=type=>doc.dispatchEvent(Object.assign(new Event(type),{code:'KeyE'}));
    const tap={pointerId:2,button:0,preventDefault(){}};
    update(.016);
    const land=()=>{for(let i=0;i<55;i++)update(1/60)};
    key('keydown');assert.ok(!playing);land();assert.ok(playing);
    key('keyup');assert.ok(!playing);land();
    laugh.onpointerdown(tap);land();assert.ok(playing);
    laugh.onlostpointercapture(tap);assert.ok(!playing);
    laugh.onpointerdown(tap);win.dispatchEvent(new Event('blur'));assert.ok(!playing);
    key('keydown');doc.dispatchEvent(new Event('visibilitychange'));assert.ok(!playing);
    sound.onclick();key('keydown');assert.ok(walker.laughing && !playing);
    sound.onclick();assert.ok(playing);
    key('keyup');
    doc.closest=()=>true;key('keydown');assert.ok(!playing);
    doc.closest=()=>null;controls.mode='fly';key('keydown');assert.ok(!playing);
  }finally{delete globalThis.document;delete globalThis.window}
});

test('笑声延迟解码可取消、循环不叠播、读取播放时间',async t=>{
  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original});
  globalThis.fetch=async url=>{assert.equal(url,'./audio/laugh.mp3');return {arrayBuffer:()=>new ArrayBuffer(8)}};
  let plays=0,stops=0;
  let clock=2;
  const audio=laughAudio(()=>({state:'running',get currentTime(){return clock},decodeAudioData:()=>({}),
    createBufferSource:()=>({connect(){},disconnect(){},start(){assert.ok(this.loop);plays++},stop(){stops++}})
  }));
  audio.prepare();const pending=audio.start();audio.stop();await pending;
  assert.equal(plays,0);
  await audio.start();await audio.start();
  assert.equal(plays,1);clock+=3.5;assert.equal(audio.elapsed(),3.5);
  audio.stop();assert.equal(stops,1);assert.equal(audio.elapsed(),null);
  await audio.start();assert.equal(plays,2);
});

import { buildStudies } from '../src/campus.js';

test('独立建筑集包含 19 栋楼和两条连廊，单体构件与浏览版一致',()=>{
  globalThis.document={createElement:()=>({getContext:()=>context})};
  try {
    const models=buildStudies(geo.features);
    const names=new Set(models.children.map(o=>o.name));
    assert.equal(names.size,21);
    for(const [label,n] of [['教学楼',4],['宿舍楼',14]]){
      for(let i=1;i<=n;i++)assert.ok(names.has(i+'号'+label));
    }
    assert.equal([...names].filter(x=>x.includes('连廊')).length,2);
    const layers=name=>models.getObjectByName(name).children.map(o=>o.userData.layer);
    assert.ok(layers('图书馆').includes('入口楼梯'));
    assert.ok(layers('图书馆').includes('玻璃幕墙'));
    assert.ok(layers('4号教学楼').includes('弧形采光窗'));
    assert.ok(layers('11号宿舍楼').includes('护栏与晾杆'));
    const count=o=>o.children.reduce((sum,m)=>sum+(m.isInstancedMesh?m.count:0),0);
    for(const obj of models.children){
      const reference=campus.group.getObjectByName(obj.name);
      assert.equal(count(reference),count(obj),obj.name);
      const box=new THREE.Box3().setFromObject(obj);
      assert.ok(box.max.y>=20 && box.max.y<35,obj.name);
      for(const m of obj.children)if(m.isInstancedMesh){
        const matrix=new THREE.Matrix4();
        for(let i=0;i<m.count;i++){
          m.getMatrixAt(i,matrix);
          assert.ok(matrix.determinant()>0,m.name);
        }
      }
    }
  }finally{delete globalThis.document}
});

import {local} from '../src/survey.js';

test('正门两侧可绕行校名石，过门岗后沿中央车道直达丁字路口',()=>{
  const lane=routes.find(p=>p.id==='ground-2');
  const forecourt=polygons.find(p=>p.id==='ground-65');
  assert.equal(pointInPolygon(gate.x,gate.z,forecourt.rings),false);
  assert.ok(collides(campus.obstacles,gate.x,gate.z));
  for(const side of [-1,1]){
    for(let v=104;v<=165;v++){
      const {x,z}=local(1120+side*29,v);
      assert.ok(pointInPolygon(x,z,forecourt.rings));
      assert.ok(!collides(campus.obstacles,x,z,1.2));
    }
  }
  for(let v=171;v<307;v++){
    const {x,z}=local(1120,v);
    assert.ok(pointInPolygon(x,z,lane.rings));
    assert.ok(!collides(campus.obstacles,x,z,2));
  }
});

import { createStaircase } from '../src/architecture.js';
import { terraceHeight } from '../src/terraces.js';

test('从正门经丁字口到配电房连续上坡，配电房屋顶接近好心亭平台',()=>{
  const via=[[1120,177],[1120,307],[1155,307],[1155,384],[1160,409],[1166,419],[1166,535]];
  let last=0;
  for(let i=1;i<via.length;i++){
    const a=local(...via[i-1]),b=local(...via[i]);
    for(let j=0;j<=100;j++){
      const x=a.x+(b.x-a.x)*j/100,z=a.z+(b.z-a.z)*j/100;
      const y=campus.floorAt(x,z);
      assert.ok(y>=last-.01 && y-last<.4);
      last=y;
    }
  }
  assert.ok(last>10);
  const roof=campus.itemMap.get('building-31').box.max.y;
  const top=campus.group.getObjectByName('好心亭亭子').position.y;
  assert.ok(top>16 && Math.abs(roof-top)<1.5);
});

test('楼基、球场和湖面各自保持水平',()=>{
  for(const p of polygons.filter(p=>p.kind==='building'||['sports','water'].includes(p.groundType))){
    const heights=p.rings[0].map(v=>terraceHeight(...v));
    assert.ok(Math.max(...heights)-Math.min(...heights)<.01,p.name);
  }
});

test('道路和步道网格贴合坡度并高于地表',()=>{
  const stairs=[createStaircase(null,true),createStaircase(null,false)];
  const names=new Set(routes.map(p=>p.name));
  let checked=0;
  for(const mesh of campus.group.children){
    if(!mesh.isMesh || !names.has(mesh.name))continue;
    const pos=mesh.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i)+mesh.position.y;
      assert.ok(y>terrain.heightAtLocal(x,z),mesh.name);
      // Entrance steps locally cover the pavement.
      if(!stairs.some(step=>step(x,z)>0))
        assert.ok(Math.abs(y-campus.floorAt(x,z))<.4,[mesh.name,x,z,y,campus.floorAt(x,z)].join(","));
    }
    checked++;
  }
  assert.ok(checked>=routes.length);
});

import { garden, squareFlights, squareTop } from '../src/survey.js';

test('北门内广场高出沿街人行道约一人半，挡墙封闭、南端封闭',()=>{
  const sidewalk=local(1117,321), wall=local(1117,329);
  const rise=campus.floorAt(garden.x,garden.z)-campus.floorAt(sidewalk.x,sidewalk.z);
  assert.ok(Math.abs(rise-2.5)<.1);
  assert.ok(collides(campus.obstacles,wall.x,wall.z));
  for(let v=334;v<=412;v++){
    const {x,z}=local(1117,v);
    assert.ok(!collides(campus.obstacles,x,z));
    assert.ok(Math.abs(campus.floorAt(x,z)-squareTop)<.05);
  }
});

test('广场两侧踏步可逐级通行并接上同一铺面',()=>{
  for(const {side,inner,outer,count} of squareFlights){
    let last=squareTop;
    for(let i=0;i<count;i++){
      const x=inner+(outer-inner)*(i+.5)/count;
      const y=campus.floorAt(x,garden.z);
      assert.ok(!collides(campus.obstacles,x,garden.z));
      assert.ok((y-last)*side>=-.001 && Math.abs(y-last)<.19);
      last=y;
    }
    const road=campus.floorAt(outer+side*.1,garden.z);
    if(side<0){
      assert.equal(count,15);
      assert.ok(Math.abs(squareTop-road-2.55)<.02,road);
      assert.ok(campus.group.getObjectByName('二食堂侧广场毛石挡墙'));
    }
    assert.ok((road-squareTop)*side>1.3 && Math.abs(road-last)<.19);
  }
});

import { courts, rearSteps } from '../src/survey.js';

function walkHeight(u,v){
  const {x,z}=local(u,v);
  assert.ok(!collides(campus.obstacles,x,z),[u,v].join(','));
  return campus.floorAt(x,z);
}

test('丁字路口后起坡，沿球场下边向左上坡，转过出口后沿宿舍侧下坡',()=>{
  assert.equal(walkHeight(1155,307),walkHeight(1155,315));
  assert.ok(walkHeight(1155,329)>walkHeight(1155,316)+1);
  const up=[[1155,373],[1160,409],[1166,419],[1200,419],[1242,419],[1263,433]];
  for(let i=1;i<up.length;i++)assert.ok(walkHeight(...up[i])>walkHeight(...up[i-1]));
  assert.equal(walkHeight(1264,445),walkHeight(1264,454));
  let last=walkHeight(1264,455);
  for(let v=460;v<=600;v+=5){
    const y=walkHeight(1265,v);
    assert.ok(y<last && last-y<.2);
    last=y;
  }
});

test('3号运动场两层各自水平，十级台阶从两场平台通向四场平台',()=>{
  const low=walkHeight(1213,471), high=walkHeight(1213,530);
  assert.ok(Math.abs(high-low-1.7)<.001);
  assert.equal(high,walkHeight(1213,585));
  for(const x of [1178,1213,1250]){
    let last=low;
    for(let i=0;i<10;i++){
      const y=walkHeight(x,496.3+i*.6);
      assert.ok(Math.abs(y-last-.17)<.001);
      last=y;
    }
    assert.ok(Math.abs(last-high)<.001);
  }
});

test('两块草坡均阻挡横穿，坡脚可沿排水沟通行',()=>{
  for(const x of [1195,1231]){
    const p=local(x,499);
    assert.ok(collides(campus.obstacles,p.x,p.z));
    walkHeight(x,494);
    walkHeight(x,504);
  }
});

test('配电房屋顶中央只有主体一层面，南侧短路恢复绿地',()=>{
  const {x,z}=local(1138,555);
  campus.group.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(new THREE.Vector3(x,50,z),new THREE.Vector3(0,-1,0));
  const hits=ray.intersectObject(campus.group,true);
  assert.equal(hits[0].object.name,'总配电房 · 主体');
  assert.equal(hits.filter(h=>Math.abs(h.point.y-hits[0].point.y)<.01).length,1);
  for(const u of [1138,1146,1156]){
    const p=local(u,578);
    assert.ok(!routes.some(r=>pointInPolygon(p.x,p.z,r.rings)));
  }
});

test('配电房路段两边路缘与中线齐平，渲染网格没有横向凹陷',()=>{
  for(let v=436;v<=635;v++){
    const center=walkHeight(1166,v);
    for(let u=1161.1;u<1171;u+=.7){
      const {x,z}=local(u,v);
      assert.ok(Math.abs(campus.floorAt(x,z)-center)<.01,[u,v].join(','));
    }
  }
  const mesh=campus.group.getObjectByName('宿舍西纵路');
  const positions=mesh.geometry.attributes.position;
  const {z:start}=local(1166,436),{z:end}=local(1166,635);
  let checked=0;
  for(let i=0;i<positions.count;i++){
    const z=positions.getZ(i);
    if(z<start||z>end)continue;
    assert.ok(Math.abs(positions.getY(i)-terraceHeight(local(1166,436).x,z))<.01);
    checked++;
  }
  assert.ok(checked>100);
});

test('配电房侧的实际围网网格仅在低台阶旁断开一次',()=>{
  const mesh=campus.group.getObjectByName('3号运动场绿色菱形围网');
  const p=mesh.geometry.attributes.position;
  const {x}=local(1174,492);
  const wires=[];
  for(let i=0;i<p.count;i+=4){
    if(Math.abs(p.getX(i)-x)<.001 && Math.abs(p.getX(i+2)-x)<.001)
      wires.push([p.getZ(i),p.getZ(i+2)]);
  }
  for(let v=436.25;v<632;v+=.5){
    const {z}=local(1174,v);
    assert.equal(wires.some(([a,b])=>a<=z&&z<=b),v<489||v>495,'v='+v);
  }
});

test('宿舍侧保留角门，配电房侧仅在台阶下方开门，两门均连通校道',()=>{
  assert.ok(campus.group.getObjectByName('3号运动场绿色菱形围网'));
  assert.deepEqual(courts.gates,[[1253,445,1264],[1174,492,1166]]);
  assert.equal(geo.features.filter(f=>f.properties.id.startsWith('survey-court-gate')).length,2);
  for(const [u,v,to] of courts.gates){
    const lower=walkHeight(1178,492);
    for(let i=-3;i<=20;i++){
      const h=walkHeight(u+(to-u)*i/20,v);
      assert.ok(Math.abs(h-lower)<.12,[u,v,i,h,lower].join(','));
    }
  }
  for(let v=492;v<496;v+=.25)walkHeight(1178,v);
  for(let v=445;v<=590;v++)walkHeight(1166,v);
  for(let v=436;v<=632;v++){
    for(const u of [1174,1253]){
      const p=local(u,v);
      const open=courts.gates.some(([x,y])=>u===x && Math.abs(v-y)<3);
      assert.equal(collides(campus.obstacles,p.x,p.z,.1),!open);
    }
  }
  for(const v of [436,632])for(let u=1174;u<=1253;u++){
    const p=local(u,v);
    assert.ok(collides(campus.obstacles,p.x,p.z,.1));
  }
});

import { libraryFloor, libraryCeiling, libraryBlocked } from '../src/library-entry.js';
test('图书馆两跑之间有水平休息平台，下方可从两侧到达双开门',()=>{
  const {x,z}=libraryDoor;
  for(const v of [10.5,11,12.25,13.2])assert.equal(libraryFloor(x,z+v),2.45);
  for(const v of [1.8,3,4.98])assert.equal(libraryFloor(x,z+v),4.7);
  for(const side of [-1,1]){
    for(let k=0;k<=150;k++){
      const px=x+side*(15-k*.1);
      assert.ok(!libraryBlocked(px,z+6.6,.29));
      assert.ok(!collides(campus.obstacles,px,z+6.6,.55));
      assert.ok(campus.floorAt(px,z+6.6,.29)<.5);
    }
    assert.ok(libraryBlocked(x+side*5.42,z+4.68,.29));
  }
  assert.equal(campus.floorAt(x,z+3,.29),.29);
  assert.ok(libraryCeiling(x,z+3,.29)>4);
  assert.ok(libraryBlocked(x,z+1.29,.29));
  assert.ok(!libraryBlocked(x,z+2,.29));
  assert.ok(libraryBlocked(x+8.05,z+11.5,2.45));
});

test('总览进入漫游时跟随镜头与过渡终点一致',async ()=>{
  const events=new EventTarget();
  const canvas=Object.assign(new EventTarget(),{style:{},getRootNode:()=>events});
  const camera=new THREE.PerspectiveCamera(62,16/9,.12,14000);
  globalThis.document=events;
  globalThis.window=events;
  try{
    const c=new TourControls(camera,canvas,{terrain,obstacles:campus.obstacles,floorAt:campus.floorAt});
    const walker=createWalker(c,await loadFrog(frogBytes));
    c.setMode('walk');
    const end=c.transition.to;
    let lens;
    for(let i=0;i<100 && c.transitioning;i++){
      c.update(1/60);
      lens=walker.update(1/60);
    }
    assert.ok(!c.transitioning);
    assert.ok(lens.position.distanceTo(end.position)<1e-5);
    assert.ok(lens.quaternion.angleTo(end.quaternion)<1e-5);
    assert.equal(lens.fov,end.fov);
    // A drag can arrive between the last rendered frame and the mode click.
    c.yaw+=.25;
    c.setMode("overview");
    c.update(0);
    const start=walker.update(0);
    assert.ok(start.position.distanceTo(lens.position)<1e-5);
    assert.ok(start.quaternion.angleTo(lens.quaternion)<1e-5);
    assert.equal(start.fov,lens.fov);
  }finally{delete globalThis.document;delete globalThis.window}
});

test('图书馆侧入时步行与跟随相机保持在梯下，正面上楼可原路返回',async ()=>{
  const events=new EventTarget();
  const canvas=Object.assign(new EventTarget(),{style:{},getRootNode:()=>events});
  const camera=new THREE.PerspectiveCamera(62,16/9,.12,14000);
  const {x,z}=libraryDoor;
  globalThis.document=events;
  globalThis.window=events;
  try{
    const c=new TourControls(camera,canvas,{terrain,obstacles:campus.obstacles,floorAt:campus.floorAt});
    const walker=createWalker(c,await loadFrog(frogBytes));
    c.setMode('walk');
    for(let i=0;i<120;i++)c.update(1/60);
    c.pitch=0;
    camera.position.set(x+15,1.99,z+6.6);
    c.walkState.position.copy(camera.position);c.walkState.yaw=Math.PI/2;
    c.yaw=Math.PI/2;
    c.keys.add('KeyW');
    for(let i=0;i<150;i++){
      c.update(1/60);
      const lens=walker.update(1/60);
      assert.ok(camera.position.y<2.2 && lens.position.y<4.25);
    }
    assert.ok(Math.abs(camera.position.x-x)<.12);
    c.yaw=0;
    for(let i=0;i<62;i++){c.update(1/60);walker.update(1/60)}
    assert.ok(camera.position.z-z>1.5 && camera.position.z-z<1.75);
    assert.ok(Math.abs(camera.position.y-1.99)<.02);
    camera.position.set(x,1.9,z+20);
    for(let i=0;i<177;i++)c.update(1/60);
    assert.ok(Math.abs(camera.position.y-6.4)<.001);
    c.keys.clear();
    c.keys.add('KeyS');
    for(let i=0;i<177;i++)c.update(1/60);
    assert.ok(camera.position.y<2.2);
    c.orbit.dispose();
  }finally{delete globalThis.document;delete globalThis.window}
});

test('从馆后低庭院沿东北角楼梯上到林荫道，两段之间可以转身',()=>{
  const {west,turn,east,wall,head,first,second,bottom,top}=rearSteps;
  const heights=[walkHeight(west-1,739)];
  for(let i=0;i<first;i++)heights.push(walkHeight(west+(turn-west)*(i+.5)/first,739));
  for(let u=turn;u<=east-2;u++)assert.ok(Math.abs(walkHeight(u,739)-heights.at(-1))<.001);
  for(let i=0;i<second;i++)heights.push(walkHeight(1125,wall-(wall-head)*(i+.5)/second));
  for(let i=1;i<heights.length;i++)assert.ok(Math.abs(heights[i]-heights[i-1]-(top-bottom)/(first+second))<.001);
  for(let v=head;v>=717;v--)assert.ok(Math.abs(walkHeight(1125,v)-top)<.04);
  assert.ok(Math.abs(heights.at(-1)-heights[0]-6.1)<.001);
});

test('馆后小道沿北立面保持高位，陡坡、挡墙和扶手不能直接穿过',()=>{
  for(let u=933;u<=1125;u+=3)
    assert.ok(Math.abs(walkHeight(u,717)-6.3)<.01);
  for(const [u,v] of [[1050,736],[1110,742],[1128,733]]){
    const p=local(u,v);
    assert.ok(collides(campus.obstacles,p.x,p.z));
  }
  assert.ok(walkHeight(1070,746)<.3);
  assert.ok(walkHeight(1070,732)-walkHeight(1070,738)>5.5);
});

test('宿舍侧弯道无楼梯或平台，护坡连续且上下道路分别可走',()=>{
  assert.ok(!geo.features.some(f=>['survey-bend-apron','survey-bend-stairs'].includes(f.properties.id)));
  for(const [u,v] of [[1241,641],[1241,645],[1248,645],[1255,642]]){
    const {x,z}=local(u,v);
    assert.ok(collides(campus.obstacles,x,z),[u,v].join(','));
  }
  for(let u=1237;u>=1166;u--)walkHeight(u,636);
  for(let u=1208;u<=1250;u++)assert.ok(Math.abs(walkHeight(u,654)-6.30)<.01);
  for(const [u,v] of [[1253,655],[1262,648],[1265,635]])walkHeight(u,v);
  for(let v=605;v<=640;v++)assert.ok(Math.abs(walkHeight(1265,v)-6.30)<.01);
  for(let v=640;v<649;v++){
    const {x,z}=local(1241,v);
    assert.ok(Math.abs(terraceHeight(x,z)-(11.45-.545*(v-639)))<.02);
  }
  assert.ok(campus.group.getObjectByName('球场下层道路毛石护坡'));
});

test('配电房至南端沿围网笔直，岔路下坡与普通校道共用铺面',()=>{
  const feature=id=>geo.features.find(f=>f.properties.id===id);
  const material=id=>campus.group.getObjectByName(feature(id).properties.name).material;
  assert.equal(feature('survey-power'),undefined);
  for(const id of ['ground-22','ground-74','survey-court-rim','survey-power-ridge'])
    assert.equal(material(id),material('ground-23'));
  const r=feature('ground-22').geometry.coordinates[0].slice(0,-1);
  for(let i=0;i<r.length/2;i++){
    const p=lonLatToPixel(...r[i]),q=lonLatToPixel(...r.at(-1-i));
    const u=(p[0]+q[0])/2,v=(p[1]+q[1])/2;
    if(v>=418 && v<655)assert.ok(Math.abs(u-1166)<.001);
  }
  for(let u=1178;u<=1209;u++){
    const y=walkHeight(u,654);
    for(const v of [651,657])assert.ok(Math.abs(walkHeight(u,v)-y)<.01,[u,v].join(','));
  }
});

test('配电房侧红砖阶梯从下层弯道直上，经平台向右接球场西侧直路',()=>{
  assert.ok(geo.features.some(f=>f.properties.id==='survey-power-steps'));
  let y=walkHeight(1164,657);
  assert.ok(Math.abs(y-6.3)<.01);
  function up(u,v){
    const h=walkHeight(u,v);
    assert.ok(Math.abs(h-y-4.6/27)<.002,[u,v,h,y].join(','));
    y=h;
  }
  for(let i=0;i<17;i++)up(1164,656-10*(i+.5)/17);
  for(let v=645.9;v>644;v-=.2)assert.equal(walkHeight(1164,v),y);
  for(let i=0;i<10;i++)up(1164+2.5*(i+.5)/10,644-6*(i+.5)/10);
  assert.ok(Math.abs(y-walkHeight(1166.5,637))<.001);
  for(let v=638;v<=656;v+=.1)walkHeight(1164+2.5*Math.max(0,(644-v)/6),v);
  for(let i=0;i<=30;i++)assert.ok(Math.abs(walkHeight(1169+i*.3,661-7*i/30)-6.3)<.01);
  const road=campus.group.getObjectByName('宿舍南横步道');
  const pos=road.geometry.attributes.position;
  for(let i=0;i<pos.count;i++)assert.ok(Math.abs(pos.getY(i)-6)<.01,'下层道路须与梯脚齐平');
});

test('广场南端以宣传牌和花池收口，山脚步道不再接入，二饭堂侧可通行',()=>{
  const plaza=polygons.find(p=>p.id==='survey-entry');
  const trail=routes.find(p=>p.id==='survey-lower');
  assert.ok(!intersects(plaza,trail));
  assert.ok(Math.min(...trail.rings[0].map(p=>p[1]))>local(1117,424).z);
  for(let u=1109;u<=1125;u+=.5){
    const p=local(u,417);
    assert.ok(collides(campus.obstacles,p.x,p.z,.15));
  }
  for(let u=1106;u<=1117;u+=.25)assert.ok(Math.abs(walkHeight(u,410)-squareTop)<.05);
  assert.ok(campus.group.getObjectByName('广场社会主义核心价值观宣传牌'));
});

import { plazaPoint } from '../src/wisdom-plaza.js';
import { buildTerrainMesh } from '../src/terrain.js';

test('智慧广场：人行道接最高一级，三条路线向内下行 11 级，再上舞台',()=>{
  const stairs=campus.group.getObjectByName('智慧广场 · 弧形阶梯及舞台');
  const meshes=[stairs,campus.group.getObjectByName('校园基底'),campus.group.getObjectByName('智慧广场'),buildTerrainMesh(terrain,getBaseRing(geo))];
  meshes.forEach(m=>m.updateMatrixWorld(true));
  const ray=new THREE.Raycaster();
  for(const a of [.21,.65,1.10]){
    const sample=r=>{
      const [x,z]=plazaPoint(r,a),floor=campus.floorAt(x,z);
      assert.ok(!collides(campus.obstacles,x,z,.75),[r,a]);
      ray.set(new THREE.Vector3(x,8,z),new THREE.Vector3(0,-1,0));
      const hit=ray.intersectObjects(meshes,false)[0];
      assert.ok(hit && Math.abs(hit.point.y-floor)<.02,[r,a,hit?.object.name,hit?.point.y,floor]);
      return floor;
    };
    const walk=sample(96),upper=sample(93.4);
    assert.ok(Math.abs(walk-upper)<.02);
    let y=upper;
    for(let i=1;i<=11;i++){
      const next=sample(93.4-1.8*i);
      assert.ok(Math.abs(y-next-.16)<.001);
      y=next;
    }
    assert.ok(Math.abs(sample(69)-y-.18)<.001);
    assert.ok(sample(65)<walk-1.5);
  }
  assert.ok(collides(campus.obstacles,...plazaPoint(61.3,.7)));
});

test('智慧广场从人行道步行下场上舞台，沿原路返回，跟随镜头缓冲高差',async()=>{
  const events=new EventTarget();
  const canvas=Object.assign(new EventTarget(),{style:{},getRootNode:()=>events});
  globalThis.document=globalThis.window=events;
  const camera=new THREE.PerspectiveCamera(62,16/9,.12,14000);
  const c=new TourControls(camera,canvas,{terrain,obstacles:campus.obstacles,floorAt:campus.floorAt});
  try{
    const w=createWalker(c,await loadFrog(frogBytes));
    c.setMode('walk');
    for(let i=0;i<120;i++)c.update(1/60);
    const [x,z]=plazaPoint(96,.65);
    camera.position.set(x,campus.floorAt(x,z)+1.7,z);
    c.walkState.position.copy(camera.position);
    c.yaw=.65+Math.PI;c.walkState.yaw=c.yaw;
    let last=w.update(1/60).position.y;
    for(const key of ['KeyW','KeyS']){
      c.keys.add(key);
      for(let i=0;i<290;i++){
        c.update(1/60);
        const lens=w.update(1/60);
        assert.ok(Math.abs(lens.position.y-last)<.09);
        last=lens.position.y;
      }
      if(key==='KeyW')assert.ok(Math.abs(camera.position.y-.27)<.01);
      c.keys.clear();
    }
    assert.ok(Math.hypot(camera.position.x-x,camera.position.z-z)<.01);
  }finally{c.orbit.dispose();delete globalThis.document;delete globalThis.window}
});

test('起势机位不随拖动或腾空改变，停止后恢复漫游朝向、角色和投影',async t=>{
  const original=globalThis.Audio;
  let track;
  globalThis.Audio=class {constructor(){track=this} async play(){this.paused=false} pause(){this.paused=true}};
  t.after(()=>{if(original)globalThis.Audio=original;else delete globalThis.Audio});
  for(const avatar of ['frog','dragon'])for(const aspect of [16/9,390/844]){
    const camera=new THREE.PerspectiveCamera(62,aspect,.12,14000);
    const c={camera,mode:'walk',keys:new Set(),onGround:true,joystick:{x:0,y:0},
      pitch:-.79,yaw:.65,obstacles:[],groundHeightAt:()=>0,jumpOffset:0};
    const w=createWalker(c,await loadFrog(frogBytes));
    const tick=()=>w.update(1/60);
    await w.selectAvatar(avatar);
    for(let i=0;i<90;i++)tick();
    const before=tick().matrixWorld.clone();
    w.toggleClip();
    const fixed=tick().matrixWorld.clone();
    for(const time of [1.04,2.3,5.9,6.12,7.8,10.9]){
      c.pitch=.6;c.yaw=2.9;track.currentTime=time;
      const lens=tick();
      assert.ok(lens.matrixWorld.equals(fixed));
      w.root.updateMatrixWorld(true);
      for(const name of ['HandL','HandR','AnkleL','AnkleR','EyeL']){
        const p=w.root.getObjectByName(name).getWorldPosition(new THREE.Vector3()).project(lens);
        assert.ok(Math.abs(p.x)<.95 && Math.abs(p.y)<.96,`${avatar} ${name} ${time} ${aspect} ${p.x} ${p.y}`);
      }
    }
    if(avatar==='dragon')track.ended=true;
    else w.toggleClip();
    const restored=tick();
    assert.equal(w.avatar,avatar);
    assert.ok(restored.matrixWorld.equals(before));
    assert.ok(restored.projectionMatrix.equals(camera.projectionMatrix));
  }
});

test('奶龙边跑跳边叫，奶蛙大笑暂停键盘与摇杆输入但不清空',async()=>{
  const frog=await loadFrog(frogBytes);
  const events=new EventTarget();
  globalThis.document=globalThis.window=events;
  const camera=new THREE.PerspectiveCamera(62,1,.12,14000);
  const canvas=Object.assign(new EventTarget(),{style:{},getRootNode:()=>events});
  const c=new TourControls(camera,canvas,{terrain:{heightAtLocal:()=>0},floorAt:()=>0,obstacles:[]});
  try{
    c.setMode('walk');
    for(let i=0;i<120;i++)c.update(1/60);
    const calls=[];
    const w=createWalker(c,frog,{start(){calls.push('laugh')},stop(){}},{start(){calls.push('call')},stop(){calls.push('stop')}});
    const tick=()=>{c.update(1/60);return w.update(1/60)};
    tick();
    c.keys.add('KeyW');c.keys.add('ShiftLeft');c.setJoystick(.5,.5);
    for(let i=0;i<2;i++){
      await w.selectAvatar('dragon');
      for(let i=0;i<100;i++)tick();
      const initial=camera.position.clone();
      w.begin();w.begin();
      c.onGround=false;c.verticalVelocity=5;
      for(let i=0;i<60;i++)tick();
      assert.ok(w.laughing && camera.position.distanceTo(initial)>12);
      assert.ok(!frog.root.visible && w.root.getObjectByName('搞怪表情').visible);
      w.end();tick();
      assert.equal(w.root.getObjectByName('搞怪表情').visible,false);
    }
    assert.deepEqual(calls,['call','stop','call','stop']);
    await w.selectAvatar('frog');
    for(let i=0;i<100;i++)tick();
    const initial=camera.position.clone();w.begin();
    for(let i=0;i<30;i++)tick();
    assert.ok(w.laughing && camera.position.equals(initial));
    assert.equal(calls.at(-1),'laugh');
    w.end();tick();assert.ok(camera.position.distanceTo(initial)>.2);
  }finally{c.orbit.dispose();delete globalThis.document;delete globalThis.window}
});

test('校内车道每半米检查纵坡与两侧高差，交叉口只铺一次沥青',()=>{
  const roads=routes.filter(r=>r.groundType==='road' && !r.offCampus);
  const asphalt=geo.features.filter(f=>f.properties.groundType==='road'||f.properties.paving==='road')
    .flatMap(f=>(f.pavement??polygonRings(f.geometry)).map(p=>p.map(ringToLocal)));
  for(const road of roads){
    const r=road.rings[0], n=(r.length-1)/2;
    const edge=(i,side)=>new THREE.Vector2(...r[side?2*n-1-i:i]);
    for(let i=1;i<n;i++){
      const l=edge(i-1,0),r0=edge(i-1,1),a=edge(i,0),b=edge(i,1);
      const count=Math.ceil(Math.max(l.distanceTo(a),r0.distanceTo(b))/.5);
      let last=l.clone().lerp(r0,.5);
      for(let k=1;k<=count;k++){
        const left=l.clone().lerp(a,k/count),right=r0.clone().lerp(b,k/count);
        const p=left.clone().lerp(right,.5), h=v=>terraceHeight(v.x,v.y);
        assert.ok(Math.abs(h(left)-h(right))<.36,road.name+' 横向高差 '+p.toArray());
        assert.ok(Math.abs(h(p)-h(last))<.19*last.distanceTo(p)+.001,road.name+' 纵坡 '+p.toArray());
        if(k!==count)assert.ok(asphalt.filter(poly=>pointInPolygon(p.x,p.y,poly)).length<=1,road.name);
        last=p;
      }
    }
  }
});

test('东湖东侧使用统一沥青，沿湖步道保留，东北斜路和重复小道已移除',()=>{
  const asphalt=campus.group.getObjectByName('东湖东侧校道');
  assert.equal(asphalt.material,campus.group.getObjectByName('南侧主路').material);
  const at=(u,v,list)=>{
    const {x,z}=local(u,v);
    return list.filter(p=>pointInPolygon(x,z,p.rings)).map(p=>p.id);
  };
  assert.deepEqual(at(1130,754,routes),[]);
  assert.deepEqual(at(1176,807,routes),[]);
  assert.deepEqual(at(1213,812,routes),[]);
  assert.deepEqual(at(1190,815,routes),['survey-east-lake-road']);
  assert.deepEqual(at(1158,917,routes),['ground-71']);
  const sidewalks=polygons.filter(p=>p.groundType==='sidewalk');
  for(const [u,v] of [[1182,815],[1198,815],[770.5,1040],[785.5,1040],[1412,550],[1426,550]]){
    assert.ok(at(u,v,sidewalks).length,[u,v].join(','));
    assert.deepEqual(at(u,v,routes),[]);
  }
});

test('教学楼和一饭堂常开，商铺区与主餐厅的连接门双向可走',()=>{
  const {teaching,dining}=campus;
  assert.equal(teaching.plans.length,4);
  for(const area of campus.interiors)area.update(null,0);
  assert.ok(dining.shell.visible && teaching.plans.every(p=>p.shell.visible));
  let x,z,y;
  function walk(u,v){
    const n=Math.ceil(Math.hypot(u-x,v-z)/.16),dx=(u-x)/n,dz=(v-z)/n;
    for(let i=0;i<n;i++){
      x+=dx;z+=dz;
      assert.ok(!collides(campus.obstacles,x,z,.75,y),'碰撞 '+[x,y,z]);
      const h=campus.floorAt(x,z,y);
      assert.ok(Math.abs(h-y)<.32);
      y=h;
    }
  }
  for(const p of teaching.plans){
    [x,z]=arrival(p.item,campus.obstacles);y=campus.floorAt(x,z);
    walk(...p.item.interior.position);
    walk(x,p.mapZ(p.hall+1.7));
    for(const stair of p.stairs){
      const hall=p.mapZ(stair.hall+1.7);
      walk(stair.mid,p.mapZ(p.hall+1.7));walk(x,hall);
      for(const dir of [1,-1])for(let i=1;i<=4;i++){
        walk(stair.mid-dir*1.14,hall);walk(x,p.mapZ(stair.turn-1));
        walk(stair.mid+dir*1.14,z);walk(x,hall);
        assert.ok(Math.abs(y-p.base-(dir===1?i:4-i)*p.H)<.001);
      }
      walk(x,p.mapZ(p.hall+1.7));
    }
  }
  const item=campus.itemMap.get('building-26');
  [x,z]=arrival(item,campus.obstacles);y=campus.floorAt(x,z);
  walk(-339.5,z);walk(x,42);walk(-349.75,42);walk(x,51.1);walk(...item.interior.position);
  walk(-384,51.1);walk(x,diningLink);walk(-370,diningLink);
  walk(-384,diningLink);walk(-370,diningLink);
  for(const x of [-375,-381])for(const side of [-1,1])
    assert.ok(collides(campus.obstacles,x,diningLink+side*2,.34,y));
  for(const {x:start,z:cx} of diningStairs){
    const hall=start+1.05;
    x=hall;z=cx;y=campus.floorAt(x,z);
    const ground=y;
    for(const dir of [1,-1])for(let i=1;i<=2;i++){
      walk(hall,cx+dir*.82);walk(start-4.1,z);walk(x,cx-dir*.82);walk(hall,z);
      assert.ok(Math.abs(y-ground-(dir===1?i:2-i)*13/3)<.001);
    }
  }
  assert.ok(dining.blocked(-334.7,43.32,.34,.115));
  x=-342;z=49;y=campus.floorAt(x,z);
  walk(x,44.5);walk(x,49);
  walk(-334.7,z);walk(x,46.65);
  const ground=y;
  assert.equal(dining.conveyor({x:-339.5,z:44.65},ground),0);
  walk(-336,z);
  for(let j=0;j<380;j++){
    const speed=dining.conveyor({x,z},y);
    if(!speed)break;
    assert.ok(speed<0);
    walk(x+speed/60,z);
  }
  assert.ok(Math.abs(y-ground-13/3)<.001);
  walk(-344.3,z);walk(x,42);
  const third=ground+2*13/3;
  assert.equal(dining.conveyor({x:-339.5,z:46.65},third),0);
  assert.ok(dining.blocked(-339.5,43.3,.34,third));
  assert.equal(dining.floor(-339.5,46.65,third),undefined);
});

test('教学楼七处楼梯，林侧连廊各跨开放，仅结构柱阻挡步行',()=>{
  const {plans,gates}=campus.teaching;
  assert.deepEqual(plans.map(p=>p.stairs.length),[1,2,2,2]);
  const {left,right}=plans[0];
  for(const [i,{z}] of gates.entries()){
    for(let x=left-2;x<right+8;x+=.2){
      assert.ok(!collides(campus.obstacles,x,z,i===2?1.65:.75,0),[x,z].join());
    }
    const start=plans[i].s,span=plans[i+1].n-start;
    const bays=Math.max(1,Math.floor(span/5.2));
    for(let k=0;k<bays;k++){
      const mid=start+(k+.5)*span/bays;
      assert.ok(!collides(campus.obstacles,right,mid,.4,0));
      assert.ok(collides(campus.obstacles,right-.26,start+k*span/bays,.4,0));
    }
  }
});

test('二教北廊与一教相向，庭院西侧全宽通行',()=>{
  const [north,south]=campus.teaching.plans;
  assert.ok(south.item.entrance[1]<south.n);
  const x=north.west+.15;
  for(let z=north.s+1;z<south.n-1;z+=.4)assert.ok(!campus.teaching.blocked(x,z,.4,0));
  for(let u=x-4;u<x+4;u+=.25)
    assert.ok(!collides(campus.obstacles,u,south.n-2.45,.75,0));
});

test('智慧广场西门贯通，三教朝向广场，西侧无围网与残留碰撞',()=>{
  const [,north,south]=campus.teaching.plans;
  const west=north.west+.4;
  assert.ok(south.item.entrance[1]<south.n);
  for(let x=west-4;x<south.left;x+=.3)
    assert.ok(!collides(campus.obstacles,x,-85.06,.75,0),String(x));
  for(const z of [-90,-77])assert.ok(!campus.teaching.blocked(west,z,.4,0));
});

test('热血运动场宿舍门廊接平，停车带平坦，楼间车道可通行',()=>{
  for(let u=1265;u<1285;u++)assert.ok(Math.abs(walkHeight(u,440)-10.05)<.03);
  for(let u=1282;u<1415;u+=2){
    const y=walkHeight(u,473);
    assert.ok(Math.abs(walkHeight(u,470)-y)<.03);
    assert.ok(Math.abs(walkHeight(u,476)-y)<.03);
  }
  const pad=local(1290,482),foot=local(1290,499);
  assert.ok(terraceHeight(pad.x,pad.z)-terraceHeight(foot.x,foot.z)>3);
});

test('图书馆正门接通大厅，绕过花池能进入左右侧廊',()=>{
  const {x,z}=libraryDoor;
  function clear(u,v){
    assert.ok(!collides(campus.obstacles,x+u,z+v,.75,4.7)&&!libraryBlocked(x+u,z+v,4.7),[u,v].join());
    assert.ok(Math.abs(campus.floorAt(x+u,z+v,4.7)-4.7)<.01);
  }
  for(let v=4;v>=-7;v-=.2)clear(0,v);
  for(const side of [-1,1]){
    for(let u=0;u<=6.6;u+=.2)clear(u*side,-7);
    for(let v=-7;v>=-12.4;v-=.2)clear(6.6*side,v);
    for(let u=0;u<=22;u+=.2)clear(u*side,-12.4);
  }
  assert.ok(collides(campus.obstacles,x,z-9.2,.44,4.7));
});

test('四号宿舍沿街商铺已移除，步道与横路齐平，步道直达入口',()=>{
  const level=walkHeight(1290,473);
  for(let u=1288;u<1409;u+=2){
    for(const v of [462,465,468,470,473])
      assert.ok(Math.abs(walkHeight(u,v)-level)<.015,[u,v].join());
  }
  assert.equal(campus.group.getObjectByName('四号宿舍 · 沿街商铺'),undefined);
  for(let u=1290;u<1407;u+=2){
    const p=local(u,459);
    assert.ok(!collides(campus.obstacles,p.x,p.z,.35),String(u));
  }
  for(let v=440;v<464;v++)walkHeight(1282,v);
});

test('室内落点不穿过楼板，背靠餐厅玻璃时跟随镜头不翻到头顶',async()=>{
  const events=new EventTarget();
  globalThis.document=globalThis.window=events;
  const canvas=Object.assign(new EventTarget(),{style:{},getRootNode:()=>events});
  const camera=new THREE.PerspectiveCamera(62,16/9,.12,14000);
  const c=new TourControls(camera,canvas,{terrain,obstacles:campus.obstacles,floorAt:campus.floorAt});
  try{
    const w=createWalker(c,await loadFrog(frogBytes));
    c.setMode('walk');
    c.walkTo(campus.itemMap.get('building-26'),true);
    assert.ok(!c.transitioning);
    camera.position.set(-339.5,1.815,42.81);
    c.yaw=c.pitch=0;
    camera.quaternion.identity();
    const lens=w.update(1/60);
    assert.ok(lens.position.z<43.32&&lens.position.y<2.2);
    assert.ok(lens.getWorldDirection(new THREE.Vector3()).z<-.8);
  }finally{c.orbit.dispose();delete globalThis.document;delete globalThis.window}
});

test('31 栋建筑均有室内落点，新增入口从室外可双向步行',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const buildings=campus.items.filter(i=>i.type==='building');
  assert.equal(buildings.length,31);
  const errors=[];
  for(const b of buildings){
    const [x,z]=b.interior.position;
    const y=campus.floorAt(x,z);
    assert.ok(Number.isFinite(y)&&!collides(campus.obstacles,x,z,.75,y),b.name);
    if(!b.hall)continue;
    const [a,c]=b.entrance;
    let feet=campus.floorAt(a,c);
    const gate=b.layout?.gate;
    if(gate){
      assert.equal(b.layout.nz,0);
      if(b.layout.shared){
        const peer=campus.itemMap.get('building-'+(b.layout.id+(b.layout.id%2?1:-1)));
        assert.deepEqual(b.entrance,peer.entrance);
        assert.equal(gate,peer.layout.gate);
        assert.ok(b.layout.x>b.box.min.x+4);
      }else if([13,17].includes(b.layout.id)){
        assert.equal(b.entranceYaw,-Math.PI/2);
        assert.ok(Math.abs(b.layout.x-b.box.min.x)<.01);
      }
      gate.update(null,y);
      assert.ok(gate.blocked(0,-.8,.44));
    }
    for(let i=0;i<=240;i++){
      const t=1-Math.abs(i/120-1),u=a+(x-a)*t,v=c+(z-c)*t;
      if(gate){
        now+=25;
        gate.update({x:u,z:v},feet);
      }
      const h=campus.floorAt(u,v,feet);
      if(collides(campus.obstacles,u,v,.75,feet)||Math.abs(h-feet)>.36){
        errors.push([b.id,u,v,h,feet].join());break;
      }
      feet=h;
    }
  }
  assert.deepEqual(errors,[]);
});

test('图书馆侧廊通往阅览室和图书流通库，体育馆两场相通',()=>{
  for(const s of [-1,1]){
    for(let v=-12;v< -3.8;v+=.2)assert.ok(!collides(campus.obstacles,libraryDoor.x+s*14,libraryDoor.z+v,.75,4.7));
    for(let x=14;x<28;x+=.2)assert.ok(!collides(campus.obstacles,libraryDoor.x+s*x,libraryDoor.z-3.8,.75,4.7));
  }
  const {at,deck}=campus.itemMap.get('building-28').layout;
  // Walk the full rear cross-passage, not just the vestibule.
  for(let i=-50;i<=50;i++){
    const [x,z]=at(i*.2,-19);
    assert.ok(!collides(campus.obstacles,x,z,.75,deck));
    assert.equal(campus.floorAt(x,z,deck),deck);
  }
});

test('室内快捷位置无遮挡，实训楼可步行至读书角及天井',()=>{
  for(const item of campus.items)for(const {position:[x,z],label} of item.rooms??[]){
    assert.ok(!collides(campus.obstacles,x,z,.75,campus.floorAt(x,z)),label);
  }
  const [x,z]=campus.itemMap.get('building-5').interior.position;
  for(let i=0;i<23;i+=.2)assert.ok(!collides(campus.obstacles,x,z-i,.75),String(i));
  for(let i=0;i<2.6;i+=.2)assert.ok(!collides(campus.obstacles,x-i,z-8.5,.75));
});

test('一号宿舍北侧封闭，从二号宿舍西门刷脸经连廊进入',t=>{
  const one=campus.itemMap.get('building-11'),two=campus.itemMap.get('building-12');
  assert.equal(one.layout.gate,undefined);
  assert.deepEqual(one.entrance,two.entrance);
  const {x,z,deck}=one.layout;
  assert.ok(collides(campus.obstacles,x,z,.44,deck));
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const gate=two.layout.gate;
  gate.update(null,deck);
  const [u,v]=one.interior.position;
  let [a,b]=one.entrance;
  for(const [endX,endZ] of [[u,b],[u,v],[u,b],one.entrance]){
    for(let i=Math.ceil(Math.hypot(endX-a,endZ-b)*10);i>0;i--){
      a+=(endX-a)/i;b+=(endZ-b)/i;now+=35;
      gate.update({x:a,z:b},deck);
      assert.ok(!collides(campus.obstacles,a,b,.44,deck),[a,b].join());
      assert.ok(Math.abs(campus.floorAt(a,b,deck)-deck)<.36);
    }
  }
});

test('新增门洞的中心线不被外立面或装饰模型挡住',()=>{
  campus.group.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(),fail=[];
  for(const item of campus.items.filter(i=>i.hall)){
    const [x,z]=item.interior.position,[a,b]=item.entrance;
    const yaw=item.entranceYaw,y=campus.floorAt(x,z)+1.55;
    ray.set(new THREE.Vector3(x,y,z),new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw)));
    ray.far=Math.min(6,Math.hypot(a-x,b-z));
    const hit=ray.intersectObject(campus.group).find(h=>h.object.visible&&h.object.isMesh&&h.object.material.opacity!==0);
    if(hit)fail.push([item.id,hit.object.name,hit.distance].join());
  }
  assert.deepEqual(fail,[]);
});

test('新增楼层的双跑楼梯可逐级上下，房门中线畅通',()=>{
  const plans=campus.interiors.filter(a=>a.ground!=null&&Array.isArray(a.rooms));
  assert.equal(plans.length,26);
  for(const {flights,ground,H,levels,rooms} of plans)for(const stair of flights){
    if(levels===1)continue;
    assert.ok(stair&&rooms.length);
    let y=ground;
    function walk(x,z){
      const next=campus.floorAt(x,z,y);
      assert.ok(Math.abs(next-y)<.32&&!collides(campus.obstacles,x,z,.44,y),JSON.stringify({x,z,y,next}));
      y=next;
    }
    for(const direction of [1,-1])for(let l=1;l<levels;l++){
      const s=stair.mirrored?-direction:direction;
      for(let j=-9;j<=46;j++)walk(stair.x-s,stair.z+(stair.dir??1)*j*.1);
      for(let j=-10;j<=10;j++)walk(stair.x+j*s*.1,stair.z+(stair.dir??1)*4.6);
      for(let j=46;j>=-9;j--)walk(stair.x+s,stair.z+(stair.dir??1)*j*.1);
      assert.ok(Math.abs(y-ground-H*(direction===1?l:levels-l-1))<.001);
      for(let j=10;j>=-10;j--)walk(stair.x+j*s*.1,stair.z-(stair.dir??1)*.9);
      for(const r of rooms)for(const dz of [0,1.4])walk(r.x,r.z+dz);
    }
  }
});

test('切换时立即返回新选择，快速切回和起势结束后保留最后选择',async t=>{
  const original=globalThis.Audio;
  globalThis.Audio=class {async play(){} pause(){}};
  t.after(()=>{if(original)globalThis.Audio=original;else delete globalThis.Audio});
  const camera=new THREE.PerspectiveCamera();
  const w=createWalker({camera,mode:'walk',onGround:true,pitch:0,yaw:0,
    obstacles:[],groundHeightAt:()=>0,jumpOffset:0},await loadFrog(frogBytes));
  const dragon=w.root.getObjectByName('奶龙');
  const settle=()=>{for(let i=0;i<90;i++)w.update(1/60)};
  await w.selectAvatar('dragon');
  assert.equal(w.avatar,'dragon');
  w.update(.1);
  await w.selectAvatar('frog');
  settle();
  assert.equal(w.avatar,'frog');
  assert.ok(!dragon.visible);
  await w.selectAvatar('dragon');
  w.toggleClip();
  settle();
  w.toggleClip();
  assert.equal(w.avatar,'dragon');
  assert.ok(dragon.visible);
});

test('北门两侧楼前铺地平齐，东侧人行道缺口通往七号实训楼正门',()=>{
  const lab=campus.itemMap.get('building-6');
  assert.equal(lab.entranceYaw,-Math.PI/2);
  const {z}=local(1157,235);
  assert.equal(lab.entrance[1],z);
  for(const u of [1080,1096,1144,1155]){
    for(const v of [205,235,275]){
      const p=local(u,v);
      assert.ok(Math.abs(campus.floorAt(p.x,p.z)-2.4)<.02);
    }
  }
  let y=campus.floorAt(local(1120,235).x,z);
  for(let u=1120;u<=1160;u+=.25){
    const {x}=local(u,235);
    assert.ok(!collides(campus.obstacles,x,z,.44,y),String(u));
    const next=campus.floorAt(x,z,y);
    assert.ok(Math.abs(next-y)<.15,[u,y,next].join());
    y=next;
  }
});

test('八号宿舍东门封闭，经七号楼一层连廊通行',()=>{
  const eight=campus.itemMap.get('building-18');
  const {x,z,deck,passage,gate}=eight.layout;
  assert.equal(gate,undefined);
  assert.deepEqual(eight.entrance,campus.itemMap.get('building-17').entrance);
  assert.ok(collides(campus.obstacles,x,z,.44,deck));
  for(let i=-100;i<=100;i++){
    const v=passage.z+i/10;
    assert.ok(!collides(campus.obstacles,passage.x,v,.44,deck),String(v));
    assert.ok(Math.abs(campus.floorAt(passage.x,v,deck)-deck)<.32);
  }
});

test('宿舍山墙从室内可见，跨层时寝室不移动',()=>{
  const dorms=campus.items.filter(i=>i.layout&&i.category==='dorm');
  assert.equal(dorms.length,14);
  campus.group.updateMatrixWorld(true);
  for(const item of dorms){
    const q=item.layout,wall=item.group.getObjectByName('宿舍内侧墙面');
    const root=item.group.getObjectByName('楼层与房间');
    const pos={x:q.x,z:q.z};
    for(const area of campus.interiors)area.update(pos,q.deck);
    const before=root.children.map(m=>m.position.y);
    for(const area of campus.interiors)area.update(pos,q.deck+7);
    assert.deepEqual(root.children.map(m=>m.position.y),before,item.name);
    const ring=q.main[0];
    for(let j=1;j<ring.length;j++){
      const [a,b]=ring[j-1],[x,z]=ring[j];
      if(a!==x)continue;
      const dx=Math.sign(b-z);
      const ray=new THREE.Raycaster(new THREE.Vector3(x-dx*.5,q.base+16,(b+z)/2),new THREE.Vector3(dx,0,0),0,.7);
      assert.ok(ray.intersectObject(wall).length,item.name+' '+x);
    }
  }
  for(const area of campus.interiors)area.update(null,0);
});

test('宿舍入口至楼梯、住宅层楼梯至各寝室均连续可达',()=>{
  const failed=[];
  for(const item of campus.items.filter(i=>i.category==='dorm'&&i.layout)){
    const p=item.layout;
    const area=campus.interiors.find(a=>a.dormId===p.id);
    const {ground,H,stair,rooms}=area;
    for(const l of [p.id===14?1:0,2]){
      const y=ground+l*H,queue=[[Math.round((stair.x-1)*2),Math.round((stair.z-(stair.dir??1))*2)]],seen=new Set();
      const goals=l===2?rooms.map(r=>[r.x,r.z+(r.dir??1)*2]):[item.interior.position];
      for(let i=0;i<queue.length&&goals.length;i++){
        const [x,z]=queue[i],key=x*10000+z;
        if(seen.has(key))continue;
        seen.add(key);
        if(area.floor(x/2,z/2,y)!==y||area.blocked(x/2,z/2,.44,y))continue;
        for(let j=goals.length-1;j>=0;j--)if(Math.hypot(x/2-goals[j][0],z/2-goals[j][1])<.45)goals.splice(j,1);
        queue.push([x+1,z],[x-1,z],[x,z+1],[x,z-1]);
      }
      if(goals.length)failed.push([p.id,l,goals.length]);
    }
  }
  assert.equal(failed.length,0,JSON.stringify(failed));
});

test('教学楼高层连廊贯通一至四教并在四教南端收口',()=>{
  const {plans}=campus.teaching;
  const first=plans[0],last=plans.at(-1);
  const x=first.right-1.7;
  for(let i=1;i<first.item.levels;i++){
    const y=first.base+i*first.H;
    for(let z=first.s-1;z<last.n+1.5;z+=.15){
      assert.equal(campus.teaching.blocked(x,z,.39,y),false,'bridge '+[x,y,z]);
      assert.ok(Math.abs(campus.floorAt(x,z,y)-y)<.001);
    }
    assert.ok(campus.teaching.blocked(x,last.s,.39,y));
  }
});

test('体育馆西侧凹角进门，左转北翼篮球馆、右转南翼羽毛球馆',()=>{
  const gym=campus.itemMap.get('building-28');
  const {at,x,z,deck,main,corner,stair,gallery}=gym.layout;
  assert.equal(gym.entranceYaw,-Math.PI/2);
  assert.ok(main[0].some(([u,v])=>u===x&&Math.abs(v-z-corner)<.001));
  assert.ok(gym.entrance[0]<x&&gym.entrance[1]===z);
  function clear(u,v){
    const [a,b]=at(u,v);
    assert.equal(collides(campus.obstacles,a,b,.75,deck),false,[u,v].join(','));
    assert.equal(campus.floorAt(a,b,deck),deck);
  }
  for(let i=0;i<=42;i++)clear(0,-i*.1);
  for(const side of [-1,1]){
    const room=gym.rooms.find(r=>r.label===(side<0?'篮球馆':'羽毛球馆'));
    assert.ok((room.position[1]-z)*side>corner);
    for(let i=1;i<=50;i++)clear(side*i*.2,-4.25);
    for(let j=43;j<=190;j++)clear(side*9,-j*.1);
  }
  assert.ok(collides(campus.obstacles,...at(0,-7.8),.44,deck));
  assert.ok(collides(campus.obstacles,...at(-3,-12),.44,deck));
  assert.ok(collides(campus.obstacles,...at(corner,-12),.44,deck));
  for(let i=-40;i<=50;i++)clear(8,i*.1);
  for(let i=0;i<=30;i++)clear(8+i*.1,3.25);
  assert.ok(!collides(campus.obstacles,stair.x-1,stair.z-.8,.44,deck));
  assert.ok(collides(campus.obstacles,...at(8,.2),.44,deck+gallery));
  for(let i=0;i<5;i++){
    const u=(corner+gym.layout.right)/2+8*(i-2);
    assert.ok(collides(campus.obstacles,...at(u,-gym.layout.southDepth/2),.44,deck));
  }
});

test('看台中央通道连续上升，座区与球架底座有碰撞',()=>{
  const {x,z}=local(1612,354);
  for(let i=0;i<21;i++){
    const u=x+3.5-(i+.5)/3;
    assert.equal(collides(campus.obstacles,u,z,.44),false);
    assert.ok(Math.abs(campus.floorAt(u,z)-.16*(i+1))<1e-5);
  }
  assert.ok(collides(campus.obstacles,x,z+4,.44));
  assert.ok(collides(campus.obstacles,64.13,-137.64,.44));
});

test('八号实训楼正门、坡道和一层天井相通，楼上保留护栏',()=>{
  const {x,z,deck,main}=campus.itemMap.get('building-7').layout;
  const edge=Math.max(...main[1].map(v=>v[1]));
  // Cross the landing to the door, keeping the avatar clear of the window wall.
  for(let i=0;i<=67;i++){
    assert.equal(campus.floorAt(x+i/10,z+.65,deck),deck);
    assert.ok(!collides(campus.obstacles,x+i/10,z+.65,.44,deck));
  }
  for(const offset of [0,6.7]){
    let last=deck;
    for(let i=offset?6:0;i<=46;i++){
      const y=campus.floorAt(x+offset,z+i/10,last);
      assert.ok(Math.abs(y-last)<.05);
      assert.ok(!collides(campus.obstacles,x+offset,z+i/10,.44,y));
      last=y;
    }
    assert.ok(Math.abs(last-deck+.28)<.01);
  }
  for(let b=z;b>edge-8;b-=.1){
    assert.equal(campus.floorAt(x,b,deck),deck);
    assert.ok(!collides(campus.obstacles,x,b,.44,deck),String(b));
  }
  assert.ok(collides(campus.obstacles,x,edge,.44,deck+4.5));
  assert.ok(collides(campus.obstacles,x+5.5,z-5,.44,deck));
});

test('12号宿舍白模各层门洞从公共走廊独立可达，两侧连廊贯通',()=>{
  const a=campus.interiors.find(area=>area.dormId===22);
  assert.deepEqual(a.roomsAt(0),[]);
  assert.equal(a.rooms.length,41);
  const north=a.rooms.filter(r=>r.dir===-1),south=a.rooms.filter(r=>r.dir===1);
  assert.equal(north.length,23);
  assert.equal(south.length,18);
  const {main}=campus.itemMap.get('building-22').layout;
  const west=Math.min(...main[1].map(([x])=>x));
  const east=Math.max(...main[1].map(([x])=>x));
  assert.equal(a.flights.length,2);
  const {x:sx,z:sz,half,dir}=a.stair;
  const other=a.flights[1];
  assert.ok(Math.abs(other.x+sx-west-east)<.001);
  assert.equal(other.z,sz);
  assert.equal(other.mirrored,true);
  assert.equal(other.dir,dir);
  assert.equal(other.half,half);
  assert.equal(dir,-1);
  assert.ok(sx+half<west&&sx+half>west-.5);
  assert.ok(sz-5.5>153.1&&sz<165.68);
  for(const row of [north,south]){
    for(let i=1;i<row.length;i++)
      assert.ok(Math.abs(row[i].x-row[i-1].x-(row[i].w+row[i-1].w)/2)<.001);
  }
  const inside=(x,z,r)=>Math.abs(x-r.x)<r.w/2&&(z-r.z)*r.dir>0&&(z-r.z)*r.dir<r.d;
  for(let l=1;l<a.levels;l++){
    const y=a.ground+l*a.H,rooms=a.roomsAt(l);
    const clear=(x,z)=>a.floor(x,z,y)===y&&!a.blocked(x,z,.44,y);
    // Walk from both stair mouths to the outer through lanes.
    for(const dx of [-1,1]){
      for(let x=sx+dx;x>=-242;x-=.1)assert.ok(clear(x,sz+1));
      for(let x=other.x+dx;x<=-190;x+=.1)assert.ok(clear(x,sz+1));
    }
    // Flood only the public space. A route through another bedroom cannot pass.
    const queue=[[Math.round((a.stair.x-1)*2)/2,Math.round((a.stair.z+1)*2)/2]],seen=new Set(),reachable=new Set();
    for(let i=0;i<queue.length;i++){
      const [x,z]=queue[i],key=x+','+z;
      if(seen.has(key))continue;
      seen.add(key);
      if(!clear(x,z)||rooms.some(r=>inside(x,z,r)))continue;
      reachable.add(key);
      queue.push([x-.5,z],[x+.5,z],[x,z-.5],[x,z+.5]);
    }
    for(const x of [-242,-190])for(let z=151;z<=170;z+=.5)assert.ok(reachable.has(x+','+z));
    for(const r of rooms){
      const {x,z,dir,w,d}=r;
      assert.equal(dir,z<160?-1:1);
      assert.ok(reachable.has(Math.round(x*2)/2+','+Math.round((z-dir)*2)/2));
      for(let step=-4;step<(d-1.5)*4;step++){
        for(const dx of [-1,0,1])if(step>5||!dx)assert.ok(clear(x+dx,z+dir*step/4));
      }
      assert.ok(a.blocked(x+w/2,z+dir*2,.44,y));
      assert.ok(a.blocked(x-1.4,z,.44,y));
      assert.ok(a.floor(x,z+dir*2,a.ground)===a.ground);
      assert.ok(!a.blocked(x-1.4,z,.44,a.ground));
    }
  }
});

test('西湖水面与护岸使用校园对数深度，近景动画可更新，湖心禁止通行',()=>{
  const water=campus.group.children.find(m=>m.material?.uniforms?.mask&&m.name==='西湖');
  assert.ok(water?.material.isShaderMaterial);
  const {vertexShader,fragmentShader,uniforms}=water.material;
  assert.match(vertexShader,/#include <common>/);
  for(const [stage,source] of [['vertex',vertexShader],['fragment',fragmentShader]]){
    assert.ok(source.includes(`#include <logdepthbuf_pars_${stage}>`));
    assert.ok(source.includes(`#include <logdepthbuf_${stage}>`));
  }
  const cam=new THREE.PerspectiveCamera(55,1,.12,14000);
  cam.position.set(-107,2,75);cam.lookAt(-200,0,75);cam.updateMatrixWorld();
  assert.ok(campus.westLake.animate(.05,cam));
  assert.ok(uniforms.time.value>0);
  cam.position.set(400,20,75);cam.updateMatrixWorld();
  assert.equal(campus.westLake.animate(.05,cam),false);
  const ray=new THREE.Raycaster(new THREE.Vector3(-168,10,85),new THREE.Vector3(0,-1,0));
  assert.ok(ray.intersectObject(water).length);
  assert.ok(collides(campus.obstacles,-168,85));
  const bank=campus.group.getObjectByName('西湖 · 混凝土压顶与水线');
  const p=bank.geometry.attributes.position;
  for(let i=18;i<p.count;i+=24*13){
    const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;
    assert.ok(Math.abs(campus.westLake.height(x,z)-.62)<.001);
  }
});

test('室外背靠墙时退回平视镜头，离开后自动恢复跟随',async()=>{
  const events=new EventTarget();
  globalThis.document=globalThis.window=events;
  const canvas=Object.assign(new EventTarget(),{style:{},getRootNode:()=>events});
  const camera=new THREE.PerspectiveCamera(62,16/9,.12,14000);
  const obstacles=[[[[-5,.35],[5,.35],[5,1],[-5,1],[-5,.35]]]];
  const c=new TourControls(camera,canvas,{terrain,obstacles,floorAt:()=>0});
  try{
    const w=createWalker(c,await loadFrog(frogBytes));
    c.setMode('walk');
    if(c.transition)c._finishTransition();
    camera.position.set(0,1.7,0);
    camera.quaternion.identity();
    c.yaw=c.pitch=0;
    const lens=w.update(1/60);
    assert.ok(lens.position.z<.35&&Math.abs(lens.position.y-1.7)<.1);
    assert.ok(lens.getWorldDirection(new THREE.Vector3()).z<-.95);
    camera.position.z=-6;
    for(let i=0;i<60;i++)w.update(1/60);
    assert.ok(w.root.visible&&lens.position.z>-5);
  }finally{c.orbit.dispose();delete globalThis.document;delete globalThis.window}
});

test('好心亭牌坊四柱落在水平圆台内，圆心通行',()=>{
  const {x,z,level,paving}=hillLanding;
  const platform=campus.group.getObjectByName('登山道平台');
  const vertices=platform.geometry.attributes.position;
  const y=level+paving;
  for(let i=0;i<vertices.count;i++){
    assert.ok(Math.abs(vertices.getY(i)+platform.position.y-y)<.001);
    const u=x+.98*(vertices.getX(i)-x),v=z+.98*(vertices.getZ(i)-z);
    assert.ok(Math.abs(campus.floorAt(u,v)-y)<.001);
  }
  const dx=climb[2].x-x,dz=climb[2].z-z,len=Math.hypot(dx,dz);
  for(const offset of [-6.5,-3.15,3.15,6.5]){
    assert.ok(collides(campus.obstacles,x+offset*dz/len,z-offset*dx/len,.2,y));
  }
  assert.ok(!collides(campus.obstacles,x,z,.75,y));
});

test('登山道穿过牌坊上亭内，柱脚不可穿行',()=>{
  let y=campus.floorAt(climb[0].x,climb[0].z);
  for(let i=1;i<climb.length;i++){
    const a=climb[i-1],b=climb[i];
    for(let j=1;j<=500;j++){
      const x=a.x+(b.x-a.x)*j/500,z=a.z+(b.z-a.z)*j/500;
      const top=campus.floorAt(x,z,y);
      assert.ok(Math.abs(top-y)<.32&&!collides(campus.obstacles,x,z,.75,y));
      y=top;
    }
  }
  const hall=campus.group.getObjectByName('好心亭亭子');
  assert.ok(Math.abs(y-hall.position.y-.8)<.001);
  const post=hall.children.find(m=>m.geometry.parameters?.height===3.8);
  const center=hall.localToWorld(post.position.clone());
  assert.ok(collides(campus.obstacles,center.x,center.z,.2,y));
});

test('东湖与智慧泉共享波纹资源，水面禁止步行',()=>{
  const [lake,spring]=['东湖','智慧泉'].map(name=>campus.group.children.find(m=>m.name===name&&m.material?.isShaderMaterial));
  assert.equal(lake.material.uniforms.noiseTex.value,spring.material.uniforms.noiseTex.value);
  for(const [x,z] of [[35,74],[-220,-217]])assert.ok(collides(campus.obstacles,x,z,.44));
  assert.ok(campus.group.getObjectByName('智慧泉题名石'));
});

test('六至九号实训楼统一外墙，分专业排布，逐层门洞与中心通道畅通',()=>{
  const examples=['网站开发实训室','机器人实训室','建筑科普馆','管路拆装实训'];
  for(const [i,example] of examples.entries()){
    const id=i+5,item=campus.itemMap.get('building-'+id);
    const area=campus.interiors.find(a=>a.trainingId===id);
    assert.equal(item.group.getObjectsByProperty('name','实训楼 · 窗带与屋顶花架').length,1);
    const names=[];
    for(let l=0;l<area.levels;l++){
      const y=area.ground+area.H*l;
      for(const r of area.roomsAt(l)){
        for(let t=-1;t<=r.d-2;t+=.25){
          const z=r.z+t*r.dir;
          assert.ok(!area.blocked(r.x,z,.44,y),[item.name,l,r.kind,r.x,z].join(' '));
          assert.ok(Math.abs(area.floor(r.x,z,y)-y)<.01);
        }
        if(!r.equipped)continue;
        const pos={x:r.x,z:r.z+1.45*r.dir};
        assert.ok(area.update(pos,y).endsWith(r.kind));
        names.push(r.kind);
        if(!l)assert.ok(item.rooms.some(link=>link.label===r.kind));
      }
    }
    assert.ok(names.includes(example));
    assert.equal(names.length,new Set(names).size);
    area.update(null,0);
  }
});

test('全部内院首层连通，楼上保留防护，院内无乔木',()=>{
  const trees=[],mat=new THREE.Matrix4();
  campus.group.updateMatrixWorld(true);
  campus.group.traverse(node=>{
    if(!['植被 · tree','植被 · palm'].includes(node.name))return;
    for(let i=0;i<node.count;i++){
      node.getMatrixAt(i,mat);
      mat.premultiply(node.matrixWorld);
      trees.push([mat.elements[12],mat.elements[14]]);
    }
  });
  let count=0;
  for(const area of campus.interiors.filter(a=>a.buildingId)){
    const item=campus.itemMap.get('building-'+area.buildingId);
    for(const ring of item.layout.main.slice(1)){
      const {cx,cz}=ringBounds(ring);
      count++;
      assert.ok(!trees.some(([x,z])=>pointInPolygon(x,z,[ring])),item.name);
      assert.equal(area.floor(cx,cz,area.ground),area.ground);
      assert.equal(area.ceiling(cx,cz,area.ground),Infinity);
      // Sample real edges, including the return of the L-shaped chemistry court.
      const sides=ring.slice(1).map(([x,z],i)=>[(ring[i][0]+x)/2,(ring[i][1]+z)/2]);
      const openings=sides.filter(([x,z])=>!area.blocked(x,z,.44,area.ground));
      assert.ok(openings.length>=2,item.name);
      for(const [x,z] of openings){
        assert.equal(area.floor(x,z,area.ground),area.ground);
        assert.ok(area.blocked(x,z,.44,area.ground+area.H),item.name);
      }
    }
  }
  assert.equal(count,11);
});

test('过渡房首层架空通行，单车只占首层，两端楼梯连通标准层',()=>{
  const area=campus.interiors.find(a=>a.buildingId===30);
  const {ground,H,levels,roomsAt,flights}=area;
  const item=campus.itemMap.get('building-30');
  const {x,z}=item.box.getCenter(new THREE.Vector3());
  const blocked=(u,v,l)=>collides(campus.obstacles,u,v,.44,ground+l*H);
  assert.deepEqual(roomsAt(0),[]);
  assert.equal(flights.length,2);
  assert.match(area.update({x,z},ground),/架空停车层/);
  for(let i=-13;i<=13;i+=.2)assert.ok(!blocked(x,z+i,0));
  for(let i=-26;i<=26;i+=.2)assert.ok(!blocked(x+i,z,0));
  const bikeX=x-2*(item.box.max.x-item.box.min.x)/11;
  assert.ok(blocked(bikeX,z+6,0));
  for(let l=1;l<levels;l++){
    assert.ok(!blocked(bikeX,z+6,l));
    assert.ok(blocked(x,item.box.max.z,l));
    for(const s of flights)for(let v=z;v>s.z;v-=.2)assert.ok(!blocked(s.x-1,v,l));
    for(const r of roomsAt(l)){
      for(let d=0;d<3;d+=.2)assert.ok(!blocked(r.x,z+d*r.dir,l));
      assert.ok(blocked(r.x+r.w*.33,r.z,l));
    }
  }
});

test('学术交流中心门厅、商铺与两端楼梯互通，二三层对应核准房号',()=>{
  const item=campus.itemMap.get('building-29'),p=item.layout;
  const a=campus.interiors.find(area=>area.buildingId===29);
  const {ground,H,roomsAt,flights}=a;
  const clear=(x,z,l)=>!collides(campus.obstacles,x,z,.44,ground+l*H);
  assert.equal(flights.length,2);
  for(let l=0;l<a.levels;l++){
    for(let z=item.box.min.z+1;z<item.box.max.z-1;z+=.2)assert.ok(clear(p.x,z,l));
    for(const s of flights)for(let x=p.x;x<s.x+1;x+=.2)assert.ok(clear(x,s.z-s.dir,l));
    if(l===1||l===2){
      const list=roomsAt(l);
      assert.deepEqual(list.map(r=>Number(r.label)).sort((a,b)=>a-b),
        [1,3,4,5,6,7,8,9,10,11,12,13,14,15,17,19].map(i=>100*(l+1)+i));
      for(const r of list){
        for(let d=0;d<10;d+=.2)assert.ok(clear(p.x+r.side*d,r.z,l),r.label);
        assert.ok(!clear(r.door,r.z+1.4,l));
        assert.ok(a.update(r,ground+l*H).endsWith(r.label));
      }
    }else if(l>2)assert.deepEqual(roomsAt(l),[]);
  }
  assert.equal(p.doors.length,7);
  for(let d=0;d<4.5;d+=.15)assert.ok(Math.abs(campus.floorAt(p.x,p.z+d)-ground)<.055);
  for(const door of p.doors){
    for(let d=0;d<6.3;d+=.15)assert.ok(Math.abs(campus.floorAt(door.x-d,door.z)-ground)<.055);
    for(let x=door.x-.6;x<=p.x;x+=.2)assert.ok(clear(x,door.z,0),String(x));
    assert.ok(!clear(door.x,door.z,1));
  }
});

test('建筑玻璃共享单次绘制材质，加载与阴影处理保留反射',async()=>{
  const {sheetGlass,glazing}=await import('../src/render/glass.js');
  const {buildingFinish,shadowReceiver}=await import('../src/render/finishes.js');
  for(const id of [29,30]){
    const frame=campus.itemMap.get('building-'+id).group.getObjectByName('落地窗框与玻璃');
    assert.ok(frame?.children.some(m=>m.isInstancedMesh&&m.material===sheetGlass&&m.count>1));
  }
  for(const name of ['Dorm/glass','Dining/glass','Gate/glass','Glazing','Laminated','glass']){
    const mat=new THREE.MeshStandardMaterial();
    mat.name=name;
    buildingFinish(mat);
    shadowReceiver(mat);
    assert.equal(mat.onBeforeCompile,glazing.onBeforeCompile);
    assert.ok(mat.transparent&&!mat.depthWrite&&mat.forceSinglePass);
  }
});

test('近远景树木和棕榈的枝叶不伸入建筑轮廓',()=>{
  const walls=campus.items.flatMap(item=>(item.footprints??[]).map(rings=>
    ({rings,id:item.id,...ringBounds(rings[0])})));
  assert.equal(new Set(walls.map(w=>w.id)).size,31);
  const m=new THREE.Matrix4(),v=new THREE.Vector3(),seen=new Set();
  campus.group.updateMatrixWorld(true);
  campus.group.traverse(mesh=>{
    if(!mesh.isInstancedMesh||!['植被 · tree','植被 · palm'].includes(mesh.name))return;
    seen.add(mesh.name);
    const pos=mesh.geometry.attributes.position;
    mesh.geometry.computeBoundingSphere();
    const bounds=new THREE.Sphere();
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m);
      m.premultiply(mesh.matrixWorld);
      bounds.copy(mesh.geometry.boundingSphere).applyMatrix4(m);
      const {center:{x,z},radius:r}=bounds;
      for(const wall of walls){
        if(x+r<wall.minX||x-r>wall.maxX||z+r<wall.minZ||z-r>wall.maxZ)continue;
        for(let j=0;j<pos.count;j++){
          v.fromBufferAttribute(pos,j).applyMatrix4(m);
          if(pointInPolygon(v.x,v.z,wall.rings))assert.fail(wall.id+' '+mesh.name+' '+i);
        }
      }
    }
  });
  assert.equal(seen.size,2);
});
