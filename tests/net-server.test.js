// Integration tests for server/ws-server.mjs (Node 22+, zero dependencies).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = path.join(ROOT, 'server', 'ws-server.mjs');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function startServer(env = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, [SERVER], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server start timeout: ' + output)), 5000);
    const onData = (chunk) => {
      output += chunk.toString();
      if (output.includes('listening on')) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', (chunk) => { output += chunk.toString(); });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`server exited early (${code}): ${output}`));
    });
  });
  return {
    port,
    child,
    async health() {
      const res = await fetch(`http://127.0.0.1:${port}/health`);
      return res.json();
    },
    async stop() {
      if (child.exitCode !== null) return;
      child.kill('SIGTERM');
      await new Promise((resolve) => {
        const timer = setTimeout(() => { child.kill('SIGKILL'); resolve(); }, 1500);
        child.once('exit', () => { clearTimeout(timer); resolve(); });
      });
    },
  };
}

// Minimal raw WebSocket client: full control over frames for protocol tests.
class RawClient {
  constructor(socket) {
    this.socket = socket;
    this.buf = Buffer.alloc(0);
    this.frames = [];
    this.waiters = [];
    this.closed = false;
    this.closeCode = null;
    this.closePayload = null;
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => {
      this.closed = true;
      this._flush();
    });
    socket.on('error', () => {});
  }

  static async connect(port, pathAndQuery, { origin, extraHeaders = '' } = {}) {
    const socket = await new Promise((resolve, reject) => {
      const s = net.connect(port, '127.0.0.1', () => resolve(s));
      s.once('error', reject);
    });
    const key = randomBytes(16).toString('base64');
    let request =
      `GET ${pathAndQuery} HTTP/1.1\r\n` +
      `Host: 127.0.0.1:${port}\r\n` +
      `Upgrade: websocket\r\n` +
      `Connection: Upgrade\r\n` +
      `Sec-WebSocket-Key: ${key}\r\n` +
      `Sec-WebSocket-Version: 13\r\n`;
    if (origin) request += `Origin: ${origin}\r\n`;
    request += extraHeaders;
    request += '\r\n';
    socket.write(request);
    const header = await new Promise((resolve, reject) => {
      let text = '';
      const timer = setTimeout(() => reject(new Error('handshake timeout')), 2000);
      const onData = (chunk) => {
        text += chunk.toString('latin1');
        const end = text.indexOf('\r\n\r\n');
        if (end === -1) return;
        clearTimeout(timer);
        socket.off('data', onData);
        const rest = Buffer.from(text.slice(end + 4), 'latin1');
        resolve({ text: text.slice(0, end), rest });
      };
      socket.on('data', onData);
      socket.once('error', reject);
    });
    if (!header.text.startsWith('HTTP/1.1 101')) {
      socket.destroy();
      const error = new Error('handshake rejected: ' + header.text.split('\r\n')[0]);
      error.response = header.text;
      throw error;
    }
    const client = new RawClient(socket);
    if (header.rest.length) client._onData(header.rest);
    return client;
  }

  _onData(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    while (this.buf.length >= 2) {
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (this.buf.length < offset + maskLen + len) return;
      let payload = Buffer.from(this.buf.subarray(offset + maskLen, offset + maskLen + len));
      if (masked) {
        const mask = this.buf.subarray(offset, offset + 4);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      this.buf = this.buf.subarray(offset + maskLen + len);
      if (opcode === 0x8) {
        this.closeCode = payload.length >= 2 ? payload.readUInt16BE(0) : 1005;
        this.closePayload = payload.subarray(2).toString();
        this.closed = true;
      }
      const frame = { opcode, payload };
      if (opcode === 0x1) {
        frame.text = payload.toString('utf8');
        try { frame.json = JSON.parse(frame.text); } catch { frame.json = null; }
      }
      this.frames.push(frame);
      this._flush();
    }
  }

  _flush() {
    for (let i = this.waiters.length - 1; i >= 0; i--) {
      const waiter = this.waiters[i];
      const index = this.frames.findIndex((frame, idx) => idx >= waiter.from && waiter.predicate(frame));
      if (index !== -1) {
        this.waiters.splice(i, 1);
        clearTimeout(waiter.timer);
        waiter.resolve(this.frames[index]);
      } else if (waiter.onClosed && this.closed) {
        this.waiters.splice(i, 1);
        clearTimeout(waiter.timer);
        waiter.resolve(null);
      }
    }
  }

  waitFor(predicate, timeout = 1500, { onClosed = false, from = 0 } = {}) {
    return new Promise((resolve, reject) => {
      const waiter = {
        from,

        predicate,
        onClosed,
        resolve,
        timer: setTimeout(() => {
          const i = this.waiters.indexOf(waiter);
          if (i !== -1) this.waiters.splice(i, 1);
          reject(new Error('frame timeout'));
        }, timeout),
      };
      this.waiters.push(waiter);
      this._flush();
    });
  }

  waitJson(type, predicate = () => true, timeout = 1500) {
    return this.waitFor((frame) => frame.opcode === 0x1 && frame.json && frame.json.t === type && predicate(frame.json), timeout);
  }

  sendRaw(opcode, payload = Buffer.alloc(0), { fin = true, mask = true, rsv = 0 } = {}) {
    const data = Buffer.from(payload);
    const len = data.length;
    let header;
    if (len < 126) {
      header = Buffer.from([(fin ? 0x80 : 0) | rsv | opcode, (mask ? 0x80 : 0) | len]);
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = (fin ? 0x80 : 0) | rsv | opcode;
      header[1] = (mask ? 0x80 : 0) | 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = (fin ? 0x80 : 0) | rsv | opcode;
      header[1] = (mask ? 0x80 : 0) | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    if (!mask) return this.socket.write(Buffer.concat([header, data]));
    const key = randomBytes(4);
    const masked = Buffer.from(data);
    for (let i = 0; i < masked.length; i++) masked[i] ^= key[i & 3];
    return this.socket.write(Buffer.concat([header, key, masked]));
  }

  sendJson(message) {
    return this.sendRaw(0x1, Buffer.from(JSON.stringify(message)));
  }

  async waitClosed(timeout = 1500) {
    if (this.closed) return;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('close timeout')), timeout);
      this.socket.once('close', () => { clearTimeout(timer); resolve(); });
    });
  }

  destroy() {
    this.socket.destroy();
  }
}

