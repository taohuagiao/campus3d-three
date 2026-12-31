import { releaseModel, createEffectPool } from './remote-resources.js';
import * as THREE from 'three';
import { loadFrog, loadPink } from './baby.js';
import { buildMilkDragon } from './milk-dragon.js';
import { SnapshotBuffer } from './interp.js';

// Multiplayer presence: send local walker state, render other players with
// their real character models and play their laugh/stance sounds.

const SEND_INTERVAL_MS = 50;
const IDLE_KEEPALIVE_MS = 2000;
const PING_INTERVAL_MS = 2000;
const STALE_MS = 15000;
const BASE_RETRY_MS = 1000;
const MAX_RETRY_MS = 30000;
const OFFLINE_AFTER_FAILURES = 3;
const WALK_SPEED = 6;
const RUN_SPEED = 13;
const JUMP_EPS = 0.05;
const AVATAR_COLORS = {
  dragon: 0xf2a33c,
  frog: 0x4bbf6b,
  pink: 0xf58fb5,
};

function cleanRoom(value) {
  const room = String(value || '').trim();
  return /^[A-Za-z0-9_-]{1,24}$/.test(room) ? room : 'main';
}

function makeTag(name, color) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = '600 28px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.font = font;
  const text = String(name || '游客').slice(0, 16);
  const width = Math.ceil(ctx.measureText(text).width) + 28;
  canvas.width = width;
  canvas.height = 44;
  ctx.font = font;
  ctx.fillStyle = 'rgba(15,35,55,0.78)';
  ctx.beginPath();
  ctx.roundRect(0, 0, width, 44, 14);
  ctx.fill();
  ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
  ctx.beginPath();
  ctx.arc(16, 22, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 28, 23);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true }));
  sprite.scale.set(width / 44 * 0.72, 0.72, 1);
  sprite.center.set(0.5, 0);
  sprite.renderOrder = 20;
  return sprite;
}

function makePlaceholder(avatar) {
  const color = AVATAR_COLORS[avatar] ?? AVATAR_COLORS.dragon;
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, 0.62, 4, 10),
    new THREE.MeshStandardMaterial({ color, roughness: 0.75, transparent: true, opacity: 0.85 }),
  );
  body.position.y = 0.62;
  body.castShadow = true;
  root.add(body);
  return root;
}

// Build a fresh model instance for a remote player. GLB files are cached by
// the browser; each player gets its own skeleton and animation closures.
// Keep the original play(time, anim, stride, seconds) contract; extra motion
// inputs are trailing optional parameters so callers can grow incrementally.
async function createAvatarModel(id) {
  if (id === 'dragon') {
    const dragon = buildMilkDragon();
    return {
      root: dragon.root,
      height: 1.55 * dragon.root.scale.y,
      play(time, anim, stride, seconds, jump = 0, speed = 0) {
        const goofy = anim === 'laugh';
        const motion = anim === 'walk' || anim === 'run' ? { pace: 1, run: anim === 'run' ? 1 : 0 } : {};
        dragon.pose(time, stride, motion, jump, goofy, goofy ? 1 : 0);
      },
    };
  }
  if (id === 'frog' || id === 'pink') {
    const model = id === 'frog' ? await loadFrog() : await loadPink();
    return {
      root: model.root,
      height: 1.3 * model.root.scale.y,
      play(time, anim, stride, seconds, jump = 0, speed = 0) {
        const motion = anim === 'walk' || anim === 'run' ? { pace: 1, run: anim === 'run' ? 1 : 0 } : {};
        const amount = anim === 'laugh' ? 1 : 0;
        model.walk(time, stride, motion, jump, amount, seconds);
      },
    };
  }
  return null;
}

function soundFor(avatar, anim) {
  if (anim === 'laugh') {
    return avatar === 'dragon' ? './audio/dragon-call.mp3' : './audio/laugh.mp3';
  }
  if (anim === 'clip') return './audio/stance.mp3';
  return null;
}

