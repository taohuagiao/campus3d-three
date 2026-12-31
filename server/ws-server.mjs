// Minimal multiplayer relay for campus3d: zero dependencies, Node 22+.
// HTTP /health + WebSocket /ws?room=<name>&name=<nickname>[&v=2]
//
// Protocol v1 (legacy): clients send {"t":"state",...} and receive full
// {"t":"state",id,...}. Protocol v2 (?v=2) additionally receives server
// receive timestamp `ts` and, in rooms larger than 8 players, batched
// 50 ms dirty-state ticks. Small rooms (<= 8 players) receive state directly.
// Key transitions (anim/mode/avatar switch, jump takeoff/landing) are always
// broadcast immediately as {"t":"state"} to every client in every room.

import { createServer } from 'node:http';
import { createHash, randomUUID, timingSafeEqual, scrypt } from 'node:crypto';

const PORT = Number(process.env.PORT || 8081);
const MAX_PLAYERS_PER_ROOM = 64;
const MAX_VOICE_PEERS = 8;
const SMALL_ROOM_LIMIT = 8;
const TICK_MS = 50;
const ROOM_RE = /^[A-Za-z0-9_-]{1,24}$/;
const MAX_FRAME = 8 * 1024;
const MAX_BUFFER = MAX_FRAME * 4;
const STATE_MIN_INTERVAL_MS = 25;
const HEARTBEAT_MS = 30000;
const PLAYER_TIMEOUT_MS = 75000;
const MAX_COORD = 5000;
const MAX_SPEED = 60;
const MAX_JUMP = 4;
const AIRBORNE_EPS = 0.05;
const CONTROL_RATE = 30; // messages / second, burst 30
const RTC_RATE = 60; // messages / second, burst 60
const ALLOW_ORIGINS = String(process.env.ALLOW_ORIGINS || '')
  .split(',')
  .map((value) => value.trim().replace(/\/$/, '').toLowerCase())
  .filter(Boolean);

const rooms = new Map();
const utf8 = new TextDecoder('utf-8', { fatal: true });
const PING_FRAME = Buffer.from([0x89, 0x00]);

const stats = {
  startedAt: Date.now(),
  connections: 0,
  closed: 0,
  framesIn: 0,
  framesOut: 0,
  bytesIn: 0,
  bytesOut: 0,
  messages: 0,
  stateIn: 0,
  stateOut: 0,
  ticksOut: 0,
  tickPlayers: 0,
  snapshots: 0,
  dropped: 0,
  throttledState: 0,
  rateLimited: 0,
  controlLimited: 0,
  rtcLimited: 0,
  rtcRelayed: 0,
  voiceJoins: 0,
  voiceFull: 0,
  invalid: 0,
  protocolErrors: 0,
  timeouts: 0,
};

function roomOf(name) {
  let room = rooms.get(name);
  if (!room) {
    room = new Map();
    room.dirty = new Set();
    rooms.set(name, room);
  }
  return room;
}

function cleanName(value) {
  return String(value || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
}

function cleanAvatar(value) {
  return /^[a-z]{2,12}$/.test(String(value || '')) ? value : 'frog';
}

function finite(value, limit = MAX_COORD) {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
}

function cleanState(raw, player) {
  if (!raw || typeof raw !== 'object') return null;
  const { x, y, z, ry } = raw;
  if (![x, y, z, ry].every((v) => finite(v))) return null;
  if (raw.jump !== undefined && raw.jump !== null && (!finite(raw.jump, MAX_JUMP) || raw.jump < 0)) return null;
  if (raw.speed !== undefined && raw.speed !== null && (!finite(raw.speed, MAX_SPEED) || raw.speed < 0)) return null;
  const jump = Math.max(0, Math.round((raw.jump || 0) * 1000) / 1000);
  const speed = Math.round((raw.speed || 0) * 100) / 100;
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    z: Math.round(z * 100) / 100,
    ry: Math.round(ry * 1000) / 1000,
    speed,
    jump,
    allowVisit: raw.allowVisit === true,
    teleport: raw.teleport === true,
    mode: ['overview', 'walk', 'fly'].includes(raw.mode) ? raw.mode : 'overview',
    avatar: cleanAvatar(raw.avatar),
    anim: ['idle', 'walk', 'run', 'fly', 'laugh', 'clip'].includes(raw.anim) ? raw.anim : 'idle',
    name: cleanName(raw.name) || player.name,
  };
}

