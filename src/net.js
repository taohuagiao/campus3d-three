import * as THREE from 'three';
import { loadFrog, loadPink } from './baby.js';
import { loadCompanion, companions } from './companions.js';
import { buildMilkDragon } from './milk-dragon.js';
import { buildTomori } from './tomori.js';

// Multiplayer presence: send local walker state, render other players with
// their real character models and play their laugh/stance sounds.

const SEND_INTERVAL_MS = 100;
const INTERP_RATE = 12;
const STALE_MS = 15000;
const AVATAR_COLORS = {
  dragon: 0xf2a33c,
  goofy: 0xff7a3c,
  frog: 0x4bbf6b,
  pink: 0xf58fb5,
  little: 0x7ad67c,
  mouse: 0xb9a48f,
  bean: 0xe6c35c,
  egg: 0xf3ead2,
  tomori: 0x7d8cff,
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
async function createAvatarModel(id) {
  if (id === 'dragon' || id === 'goofy') {
    const dragon = buildMilkDragon();
    return {
      root: dragon.root,
      height: 1.55,
      play(time, anim, stride) {
        const goofy = id === 'goofy';
        const action = anim === 'laugh' ? 1 : 0;
        const motion = anim === 'walk' || anim === 'run' ? { pace: 1, run: anim === 'run' ? 1 : 0 } : {};
        dragon.pose(time, stride, motion, 0, goofy, action);
      },
    };
  }
  if (id === 'tomori') {
    const tomori = buildTomori();
    return {
      root: tomori.root,
      height: 1.5,
      play(time, anim, stride) {
        const motion = anim === 'walk' || anim === 'run' ? { pace: 1, run: anim === 'run' ? 1 : 0 } : {};
        tomori.pose(time, stride, motion, 0, anim === 'laugh' ? 1 : 0);
      },
    };
  }
  if (id === 'frog' || id === 'pink') {
    const model = id === 'frog' ? await loadFrog() : await loadPink();
    return {
      root: model.root,
      height: id === 'frog' ? 1.3 : 1.34,
      play(time, anim, stride, seconds) {
        const motion = anim === 'walk' || anim === 'run' ? { pace: 1, run: anim === 'run' ? 1 : 0 } : {};
        const amount = anim === 'laugh' ? 1 : 0;
        model.walk(time, stride, motion, 0, amount, seconds);
      },
    };
  }
  if (Object.hasOwn(companions, id)) {
    const model = await loadCompanion(id);
    return {
      root: model.root,
      height: companions[id].height ?? 1.2,
      play(time, anim, stride, seconds) {
        const motion = anim === 'walk' || anim === 'run' ? { pace: 1, run: anim === 'run' ? 1 : 0 } : {};
        const amount = anim === 'laugh' ? 1 : 0;
        model.walk(time, stride, motion, 0, amount, seconds);
      },
    };
  }
  return null;
}

function soundFor(avatar, anim) {
  if (anim === 'laugh') {
    return avatar === 'dragon' || avatar === 'goofy' ? './audio/dragon-call.mp3' : './audio/laugh.mp3';
  }
  if (anim === 'clip') return './audio/stance.mp3';
  return null;
}

export function createNet({ scene, controls, walker, camera }) {
  const params = new URLSearchParams(location.search);
  const room = cleanRoom(params.get('room'));
  let savedName = '';
  try { savedName = localStorage.getItem('campus.net.name') || ''; } catch { /* ignore */ }
  const name = savedName || '游客' + Math.floor(1000 + Math.random() * 9000);
  if (!savedName) {
    try { localStorage.setItem('campus.net.name', name); } catch { /* ignore */ }
  }

  const players = new Map();
  const remoteGroup = new THREE.Group();
  remoteGroup.name = 'remote-players';
  scene.add(remoteGroup);

  let socket = null;
  const handlers = new Map();
  let retry = 1000;
  let retryTimer = 0;
  let connected = false;
  let lastSend = 0;
  let muted = false;
  let audioUnlocked = false;

  // Unlock audio on the first user gesture so remote sounds can play.
  const unlock = () => { audioUnlocked = true; };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });

  // Small status pill injected so index.html stays untouched.
  const pill = document.createElement('div');
  pill.id = 'net-pill';
  pill.className = 'glass';
  pill.style.cssText = ''; // styled in style.css
  const dot = document.createElement('i');
  const text = document.createElement('span');
  pill.append(dot, text);
  document.querySelector('#app')?.append(pill);

  function refreshPill() {
    dot.className = connected ? 'on' : 'off';
    const count = players.size + 1;
    text.textContent = connected ? `联机 · ${count} 人` : '联机 · 重连中';
    pill.title = `房间 ${room} · 在线 ${count} 人`;
  }
  refreshPill();

  function wsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws?room=${encodeURIComponent(room)}&name=${encodeURIComponent(name)}`;
  }

  function addPlayer(info) {
    if (!info || info.id === socket?.playerId || players.has(info.id)) return;
    const avatar = info.avatar || 'dragon';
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
      loading: false,
      target: new THREE.Vector3(info.x ?? 0, info.y ?? 0, info.z ?? 0),
      targetRy: info.ry ?? 0,
      anim: info.anim || 'idle',
      lastSeen: performance.now(),
      time: 0,
      stride: 0,
      sound: null,
      soundSrc: null,
    };
    figure.tag.position.y = 1.55;
    figure.root.add(figure.placeholder, figure.tag);
    figure.root.position.copy(figure.target);
    figure.root.rotation.y = figure.targetRy;
    remoteGroup.add(figure.root);
    players.set(info.id, figure);
    refreshPill();
    loadFigureModel(figure);
  }

  async function loadFigureModel(figure) {
    if (figure.loading || figure.model) return;
    figure.loading = true;
    try {
      const model = await createAvatarModel(figure.avatar);
      if (!model || !players.has(figure.id)) return;
      figure.model = model;
      figure.root.remove(figure.placeholder);
      figure.placeholder.traverse((node) => {
        node.geometry?.dispose?.();
        node.material?.dispose?.();
      });
      figure.root.add(model.root);
      figure.tag.position.y = (model.height || 1.5) + 0.25;
      figure.tag.scale.multiplyScalar(0.8);
      figure.model.ready = true;
    } catch (error) {
      console.warn('[net] model load failed', figure.avatar, error?.message);
    } finally {
      figure.loading = false;
    }
  }

  function removePlayer(id) {
    const figure = players.get(id);
    if (!figure) return;
    remoteGroup.remove(figure.root);
    figure.tag.material.map?.dispose();
    figure.tag.material.dispose();
    figure.root.traverse((node) => {
      node.geometry?.dispose?.();
      node.material?.dispose?.();
    });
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
    figure.tag.scale.copy(old.scale);
    parent?.add(figure.tag);
  }

  function switchAvatar(figure, avatar) {
    if (!avatar || avatar === figure.avatar) return;
    figure.avatar = avatar;
    figure.color = AVATAR_COLORS[avatar] ?? AVATAR_COLORS.dragon;
    // Swap model: dispose old, reload new.
    if (figure.model) {
      figure.root.remove(figure.model.root);
      figure.model = null;
    }
    figure.placeholder = makePlaceholder(avatar);
    figure.root.add(figure.placeholder);
    loadFigureModel(figure);
  }

  function stopSound(figure) {
    if (!figure.sound) return;
    try { figure.sound.pause(); } catch { /* ignore */ }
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
      const audio = new Audio(wanted);
      audio.loop = true;
      audio.volume = 0;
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

  function onMessage(event) {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    dispatch(msg.t, msg);
    if (msg.t === 'welcome') {
      socket.playerId = msg.id;
      for (const info of msg.players || []) {
        if (info.id !== msg.id) addPlayer(info);
      }
      return;
    }
    if (msg.t === 'join') {
      addPlayer(msg);
      return;
    }
    if (msg.t === 'leave') {
      removePlayer(msg.id);
      return;
    }
    if (msg.t === 'rename') {
      const figure = players.get(msg.id);
      if (figure && msg.name) updateTag(figure, msg.name);
      return;
    }
    if (msg.t === 'state') {
      let figure = players.get(msg.id);
      if (!figure) {
        addPlayer(msg);
        figure = players.get(msg.id);
        if (!figure) return;
      }
      figure.target.set(msg.x, msg.y, msg.z);
      figure.targetRy = msg.ry;
      figure.lastSeen = performance.now();
      figure.anim = msg.anim || 'idle';
      switchAvatar(figure, msg.avatar);
      if (msg.name && msg.name !== figure.name) updateTag(figure, msg.name);
    }
  }

  function connect() {
    clearTimeout(retryTimer);
    try {
      socket = new WebSocket(wsUrl());
    } catch {
      scheduleRetry();
      return;
    }
    socket.onopen = () => {
      connected = true;
      retry = 1000;
      refreshPill();
      dispatch('open', {});
    };
    socket.onmessage = onMessage;
    socket.onerror = () => {};
    socket.onclose = () => {
      connected = false;
      socket = null;
      for (const id of [...players.keys()]) removePlayer(id);
      refreshPill();
      dispatch('close', {});
      scheduleRetry();
    };
  }

  function scheduleRetry() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, retry);
    retry = Math.min(10000, retry * 2);
  }

  function localState() {
    const p = walker.root.position;
    const ry = walker.root.rotation.y;
    const mode = controls.mode;
    let anim = 'idle';
    if (walker.inClip) anim = 'clip';
    else if (walker.laughing) anim = 'laugh';
    else if (mode === 'fly') anim = 'fly';
    else if (mode === 'walk') anim = 'walk';
    return {
      t: 'state',
      x: p.x, y: p.y, z: p.z, ry,
      mode, avatar: walker.avatar, anim, name,
    };
  }

  function sendLocal(now) {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    if (now - lastSend < SEND_INTERVAL_MS) return;
    lastSend = now;
    socket.send(JSON.stringify(localState()));
  }

  function update(dt) {
    const now = performance.now();
    muted = !!walker.muted;
    sendLocal(now);
    const damp = 1 - Math.exp(-dt * INTERP_RATE);
    for (const [id, figure] of players) {
      if (now - figure.lastSeen > STALE_MS) {
        removePlayer(id);
        continue;
      }
      figure.root.position.lerp(figure.target, damp);
      const diff = figure.targetRy - figure.root.rotation.y;
      const wrapped = Math.atan2(Math.sin(diff), Math.cos(diff));
      figure.root.rotation.y += wrapped * damp;

      figure.time += dt;
      if (figure.anim === 'walk' || figure.anim === 'run') {
        figure.stride += dt * (figure.anim === 'run' ? 1.9 : 1);
      }
      if (figure.model?.ready) {
        const seconds = figure.anim === 'laugh' ? figure.time : 0;
        figure.model.play(figure.time, figure.anim, figure.stride, seconds);
      }
      updateSound(figure, figure.anim, dt);
    }
  }

  connect();

  return {
    room,
    get name() { return name; },
    get connected() { return connected; },
    get count() { return players.size; },
    get id() { return socket?.playerId || null; },
    send(message) {
      if (!socket || socket.readyState !== WebSocket.OPEN) return false;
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
      clearTimeout(retryTimer);
      socket?.close();
      pill.remove();
      for (const id of [...players.keys()]) removePlayer(id);
    },
  };
}
