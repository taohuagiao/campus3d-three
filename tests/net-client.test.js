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