function stateMsg(overrides = {}) {
  return {
    t: 'state',
    x: 1, y: 2, z: 3, ry: 0.5,
    mode: 'walk', avatar: 'frog', anim: 'walk', name: 'alice',
    ...overrides,
  };
}

let server;

before(async () => {
  server = await startServer();
});

after(async () => {
  await server?.stop();
});

test('health exposes room, player and traffic statistics', async () => {
  const health = await server.health();
  assert.equal(health.ok, true);
  assert.equal(typeof health.rooms, 'number');
  assert.equal(typeof health.players, 'number');
  for (const key of [
    'connections', 'framesIn', 'framesOut', 'bytesIn', 'bytesOut', 'messages',
    'stateIn', 'stateOut', 'ticksOut', 'tickPlayers', 'snapshots', 'dropped',
    'throttledState', 'rateLimited', 'controlLimited', 'rtcLimited', 'rtcRelayed',
    'voiceJoins', 'voiceFull', 'invalid', 'protocolErrors', 'timeouts',
  ]) {
    assert.equal(typeof health[key], 'number', `missing health stat ${key}`);
  }
});

test('v2 small room (<=8): state is sent directly with server ts; legacy gets state without ts', async () => {
  const room = 'small' + Math.floor(Math.random() * 1e6);
  const a = await RawClient.connect(server.port, `/ws?room=${room}&name=alice&v=2`);
  const b = await RawClient.connect(server.port, `/ws?room=${room}&name=bob&v=2`);
  const legacy = await RawClient.connect(server.port, `/ws?room=${room}&name=old`);
  const welcomeA = (await a.waitJson('welcome')).json;
  const welcomeB = (await b.waitJson('welcome')).json;
  await legacy.waitJson('welcome');

  const before = Date.now();
  a.sendJson(stateMsg({ x: 4, y: 5, z: 6, speed: 2.5, jump: 0.4 }));
  const v2State = (await b.waitJson('state', (m) => m.id === welcomeA.id)).json;
  assert.equal(v2State.x, 4);
  assert.equal(v2State.speed, 2.5);
  assert.equal(v2State.jump, 0.4);
  assert.equal(typeof v2State.ts, 'number');
  assert.ok(v2State.ts >= before && v2State.ts <= Date.now() + 1000);

  const legacyState = (await legacy.waitJson('state', (m) => m.id === welcomeA.id)).json;
  assert.equal(legacyState.x, 4);
  assert.equal('ts' in legacyState, false);

  // No tick should arrive in a small room; dirty states are sent directly.
  await sleep(140);
  const ticks = b.frames.filter((f) => f.json?.t === 'tick');
  assert.equal(ticks.length, 0);

  // Sender's own id is excluded from state/join broadcasts.
  assert.equal(b.frames.some((f) => (f.json?.t === 'state' || f.json?.t === 'join') && f.json.id === welcomeB.id), false);
  a.destroy(); b.destroy(); legacy.destroy();
});

