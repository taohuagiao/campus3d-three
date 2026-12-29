// Minimal multiplayer relay for campus3d: zero dependencies, Node 22+.
// HTTP /health + WebSocket /ws?room=<name>&name=<nickname>
// Rooms are in memory; clients send {"t":"state",...} and receive snapshots.

import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';

const PORT = Number(process.env.PORT || 8081);
const MAX_PLAYERS_PER_ROOM = 64;
const ROOM_RE = /^[A-Za-z0-9_-]{1,24}$/;
const MAX_FRAME = 8 * 1024;
const STATE_MIN_INTERVAL_MS = 25;
const HEARTBEAT_MS = 30000;
const PLAYER_TIMEOUT_MS = 75000;
const MAX_COORD = 5000;

const rooms = new Map();

function roomOf(name) {
  let room = rooms.get(name);
  if (!room) {
    room = new Map();
    rooms.set(name, room);
  }
  return room;
}

function cleanName(value) {
  return String(value || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
}

function cleanAvatar(value) {
  return /^[a-z]{2,12}$/.test(String(value || '')) ? value : 'dragon';
}

function finite(value, limit = MAX_COORD) {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
}

function cleanState(raw, player) {
  if (!raw || typeof raw !== 'object') return null;
  const { x, y, z, ry } = raw;
  if (![x, y, z, ry].every((v) => finite(v))) return null;
  const mode = ['overview', 'walk', 'fly'].includes(raw.mode) ? raw.mode : 'overview';
  const avatar = cleanAvatar(raw.avatar);
  const state = {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    z: Math.round(z * 100) / 100,
    ry: Math.round(ry * 1000) / 1000,
    mode,
    avatar,
    anim: ['idle', 'walk', 'run', 'fly', 'laugh', 'clip'].includes(raw.anim) ? raw.anim : 'idle',
    name: cleanName(raw.name) || player.name,
  };
  if (state.name !== player.name) {
    player.name = state.name;
    broadcast(player.room, { t: 'rename', id: player.id, name: state.name }, player);
  }
  return state;
}

function encodeFrame(text) {
  const payload = Buffer.from(text);
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function send(player, message) {
  if (player.closed || player.socket.destroyed) return;
  try {
    player.socket.write(encodeFrame(JSON.stringify(message)));
  } catch {
    player.closed = true;
  }
}

function broadcast(roomName, message, except) {
  const room = rooms.get(roomName);
  if (!room) return;
  const frame = encodeFrame(JSON.stringify(message));
  for (const player of room.values()) {
    if (player === except || player.closed || player.socket.destroyed) continue;
    try {
      player.socket.write(frame);
    } catch {
      player.closed = true;
    }
  }
}

function snapshotOf(room) {
  return [...room.values()].map((p) => ({ id: p.id, name: p.name, ...p.state }));
}

function leave(player) {
  if (player.closed && player.left) return;
  player.left = true;
  const room = rooms.get(player.room);
  if (!room) return;
  room.delete(player.id);
  if (!room.size) rooms.delete(player.room);
  else {
    if (player.voice) broadcast(player.room, { t: 'voice-leave', id: player.id });
    broadcast(player.room, { t: 'leave', id: player.id });
  }
}

function voicePeers(room) {
  return [...room.values()].filter((p) => p.voice).map((p) => ({ id: p.id, name: p.name }));
}

// Parse one complete client frame from a growing buffer.
function parseFrames(player, chunk) {
  player.buffer = Buffer.concat([player.buffer, chunk]);
  if (player.buffer.length > MAX_FRAME * 4) {
    player.socket.destroy();
    return;
  }
  while (player.buffer.length >= 2) {
    const buf = player.buffer;
    const fin = (buf[0] & 0x80) !== 0;
    const opcode = buf[0] & 0x0f;
    const masked = (buf[1] & 0x80) !== 0;
    let len = buf[1] & 0x7f;
    let offset = 2;
    if (len === 126) {
      if (buf.length < 4) return;
      len = buf.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      if (buf.length < 10) return;
      const big = buf.readBigUInt64BE(2);
      if (big > BigInt(MAX_FRAME)) return player.socket.destroy();
      len = Number(big);
      offset = 10;
    }
    if (len > MAX_FRAME) return player.socket.destroy();
    if (!masked) return player.socket.destroy();
    if (buf.length < offset + 4 + len) return;
    const mask = buf.subarray(offset, offset + 4);
    const payload = Buffer.from(buf.subarray(offset + 4, offset + 4 + len));
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    player.buffer = buf.subarray(offset + 4 + len);

    if (opcode === 0x8) {
      // Close frame: echo close and drop.
      try { player.socket.end(Buffer.from([0x88, 0x00])); } catch { /* ignore */ }
      player.socket.destroy();
      return;
    }
    if (opcode === 0x9) {
      // Ping: reply pong with the same payload.
      const pong = Buffer.concat([Buffer.from([0x8a, payload.length]), payload]);
      try { player.socket.write(pong); } catch { /* ignore */ }
      continue;
    }
    if (opcode === 0x1 && fin) handleMessage(player, payload.toString('utf8'));
  }
}

function handleMessage(player, text) {
  if (text.length > MAX_FRAME) return;
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    return;
  }
  if (!msg || typeof msg !== 'object') return;
  player.lastSeen = Date.now();

  if (msg.t === 'ping') {
    send(player, { t: 'pong', ts: msg.ts });
    return;
  }
  if (msg.t === 'state') {
    const now = Date.now();
    if (now - player.lastStateAt < STATE_MIN_INTERVAL_MS) return;
    player.lastStateAt = now;
    const state = cleanState(msg, player);
    if (!state) return;
    player.state = state;
    broadcast(player.room, { t: 'state', id: player.id, ...state }, player);
    return;
  }
  if (msg.t === 'name') {
    const name = cleanName(msg.name);
    if (!name || name === player.name) return;
    player.name = name;
    broadcast(player.room, { t: 'rename', id: player.id, name });
    return;
  }
  if (msg.t === 'voice-join') {
    const room = rooms.get(player.room);
    if (!room) return;
    const peers = voicePeers(room).filter((p) => p.id !== player.id);
    if (!player.voice) {
      player.voice = true;
      broadcast(player.room, { t: 'voice-join', id: player.id, name: player.name }, player);
      console.log(`[ws] voice-join ${player.id} room=${player.room} peers=${peers.length}`);
    }
    send(player, { t: 'voice-peers', peers });
    return;
  }
  if (msg.t === 'voice-leave') {
    if (!player.voice) return;
    player.voice = false;
    broadcast(player.room, { t: 'voice-leave', id: player.id });
    console.log(`[ws] voice-leave ${player.id} room=${player.room}`);
    return;
  }
  if (msg.t === 'rtc') {
    if (!player.voice || !msg.to || typeof msg.to !== 'string') return;
    const target = rooms.get(player.room)?.get(msg.to);
    if (!target || !target.voice) return;
    send(target, { t: 'rtc', from: player.id, kind: msg.kind, data: msg.data });
    return;
  }
}

function handleUpgrade(request, socket) {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname !== '/ws') {
    socket.end('HTTP/1.1 404 Not Found\r\n\r\n');
    return;
  }
  const key = request.headers['sec-websocket-key'];
  const upgrade = String(request.headers.upgrade || '').toLowerCase();
  if (upgrade !== 'websocket' || !key) {
    socket.end('HTTP/1.1 426 Upgrade Required\r\nSec-WebSocket-Version: 13\r\n\r\n');
    return;
  }
  const roomName = ROOM_RE.test(url.searchParams.get('room') || '') ? url.searchParams.get('room') : 'main';
  const room = roomOf(roomName);
  if (room.size >= MAX_PLAYERS_PER_ROOM) {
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

  const player = {
    id: randomUUID().slice(0, 8),
    name: cleanName(url.searchParams.get('name')) || '游客' + Math.floor(1000 + Math.random() * 9000),
    room: roomName,
    socket,
    buffer: Buffer.alloc(0),
    state: { x: 0, y: 0, z: 0, ry: 0, mode: 'overview', avatar: 'dragon', anim: 'idle', name: '' },
    lastSeen: Date.now(),
    lastStateAt: 0,
    closed: false,
    left: false,
  };
  player.state.name = player.name;
  room.set(player.id, player);

  send(player, { t: 'welcome', id: player.id, room: roomName, name: player.name, players: snapshotOf(room) });
  broadcast(roomName, { t: 'join', id: player.id, name: player.name, avatar: player.state.avatar }, player);
  console.log(`[ws] join ${player.id} ${player.name} room=${roomName} size=${room.size}`);

  socket.on('data', (chunk) => {
    try {
      parseFrames(player, chunk);
    } catch (error) {
      console.warn('[ws] parse error', error?.message);
      socket.destroy();
    }
  });
  const close = () => {
    if (player.closed && player.left) return;
    player.closed = true;
    leave(player);
    const size = rooms.get(roomName)?.size ?? 0;
    console.log(`[ws] leave ${player.id} room=${roomName} size=${size}`);
  };
  socket.on('close', close);
  socket.on('error', close);
}

const server = createServer((request, response) => {
  if (request.url === '/health') {
    let players = 0;
    for (const room of rooms.values()) players += room.size;
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ ok: true, rooms: rooms.size, players }));
    return;
  }
  response.writeHead(404, { 'content-type': 'text/plain' });
  response.end('not found');
});

server.on('upgrade', (request, socket) => {
  socket.on('error', () => {});
  handleUpgrade(request, socket);
});

// Drop dead connections and stale players.
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    for (const player of [...room.values()]) {
      if (now - player.lastSeen > PLAYER_TIMEOUT_MS) {
        player.closed = true;
        leave(player);
        try { player.socket.destroy(); } catch { /* ignore */ }
      } else if (!player.socket.destroyed) {
        try { player.socket.write(Buffer.from([0x89, 0x00])); } catch { /* ignore */ }
      }
    }
  }
}, HEARTBEAT_MS).unref();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[ws] listening on :${PORT}`);
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