function isKeyTransition(prev, next) {
  if (!prev) return false;
  if (next.teleport || prev.allowVisit !== next.allowVisit || prev.anim !== next.anim || prev.mode !== next.mode || prev.avatar !== next.avatar) return true;
  return (prev.jump > AIRBORNE_EPS) !== (next.jump > AIRBORNE_EPS);
}

function encodeFrame(opcode, payload = Buffer.alloc(0)) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function sendSnapshot(player) {
  if (player.closed || player.closing || player.socket.destroyed) return;
  const room = rooms.get(player.room);
  if (!room) return;
  stats.snapshots++;
  if (player.v2) {
    writeJson(player, { t: 'snapshot', ts: Date.now(), players: snapshotOf(room) }, true);
    return;
  }
  for (const other of room.values()) {
    if (other === player || other.closed) continue;
    writeJson(player, { t: 'state', id: other.id, ...other.state }, true);
  }
}

// Low-level frame writer with backpressure handling. Droppable state frames
// are discarded while the socket is congested; once it drains, a full snapshot
// is sent so protocol-v2 clients converge again.
function writeFrame(player, frame, droppable = false) {
  if (player.closed || player.closing || player.socket.destroyed) return false;
  if (player.backpressured && droppable) {
    stats.dropped++;
    return false;
  }
  let ok;
  try {
    ok = player.socket.write(frame);
  } catch {
    player.closed = true;
    return false;
  }
  stats.framesOut++;
  stats.bytesOut += frame.length;
  if (!ok && !player.backpressured) {
    player.backpressured = true;
    try { player.socket.setNoDelay(true); } catch { /* ignore */ }
  }
  return !player.backpressured;
}

function writeJson(player, message, droppable = false) {
  return writeFrame(player, encodeFrame(0x1, Buffer.from(JSON.stringify(message))), droppable);
}

function send(player, message, droppable = false) {
  return writeJson(player, message, droppable);
}

function broadcast(roomOrName, message, except, droppable = false) {
  const room = typeof roomOrName === 'string' ? rooms.get(roomOrName) : roomOrName;
  if (!room) return;
  const frame = encodeFrame(0x1, Buffer.from(JSON.stringify(message)));
  for (const player of room.values()) {
    if (player === except) continue;
    writeFrame(player, frame, droppable);
  }
}

function snapshotOf(room) {
  return [...room.values()].map((p) => ({ id: p.id, ...p.state, ts: p.stateTs || Date.now() }));
}

function broadcastState(room, except, id, state, ts, legacyOnly = false) {
  let legacyFrame = null;
  let v2Frame = null;
  for (const player of room.values()) {
    if (player === except || player.closed || player.closing) continue;
    if (legacyOnly && player.v2) continue;
    if (player.v2) {
      if (!v2Frame) v2Frame = encodeFrame(0x1, Buffer.from(JSON.stringify({ t: 'state', id, ...state, ts })));
      if (writeFrame(player, v2Frame, true)) stats.stateOut++;
    } else {
      if (!legacyFrame) legacyFrame = encodeFrame(0x1, Buffer.from(JSON.stringify({ t: 'state', id, ...state })));
      if (writeFrame(player, legacyFrame, true)) stats.stateOut++;
    }
  }
}

function allowRate(player, name, rate, burst) {
  const bucket = player.buckets[name];
  const now = Date.now();
  const elapsed = Math.max(0, now - bucket.last) / 1000;
  bucket.last = now;
  bucket.tokens = Math.min(burst, bucket.tokens + elapsed * rate);
  if (bucket.tokens < 1) {
    stats.rateLimited++;
    if (name === 'rtc') stats.rtcLimited++;
    else stats.controlLimited++;
    return false;
  }
  bucket.tokens -= 1;
  return true;
}

function leave(player) {
  clearTimeout(player.handshake);
  if (player.left || !player.admitted) return;
  player.left = true;
  const room = rooms.get(player.room);
  if (!room) return;
  room.delete(player.id);
  room.dirty?.delete(player);
  if (!room.size) {
    rooms.delete(player.room);
    // Keep only the verifier during a temporary loss of the last client.
    if (room.lock) {
      const lock = room.lock;
      privateRooms.set(player.room, lock);
      lock.expiry = setTimeout(() => privateRooms.delete(player.room), 90000).unref();
    }
    return;
  }
  if (room.size <= SMALL_ROOM_LIMIT) room.dirty?.clear();
  if (player.voice) {
    player.voice = false;
    broadcast(room, { t: 'voice-leave', id: player.id });
  }
  broadcast(room, { t: 'leave', id: player.id });
}

