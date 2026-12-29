import * as THREE from 'three';

// Voice chat over WebRTC: signaling rides the existing /ws room socket,
// media is peer-to-peer (or through TURN when configured). Each peer sends
// its own mic track to every other peer in the room (full mesh, capped).

const MAX_VOICE_PEERS = 8;
const ICE_SERVERS = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
];

function makeAudioEl() {
  const el = document.createElement('audio');
  el.autoplay = true;
  el.playsInline = true;
  el.hidden = true;
  return el;
}

export function createVoice({ net, camera, controls }) {
  let localStream = null;
  let joined = false;
  let muted = false;
  let micError = '';
  const peers = new Map(); // id -> { pc, audio, pending, name }

  // UI: a small mic button next to the multiplayer pill.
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
  document.querySelector('#presence')?.append(button);

  const toast = document.createElement('div');
  toast.id = 'voice-toast';
  toast.className = 'glass';
  toast.hidden = true;
  document.querySelector('#app')?.append(toast);

  let toastTimer = 0;
  function say(text, ms = 2600) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, ms);
  }

  function refreshButton() {
    button.setAttribute('aria-pressed', String(joined));
    button.classList.toggle('on', joined);
    button.classList.toggle('muted', joined && muted);
    label.textContent = !joined ? '语音' : muted ? '已静音' : '通话中';
    button.title = !joined ? '加入房间语音通话' : muted ? '取消静音' : '静音（再次点击可退出通话）';
  }

  function remoteCount() {
    let n = 0;
    for (const peer of peers.values()) if (peer.audio?.srcObject) n++;
    return n;
  }

  function cleanupPeer(id) {
    const peer = peers.get(id);
    if (!peer) return;
    try { peer.pc.close(); } catch { /* ignore */ }
    peer.audio?.remove();
    peers.delete(id);
  }

  function createPeer(id, initiator) {
    cleanupPeer(id);
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const audio = makeAudioEl();
    document.body.append(audio);
    const peer = { pc, audio, pending: [], name: net.playerName(id) };
    peers.set(id, peer);

    if (localStream) {
      for (const track of localStream.getTracks()) pc.addTrack(track, localStream);
    }
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        net.send({ t: 'rtc', to: id, kind: 'candidate', data: event.candidate.toJSON() });
      }
    };
    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        audio.srcObject = stream;
        audio.play().catch(() => {});
      }
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
        // Let ICE restart on transient disconnect; drop hard failures.
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') cleanupPeer(id);
      }
    };
    if (initiator) {
      pc.onnegotiationneeded = async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          net.send({ t: 'rtc', to: id, kind: 'offer', data: offer });
        } catch (error) {
          console.warn('[voice] offer failed', error?.message);
        }
      };
    }
    return peer;
  }

  async function handleRtc(msg) {
    if (!joined) return;
    const { from, kind, data } = msg;
    if (!from || !kind) return;
    let peer = peers.get(from);
    if (!peer) peer = createPeer(from, false);
    const { pc } = peer;
    try {
      if (kind === 'offer') {
        await pc.setRemoteDescription(data);
        for (const c of peer.pending) await pc.addIceCandidate(c).catch(() => {});
        peer.pending = [];
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        net.send({ t: 'rtc', to: from, kind: 'answer', data: answer });
      } else if (kind === 'answer') {
        if (pc.signalingState === 'have-local-offer') await pc.setRemoteDescription(data);
        for (const c of peer.pending) await pc.addIceCandidate(c).catch(() => {});
        peer.pending = [];
      } else if (kind === 'candidate') {
        if (pc.remoteDescription) await pc.addIceCandidate(data).catch(() => {});
        else peer.pending.push(data);
      }
    } catch (error) {
      console.warn('[voice] rtc handling failed', kind, error?.message);
    }
  }

  async function join() {
    if (joined) return;
    if (!net.connected) { say('联机未连接，稍后再试'); return; }
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    } catch (error) {
      micError = error?.name || 'Error';
      say(micError === 'NotAllowedError' ? '麦克风权限被拒绝' : '无法打开麦克风：' + micError);
      return;
    }
    joined = true;
    muted = false;
    resumeAudio();
    refreshButton();
    net.send({ t: 'voice-join' });
    say('已加入语音');
  }

  function leave(silent = false) {
    if (!joined) return;
    joined = false;
    net.send({ t: 'voice-leave' });
    for (const id of [...peers.keys()]) cleanupPeer(id);
    for (const track of localStream?.getTracks() || []) track.stop();
    localStream = null;
    muted = false;
    refreshButton();
    if (!silent) say('已退出语音');
  }

  function toggleMute() {
    if (!joined) return;
    muted = !muted;
    for (const track of localStream?.getAudioTracks() || []) track.enabled = !muted;
    refreshButton();
    say(muted ? '已静音' : '已取消静音');
  }

  function onVoicePeers(msg) {
    const ids = new Set((msg.peers || []).map((p) => p.id));
    for (const id of [...peers.keys()]) if (!ids.has(id)) cleanupPeer(id);
    // Deterministic initiator: smaller id creates the offer.
    for (const id of ids) {
      if (peers.has(id)) continue;
      const mine = net.id || '';
      if (mine && mine < id) createPeer(id, true);
      else createPeer(id, false);
    }
  }

  function onVoiceJoin(msg) {
    if (!joined || !msg.id || msg.id === net.id) return;
    // Existing peers wait for the joiner's offer if our id is larger.
    if (net.id && net.id < msg.id) {
      if (!peers.has(msg.id)) createPeer(msg.id, true);
    } else if (!peers.has(msg.id)) {
      createPeer(msg.id, false);
    }
    say(`${msg.name || '有人'} 加入了语音`);
  }

  net.on('voice-peers', onVoicePeers);
  net.on('voice-join', onVoiceJoin);
  net.on('voice-leave', (msg) => {
    if (msg.id && peers.has(msg.id)) {
      const name = peers.get(msg.id).name;
      cleanupPeer(msg.id);
      if (joined) say(`${name} 退出了语音`);
    }
  });
  net.on('rtc', handleRtc);
  net.on('close', () => { if (joined) leave(true); });

  button.onclick = () => {
    if (!joined) { join(); return; }
    // Single button: first tap mutes, second tap leaves.
    if (!muted) toggleMute();
    else leave();
  };

  // ---- spatial audio ----
  const listener = new THREE.AudioListener();
  camera.add(listener);
  // Browsers create the AudioContext suspended until a user gesture.
  // Resume it on any pointer/key input and whenever voice is joined, or
  // remote streams routed through the panner stay silent.
  function resumeAudio() {
    try {
      if (listener.context.state === 'suspended') listener.context.resume().catch(() => {});
    } catch { /* ignore */ }
  }
  window.addEventListener('pointerdown', resumeAudio, { passive: true });
  window.addEventListener('keydown', resumeAudio);

  function attachSpatial(id, audio) {
    // Route the remote stream through WebAudio so distance controls volume
    // and panning follows the camera. Mute the <audio> element so sound is
    // not played twice.
    if (!audio.srcObject) return;
    if (audio._spatial) return;
    resumeAudio();
    audio._spatial = true;
    try {
      const source = listener.context.createMediaStreamSource(audio.srcObject);
      const panner = new THREE.PositionalAudio(listener);
      panner.setNodeSource(source);
      panner.setRefDistance(4);
      panner.setRolloffFactor(1.6);
      panner.setDistanceModel('inverse');
      panner.setMaxDistance(60);
      panner.position.set(0, 1.2, 0);
      const figureRoot = sceneRootFor(id);
      if (figureRoot) {
        figureRoot.add(panner);
        audio.muted = true;
        // The panner graph only outputs while the shared context runs.
        resumeAudio();
      } else {
        audio.play().catch(() => {});
      }
    } catch {
      audio.play().catch(() => {});
    }
  }

  function sceneRootFor(id) {
    return net.playerObject?.(id) || null;
  }

  // Volume fallback when WebAudio is unavailable: scale audio element volume
  // by distance to the local camera each frame.
  function update() {
    for (const [id, peer] of peers) {
      const audio = peer.audio;
      if (!audio || !audio.srcObject) continue;
      attachSpatial(id, audio);
      if (!audio._spatial) {
        const pos = net.playerPosition(id);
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
    get muted() { return muted; },
    get peers() { return peers.size; },
    get remoteCount() { return remoteCount(); },
    get audioState() { return listener.context.state; },
    join, leave, toggleMute, update,
    dispose() {
      leave(true);
      button.remove();
      toast.remove();
    },
  };
}
