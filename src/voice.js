import * as THREE from 'three';

// Voice chat over WebRTC: signaling rides the existing /ws room socket,
// media is peer-to-peer (or through TURN when configured). Each peer sends
// its own mic track to every other peer in the room (full mesh, capped by
// the server at 8 voice participants per room).

const MAX_VOICE_PEERS = 8;
// A transient ICE disconnect gets a bounded number of restart offers; if
// that does not recover, the peer connection is rebuilt a bounded number of
// times before giving up with a visible failure notice.
const MAX_ICE_RESTARTS = 2;
const MAX_PEER_REBUILDS = 2;
const MAX_RESPONDER_WAIT = 4;
const ICE_RESTART_DELAY_MS = 600;
const ICE_RESTART_CHECK_MS = 2500;
const JOIN_TIMEOUT_MS = 10000;

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
];

function normalizeIceServers(list) {
  const out = [];
  for (const entry of list) {
    if (typeof entry === 'string') {
      const urls = entry.trim();
      if (urls) out.push({ urls });
      continue;
    }
    if (!entry || typeof entry !== 'object') continue;
    const urls = entry.urls;
    const valid = typeof urls === 'string'
      ? !!urls.trim()
      : Array.isArray(urls) && urls.some((u) => typeof u === 'string' && u.trim());
    if (valid) out.push(entry);
  }
  return out;
}

// window.CAMPUS3D_ICE can be a list of RTCIceServer objects or URL strings.
// A non-empty list replaces the default public STUN servers so deployments
// can point voice at their own STUN/TURN infrastructure.
export function iceServersFor(custom) {
  if (Array.isArray(custom)) {
    const servers = normalizeIceServers(custom);
    if (servers.length) return servers;
  }
  return DEFAULT_ICE_SERVERS;
}

function currentIceServers() {
  try {
    if (typeof window !== 'undefined' && Array.isArray(window.CAMPUS3D_ICE)) {
      return iceServersFor(window.CAMPUS3D_ICE);
    }
  } catch { /* ignore cross-origin window access */ }
  return DEFAULT_ICE_SERVERS;
}

function makeAudioEl() {
  const el = document.createElement('audio');
  el.autoplay = true;
  el.playsInline = true;
  el.preload = 'auto';
  el.hidden = true;
  return el;
}

function stopStream(stream) {
  for (const track of stream?.getTracks?.() || []) {
    try { track.onended = null; } catch { /* ignore */ }
    try { track.stop(); } catch { /* ignore */ }
  }
}

function tuneLowLatency(pc) {
  let receivers;
  try { receivers = pc.getReceivers?.() || []; } catch { return; }
  for (const receiver of receivers) {
    try {
      if ('jitterBufferTarget' in receiver) receiver.jitterBufferTarget = 0;
    } catch { /* unsupported or read-only */ }
    try {
      if ('playoutDelayHint' in receiver) receiver.playoutDelayHint = 0;
    } catch { /* unsupported or read-only */ }
  }
}

