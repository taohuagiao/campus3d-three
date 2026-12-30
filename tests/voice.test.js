import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { createVoice, iceServersFor } from '../src/voice.js';

// Minimal DOM: elements are plain objects with the handful of methods voice.js uses.
function element(tag = 'div') {
  const classes = new Set();
  const el = {
    tag, style: {}, dataset: {}, children: [], parent: null, hidden: false, disabled: false,
    textContent: '', innerHTML: '', title: '', muted: false, volume: 1, srcObject: null, autoplay: false,
    playsInline: false, preload: '', id: '', type: '', onclick: null,
    classList: {
      toggle(name, force) { if (force === undefined ? !classes.has(name) : force) classes.add(name); else classes.delete(name); },
      add(name) { classes.add(name); }, remove(name) { classes.delete(name); }, contains(name) { return classes.has(name); },
    },
    setAttribute(name, value) { this[name] = String(value); },
    removeAttribute(name) { delete this[name]; },
    append(...nodes) { for (const n of nodes) { n.parent = this; this.children.push(n); } },
    remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; },
    addEventListener() {}, removeEventListener() {},
    play() { this.playing = true; return Promise.resolve(); },
    pause() { this.playing = false; },
  };
  return el;
}

class FakeAudioNode {
  connect() { return this; }
  disconnect() { this.disconnected = (this.disconnected || 0) + 1; }
}
class FakeAudioContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = new FakeAudioNode();
    this.listener = {};
    this.created = [];
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  createGain() { const n = new FakeAudioNode(); n.gain = { value: 1, setTargetAtTime() {} }; this.created.push(n); return n; }
  createPanner() {
    const n = new FakeAudioNode();
    n.positionX = { linearRampToValueAtTime() {} };
    n.positionY = { linearRampToValueAtTime() {} };
    n.positionZ = { linearRampToValueAtTime() {} };
    n.orientationX = { linearRampToValueAtTime() {} };
    n.orientationY = { linearRampToValueAtTime() {} };
    n.orientationZ = { linearRampToValueAtTime() {} };
    this.created.push(n);
    return n;
  }
  createMediaStreamSource() { const n = new FakeAudioNode(); this.created.push(n); return n; }
}

function setup({ customIce } = {}) {
  const presence = element('div'), app = element('div'), body = element('body');
  globalThis.window = element('window');
  globalThis.window.AudioContext = FakeAudioContext;
  Object.defineProperty(globalThis, 'navigator', { value: { mediaDevices: { getUserMedia: async () => { throw new Error('not installed'); } } }, configurable: true });
  if (customIce !== undefined) globalThis.window.CAMPUS3D_ICE = customIce;
  globalThis.document = {
    createElement: (tag) => (tag === 'audio' ? element('audio') : element(tag)),
    querySelector: (sel) => (sel === '#presence' ? presence : sel === '#app' ? app : null),
    body,
  };
  const listeners = new Map();
  const sent = [];
  const objects = new Map();
  const positions = new Map();
  const net = {
    connected: true, id: 'aaaa0001', room: 'main',
    send(msg) { sent.push(msg); return true; },
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type)?.delete(fn); },
    emit(type, msg) { for (const fn of [...(listeners.get(type) || [])]) fn(msg); },
    playerName(id) { return 'P-' + id; },
    playerObject(id) { return objects.get(id) || null; },
    playerPosition(id) { return positions.get(id) || null; },
  };
  const camera = new PerspectiveCamera();
  const voice = createVoice({ net, camera, controls: {} });
  return { voice, net, sent, presence, body, camera, objects, positions };
}