test('v2 large room (>8): dirty states batched into 50ms ticks; legacy still gets live state', async () => {
  const room = 'large' + Math.floor(Math.random() * 1e6);
  const clients = [];
  for (let i = 0; i < 10; i++) {
    clients.push(await RawClient.connect(server.port, `/ws?room=${room}&name=p${i}&v=2`));
  }
  const legacy = await RawClient.connect(server.port, `/ws?room=${room}&name=legacy`);
  const ids = [];
  for (const client of clients) ids.push((await client.waitJson('welcome')).json.id);
  await legacy.waitJson('welcome');
  const sender = clients[0];
  const senderId = ids[0];
  const observer = clients[1];

  // Two states spaced beyond the 25ms throttle but inside one 50ms tick window
  // should coalesce into a single tick entry with the latest coordinates.
  sender.sendJson(stateMsg({ x: 10, anim: 'walk' }));
  await sleep(30);
  sender.sendJson(stateMsg({ x: 11, anim: 'walk' }));
  const tick = (await observer.waitJson('tick', (m) => m.players.some((p) => p.id === senderId && p.x === 11))).json;
  assert.equal(typeof tick.ts, 'number');
  const entry = tick.players.find((p) => p.id === senderId);
  assert.equal(entry.x, 11);
  assert.equal(typeof entry.ts, 'number');
  assert.ok(entry.ts <= tick.ts);
  assert.equal(new Set(tick.players.map((p) => p.id)).size, tick.players.length);

  // Legacy client keeps receiving immediate state in a large room.
  const legacyState = (await legacy.waitJson('state', (m) => m.id === senderId && m.x === 11)).json;
  assert.equal(legacyState.x, 11);

  // Ensure ticks are roughly 50ms cadence: at least two distinct tick timestamps.
  sender.sendJson(stateMsg({ x: 12 }));
  await sleep(60);
  sender.sendJson(stateMsg({ x: 13 }));
  await observer.waitJson('tick', (m) => m.players.some((p) => p.id === senderId && p.x === 13));
  const tickTs = observer.frames.filter((f) => f.json?.t === 'tick').map((f) => f.json.ts);
  assert.ok(new Set(tickTs).size >= 2);
  for (let i = 1; i < tickTs.length; i++) {
    assert.ok(tickTs[i] - tickTs[i - 1] >= 25, 'ticks should not be emitted more often than every ~50ms');
  }

  sender.destroy();
  for (const client of clients.slice(1)) client.destroy();
  legacy.destroy();
});