export function createNet({ scene, controls, walker, camera }) {
  const params = new URLSearchParams(location.search);
  let room = cleanRoom(params.get('room'));
  let savedName = '';
  try { savedName = localStorage.getItem('campus.net.name') || ''; } catch { /* ignore */ }
  let name = savedName || '游客' + Math.floor(1000 + Math.random() * 9000);
  if (!savedName) {
    try { localStorage.setItem('campus.net.name', name); } catch { /* ignore */ }
  }

  const session = Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('');
  let entry = {private:params.get('locked')==='1'};
  let denied = '', lastReply = 0, lastPose = null, allowVisit = false;
  const players = new Map();
  const effects = createEffectPool();
  const remoteGroup = new THREE.Group();
  remoteGroup.name = 'remote-players';
  scene.add(remoteGroup);

  let socket = null;
  let selfId = null;
  const handlers = new Map();
  let retryAttempt = 0;
  let retryTimer = 0;
  let failures = 0;
  let offline = false;
  let connected = false;
  let disposed = false;
  let lastSendAt = 0;
  let lastSentSignature = null;
  let followStart = false;
  let lastPingAt = 0;
  let rtt = null;
  let muted = false;
  let audioUnlocked = false;
  let lastLocalX = null;
  let lastLocalZ = null;
  let lastLocalAt = 0;
  let fallbackSpeed = 0;

  // Unlock audio on the first user gesture so remote sounds can play.
  const unlock = () => { audioUnlocked = true; };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });

  // Small status pill injected so index.html stays untouched.
  const pill = document.createElement('button');
  pill.id = 'net-pill';
  pill.className = 'glass';
  pill.style.cssText = ''; // styled in style.css
  const dot = document.createElement('i');
  const text = document.createElement('span');
  pill.append(dot, text);
  document.querySelector('#presence')?.append(pill);

  function refreshPill() {
    dot.className = connected ? 'on' : 'off';
    const count = players.size + 1;
    if (connected) {
      const ping = rtt === null ? '' : ` · ${Math.round(rtt)}ms`;
      text.textContent = `联机 · ${count} 人${ping}`;
      pill.title = `房间 ${room} · 在线 ${count} 人` + (rtt === null ? '' : ` · RTT ${Math.round(rtt)} ms`);
      pill.style.cursor = '';
    } else if (denied) {
      text.textContent = '联机 · 进入房间';
      pill.title = '点击查看房间状态';
    } else if (offline) {
      text.textContent = '联机 · 离线 · 自动重试';
      pill.title = '连接失败，后台重试中';
      pill.style.cursor = 'pointer';
    } else {
      text.textContent = '联机 · 重连中';
      pill.title = `房间 ${room} · 正在重连`;
      pill.style.cursor = '';
    }
  }
  refreshPill();

  const onPillClick = () => {
    if (!disposed) dispatch('panel', {});
  };
  pill.addEventListener('click', onPillClick);

  function wsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = new URL(import.meta.env?.VITE_CAMPUS_WS || `${proto}//${location.host}/ws`);
    if (!['ws:', 'wss:'].includes(url.protocol)) throw new Error('Invalid WS endpoint');
    url.search = new URLSearchParams({room,name,v:'2',lobby:'1'});
    return url.href;
  }

  function addPlayer(info, receivedAt = performance.now(), pushSample = true) {
    if (!info || info.id === selfId || info.id === socket?.playerId || players.has(info.id)) return;
    const avatar = info.avatar || 'frog';
    const color = AVATAR_COLORS[avatar] ?? AVATAR_COLORS.dragon;
    const figure = {
      id: info.id,
      name: info.name || '游客',
      avatar,
      color,
      root: new THREE.Group(),
      tag: makeTag(info.name, color),
      placeholder: makePlaceholder(avatar),
      model: null,
      buffer: new SnapshotBuffer(),
      anim: info.anim || 'idle',
      lastSeen: performance.now(),
      time: 0,
      stride: 0,
      speed: 0,
      jump: 0,
      sound: null,
      soundSrc: null,
    };
    figure.tag.position.y = 1.55;
    figure.root.add(figure.placeholder, figure.tag);
    figure.root.visible=info.mode==='walk'||info.mode==='fly';
    figure.root.position.set(info.x ?? 0, info.y ?? 0, info.z ?? 0);
    figure.root.rotation.y = info.ry ?? 0;
    remoteGroup.add(figure.root);
    players.set(info.id, figure);
    if (pushSample && Number.isFinite(info.x) && Number.isFinite(info.z)) {
      figure.buffer.push({ ...info }, receivedAt);
    }
    refreshPill();
    loadFigureModel(figure);
  }

  async function loadFigureModel(figure) {
    const token = figure.loadToken = Symbol();
    try {
      const model = await createAvatarModel(figure.avatar);
      if (!model) return;
      if (players.get(figure.id) !== figure || token !== figure.loadToken) {
        releaseModel(model.root);
        return;
      }
      figure.model = model;
      releaseModel(figure.placeholder);
      figure.placeholder = null;
      figure.root.add(model.root);
      figure.tag.position.y = (model.height || 1.5) + 0.25;
      figure.model.ready = true;
    } catch (error) {
      console.warn('[net] model load failed', figure.avatar, error?.message);
    }
  }

  function removePlayer(id) {
    const figure = players.get(id);
    if (!figure) return;
    remoteGroup.remove(figure.root);
    figure.tag.material.map?.dispose();
    figure.tag.material.dispose();
    releaseModel(figure.model?.root);
    releaseModel(figure.placeholder);
    stopSound(figure);
    players.delete(id);
    refreshPill();
  }

  function updateTag(figure, name) {
    const old = figure.tag;
    const parent = old.parent;
    parent?.remove(old);
    old.material.map?.dispose();
    old.material.dispose();
    figure.name = name;
    figure.tag = makeTag(name, figure.color);
    figure.tag.position.copy(old.position);

    parent?.add(figure.tag);
  }

  function switchAvatar(figure, avatar) {
    if (!avatar || avatar === figure.avatar) return;
    figure.avatar = avatar;
    figure.color = AVATAR_COLORS[avatar] ?? AVATAR_COLORS.dragon;
    releaseModel(figure.model?.root);
    releaseModel(figure.placeholder);
    figure.model = null;
    updateTag(figure, figure.name);
    figure.placeholder = makePlaceholder(avatar);
    figure.root.add(figure.placeholder);
    loadFigureModel(figure);
  }

  function stopSound(figure) {
    if (!figure.sound) return;
    effects.release(figure.soundSrc, figure.sound);
    figure.sound = null;
    figure.soundSrc = null;
  }

  function updateSound(figure, anim, dt) {
    const wanted = soundFor(figure.avatar, anim);
    if (!wanted) {
      stopSound(figure);
      return;
    }
    if (figure.soundSrc !== wanted) {
      stopSound(figure);
      if (!audioUnlocked || muted) return;
      const audio = effects.acquire(wanted);
      audio.play().catch(() => {});
      figure.sound = audio;
      figure.soundSrc = wanted;
    }
    if (figure.sound) {
      const dist = camera.position.distanceTo(figure.root.position);
      const vol = muted ? 0 : Math.max(0, Math.min(1, 1 - dist / 45));
      figure.sound.volume = vol * 0.7;
      if (vol <= 0.01) figure.sound.pause();
      else if (figure.sound.paused) figure.sound.play().catch(() => {});
    }
  }

  function dispatch(type, msg) {
    const list = handlers.get(type);
    if (!list) return;
    for (const fn of [...list]) {
      try { fn(msg); } catch (error) { console.warn('[net] handler error', error?.message); }
    }
  }

  function applySample(figure, sample, snap = false) {
    if (!sample) return;
    if (Number.isFinite(sample.x) && Number.isFinite(sample.y) && Number.isFinite(sample.z)) {
      figure.root.position.set(sample.x, sample.y, sample.z);
    }
    if (Number.isFinite(sample.ry)) figure.root.rotation.y = sample.ry;
    if (sample.anim) figure.anim = sample.anim;
    if (Number.isFinite(sample.speed)) figure.speed = sample.speed;
    if (Number.isFinite(sample.jump)) figure.jump = sample.jump;
    figure.root.visible=sample.mode!=='overview';
    if (snap) figure.stride = 0;
    if (sample.avatar) switchAvatar(figure, sample.avatar);
    if (sample.name && sample.name !== figure.name) updateTag(figure, sample.name);
  }

  function pushRemoteState(figure, msg, now) {
    const sample = { ...msg };
    if (!Number.isFinite(sample.ts)) delete sample.ts;
    const result = figure.buffer.push(sample, now);
    if (!result.accepted) return;
    figure.lastSeen = now;
    const current = result.sample;
    if (current.anim) figure.anim = current.anim;
    if (Number.isFinite(current.speed)) figure.speed = current.speed;
    if (Number.isFinite(current.jump)) figure.jump = current.jump;
    if (current.avatar) switchAvatar(figure, current.avatar);
    if (current.name && current.name !== figure.name) updateTag(figure, current.name);
    if (result.teleported) applySample(figure, current, true);
  }

  function onMessage(event) {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    const now = performance.now();
    if (['challenge','welcome','pong'].includes(msg.t)) lastReply = now;
    if (msg.t === 'challenge') {
      socket.send(JSON.stringify({t:'enter',session,...entry}));
      return;
    }
    if (msg.t === 'denied') {
      denied = msg.reason;
      if (denied === 'busy') denied = '';
      connectionLost(socket);
      if (denied) dispatch('denied', {reason:denied});
      return;
    }
    if (msg.t !== 'welcome' && !connected) return;
    dispatch(msg.t, msg);
    if (msg.t === 'welcome') {
      if ((entry.private || entry.password || entry.create) && typeof msg.private !== 'boolean') {
        denied = 'upgrade';
        connectionLost(socket);
        dispatch('denied', {reason:denied});
        return;
      }
      entry = {password:entry.password, private:!!msg.private};
      connected = true;
      offline = false;
      failures = retryAttempt = 0;
      lastSentSignature = lastPose = null;
      selfId = msg.id;
      if (socket) socket.playerId = msg.id;
      for (const id of [...players.keys()]) removePlayer(id);
      for (const info of msg.players || []) {
        if (info && info.id !== selfId) addPlayer(info, now, true);
      }
      refreshPill();
      dispatch('open', {});
      sendPing(now);
      sendLocal(now);
      return;
    }
    if (msg.t === 'pong') {
      const sent = Number(msg.ts);
      if (Number.isFinite(sent)) {
        rtt = Math.max(0, Date.now() - sent);
        refreshPill();
      }
      return;
    }
    if (msg.t === 'join') {
      if (msg.id === selfId) return;
      addPlayer(msg, now, false);
      return;
    }
    if (msg.t === 'leave') {
      if (msg.id === selfId) return;
      removePlayer(msg.id);
      return;
    }
    if (msg.t === 'rename') {
      if (msg.id === selfId) return;
      const figure = players.get(msg.id);
      if (figure && msg.name) updateTag(figure, msg.name);
      return;
    }
    if (msg.t === 'state') {
      if (!msg.id || msg.id === selfId) return;
      let figure = players.get(msg.id);
      if (!figure) {
        addPlayer(msg, now, false);
        figure = players.get(msg.id);
        if (!figure) return;
      }
      pushRemoteState(figure, msg, now);
      return;
    }
    if (msg.t === 'tick' || msg.t === 'snapshot') {
      const list = Array.isArray(msg.players) ? msg.players : [];
      const seen = msg.t === 'snapshot' ? new Set() : null;
      for (const entry of list) {
        if (!entry || !entry.id || entry.id === selfId) continue;
        if (seen) seen.add(entry.id);
        let figure = players.get(entry.id);
        if (!figure) {
          addPlayer(entry, now, false);
          figure = players.get(entry.id);
          if (!figure) continue;
        }
        const sample = { ...entry };
        if (!Number.isFinite(sample.ts) && Number.isFinite(msg.ts)) sample.ts = msg.ts;
        pushRemoteState(figure, sample, now);
      }
      if (seen) {
        for (const id of [...players.keys()]) {
          if (!seen.has(id)) removePlayer(id);
        }
      }
    }
  }

  function nextRetryDelay(attempt) {
    const base = Math.min(MAX_RETRY_MS, BASE_RETRY_MS * 2 ** Math.min(attempt, 5));
    const jitter = 0.8 + Math.random() * 0.4;
    return Math.max(0, Math.min(MAX_RETRY_MS, Math.round(base * jitter)));
  }

  function scheduleRetry() {
    clearTimeout(retryTimer);
    retryTimer = 0;
    if (disposed || denied) return;
    const delay = nextRetryDelay(retryAttempt);
    retryAttempt = Math.min(retryAttempt + 1, 8);
    retryTimer = setTimeout(connect, delay);
  }

  function connectionLost(ws = null) {
    if (disposed) return;
    if (ws && socket !== ws) return;
    socket = null;
    if (ws && ws.readyState < 2) ws.close();
    connected = false;
    selfId = null;
    rtt = null;
    lastPingAt = 0;
    lastSentSignature = null;
    lastSendAt = 0;
    for (const id of [...players.keys()]) removePlayer(id);
    failures++;
    if (failures >= OFFLINE_AFTER_FAILURES) offline = true;
    refreshPill();
    dispatch('close', {});
    scheduleRetry();
  }

  function retryNow() {
    if (disposed) return;
    clearTimeout(retryTimer);
    retryTimer = 0;
    offline = false;
    failures = 0;
    retryAttempt = 0;
    refreshPill();
    connect();
  }

  function resume() {
    if (disposed || denied || location.protocol==='file:') return;
    if (connected && socket && socket.readyState === WebSocket.OPEN) {
      lastSentSignature = null;
      lastSendAt = 0;
      lastPingAt = 0;
      lastReply = performance.now();
      sendPing(lastReply);
      sendLocal(lastReply);
      return;
    }
    retryNow();
  }

  function connect() {
    if (disposed) return;
    clearTimeout(retryTimer);
    retryTimer = 0;
    if (socket) {
      const old = socket;
      socket = null;
      old.onopen = old.onmessage = old.onerror = old.onclose = null;
      try { old.close(); } catch { /* ignore */ }
    }
    let ws;
    try {
      ws = new WebSocket(wsUrl());
    } catch {
      connectionLost(null);
      return;
    }
    socket = ws;
    lastReply = performance.now();
    ws.onmessage = event => {
      if (!disposed && socket === ws) onMessage(event);
    };
    ws.onerror = () => {
      if (disposed || socket !== ws) return;
      try { ws.close(); } catch { /* ignore */ }
      connectionLost(ws);
    };
    ws.onclose = () => {
      if (disposed || socket !== ws) return;
      connectionLost(ws);
    };
  }

  function sendPing(now) {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    lastPingAt = now;
    try { socket.send(JSON.stringify({ t: 'ping', ts: Date.now() })); } catch { /* ignore */ }
  }

  function localState(now) {
    const mode = controls.mode || 'overview';
    const p = camera?.position || walker.root.position;
    const rawJump = Number.isFinite(walker.jump) ? walker.jump : controls.jumpOffset;
    const jump = Math.max(0, Math.min(4, Number.isFinite(rawJump) ? rawJump : 0));
    let x, y, z, ry;
    const transition = controls.transition;
    if (mode === 'walk' && transition && (transition.mode === 'walk' || transition.fromMode === 'walk') && controls.walkState?.position) {
      const state = controls.walkState;
      x = state.position.x;
      z = state.position.z;
      const ground = typeof controls.floorAt === 'function'
        ? controls.floorAt(x,z,state.position.y-1.7)
        : typeof controls.groundHeightAt === 'function'
        ? controls.groundHeightAt(x, z)
        : (walker.root.visible ? walker.root.position.y : state.position.y - 1.7);
      y = (Number.isFinite(ground) ? ground : state.position.y - 1.7) + jump;
      ry = (Number.isFinite(state.yaw) ? state.yaw : (controls.yaw ?? 0)) + Math.PI;
    } else if (mode === 'walk') {
      // walker.root is stale in first person; camera x/z and walker.heading are live.
      x = p.x;
      z = p.z;
      const ground = typeof controls.groundHeightAt === 'function'
        ? controls.groundHeightAt(x, z)
        : (walker.root.visible ? walker.root.position.y : p.y - 1.7);
      y = (Number.isFinite(ground) ? ground : p.y - 1.7) + jump;
      ry = Number.isFinite(walker.heading) ? walker.heading : walker.root.rotation.y;
    } else {
      // Fly/overview never move walker.root; use the camera and its heading.
      x = p.x;
      y = p.y;
      z = p.z;
      ry = Number.isFinite(controls.yaw) ? controls.yaw + Math.PI : walker.root.rotation.y;
    }

    let speed = walker.speed;
    if (typeof speed !== 'number' || !Number.isFinite(speed)) {
      const dt = now - lastLocalAt;
      if (lastLocalX !== null && dt > 0) {
        const distance = Math.hypot(x - lastLocalX, z - lastLocalZ);
        fallbackSpeed = Math.min(60, distance / (dt / 1000));
      } else {
        fallbackSpeed = 0;
      }
      lastLocalX = x;
      lastLocalZ = z;
      lastLocalAt = now;
      speed = fallbackSpeed;
    }
    speed = Math.max(0, Math.min(60, speed));

    let anim = 'idle';
    if (walker.inClip) anim = 'clip';
    else if (walker.laughing) anim = 'laugh';
    else if (mode === 'fly') anim = 'fly';
    else if (mode === 'walk' && speed > 0.05) anim = speed > (WALK_SPEED + RUN_SPEED) / 2 ? 'run' : 'walk';

    return {
      t: 'state',
      x, y, z, ry, speed, jump,
      mode, avatar: walker.avatar, anim, name, allowVisit,
    };
  }

  function sendLocal(now) {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    const state = localState(now);
    const active = state.speed > 0.05 || state.jump > JUMP_EPS;
    const moved = lastPose && Math.hypot(state.x-lastPose.x,state.y-lastPose.y,state.z-lastPose.z);
    const dirty = lastPose && (moved>.025 || Math.abs(state.ry-lastPose.ry)>.035);
    state.teleport = !!lastPose && (lastPose.visit!==controls.visitSequence || moved>8);
    const signature = [
      state.mode, state.anim, state.avatar, state.name,
      active ? 1 : 0, state.jump > JUMP_EPS ? 1 : 0,
    ].join('|');
    const first = lastSentSignature === null;
    const changed = !first && signature !== lastSentSignature;
    const gap = active || dirty ? (followStart ? 30 : SEND_INTERVAL_MS - 1) : IDLE_KEEPALIVE_MS;
    if (!first && !changed && !state.teleport && now - lastSendAt < gap) return;
    followStart = active && (first || changed);
    lastPose = {...state,visit:controls.visitSequence};
    lastSentSignature = signature;
    lastSendAt = now;
    try { socket.send(JSON.stringify(state)); } catch { /* ignore */ }
  }

  function update(dt) {
    if (disposed) return;
    const now = performance.now();
    muted = !!walker.muted;
    if (socket && now-lastReply>12000 && !document.hidden) connectionLost(socket);
    if (connected) sendLocal(now);
    if (connected && socket && socket.readyState === WebSocket.OPEN) {
      if (!lastPingAt || now - lastPingAt >= PING_INTERVAL_MS) sendPing(now);
    }
    for (const [id, figure] of players) {
      if (now - figure.lastSeen > STALE_MS) {
        removePlayer(id);
        continue;
      }
      const sample = figure.buffer.sample(now);
      if (!sample) continue;
      applySample(figure, sample, false);

      const anim = figure.anim;
      const speed = Number.isFinite(sample.speed) ? sample.speed : figure.speed;
      const jump = Number.isFinite(sample.jump) ? sample.jump : figure.jump;
      const movingAnim = anim === 'walk' || anim === 'run';
      const moving = movingAnim || speed > 0.05;
      let pace = 0;
      if (speed > 0.05) pace = Math.min(1, speed / WALK_SPEED);
      else if (movingAnim) pace = 1;
      let run = 0;
      if (speed > WALK_SPEED) run = Math.min(1, (speed - WALK_SPEED) / (RUN_SPEED - WALK_SPEED));
      else if (anim === 'run') run = 1;

      figure.time += dt;
      if (moving && jump <= JUMP_EPS) figure.stride += dt * pace * (8.25 + 4.15 * run);
      if (figure.model?.ready) {
        const seconds = anim === 'laugh' ? figure.time : 0;
        figure.model.play(figure.time, anim, figure.stride, seconds, jump, speed);
      }
      updateSound(figure, anim, dt);
    }
  }

  const onOnline = () => resume();
  const onVisibility = () => {
    if (document.visibilityState === 'visible' || document.hidden === false) resume();
  };
  window.addEventListener?.('online', onOnline);
  document.addEventListener?.('visibilitychange', onVisibility);

  if (location.protocol === 'file:') {
    const presence = document.querySelector('#presence');
    if (presence) presence.hidden = true;
  } else {
    connect();
  }

  return {
    get room() { return room; },
    get locked() { return entry.private; },
    get denied() { return denied; },
    get allowVisit() { return allowVisit; },
    roster() {
      return [...players.values()].map(f=>({
        id:f.id,name:f.name,mode:f.buffer.latest?.mode,
        allowVisit:f.buffer.latest?.allowVisit===true,
        x:f.root.position.x,y:f.root.position.y-f.jump,z:f.root.position.z
      }));
    },
    profile(value, visits) {
      const clean = value.replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,16);
      if (clean) name = clean;
      try { localStorage.setItem('campus.net.name',name); } catch {}
      allowVisit = visits;
      lastSentSignature = null;
    },
    join(next,password='',create=false) {
      if (disposed || cleanRoom(next)!==next) return false;
      if (socket) connectionLost(socket);
      room = next;
      denied = '';
      entry = {password,create,private:!!password};
      retryNow();
      return true;
    },
    retry:retryNow,
    get name() { return name; },
    get connected() { return connected; },
    get offline() { return offline; },
    get count() { return players.size; },
    get id() { return selfId || socket?.playerId || null; },
    get rtt() { return rtt; },
    send(message) {
      if (!connected || !socket || socket.readyState !== WebSocket.OPEN) return false;
      try { socket.send(JSON.stringify(message)); return true; } catch { return false; }
    },
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type).add(fn);
      return () => handlers.get(type)?.delete(fn);
    },
    playerPosition(id) {
      const figure = players.get(id);
      return figure ? figure.root.position : null;
    },
    playerObject(id) {
      return players.get(id)?.root || null;
    },
    playerName(id) {
      return players.get(id)?.name || id;
    },
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      dispatch("dispose",{});
      clearTimeout(retryTimer);
      retryTimer = 0;
      const ws = socket;
      socket = null;
      if (ws) {
        ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
        try { ws.close(); } catch { /* ignore */ }
      }
      window.removeEventListener?.('pointerdown', unlock);
      window.removeEventListener?.('keydown', unlock);
      window.removeEventListener?.('online', onOnline);
      document.removeEventListener?.('visibilitychange', onVisibility);
      pill.removeEventListener?.('click', onPillClick);
      pill.remove();
      for (const id of [...players.keys()]) removePlayer(id);
      effects.dispose();
      remoteGroup.removeFromParent();
      handlers.clear();
    },
  };
}