function voicePeers(room) {
  return [...room.values()].filter((p) => p.voice).map((p) => ({ id: p.id, name: p.name }));
}

function closeWith(player, code, reason = '') {
  if (player.closing || player.closed) return;
  player.closing = true;
  player.frag = null;
  const reasonBuf = Buffer.from(String(reason)).subarray(0, 123);
  const payload = Buffer.alloc(2 + reasonBuf.length);
  payload.writeUInt16BE(code, 0);
  reasonBuf.copy(payload, 2);
  try { player.socket.end(encodeFrame(0x8, payload)); } catch { player.socket.destroy(); }
}

function protocolError(player, code, reason = '') {
  stats.protocolErrors++;
  closeWith(player, code, reason);
}

function decodeUtf8(payload) {
  try {
    return utf8.decode(payload);
  } catch {
    return null;
  }
}

// Parse one or more complete client frames from a growing buffer.
function parseFrames(player, chunk) {
  if (player.closing || player.closed) return;
  stats.bytesIn += chunk.length;
  player.buffer = player.buffer.length ? Buffer.concat([player.buffer, chunk]) : chunk;
  while (!player.closing && player.buffer.length >= 2) {
    const buf = player.buffer;
    const fin = (buf[0] & 0x80) !== 0;
    const rsv = buf[0] & 0x70;
    const opcode = buf[0] & 0x0f;
    const masked = (buf[1] & 0x80) !== 0;
    let len = buf[1] & 0x7f;
    let offset = 2;
    if (rsv !== 0) return protocolError(player, 1002, 'rsv');
    if (len === 126) {
      if (buf.length < 4) return;
      len = buf.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      if (buf.length < 10) return;
      const big = buf.readBigUInt64BE(2);
      if (big > BigInt(MAX_FRAME)) return closeWith(player, 1009, 'too large');
      len = Number(big);
      offset = 10;
    }
    const isControl = (opcode & 0x8) !== 0;
    if (isControl) {
      if (!fin) return protocolError(player, 1002, 'fragmented control');
      if (len > 125) return protocolError(player, 1002, 'control too large');
      if ((buf[1] & 0x7f) > 125) return protocolError(player, 1002, 'control too large');
    } else if (len > MAX_FRAME) {
      return closeWith(player, 1009, 'too large');
    }
    if (!masked) return protocolError(player, 1002, 'unmasked');
    if (buf.length < offset + 4 + len) return;
    const mask = buf.subarray(offset, offset + 4);
    const payload = Buffer.from(buf.subarray(offset + 4, offset + 4 + len));
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    player.buffer = buf.subarray(offset + 4 + len);
    player.lastSeen = Date.now();
    stats.framesIn++;

    if (opcode === 0x8) {
      // Close frame: validate, echo and end.
      if (payload.length === 1) return protocolError(player, 1002, 'bad close');
      if (payload.length >= 2) {
        const code = payload.readUInt16BE(0);
        const valid = (code >= 1000 && code <= 1014 && ![1004, 1005, 1006].includes(code)) || (code >= 3000 && code <= 4999);
        if (!valid) return protocolError(player, 1002, 'bad close code');
        if (decodeUtf8(payload.subarray(2)) === null) return protocolError(player, 1007, 'bad utf8');
      }
      player.closing = true;
      player.frag = null;
      try { player.socket.end(encodeFrame(0x8, payload)); } catch { player.socket.destroy(); }
      return;
    }
    if (opcode === 0x9) {
      // Protocol ping: reply with pong carrying the same payload.
      writeFrame(player, encodeFrame(0xA, payload), true);
      continue;
    }
    if (opcode === 0xA) continue; // protocol pong keepalive (lastSeen updated above)

    if (opcode === 0x1) {
      if (player.frag) return protocolError(player, 1002, 'interleaved data');
      if (fin) {
        const text = decodeUtf8(payload);
        if (text === null) return protocolError(player, 1007, 'bad utf8');
        handleMessage(player, text);
      } else {
        player.frag = { chunks: [payload], len: payload.length };
        if (player.frag.len > MAX_FRAME) return closeWith(player, 1009, 'too large');
      }
      continue;
    }
    if (opcode === 0x0) {
      if (!player.frag) return protocolError(player, 1002, 'unexpected continuation');
      player.frag.chunks.push(payload);
      player.frag.len += payload.length;
      if (player.frag.len > MAX_FRAME) return closeWith(player, 1009, 'too large');
      if (fin) {
        const combined = Buffer.concat(player.frag.chunks, player.frag.len);
        player.frag = null;
        const text = decodeUtf8(combined);
        if (text === null) return protocolError(player, 1007, 'bad utf8');
        handleMessage(player, text);
      }
      continue;
    }
    if (opcode === 0x2) return protocolError(player, 1003, 'binary unsupported');
    return protocolError(player, 1002, 'bad opcode');
  }
  // Only leftover bytes of an incomplete frame count against the buffer cap.
  if (!player.closing && player.buffer.length > MAX_BUFFER) {
    closeWith(player, 1009, 'too large');
  }
}