// Fake RTCPeerConnection recording signaling and allowing scripted state changes.
class FakePC {
  static instances = [];
  constructor(config) {
    this.config = config;
    this.signalingState = 'stable';
    this.connectionState = 'new';
    this.iceConnectionState = 'new';
    this.localDescription = null;
    this.remoteDescription = null;
    this.tracks = [];
    this.candidates = [];
    this.closed = false;
    this.offers = 0;
    this.restartIceCalls = 0;
    FakePC.instances.push(this);
  }
  addTrack(track) { this.tracks.push(track); }
  addIceCandidate(c) { this.candidates.push(c); return Promise.resolve(); }
  restartIce() { this.restartIceCalls++; }
  createOffer() { this.offers++; return Promise.resolve({ type: 'offer', sdp: 'v=0 offer ' + this.offers }); }
  createAnswer() { return Promise.resolve({ type: 'answer', sdp: 'v=0 answer' }); }
  setLocalDescription(d) { this.localDescription = d; this.signalingState = d.type === 'offer' ? 'have-local-offer' : 'stable'; return Promise.resolve(); }
  setRemoteDescription(d) { this.remoteDescription = d; this.signalingState = d.type === 'offer' ? 'have-remote-offer' : 'stable'; return Promise.resolve(); }
  close() { this.closed = true; this.connectionState = 'closed'; this.signalingState = 'closed'; }
  setState(cs, is = cs) { this.connectionState = cs; this.iceConnectionState = is; this.onconnectionstatechange?.(); this.oniceconnectionstatechange?.(); }
}

function installMedia(t, { fail } = {}) {
  const tracks = [];
  const getUserMedia = t.mock.method(globalThis.navigator.mediaDevices, 'getUserMedia', async () => {
    if (fail) throw fail;
    const track = { kind: 'audio', enabled: true, stopped: false, stop() { this.stopped = true; } };
    tracks.push(track);
    return { getTracks: () => [track], getAudioTracks: () => [track] };
  });
  return { getUserMedia, tracks };
}

test('iceServersFor honours window.CAMPUS3D_ICE arrays and falls back to defaults', () => {
  const fallback = iceServersFor(undefined);
  assert.equal(fallback.length, 2);
  assert.equal(iceServersFor([]).length, 2);
  assert.equal(iceServersFor(['', {}]).length, 2);
  assert.deepEqual(iceServersFor(['turn:turn.example:3478', { urls: ['stun:a:3478', 'stun:b:3478'], username: 'u', credential: 'c' }]), [
    { urls: 'turn:turn.example:3478' },
    { urls: ['stun:a:3478', 'stun:b:3478'], username: 'u', credential: 'c' },
  ]);
});

test('voice-full rejects the join, releases the mic, and reports the cap', async (t) => {
  globalThis.RTCPeerConnection = FakePC;
  FakePC.instances = [];
  const { voice, net, sent } = setup();
  const media = installMedia(t);
  await voice.join();
  assert.equal(voice.joined, true);
  assert.deepEqual(sent.at(-1), { t: 'voice-join' });
  net.emit('voice-full', { max: 8 });
  assert.equal(voice.joined, false);
  assert.equal(voice.muted, false);
  assert.equal(media.tracks[0].stopped, true);
  // Server never added us: no voice-leave is sent, but local state is fully reset.
  assert.equal(sent.some((m) => m.t === 'voice-leave'), false);
  voice.dispose();
});

test('window.CAMPUS3D_ICE is passed to RTCPeerConnection and spatial nodes/listeners are cleaned', async (t) => {
  globalThis.RTCPeerConnection = FakePC;
  FakePC.instances = [];
  const custom = [{ urls: 'turn:turn.example:3478', username: 'u', credential: 'c' }];
  const { voice, net, objects, camera } = setup({ customIce: custom });
  installMedia(t);
  await voice.join();
  net.emit('voice-peers', { peers: [{ id: 'bbbb0002', name: 'B' }] });
  const pc = FakePC.instances[0];
  assert.deepEqual(pc.config.iceServers, custom);
  assert.equal(pc.config.iceTransportPolicy, undefined);
  const audio = globalThis.document.body.children.find((el) => el.tag === 'audio');
  const track = { kind: 'audio' };
  const stream = { id: 'stream' };
  pc.ontrack({ streams: [stream], track });
  assert.equal(audio.srcObject, stream);
  const root = new Group();
  objects.set('bbbb0002', root);
  voice.update();
  // Spatial panner attached under the remote player's root.
  assert.equal(root.children.length, 1);
  const panner = root.children[0];
  assert.equal(panner.constructor.name, 'PositionalAudio');
  assert.ok(panner.panner);
  assert.equal(audio.muted, true);
  assert.equal(audio._spatial, true);
  voice.leave();
  assert.equal(root.children.length, 0);
  assert.equal(audio.muted, false);
  assert.equal(audio.srcObject, null);
  assert.equal(pc.closed, true);
  assert.equal(camera.children.filter((c) => c.type === 'AudioListener').length, 1);
  voice.dispose();
  assert.equal(camera.children.filter((c) => c.type === 'AudioListener').length, 0);
});