test('key transitions bypass throttle and broadcast immediately as state (anim/mode/avatar/jump)', async () => {
  const room = 'keys' + Math.floor(Math.random() * 1e6);
  const a = await RawClient.connect(server.port, `/ws?room=${room}&name=a&v=2`);
  const b = await RawClient.connect(server.port, `/ws?room=${room}&name=b&v=2`);
  const id = (await a.waitJson('welcome')).json.id;
  await b.waitJson('welcome');

  // First state establishes baseline (anim walk, jump 0, mode walk, avatar frog).
  a.sendJson(stateMsg({ x: 1, anim: 'walk', mode: 'walk', avatar: 'frog', jump: 0 }));
  await b.waitJson('state', (m) => m.id === id && m.x === 1);

  const cases = [
    { x: 2, anim: 'run', mode: 'walk', avatar: 'frog', jump: 0, field: 'anim', value: 'run' },
    { x: 3, anim: 'run', mode: 'fly', avatar: 'frog', jump: 0, field: 'mode', value: 'fly' },
    { x: 4, anim: 'run', mode: 'fly', avatar: 'pink', jump: 0, field: 'avatar', value: 'pink' },
    { x: 5, anim: 'run', mode: 'fly', avatar: 'pink', jump: 0.5, field: 'jump', value: 0.5 },
    { x: 6, anim: 'run', mode: 'fly', avatar: 'pink', jump: 0, field: 'jump', value: 0 },
  ];
  // Send all transitions back-to-back, well inside the 25ms throttle window.
  for (const c of cases) a.sendJson(stateMsg(c));
  for (const c of cases) {
    const msg = (await b.waitJson('state', (m) => m.id === id && m.x === c.x, 500)).json;
    assert.equal(msg[c.field], c.value, `expected immediate state for ${c.field}`);
    assert.equal(typeof msg.ts, 'number');
  }
  // No tick should have been needed for these transitions.
  assert.equal(b.frames.some((f) => f.json?.t === 'tick'), false);

  a.destroy(); b.destroy();
});

test('state validation rejects bad coords, speed/jump ranges and malformed payloads', async () => {
  const room = 'valid' + Math.floor(Math.random() * 1e6);
  const a = await RawClient.connect(server.port, `/ws?room=${room}&name=a&v=2`);
  const b = await RawClient.connect(server.port, `/ws?room=${room}&name=b&v=2`);
  const id = (await a.waitJson('welcome')).json.id;
  await b.waitJson('welcome');

  a.sendJson({ t: 'state', x: 'bad', y: 0, z: 0, ry: 0 });
  a.sendJson({ t: 'state', x: 1e9, y: 0, z: 0, ry: 0 });
  a.sendJson(stateMsg({ x: 1, speed: 9999 }));
  a.sendJson(stateMsg({ x: 1, jump: 99 }));
  a.sendJson(stateMsg({ x: 1, jump: -2 }));
  a.sendJson(stateMsg({ x: 1, speed: 'fast' }));
  a.sendRaw(0x1, Buffer.from('{not json'));
  // Valid state after the rejects must still go through.
  a.sendJson(stateMsg({ x: 7, speed: 3, jump: 1 }));
  const ok = (await b.waitJson('state', (m) => m.id === id)).json;
  assert.equal(ok.x, 7);
  assert.equal(ok.speed, 3);
  assert.equal(ok.jump, 1);
  await sleep(80);
  const relayed = b.frames.filter((f) => f.json?.t === 'state' && f.json.id === id);
  assert.equal(relayed.length, 1);
  const health = await server.health();
  assert.ok(health.invalid >= 6);

  a.destroy(); b.destroy();
});

test('json ping returns pong with the original ts', async () => {
  const room = 'ping' + Math.floor(Math.random() * 1e6);
  const a = await RawClient.connect(server.port, `/ws?room=${room}&name=a`);
  await a.waitJson('welcome');
  const ts = 1735000000123;
  a.sendJson({ t: 'ping', ts });
  const pong = (await a.waitJson('pong')).json;
  assert.equal(pong.ts, ts);
  a.destroy();
});