const privateRooms = new Map();
let pendingHashes = 0;

function rejectEntry(player, reason) {
  send(player, {t:'denied', reason});
  closeWith(player, 1008, reason);
}

function admit(player, request = {}) {
  const key = player.room;
  const existing = rooms.get(key);
  const lock = existing?.lock ?? privateRooms.get(key);
  const password = typeof request.password === 'string' ? request.password : '';
  if (request.create && (existing || lock || key === 'main')) return rejectEntry(player,'exists');
  if (password.length > 64 || (request.create && password && password.length < 6))
    return rejectEntry(player,'invalid');
  if (lock && !password) return rejectEntry(player,'locked');
  if (!lock && !request.create && (password || request.private)) return rejectEntry(player,'expired');

  function finish(verified) {
    if (player.closed || player.closing) return;
    if (request.create && (rooms.has(key) || privateRooms.has(key))) return rejectEntry(player,'exists');
    if (lock && (rooms.get(key)?.lock ?? privateRooms.get(key)) !== lock) return rejectEntry(player,'expired');
    const room = roomOf(key);
    if (verified) {
      clearTimeout(verified.expiry);
      privateRooms.delete(key);
      room.lock = verified;
    }
    const token = request.session;
    if (typeof token === 'string' && /^[a-f0-9-]{32,40}$/i.test(token)) {
      player.session = token;
      const old = [...room.values()].find(p => p.session === token);
      if (old) {
        room.set(player.id, player);
        leave(old);
        closeWith(old, 1000, 'replaced');
      }
    }
    if (!room.has(player.id) && room.size >= MAX_PLAYERS_PER_ROOM) return rejectEntry(player,'full');
    clearTimeout(player.handshake);
    player.admitted = true;
    room.set(player.id, player);
    stats.connections++;
    send(player, {t:'welcome', id:player.id, room:key, private:!!room.lock, name:player.name, players:snapshotOf(room)});
    broadcast(room, {t:'join', id:player.id, name:player.name, avatar:player.state.avatar}, player);
  }

  if (!password) return finish();
  if (pendingHashes >= 4) return rejectEntry(player,'busy');
  const salt = lock?.salt ?? randomUUID();
  pendingHashes++;
  scrypt(password, salt, 32, (error, hash) => {
    pendingHashes--;
    if (error) return rejectEntry(player,'busy');
    if (lock && !timingSafeEqual(hash,lock.hash)) return rejectEntry(player,'wrong');
    finish(lock ?? {salt,hash});
  });
}