test('mute and hang-up are separate; mic race after hang-up is discarded', async (t) => {
  globalThis.RTCPeerConnection = FakePC;
  FakePC.instances = [];
  const { voice, sent, presence } = setup();
  let release;
  globalThis.navigator.mediaDevices.getUserMedia = () => new Promise((resolve) => { release = resolve; });
  const pending = voice.join();
  assert.equal(voice.joining, true);
  const [micBtn, hangupBtn] = presence.children;
  // Cancel while the permission prompt is still open.
  hangupBtn.onclick();
  assert.equal(voice.joining, false);
  const track = { kind: 'audio', enabled: true, stopped: false, stop() { this.stopped = true; } };
  release({ getTracks: () => [track], getAudioTracks: () => [track] });
  await pending;
  assert.equal(voice.joined, false);
  assert.equal(track.stopped, true);
  assert.equal(sent.length, 0);
  assert.equal(hangupBtn.hidden, true);

  // Normal join: mute stays muted, hang-up leaves.
  installMedia(t);
  await voice.join();
  assert.equal(voice.joined, true);
  assert.equal(hangupBtn.hidden, false);
  micBtn.onclick();
  assert.equal(voice.joined, true);
  assert.equal(voice.muted, true);
  micBtn.onclick();
  assert.equal(voice.muted, false);
  hangupBtn.onclick();
  assert.equal(voice.joined, false);
  assert.equal(sent.filter((m) => m.t === 'voice-leave').length, 1);
  voice.dispose();
});

test('ICE disconnect restarts are bounded and failed peers are rebuilt with a cap', async (t) => {
  globalThis.RTCPeerConnection = FakePC;
  FakePC.instances = [];
  const { voice, net, sent } = setup();
  installMedia(t);
  await voice.join();
  net.emit('voice-peers', { peers: [{ id: 'bbbb0002', name: 'B' }] });
  await new Promise((r) => setTimeout(r, 0));
  const pc1 = FakePC.instances[0];
  // Answer arrived before the network drops.
  pc1.setRemoteDescription({ type: 'answer', sdp: 'v=0 answer' });
  pc1.setState('disconnected', 'disconnected');
  // First disconnect triggers an ICE restart offer.
  await new Promise((r) => setTimeout(r, 700));
  assert.equal(pc1.restartIceCalls, 1);
  assert.equal(pc1.offers, 2);
  assert.equal(sent.filter((m) => m.t === 'rtc' && m.kind === 'offer').length, 2);
  // Repeated failures rebuild, then give up.
  pc1.setState('failed');
  await new Promise((r) => setTimeout(r, 20));
  const pc2 = FakePC.instances[1];
  assert.notEqual(pc2, pc1);
  assert.equal(pc1.closed, true);
  assert.equal(FakePC.instances.length, 2);
  pc2.setState('failed');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(FakePC.instances.length, 3);
  FakePC.instances[2].setState('failed');
  await new Promise((r) => setTimeout(r, 20));
  // Cap reached: no fourth connection, peer dropped.
  assert.equal(FakePC.instances.length, 3);
  assert.equal(voice.peers, 0);
  voice.dispose();
});