test('protocol ping/pong frames, fragmentation, and close handling follow RFC 6455', async () => {
  const room = 'proto' + Math.floor(Math.random() * 1e6);

  // Protocol ping -> pong with identical payload; protocol pong is accepted as keepalive.
  const a = await RawClient.connect(server.port, `/ws?room=${room}&name=a&v=2`);
  await a.waitJson('welcome');
  a.sendRaw(0x9, Buffer.from('hello'));
  const pong = await a.waitFor((f) => f.opcode === 0xA, 1000);
  assert.equal(pong.payload.toString(), 'hello');
  a.sendRaw(0xA, Buffer.from('keepalive'));
  // Connection stays usable after pong.
  a.sendJson({ t: 'ping', ts: 42 });
  assert.equal((await a.waitJson('pong')).json.ts, 42);

  // Fragmented JSON text message is reassembled.
  const b = await RawClient.connect(server.port, `/ws?room=${room}&name=b&v=2`);
  const bId = (await b.waitJson('welcome')).json.id;
  await a.waitJson('welcome');
  const full = JSON.stringify(stateMsg({ x: 9, anim: 'walk', mode: 'walk', avatar: 'frog', jump: 0 }));
  const cut = Math.floor(full.length / 2);
  b.sendRaw(0x1, Buffer.from(full.slice(0, cut)), { fin: false });
  b.sendRaw(0x0, Buffer.from(full.slice(cut)), { fin: true });
  const state = (await a.waitJson('state', (m) => m.id === bId)).json;
  assert.equal(state.x, 9);

  // Close frame is echoed with the same code.
  b.sendRaw(0x8, Buffer.from([0x03, 0xe8]));
  const closeEcho = await b.waitFor((f) => f.opcode === 0x8, 1000);
  assert.equal(closeEcho.payload.readUInt16BE(0), 1000);

  // Unmasked client frame -> protocol error 1002.
  const unmasked = await RawClient.connect(server.port, `/ws?room=${room}&name=u`);
  await unmasked.waitJson('welcome');
  unmasked.sendRaw(0x1, Buffer.from(JSON.stringify({ t: 'ping', ts: 1 })), { mask: false });
  await unmasked.waitClosed();
  assert.equal(unmasked.closeCode, 1002);

  // Fragmented control frame -> 1002.
  const fragCtrl = await RawClient.connect(server.port, `/ws?room=${room}&name=f`);
  await fragCtrl.waitJson('welcome');
  fragCtrl.sendRaw(0x9, Buffer.from('x'), { fin: false });
  await fragCtrl.waitClosed();
  assert.equal(fragCtrl.closeCode, 1002);

  // Oversized control payload (>125) -> 1002.
  const bigCtrl = await RawClient.connect(server.port, `/ws?room=${room}&name=c`);
  await bigCtrl.waitJson('welcome');
  bigCtrl.sendRaw(0x9, Buffer.alloc(126, 0x61));
  await bigCtrl.waitClosed();
  assert.equal(bigCtrl.closeCode, 1002);

  // Reserved bits set -> 1002.
  const rsv = await RawClient.connect(server.port, `/ws?room=${room}&name=r`);
  await rsv.waitJson('welcome');
  rsv.sendRaw(0x1, Buffer.from('{}'), { rsv: 0x40 });
  await rsv.waitClosed();
  assert.equal(rsv.closeCode, 1002);

  // Binary message unsupported -> 1003.
  const bin = await RawClient.connect(server.port, `/ws?room=${room}&name=bin`);
  await bin.waitJson('welcome');
  bin.sendRaw(0x2, Buffer.from([1, 2, 3]));
  await bin.waitClosed();
  assert.equal(bin.closeCode, 1003);

  // Invalid UTF-8 text -> 1007.
  const badUtf8 = await RawClient.connect(server.port, `/ws?room=${room}&name=utf`);
  await badUtf8.waitJson('welcome');
  badUtf8.sendRaw(0x1, Buffer.from([0xff, 0xfe, 0xfd]));
  await badUtf8.waitClosed();
  assert.equal(badUtf8.closeCode, 1007);

  // Oversized frame -> 1009.
  const huge = await RawClient.connect(server.port, `/ws?room=${room}&name=h`);
  await huge.waitJson('welcome');
  huge.sendRaw(0x1, Buffer.alloc(9 * 1024, 0x61));
  await huge.waitClosed();
  assert.equal(huge.closeCode, 1009);

  // Unexpected continuation -> 1002.
  const cont = await RawClient.connect(server.port, `/ws?room=${room}&name=cont`);
  await cont.waitJson('welcome');
  cont.sendRaw(0x0, Buffer.from('x'));
  await cont.waitClosed();
  assert.equal(cont.closeCode, 1002);

  a.destroy();
  for (const c of [b, unmasked, fragCtrl, bigCtrl, rsv, bin, badUtf8, huge, cont]) c.destroy();
});