function handleMessage(player, text) {
  if (text.length > MAX_FRAME) return;
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    stats.invalid++;
    return;
  }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return;
  stats.messages++;
  player.lastSeen = Date.now();

  if (!player.admitted) {
    if (msg.t === 'enter' && !player.entering) {
      player.entering = true;
      admit(player, msg);
    }
    return;
  }
  if (player.left || player.closing) return;
  if (msg.t === 'ping') {
    if (!allowRate(player, 'control', CONTROL_RATE, CONTROL_RATE)) return;
    send(player, { t: 'pong', ts: msg.ts });
    return;
  }

  if (msg.t === 'state') {
    const state = cleanState(msg, player);
    if (!state) {
      stats.invalid++;
      return;
    }
    const now = Date.now();
    const key = isKeyTransition(player.state, state);
    if (!key && now - player.lastStateAt < STATE_MIN_INTERVAL_MS) {
      stats.throttledState++;
      return;
    }
    player.lastStateAt = now;
    const room = rooms.get(player.room);
    if (!room) return;
    if (state.name !== player.name) {
      player.name = state.name;
      broadcast(room, { t: 'rename', id: player.id, name: state.name });
    }
    player.state = state;
    player.stateTs = now;
    stats.stateIn++;

    if (key) {
      room.dirty.delete(player);
      broadcastState(room, player, player.id, state, now, false);
      return;
    }
    if (room.size <= SMALL_ROOM_LIMIT) {
      room.dirty.clear();
      broadcastState(room, player, player.id, state, now, false);
    } else {
      // Legacy clients keep receiving live state; v2 clients get 50 ms dirty ticks.
      broadcastState(room, player, player.id, state, now, true);
      room.dirty.add(player);
    }
    return;
  }

  if (msg.t === 'name') {
    if (!allowRate(player, 'control', CONTROL_RATE, CONTROL_RATE)) return;
    const name = cleanName(msg.name);
    if (!name || name === player.name) return;
    player.name = name;
    if (player.state) {
      player.state.name = name;
      player.stateTs = Date.now();
    }
    broadcast(player.room, { t: 'rename', id: player.id, name });
    return;
  }

  if (msg.t === 'voice-join') {
    if (!allowRate(player, 'control', CONTROL_RATE, CONTROL_RATE)) return;
    const room = rooms.get(player.room);
    if (!room) return;
    if (!player.voice) {
      const current = voicePeers(room).length;
      if (current >= MAX_VOICE_PEERS) {
        stats.voiceFull++;
        send(player, { t: 'voice-full', max: MAX_VOICE_PEERS });
        return;
      }
      player.voice = true;
      stats.voiceJoins++;
      broadcast(room, { t: 'voice-join', id: player.id, name: player.name }, player);
      console.log(`[ws] voice-join ${player.id} room=${player.room} peers=${current}`);
    }
    const peers = voicePeers(room).filter((p) => p.id !== player.id);
    send(player, { t: 'voice-peers', peers });
    return;
  }

  if (msg.t === 'voice-leave') {
    if (!allowRate(player, 'control', CONTROL_RATE, CONTROL_RATE)) return;
    if (!player.voice) return;
    player.voice = false;
    broadcast(player.room, { t: 'voice-leave', id: player.id });
    console.log(`[ws] voice-leave ${player.id} room=${player.room}`);
    return;
  }

  if (msg.t === 'rtc') {
    if (!allowRate(player, 'rtc', RTC_RATE, RTC_RATE)) return;
    if (!player.voice || typeof msg.to !== 'string' || msg.to === player.id) return;
    if (!['offer', 'answer', 'candidate'].includes(msg.kind)) {
      stats.invalid++;
      return;
    }
    if (!msg.data || typeof msg.data !== 'object' || Array.isArray(msg.data)) {
      stats.invalid++;
      return;
    }
    const target = rooms.get(player.room)?.get(msg.to);
    if (!target || !target.voice || target.closed) return;
    stats.rtcRelayed++;
    send(target, { t: 'rtc', from: player.id, kind: msg.kind, data: msg.data }, true);
    return;
  }
}

function originAllowed(origin) {
  if (!ALLOW_ORIGINS.length || ALLOW_ORIGINS.includes('*')) return true;
  if (!origin) return true; // non-browser clients
  const value = String(origin).trim().replace(/\/$/, '').toLowerCase();
  return ALLOW_ORIGINS.includes(value);
}

