import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { Group, PerspectiveCamera, Scene } from 'three';
import { createNet } from '../src/net.js';

// Real browser-compatible sockets and Three scene graph; only the HUD is stubbed.
function element() {
  return {
    style: {}, dataset: {}, classList: { add(){}, remove(){}, toggle(){} },
    addEventListener(){}, removeEventListener(){}, append(){}, remove(){}, setAttribute(){},
    getContext: () => new Proxy({measureText: () => ({width: 40})}, {
      get: (target, key) => target[key] ?? (() => {}),
    }),
  };
}
async function until(check) {
  for (let n=0; n<150; n++) {
    if (check()) return;
    await sleep(20);
  }
  assert.fail(`timed out: ${check}`);
}

test('two clients: handshake, movement, stop, leave and cleanup', {timeout: 12000}, async t => {
  const portProbe = createServer().listen(0,'127.0.0.1');
  await once(portProbe,'listening');
  const port = portProbe.address().port;
  await new Promise(resolve => portProbe.close(resolve));
  const server = spawn(process.execPath,['server/ws-server.mjs'],{
    env: {...process.env, PORT: String(port), ALLOW_ORIGINS: ''},
  });
  t.after(() => server.kill('SIGKILL'));
  await once(server.stdout,'data');
  globalThis.window = element();
  globalThis.location = new URL(`http://127.0.0.1:${port}/?room=integration`);
  globalThis.document = {...element(), createElement: element, querySelector: element, visibilityState:'visible'};
  t.mock.method(globalThis,'fetch',async () => {
    const {readFile} = await import('node:fs/promises');
    return new Response(await readFile('public/models/frog.glb'));
  });
  function client() {
    const camera = new PerspectiveCamera();
    const walker = {root:new Group(), avatar:'dragon', speed:0, jump:0, enabled:true};
    const controls = {mode:'walk', camera, jumpOffset:0, yaw:0, onGround:true};
    const net = createNet({scene:new Scene(),camera,controls,walker});
    return {net,walker,camera};
  }
  const a = client(), b = client();
  let closed = false;
  t.after(() => { if (!closed) a.net.dispose(); b.net.dispose(); });
  await until(() => a.net.count===1 && b.net.count===1);
  const id = a.net.id;
  assert.notEqual(id,b.net.id);
  for(let i=0;i<10;i++) {
    a.camera.position.x = a.walker.root.position.x = i*.2;
    a.walker.speed = 4;
    a.net.update(.05); b.net.update(.05);
    await sleep(52);
  }
  a.walker.speed = 0;
  await until(() => {
    a.net.update(.02); b.net.update(.02);
    return Math.abs(b.net.playerPosition(id)?.x - 1.8)<.02;
  });
  a.net.dispose(); closed = true;
  await until(() => b.net.count===0);
  assert.equal(b.net.playerObject(id), null);
});

test('automatic retry survives three failures, ignores stale sockets and resends the walking pose', t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const sockets=[];
  class Socket {
    static OPEN=1;
    readyState=1;
    sent=[];
    constructor(url){this.url=url;sockets.push(this)}
    send(json){this.sent.push(JSON.parse(json))}
    close(){this.readyState=3}
    receive(message){this.onmessage({data:JSON.stringify(message)})}
  }
  const original=globalThis.WebSocket;
  globalThis.WebSocket=Socket;
  t.after(()=>{globalThis.WebSocket=original});
  globalThis.window=element();
  globalThis.location=new URL('http://localhost/?room=recover');
  globalThis.document={...element(),createElement:element,querySelector:element};
  const camera=new PerspectiveCamera();
  camera.position.set(24,10.7,54);
  const controls={mode:'walk',camera,groundHeightAt:()=>9,jumpOffset:0};
  const walker={root:new Group(),avatar:'dragon',speed:0,jump:0};
  const net=createNet({scene:new Scene(),camera,controls,walker});
  t.after(()=>net.dispose());
  for(let i=0;i<3;i++){
    sockets[i].onclose();
    t.mock.timers.tick(30001);
  }
  assert.equal(sockets.length,4);
  const ws=sockets[3];
  assert.equal(new URL(ws.url).searchParams.get('room'),'recover');
  ws.receive({t:'challenge'});
  ws.receive({t:'welcome',id:'back',players:[]});
  sockets[0].receive({t:'welcome',id:'stale',players:[]});
  assert.equal(net.id,'back');
  assert.equal(net.connected,true);
  const pose=ws.sent.at(-1);
  assert.deepEqual([pose.x,pose.y,pose.z,pose.avatar],[24,9,54,'dragon']);
  controls.visitSequence=1;
  camera.position.x+=2;
  net.update(.01);
  assert.equal(ws.sent.at(-1).teleport,true);
});

test('follow walks through the normal controls, stops at walls and yields to manual input',async()=>{
  const {TourControls}=await import('../src/controls.js');
  const camera=new PerspectiveCamera();
  camera.position.set(30,1.7,30);
  const c=Object.assign(Object.create(TourControls.prototype),{
    camera,mode:'walk',keys:new Set(),joystick:{x:0,y:0},jumpOffset:0,yaw:0,pitch:0,onGround:true,
    floorAt:()=>0,bounds:{walkable:()=>true},obstacles:[[[[29,26],[31,26],[31,27],[29,27],[29,26]]]]
  });
  const target={x:30,y:0,z:24,mode:'walk',allowVisit:true};
  assert.equal(c.visitPlayer({...target,allowVisit:false}),false);
  assert.equal(c.visitPlayer({...target,y:4}),false);
  c.followTarget=target;
  for(let i=0;i<40;i++)c.update(.05);
  assert.ok(camera.position.z<30&&camera.position.z>27);
  c.keys.add('KeyD');
  c.update(.05);
  assert.equal(c.followTarget,null);
  assert.ok(camera.position.x>30);
});
