import * as THREE from 'three';

// Lightweight multiplayer presence: send local walker state, render other
// players as simple colored figures with name tags. No external assets.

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

function makeFigure(avatar) {
  const color = AVATAR_COLORS[avatar] ?? AVATAR_COLORS.dragon;
  const root = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, 0.62, 4, 10),
    new THREE.MeshStandardMaterial({ color, roughness: 0.75 }),
  );
  body.position.y = 0.62;
  body.castShadow = true;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.2, 12, 10),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7 }),
  );
  head.position.y = 1.22;
  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.08, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
  );
  nose.position.set(0, 1.22, -0.2);
  root.add(body, head, nose);
  return { root, body, head, nose, color };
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
  let retry = 1000;
  let retryTimer = 0;
  let connected = false;
  let lastSend = 0;
  let localAnim = 'idle';

  // Small status pill injected so index.html stays untouched.
  const pill = document.createElement('div');
  pill.id = 'net-pill';
  pill.className = 'glass';
  pill.style.cssText = 'position:absolute;left:var(--edge);top:86px;z-index:30;padding:6px 12px;font-size:12px;color:#33506e;display:flex;gap:8px;align-items:center;pointer-events:none';
  const dot = document.createElement('i');
  dot.style.cssText = 'width:8px;height:8px;border-radius:50%;background:#9aa7b5;display:inline-block';
  const text = document.createElement('span');
  text.textContent = `联机 · 连接中 · 房间 ${room}`;
  pill.append(dot, text);
  document.querySelector('#app')?.append(pill);

  function refreshPill() {
    dot.style.background = connected ? '#2fbf71' : '#e0674a';
    text.textContent = connected
      ? `联机 · 在线 ${players.size + 1} 人 · 房间 ${room}`
      : `联机 · 重连中 · 房间 ${room}`;
  }
  refreshPill();

  function wsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws?room=${encodeURIComponent(room)}&name=${encodeURIComponent(name)}`;
  }

  function addPlayer(info) {
    if (!info || info.id === socket?.playerId || players.has(info.id)) return;
    const figure = makeFigure(info.avatar);
    const tag = makeTag(info.name, figure.color);
    tag.position.y = 1.55;
    figure.root.add(tag);
    figure.root.position.set(info.x ?? 0, info.y ?? 0, info.z ?? 0);
    figure.root.rotation.y = info.ry ?? 0;
    figure.target = new THREE.Vector3(info.x ?? 0, info.y ?? 0, info.z ?? 0);
    figure.targetRy = info.ry ?? 0;
    figure.lastSeen = performance.now();
    figure.tag = tag;
    figure.avatar = info.avatar;
    figure.name = info.name;
    remoteGroup.add(figure.root);
    players.set(info.id, figure);
    refreshPill();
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
    players.delete(id);
    refreshPill();
  }

  function updateTag(figure, name) {
    const old = figure.tag;
    figure.root.remove(old);
    old.material.map?.dispose();
    old.material.dispose();
    figure.name = name;
    figure.tag = makeTag(name, figure.color);
    figure.tag.position.y = 1.55;
    figure.root.add(figure.tag);
  }

  function applyAvatar(figure, avatar) {
    if (!avatar || avatar === figure.avatar) return;
    figure.avatar = avatar;
    const color = AVATAR_COLORS[avatar] ?? AVATAR_COLORS.dragon;
    figure.color = color;
    figure.body.material.color.setHex(color);
    figure.head.material.color.setHex(color);
  }

  function onMessage(event) {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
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
      applyAvatar(figure, msg.avatar);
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
    };
    socket.onmessage = onMessage;
    socket.onerror = () => {};
    socket.onclose = () => {
      connected = false;
      socket = null;
      for (const id of [...players.keys()]) removePlayer(id);
      refreshPill();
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
    if (walker.laughing || walker.inClip) anim = 'laugh';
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
    if (controls.mode === 'walk' || controls.mode === 'fly' || controls.mode === 'overview') {
      sendLocal(now);
    }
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
    }
  }

  connect();

  return {
    room,
    get name() { return name; },
    get connected() { return connected; },
    get count() { return players.size; },
    update,
    dispose() {
      clearTimeout(retryTimer);
      socket?.close();
      pill.remove();
    },
  };
}