test('backpressure drops state frames and recovers with a snapshot after drain', async () => {
  const room = 'bp' + Math.floor(Math.random() * 1e6);
  const slow = await RawClient.connect(server.port, `/ws?room=${room}&name=slow&v=2`);
  const sender = await RawClient.connect(server.port, `/ws?room=${room}&name=fast&v=2`);
  const senderId = (await sender.waitJson('welcome')).json.id;
  await slow.waitJson('welcome');
  const healthBefore = await server.health();

  // Stop reading on the slow client so the server socket backs up.
  slow.socket.pause();
  for (let i = 0; i < 120000; i++) {
    // Alternate anim so every frame is a key transition (not throttled).
    sender.sendJson(stateMsg({ x: (i % 500) + 1, anim: i % 2 ? 'walk' : 'run' }));
  }
  await sleep(250);
  const healthMid = await server.health();
  assert.ok(healthMid.dropped > healthBefore.dropped, 'expected some droppable state frames to be dropped');

  // Resume reading: server drain must trigger a snapshot for the v2 client.
  slow.socket.resume();
  const snapshot = (await slow.waitJson('snapshot', (m) => m.players.some((p) => p.id === senderId), 3000)).json;
  assert.equal(typeof snapshot.ts, 'number');
  assert.ok(Array.isArray(snapshot.players));
  const healthAfter = await server.health();
  assert.ok(healthAfter.snapshots > healthBefore.snapshots);

  slow.destroy(); sender.destroy();
});

test('control and rtc messages are rate limited', async () => {
  const room = 'rate' + Math.floor(Math.random() * 1e6);
  const a = await RawClient.connect(server.port, `/ws?room=${room}&name=a&v=2`);
  const b = await RawClient.connect(server.port, `/ws?room=${room}&name=b&v=2`);
  const aId = (await a.waitJson('welcome')).json.id;
  await b.waitJson('welcome');

  const healthBefore = await server.health();
  // Burst of control messages beyond the 30/s bucket.
  for (let i = 0; i < 200; i++) a.sendJson({ t: 'ping', ts: i });
  await sleep(150);
  const pongs = a.frames.filter((f) => f.json?.t === 'pong').length;
  assert.ok(pongs <= 40, `expected <=40 pongs, got ${pongs}`);
  assert.ok(pongs >= 1);
  const healthMid = await server.health();
  assert.ok(healthMid.controlLimited > healthBefore.controlLimited);

  // RTC requires both peers in voice and a valid kind/data.
  a.sendJson({ t: 'voice-join' });
  b.sendJson({ t: 'voice-join' });
  await a.waitJson('voice-peers');
  await b.waitJson('voice-peers');
  const rtcBefore = await server.health();
  const targetId = bId(b);
  for (let i = 0; i < 300; i++) {
    a.sendJson({ t: 'rtc', to: targetId, kind: 'candidate', data: { candidate: 'x' } });
  }
  await sleep(150);
  const rtcReceived = b.frames.filter((f) => f.json?.t === 'rtc').length;
  assert.ok(rtcReceived <= 80, `expected <=80 relayed rtc, got ${rtcReceived}`);
  assert.ok(rtcReceived >= 1);
  const rtcAfter = await server.health();
  assert.ok(rtcAfter.rtcLimited > rtcBefore.rtcLimited);
  assert.ok(rtcAfter.rtcRelayed > rtcBefore.rtcRelayed);

  // Invalid rtc payloads are ignored (fresh client so the rtc bucket is refilled).
  const c = await RawClient.connect(server.port, `/ws?room=${room}&name=c&v=2`);
  await c.waitJson('welcome');
  c.sendJson({ t: 'voice-join' });
  await c.waitJson('voice-peers');
  const invalidBefore = (await server.health()).invalid;
  c.sendJson({ t: 'rtc', to: targetId, kind: 'bogus', data: {} });
  c.sendJson({ t: 'rtc', to: targetId, kind: 'offer', data: 'string' });
  await sleep(80);
  assert.ok((await server.health()).invalid > invalidBefore);
  c.destroy();

  a.destroy(); b.destroy();

  function bId(client) {
    const welcome = client.frames.find((f) => f.json?.t === 'welcome');
    return welcome.json.id;
  }
});