export function createVoice({ net, camera, controls }) {
  let localStream = null;
  let joined = false;
  let joining = false;
  let joinPromise = null;
  let joinToken = 0;
  let joinTimer = 0;
  let voiceActive = false;
  let muted = false;
  let micError = '';
  let disposed = false;
  let toastTimer = 0;
  const peers = new Map(); // id -> { pc, audio, pending, name, ... }

  // UI: a small mic button next to the multiplayer pill, plus a separate
  // hang-up button so muting can never accidentally end the call.
  const button = document.createElement('button');
  button.id = 'voice-button';
  button.className = 'glass';
  button.type = 'button';
  button.title = '语音通话';
  button.setAttribute('aria-pressed', 'false');
  button.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  const label = document.createElement('span');
  label.textContent = '语音';
  button.append(label);

  const hangup = document.createElement('button');
  hangup.id = 'voice-hangup';
  hangup.className = 'glass';
  hangup.type = 'button';
  hangup.title = '退出语音通话';
  hangup.setAttribute('aria-label', '退出语音通话');
  hangup.hidden = true;
  hangup.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 14.5c4.5-4 10.5-4 15 0l-2 2.5-3-1.5-1-2c-1-.3-2-.3-3 0l-1 2-3 1.5-2-2.5Z"/></svg>';
  const hangupLabel = document.createElement('span');
  hangupLabel.textContent = '挂断';
  hangup.append(hangupLabel);

  const presence = document.querySelector('#presence');
  presence?.append(button, hangup);

  const toast = document.createElement('div');
  toast.id = 'voice-toast';
  toast.className = 'glass';
  toast.hidden = true;
  document.querySelector('#app')?.append(toast);

  function say(text, ms = 2600) {
    if (!toast) return;
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, ms);
  }

  function refreshButton() {
    const active = joined;
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('on', active && !muted);
    button.classList.toggle('muted', active && muted);
    button.classList.toggle('pending', joining);
    button.disabled = joining;
    label.textContent = joining ? '连接中' : !active ? '语音' : muted ? '已静音' : '通话中';
    button.title = joining
      ? '正在打开麦克风…'
      : !active
        ? '加入房间语音通话'
        : muted ? '取消静音' : '静音';
    hangup.hidden = !(active || joining);
    hangup.title = joining ? '取消加入语音' : '退出语音通话';
    hangup.setAttribute('aria-label', hangup.title);
  }

  function remoteCount() {
    let n = 0;
    for (const peer of peers.values()) if (peer.audio?.srcObject) n++;
    return n;
  }

  function sendMessage(message) {
    try {
      return net.send(message) !== false;
    } catch {
      return false;
    }
  }

  function clearPeerTimers(peer) {
    clearTimeout(peer.restartTimer);
    clearTimeout(peer.rebuildTimer);
    peer.restartTimer = 0;
    peer.rebuildTimer = 0;
  }

  function detachSpatial(peer) {
    const spatial = peer.spatial;
    if (!spatial) return;
    peer.spatial = null;
    const { source, panner, audio } = spatial;
    try { panner?.disconnect?.(); } catch { /* ignore */ }
    try { source?.disconnect?.(); } catch { /* ignore */ }
    try { panner?.panner?.disconnect?.(); } catch { /* ignore */ }
    try { panner?.gain?.disconnect?.(); } catch { /* ignore */ }
    try {
      if (panner?.removeFromParent) panner.removeFromParent();
      else panner?.parent?.remove?.(panner);
    } catch { /* ignore */ }
    if (audio) {
      audio._spatial = false;
      audio.muted = false;
    }
  }

  function destroyAudio(audio) {
    if (!audio) return;
    try { audio.pause?.(); } catch { /* ignore */ }
    try { audio.srcObject = null; } catch { /* ignore */ }
    try { audio.removeAttribute?.('src'); } catch { /* ignore */ }
    try { audio.remove?.(); } catch { /* ignore */ }
  }

  function cleanupPeer(id) {
    const peer = peers.get(id);
    if (!peer) return null;
    peers.delete(id);
    clearPeerTimers(peer);
    detachSpatial(peer);
    try { peer.pc.onicecandidate = null; } catch { /* ignore */ }
    try { peer.pc.ontrack = null; } catch { /* ignore */ }
    try { peer.pc.onconnectionstatechange = null; } catch { /* ignore */ }
    try { peer.pc.oniceconnectionstatechange = null; } catch { /* ignore */ }
    try { peer.pc.close(); } catch { /* ignore */ }
    destroyAudio(peer.audio);
    return peer;
  }

  function cleanupAllPeers() {
    for (const id of [...peers.keys()]) cleanupPeer(id);
  }

  function shouldInitiate(id) {
    const mine = net.id || '';
    return mine !== '' && mine < id;
  }

  function peerName(id) {
    try { return net.playerName?.(id) || id; } catch { return id; }
  }

  function scheduleRebuild(peer) {
    if (peers.get(peer.id) !== peer) return;
    if (peer.rebuildTimer) return;
    peer.rebuildTimer = setTimeout(() => {
      peer.rebuildTimer = 0;
      if (peers.get(peer.id) === peer) rebuildPeer(peer.id);
    }, 0);
  }

  function rebuildPeer(id) {
    const old = peers.get(id);
    const rebuilds = (old?.rebuilds || 0) + 1;
    const name = old?.name || peerName(id);
    if (rebuilds > MAX_PEER_REBUILDS) {
      cleanupPeer(id);
      say(`${name} 的语音连接失败`);
      return null;
    }
    cleanupPeer(id);
    return createPeer(id, true, { rebuilds });
  }

  function scheduleCheck(peer, delay) {
    if (peers.get(peer.id) !== peer) return;
    clearTimeout(peer.restartTimer);
    peer.restartTimer = setTimeout(() => {
      peer.restartTimer = 0;
      checkPeer(peer);
    }, delay);
  }

  function onConnected(peer) {
    clearTimeout(peer.restartTimer);
    clearTimeout(peer.rebuildTimer);
    peer.restartTimer = 0;
    peer.rebuildTimer = 0;
    peer.waitCycles = 0;
    peer.restarts = 0;
    peer.rebuilds = 0;
  }

  function checkPeer(peer) {
    if (peers.get(peer.id) !== peer) return;
    const pc = peer.pc;
    const cs = pc.connectionState;
    const is = pc.iceConnectionState;
    if (cs === 'failed' || is === 'failed' || cs === 'closed') {
      scheduleRebuild(peer);
      return;
    }
    if (cs === 'connected' || is === 'connected' || is === 'completed') {
      onConnected(peer);
      return;
    }
    const disconnected = cs === 'disconnected' || is === 'disconnected';
    if (!disconnected) {
      if (peer.waitCycles >= MAX_RESPONDER_WAIT) scheduleRebuild(peer);
      else {
        peer.waitCycles++;
        scheduleCheck(peer, ICE_RESTART_CHECK_MS);
      }
      return;
    }
    if (!peer.initiator) {
      // Only the deterministic initiator sends restart offers; the other
      // side waits a bounded time before rebuilding an offer itself.
      if (peer.waitCycles >= MAX_RESPONDER_WAIT) scheduleRebuild(peer);
      else {
        peer.waitCycles++;
        scheduleCheck(peer, ICE_RESTART_CHECK_MS);
      }
      return;
    }
    if (peer.restarts >= MAX_ICE_RESTARTS) {
      scheduleRebuild(peer);
      return;
    }
    peer.restarts++;
    negotiate(peer, { iceRestart: true });
    scheduleCheck(peer, ICE_RESTART_CHECK_MS);
  }

  function onDisconnected(peer) {
    if (peer.restartTimer) return;
    scheduleCheck(peer, ICE_RESTART_DELAY_MS);
  }

  function handleConnectionState(peer) {
    if (peers.get(peer.id) !== peer) return;
    const pc = peer.pc;
    const cs = pc.connectionState;
    const is = pc.iceConnectionState;
    if (cs === 'failed' || is === 'failed' || cs === 'closed') {
      scheduleRebuild(peer);
      return;
    }
    if (cs === 'connected' || is === 'connected' || is === 'completed') {
      onConnected(peer);
      return;
    }
    if (cs === 'disconnected' || is === 'disconnected') onDisconnected(peer);
  }

  async function negotiate(peer, { iceRestart = false } = {}) {
    if (peers.get(peer.id) !== peer) return false;
    const pc = peer.pc;
    if (pc.signalingState && pc.signalingState !== 'stable') {
      // An offer is already in flight; wait for its answer, then re-check.
      if (iceRestart) scheduleCheck(peer, ICE_RESTART_CHECK_MS);
      return false;
    }
    try {
      if (iceRestart && typeof pc.restartIce === 'function') pc.restartIce();
      const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : { offerToReceiveAudio: true });
      if (peers.get(peer.id) !== peer) return false;
      if (pc.signalingState && pc.signalingState !== 'stable') return false;
      await pc.setLocalDescription(offer);
      if (peers.get(peer.id) !== peer) return false;
      tuneLowLatency(pc);
      sendMessage({ t: 'rtc', to: peer.id, kind: 'offer', data: pc.localDescription || offer });
      return true;
    } catch (error) {
      console.warn('[voice] offer failed', error?.message);
      if (peers.get(peer.id) === peer) scheduleRebuild(peer);
      return false;
    }
  }

  function createPeer(id, initiator, options = {}) {
    if (disposed) return null;
    cleanupPeer(id);
    let pc;
    try {
      pc = new RTCPeerConnection({
        iceServers: currentIceServers(),
        bundlePolicy: 'max-bundle',
        rtcpMuxPolicy: 'require',
        iceCandidatePoolSize: 2,
      });
    } catch (error) {
      console.warn('[voice] peer init failed', error?.message);
      say('语音连接初始化失败');
      return null;
    }
    const audio = makeAudioEl();
    document.body?.append(audio);
    const peer = {
      id,
      pc,
      audio,
      pending: [],
      name: peerName(id),
      initiator: !!initiator,
      restarts: options.restarts || 0,
      rebuilds: options.rebuilds || 0,
      waitCycles: 0,
      restartTimer: 0,
      rebuildTimer: 0,
      spatial: null,
    };
    peers.set(id, peer);

    if (localStream) {
      for (const track of localStream.getTracks()) {
        try { pc.addTrack(track, localStream); } catch (error) {
          console.warn('[voice] addTrack failed', error?.message);
        }
      }
    }
    pc.onicecandidate = (event) => {
      if (!event?.candidate || peers.get(id) !== peer) return;
      let data = event.candidate;
      try { if (typeof data.toJSON === 'function') data = data.toJSON(); } catch { /* ignore */ }
      sendMessage({ t: 'rtc', to: id, kind: 'candidate', data });
    };
    pc.ontrack = (event) => {
      if (peers.get(id) !== peer) return;
      detachSpatial(peer);
      let stream = event.streams?.[0] || null;
      if (!stream && event.track && typeof MediaStream === 'function') {
        try { stream = new MediaStream([event.track]); } catch { /* ignore */ }
      }
      if (!stream) return;
      try { audio.srcObject = stream; } catch { /* ignore */ }
      audio.muted = false;
      audio.volume = 1;
      resumeAudio();
      try { audio.play?.()?.catch?.(() => {}); } catch { /* ignore */ }
      tuneLowLatency(pc);
    };
    pc.onconnectionstatechange = () => handleConnectionState(peer);
    pc.oniceconnectionstatechange = () => handleConnectionState(peer);

    if (initiator) negotiate(peer);
    return peer;
  }

  async function flushCandidates(peer) {
    const pending = peer.pending.splice(0);
    for (const candidate of pending) {
      if (peers.get(peer.id) !== peer) return;
      try { await peer.pc.addIceCandidate(candidate); } catch { /* ignore */ }
    }
  }

  async function handleRtc(msg) {
    if (!joined || disposed) return;
    const { from, kind, data } = msg;
    if (!from || !kind) return;
    let peer = peers.get(from);
    if (kind === 'offer' && peer) {
      const state = peer.pc.signalingState;
      const connection = peer.pc.connectionState;
      if (state === 'closed' || connection === 'failed' || connection === 'closed') {
        const rebuilds = (peer.rebuilds || 0) + 1;
        if (rebuilds > MAX_PEER_REBUILDS) {
          const name = peer.name || peerName(from);
          cleanupPeer(from);
          say(`${name} 的语音连接失败`);
          return;
        }
        cleanupPeer(from);
        peer = createPeer(from, false, { rebuilds });
      }
    }
    if (!peer) {
      if (kind !== 'offer' && kind !== 'candidate') return;
      peer = createPeer(from, false);
    }
    if (!peer) return;
    const { pc } = peer;
    try {
      if (kind === 'offer') {
        const polite = (net.id || '') > from;
        if (pc.signalingState === 'have-local-offer') {
          if (!polite) return;
          await pc.setLocalDescription({ type: 'rollback' });
          if (peers.get(from) !== peer) return;
        } else if (pc.signalingState === 'have-remote-offer') {
          return;
        }
        await pc.setRemoteDescription(data);
        if (peers.get(from) !== peer) return;
        await flushCandidates(peer);
        if (peers.get(from) !== peer) return;
        const answer = await pc.createAnswer();
        if (peers.get(from) !== peer) return;
        await pc.setLocalDescription(answer);
        if (peers.get(from) !== peer) return;
        tuneLowLatency(pc);
        sendMessage({ t: 'rtc', to: from, kind: 'answer', data: pc.localDescription || answer });
      } else if (kind === 'answer') {
        if (pc.signalingState === 'have-local-offer' || !pc.signalingState) {
          await pc.setRemoteDescription(data);
          if (peers.get(from) !== peer) return;
        }
        await flushCandidates(peer);
        if (peers.get(from) !== peer) return;
        tuneLowLatency(pc);
      } else if (kind === 'candidate') {
        if (pc.remoteDescription) await pc.addIceCandidate(data).catch(() => {});
        else peer.pending.push(data);
      }
    } catch (error) {
      console.warn('[voice] rtc handling failed', kind, error?.message);
      if (kind === 'offer' && peers.get(from) === peer) scheduleRebuild(peer);
    }
  }

  function clearJoinTimer() {
    clearTimeout(joinTimer);
    joinTimer = 0;
  }

  function endLocal(notifyServer = true) {
    joinToken++;
    clearJoinTimer();
    joining = false;
    joinPromise = null;
    const active = joined;
    joined = false;
    muted = false;
    if (notifyServer && voiceActive) sendMessage({ t: 'voice-leave' });
    voiceActive = false;
    cleanupAllPeers();
    stopStream(localStream);
    localStream = null;
    refreshButton();
    return active;
  }

  function join() {
    if (disposed) return Promise.resolve();
    if (joined) return Promise.resolve();
    if (joining) return joinPromise || Promise.resolve();
    if (!net.connected) {
      say('联机未连接，稍后再试');
      return Promise.resolve();
    }
    const token = ++joinToken;
    joining = true;
    refreshButton();
    joinPromise = (async () => {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            latency: 0.01,
          },
          video: false,
        });
      } catch (error) {
        if (token !== joinToken || disposed) return;
        joining = false;
        joinPromise = null;
        micError = error?.name || 'Error';
        if (micError === 'NotAllowedError' || micError === 'SecurityError') say('麦克风权限被拒绝');
        else if (micError === 'NotFoundError' || micError === 'DevicesNotFoundError') say('未找到可用的麦克风');
        else if (micError === 'NotReadableError' || micError === 'TrackStartError') say('麦克风正被其他程序占用');
        else say('无法打开麦克风：' + micError);
        refreshButton();
        return;
      }
      // The user cancelled or disposed while the permission prompt was open.
      if (token !== joinToken || disposed) {
        stopStream(stream);
        return;
      }
      if (!net.connected) {
        stopStream(stream);
        joining = false;
        joinPromise = null;
        refreshButton();
        say('联机已断开，无法加入语音');
        return;
      }
      localStream = stream;
      updatedTrackEnded(stream, token);
      joined = true;
      joining = false;
      joinPromise = null;
      muted = false;
      micError = '';
      resumeAudio();
      refreshButton();
      voiceActive = true;
      const sent = sendMessage({ t: 'voice-join' });
      if (!sent) {
        voiceActive = false;
        endLocal(false);
        say('语音请求发送失败，请检查联机状态');
        return;
      }
      // A synchronous/replayed voice-full or leave may already have ended us.
      if (token !== joinToken || !joined || disposed) return;
      clearJoinTimer();
      joinTimer = setTimeout(() => {
        joinTimer = 0;
        if (token !== joinToken || !joined) return;
        endLocal(true);
        say('语音加入超时，请重试');
      }, JOIN_TIMEOUT_MS);
      say('已加入语音');
    })();
    return joinPromise;
  }

  function updatedTrackEnded(stream, token) {
    for (const track of stream?.getAudioTracks?.() || []) {
      try {
        track.onended = () => {
          if (disposed || token !== joinToken || !joined) return;
          endLocal(true);
          say('麦克风已断开，语音已退出');
        };
      } catch { /* ignore */ }
    }
  }

  function leave(silent = false) {
    if (disposed) return;
    const wasJoining = joining;
    const wasActive = joined || localStream !== null || peers.size > 0;
    if (!wasActive && !wasJoining) return;
    endLocal(true);
    if (!silent) {
      if (wasActive) say('已退出语音');
      else if (wasJoining) say('已取消加入语音');
    }
  }

  function toggleMute() {
    if (!joined) return;
    muted = !muted;
    for (const track of localStream?.getAudioTracks?.() || []) track.enabled = !muted;
    refreshButton();
    say(muted ? '已静音' : '已取消静音');
  }

  function onVoicePeers(msg) {
    if (!joined || disposed) return;
    clearJoinTimer();
    voiceActive = true;
    const list = Array.isArray(msg?.peers) ? msg.peers : [];
    const ids = new Set();
    for (const entry of list) {
      if (entry && typeof entry.id === 'string' && entry.id && entry.id !== net.id) ids.add(entry.id);
    }
    for (const id of [...peers.keys()]) if (!ids.has(id)) cleanupPeer(id);
    for (const id of ids) {
      if (peers.has(id)) continue;
      const peer = createPeer(id, shouldInitiate(id));
      if (peer && !peer.initiator) {
        // responder waits for the deterministic initiator's offer
      }
    }
  }

  function onVoiceJoin(msg) {
    if (!joined || disposed || !msg?.id || msg.id === net.id) return;
    if (!peers.has(msg.id)) createPeer(msg.id, shouldInitiate(msg.id));
    say(`${msg.name || '有人'} 加入了语音`);
  }

  function onVoiceLeave(msg) {
    if (!msg?.id || !peers.has(msg.id)) return;
    const name = peers.get(msg.id).name;
    cleanupPeer(msg.id);
    if (joined) say(`${name} 退出了语音`);
  }

  function onVoiceFull(msg) {
    if (disposed) return;
    const max = Number(msg?.max) || MAX_VOICE_PEERS;
    const wasActive = joined || joining || localStream !== null || peers.size > 0;
    if (!wasActive) return;
    voiceActive = false; // the server did not add us, so no voice-leave is needed
    endLocal(false);
    say(`语音人数已达上限（最多 ${max} 人）`);
  }

  const offVoicePeers = net.on('voice-peers', onVoicePeers);
  const offVoiceJoin = net.on('voice-join', onVoiceJoin);
  const offVoiceLeave = net.on('voice-leave', onVoiceLeave);
  const offVoiceFull = net.on('voice-full', onVoiceFull);
  const offRtc = net.on('rtc', handleRtc);
  const offClose = net.on('close', () => {
    if (disposed) return;
    const wasActive = joined || joining || localStream !== null;
    leave(true);
    if (wasActive) say('联机已断开，语音已结束');
  });

  button.onclick = () => {
    if (joining) return;
    if (!joined) { join(); return; }
    toggleMute();
  };
  hangup.onclick = () => { leave(); };

  // ---- spatial audio ----
  const listener = new THREE.AudioListener();
  camera.add(listener);
  // Browsers create the AudioContext suspended until a user gesture.
  // Resume it on any pointer/key input and whenever voice is joined, or
  // remote streams routed through the panner stay silent.
  function resumeAudio() {
    try {
      if (listener.context.state === 'suspended') listener.context.resume()?.catch?.(() => {});
    } catch { /* ignore */ }
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', resumeAudio, { passive: true });
    window.addEventListener('keydown', resumeAudio);
  }

  function attachSpatial(peer, id, figureRoot) {
    const { audio } = peer;
    if (!audio?.srcObject || peer.spatial) return !!peer.spatial;
    resumeAudio();
    let source = null;
    let panner = null;
    try {
      source = listener.context.createMediaStreamSource(audio.srcObject);
      panner = new THREE.PositionalAudio(listener);
      panner.setRefDistance(4);
      panner.setRolloffFactor(1.6);
      panner.setDistanceModel('inverse');
      panner.setMaxDistance(60);
      if (panner.panner) panner.panner.panningModel = 'equalpower';
      panner.position.set(0, 1.2, 0);
      panner.setNodeSource(source);
      figureRoot.add(panner);
      peer.spatial = { source, panner, audio };
      audio._spatial = true;
      audio.muted = true;
      audio.volume = 1;
      audio.play?.()?.catch?.(() => {});
      resumeAudio();
      return true;
    } catch (error) {
      try { panner?.disconnect?.(); } catch { /* ignore */ }
      try { source?.disconnect?.(); } catch { /* ignore */ }
      try { panner?.gain?.disconnect?.(); } catch { /* ignore */ }
      try {
        if (panner?.removeFromParent) panner.removeFromParent();
        else panner?.parent?.remove?.(panner);
      } catch { /* ignore */ }
      audio._spatial = false;
      audio.muted = false;
      try { audio.play?.()?.catch?.(() => {}); } catch { /* ignore */ }
      return false;
    }
  }

  function sceneRootFor(id) {
    try { return net.playerObject?.(id) || null; } catch { return null; }
  }

  // Volume fallback when WebAudio is unavailable: scale audio element volume
  // by distance to the local camera each frame.
  function update() {
    if (disposed) return;
    for (const [id, peer] of peers) {
      const audio = peer.audio;
      if (!audio || !audio.srcObject) continue;
      const root = sceneRootFor(id);
      if (peer.spatial && (!root || peer.spatial.panner?.parent !== root)) detachSpatial(peer);
      let spatial = !!peer.spatial;
      if (!spatial && root) spatial = attachSpatial(peer, id, root);
      if (!spatial) {
        audio.muted = false;
        let pos = null;
        try { pos = net.playerPosition?.(id) || null; } catch { /* ignore */ }
        if (pos) {
          const d = camera.position.distanceTo(pos);
          audio.volume = Math.max(0, Math.min(1, 1 - d / 45)) * 0.9;
        }
      }
    }
  }

  refreshButton();

  return {
    get joined() { return joined; },
    get joining() { return joining; },
    get muted() { return muted; },
    get peers() { return peers.size; },
    get remoteCount() { return remoteCount(); },
    get audioState() { return listener.context.state; },
    get micError() { return micError; },
    join, leave, toggleMute, update,
    dispose() {
      if (disposed) return;
      endLocal(true);
      disposed = true;
      clearTimeout(toastTimer);
      toastTimer = 0;
      clearJoinTimer();
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', resumeAudio, { passive: true });
        window.removeEventListener('keydown', resumeAudio);
      }
      try { listener.gain?.disconnect?.(); } catch { /* ignore */ }
      try {
        if (listener.removeFromParent) listener.removeFromParent();
        else camera.remove(listener);
      } catch { /* ignore */ }
      for (const off of [offVoicePeers, offVoiceJoin, offVoiceLeave, offVoiceFull, offRtc, offClose]) {
        try { if (typeof off === 'function') off(); } catch { /* ignore */ }
      }
      try { button.remove(); } catch { /* ignore */ }
      try { hangup.remove(); } catch { /* ignore */ }
      try { toast.remove(); } catch { /* ignore */ }
    },
  };
}