function handleUpgrade(request, socket, head) {
  let url;
  try {
    url = new URL(request.url, 'http://localhost');
  } catch {
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    return;
  }
  if (url.pathname !== '/ws') {
    socket.end('HTTP/1.1 404 Not Found\r\n\r\n');
    return;
  }
  if (!originAllowed(request.headers.origin)) {
    socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n');
    return;
  }
  const key = request.headers['sec-websocket-key'];
  const upgrade = String(request.headers.upgrade || '').toLowerCase();
  const version = String(request.headers['sec-websocket-version'] || '');
  if (upgrade !== 'websocket' || !key) {
    socket.end('HTTP/1.1 426 Upgrade Required\r\nSec-WebSocket-Version: 13\r\n\r\n');
    return;
  }
  if (version !== '13') {
    socket.end('HTTP/1.1 426 Upgrade Required\r\nSec-WebSocket-Version: 13\r\n\r\n');
    return;
  }
  const roomName = ROOM_RE.test(url.searchParams.get('room') || '') ? url.searchParams.get('room') : 'main';
  const lobby = url.searchParams.get('lobby') === '1';
  if (!lobby && rooms.get(roomName)?.size >= MAX_PLAYERS_PER_ROOM) {
    socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n');
    return;
  }
  const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  socket.setNoDelay(true);

  const now = Date.now();
  const player = {
    id: randomUUID().slice(0, 8),
    name: cleanName(url.searchParams.get('name')) || '游客' + Math.floor(1000 + Math.random() * 9000),
    room: roomName,
    socket,
    v2: url.searchParams.get('v') === '2',
    buffer: Buffer.alloc(0),
    frag: null,
    state: { x: 0, y: 0, z: 0, ry: 0, speed: 0, jump: 0, mode: 'overview', avatar: 'frog', anim: 'idle', name: '' },
    stateTs: now,
    lastSeen: now,
    lastStateAt: 0,
    voice: false,
    closed: false,
    closing: false,
    left: false,
    backpressured: false,
    buckets: {
      control: { tokens: CONTROL_RATE, last: now },
      rtc: { tokens: RTC_RATE, last: now },
    },
  };
  player.state.name = player.name;
  if (lobby) {
    player.handshake = setTimeout(() => socket.destroy(), 10000).unref();
    send(player, {t:'challenge'});
  } else admit(player);

  socket.on('drain', () => {
    if (player.closed || player.closing) return;
    player.backpressured = false;
    if (player.admitted) sendSnapshot(player);
  });
  socket.on('data', (chunk) => {
    try {
      parseFrames(player, chunk);
    } catch (error) {
      console.warn('[ws] parse error', error?.message);
      protocolError(player, 1011, 'server error');
    }
  });
  const close = () => {
    if (player.closed && player.left) return;
    player.closed = true;
    player.closing = true;
    closePlayer(player);
    const size = rooms.get(roomName)?.size ?? 0;
    console.log(`[ws] leave ${player.id} room=${roomName} size=${size}`);
    stats.closed++;
  };
  socket.on('close', close);
  socket.on('error', () => {
    try { socket.destroy(); } catch { /* ignore */ }
    close();
  });
  if (head && head.length) parseFrames(player, head);
}

const server = createServer((request, response) => {
  if (request.url === '/health') {
    let players = 0;
    let voice = 0;
    for (const room of rooms.values()) {
      players += room.size;
      for (const player of room.values()) if (player.voice) voice++;
    }
    response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    response.end(JSON.stringify({
      ok: true,
      rooms: rooms.size,
      players,
      voice,
      uptimeMs: Date.now() - stats.startedAt,
      ...stats,
      startedAt: undefined,
    }));
    return;
  }
  response.writeHead(404, { 'content-type': 'text/plain' });
  response.end('not found');
});

server.on('upgrade', (request, socket, head) => {
  socket.on('error', () => {});
  handleUpgrade(request, socket, head);
});

// Batched dirty-state ticks for rooms larger than SMALL_ROOM_LIMIT.
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (!room.size) continue;
    if (room.size <= SMALL_ROOM_LIMIT) {
      if (room.dirty.size) room.dirty.clear();
      continue;
    }
    if (!room.dirty.size) continue;
    const entries = [];
    for (const player of room.dirty) {
      if (player.closed || player.left || !room.has(player.id)) continue;
      entries.push({ id: player.id, ...player.state, ts: player.stateTs });
    }
    room.dirty.clear();
    if (!entries.length) continue;
    const frame = encodeFrame(0x1, Buffer.from(JSON.stringify({ t: 'tick', ts: now, players: entries })));
    let sent = 0;
    for (const player of room.values()) {
      if (!player.v2 || player.closed || player.closing) continue;
      if (writeFrame(player, frame, true)) sent++;
    }
    stats.ticksOut++;
    stats.tickPlayers += entries.length;
    stats.stateOut += sent;
  }
}, TICK_MS).unref();

// Drop dead connections, ping idle ones and wait for protocol pong keepalive.
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    for (const player of [...room.values()]) {
      if (now - player.lastSeen > PLAYER_TIMEOUT_MS) {
        stats.timeouts++;
        player.closed = true;
        closePlayer(player);
        try { player.socket.destroy(); } catch { /* ignore */ }
      } else if (!player.closed && !player.closing && !player.socket.destroyed && !player.backpressured) {
        writeFrame(player, PING_FRAME, true);
      }
    }
  }
}, HEARTBEAT_MS).unref();

function closePlayer(player) {
  if (player.left) return;
  player.closing = true;
  player.frag = null;
  leave(player);
}

server.listen(PORT, process.env.WS_HOST || '0.0.0.0', () => {
  console.log(`[ws] listening on :${PORT}`);
});

function shutdown() {
  for (const room of rooms.values()) {
    for (const player of [...room.values()]) {
      player.closed = true;
      try { player.socket.destroy(); } catch { /* ignore */ }
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