test('voice is capped at 8 peers; 9th receives voice-full', async () => {
  const room = 'voice' + Math.floor(Math.random() * 1e6);
  const clients = [];
  for (let i = 0; i < 9; i++) {
    clients.push(await RawClient.connect(server.port, `/ws?room=${room}&name=v${i}&v=2`));
  }
  for (const client of clients) await client.waitJson('welcome');
  const healthBefore = await server.health();

  for (let i = 0; i < 8; i++) {
    clients[i].sendJson({ t: 'voice-join' });
    await clients[i].waitJson('voice-peers');
  }
  clients[8].sendJson({ t: 'voice-join' });
  const full = (await clients[8].waitJson('voice-full')).json;
  assert.equal(full.max, 8);
  await sleep(60);
  assert.equal(clients[8].frames.some((f) => f.json?.t === 'voice-peers'), false);
  const health = await server.health();
  assert.ok(health.voice - healthBefore.voice >= 8);
  assert.ok(health.voiceFull > healthBefore.voiceFull);
  assert.ok(health.voiceJoins >= healthBefore.voiceJoins + 8);

  // After one peer leaves, the 9th can join.
  clients[0].sendJson({ t: 'voice-leave' });
  await clients[1].waitJson('voice-leave', (m) => m.id !== undefined);
  clients[8].sendJson({ t: 'voice-join' });
  const peers = (await clients[8].waitJson('voice-peers')).json;
  assert.equal(peers.peers.length, 7);

  for (const client of clients) client.destroy();
});

test('ALLOW_ORIGINS rejects unlisted origins and accepts listed ones', async () => {
  const guarded = await startServer({ ALLOW_ORIGINS: 'https://ok.example, http://localhost:5173' });
  try {
    await assert.rejects(
      RawClient.connect(guarded.port, '/ws?room=o&name=x', { origin: 'https://evil.example' }),
      /403/,
    );
    const allowed = await RawClient.connect(guarded.port, '/ws?room=o&name=x', { origin: 'https://ok.example' });
    await allowed.waitJson('welcome');
    const noOrigin = await RawClient.connect(guarded.port, '/ws?room=o&name=y');
    await noOrigin.waitJson('welcome');
    allowed.destroy();
    noOrigin.destroy();
  } finally {
    await guarded.stop();
  }
});

test('private room checks admission before presence, rejects legacy and replaces a reconnecting session',async t=>{
  const room='private-room';
  async function join(params,expected='welcome',legacy=false){
    const c=await RawClient.connect(server.port,'/ws?room='+room+'&v=2'+(legacy?'':'&lobby=1'));
    t.after(()=>c.destroy());
    if(!legacy){
      await c.waitJson('challenge');
      c.sendJson({t:'enter',...params});
    }
    return (await c.waitJson(expected)).json;
  }
  const password='test-guest',session=randomBytes(16).toString('hex');
  const a=await join({create:true,password,session});
  assert.equal(a.private,true);
  assert.equal((await join({},'denied',true)).reason,'locked');
  assert.equal((await join({password:'bad'},'denied')).reason,'wrong');
  assert.equal((await join({create:true,password},'denied')).reason,'exists');
  const b=await join({password,session});
  assert.equal(b.players.length,1);
  assert.notEqual(a.id,b.id);
  assert.equal((await join({password})).players.length,2);
});
