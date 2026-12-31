// Short snapshot buffer for multiplayer remote players.
// Samples are timestamped by the relay (server ms) and paired with the local
// receive time so an adaptive playout delay can absorb network jitter without
// adding a fixed half-second buffer.

export const MIN_DELAY_MS = 35;
export const MAX_DELAY_MS = 100;
export const MAX_EXTRAPOLATE_MS = 120;
export const TELEPORT_DISTANCE = 8;

const JITTER_ALPHA = 0.2;
const MAX_SAMPLES = 64;
const KEEP_MS = 2000;

function finite(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function lerpOptional(a, b, t) {
  if (Number.isFinite(a) && Number.isFinite(b)) return a + (b - a) * t;
  if (Number.isFinite(b)) return b;
  if (Number.isFinite(a)) return a;
  return undefined;
}

export function lerpAngle(a, b, t) {
  const from = finite(a, 0);
  const to = finite(b, 0);
  const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + diff * t;
}

export class SnapshotBuffer {
  constructor(options = {}) {
    this.minDelay = finite(options.minDelay, MIN_DELAY_MS);
    this.maxDelay = finite(options.maxDelay, MAX_DELAY_MS);
    this.maxExtrapolate = finite(options.maxExtrapolate, MAX_EXTRAPOLATE_MS);
    this.teleportDistance = finite(options.teleportDistance, TELEPORT_DISTANCE);
    this.samples = [];
    this.jitter = 0;
    this.lastTransit = null;
    this.lastReceived = null;
    this.lastPushTs = -Infinity;
    this.clock = null;
  }

  get delay() {
    return Math.min(this.maxDelay, Math.max(this.minDelay, this.minDelay + this.jitter * 2));
  }

  get latest() {
    return this.samples[this.samples.length - 1] || null;
  }

  get size() {
    return this.samples.length;
  }

  reset() {
    this.samples = [];
    this.lastTransit = null;
    this.lastReceived = null;
    this.lastPushTs = -Infinity;
    this.clock = null;
  }

  push(sample, receivedAt) {
    if (!sample || !Number.isFinite(sample.x) || !Number.isFinite(sample.z)) {
      return { accepted: false, teleported: false };
    }
    const hasTs = Number.isFinite(sample.ts);
    const clock = hasTs ? 'remote' : 'local';
    const recv = Number.isFinite(receivedAt) ? receivedAt : finite(sample.ts, 0);
    if (this.clock && this.clock !== clock) {
      // Never mix relay timestamps with local fallback timestamps.
      this.samples = [];
      this.lastTransit = null;
      this.lastPushTs = -Infinity;
    }
    this.clock = clock;

    let ts = hasTs ? sample.ts : recv;
    if (!Number.isFinite(ts)) return { accepted: false, teleported: false };
    if (ts < this.lastPushTs) return { accepted: false, teleported: false };
    if (ts === this.lastPushTs) ts = this.lastPushTs + 0.001;

    // Transit jitter: clock offset cancels because only differences are used.
    const transit = recv - ts;
    if (clock === 'remote' && this.lastTransit !== null) {
      const delta = Math.abs(transit - this.lastTransit);
      this.jitter += (delta - this.jitter) * JITTER_ALPHA;
    }
    this.lastTransit = transit;
    this.lastReceived = recv;

    const entry = { ...sample, ts, recv };
    let teleported = !!sample.teleport;
    const previous = this.latest;
    if (previous) {
      const dx = finite(entry.x, 0) - finite(previous.x, 0);
      const dy = finite(entry.y, 0) - finite(previous.y, 0);
      const dz = finite(entry.z, 0) - finite(previous.z, 0);
      if (Math.hypot(dx, dy, dz) > this.teleportDistance) teleported = true;
    }

    if (teleported) {
      this.samples = [entry];
    } else {
      if (previous && !Number.isFinite(entry.speed)) {
        const span = entry.ts - previous.ts;
        if (span > 0) {
          const distance = Math.hypot(
            finite(entry.x, 0) - finite(previous.x, 0),
            finite(entry.y, 0) - finite(previous.y, 0),
            finite(entry.z, 0) - finite(previous.z, 0),
          );
          const speed = distance / (span / 1000);
          if (Number.isFinite(speed) && speed < 120) entry.speed = speed;
        }
      }
      this.samples.push(entry);
      if (this.samples.length > MAX_SAMPLES) this.samples.shift();
      while (this.samples.length > 2 && this.samples[0].ts < ts - KEEP_MS) this.samples.shift();
    }
    this.lastPushTs = ts;
    return { accepted: true, teleported, sample: this.view(entry) };
  }

  view(sample, overrides) {
    const { recv, ...rest } = sample;
    return overrides ? { ...rest, ...overrides } : { ...rest };
  }

  moving(sample) {
    if (Number.isFinite(sample.speed)) return sample.speed > 0.05;
    if (sample.anim) return sample.anim === 'walk' || sample.anim === 'run' || sample.anim === 'fly';
    return false;
  }

  sample(now = performance.now()) {
    const count = this.samples.length;
    if (!count) return null;
    const latest = this.samples[count - 1];
    const renderTs = latest.ts + (now - latest.recv) - this.delay;
    if (count === 1) return this.view(latest);

    if (renderTs >= latest.ts) {
      const extra = Math.min(renderTs - latest.ts, this.maxExtrapolate);
      if (extra <= 0 || !this.moving(latest)) return this.view(latest);
      const previous = this.samples[count - 2];
      const span = latest.ts - previous.ts;
      // Batched packets can land in the same server millisecond. Their
      // artificial timestamp delta is not a usable velocity estimate.
      if (span < 8 || span > 300) return this.view(latest);
      const distance = Math.hypot(latest.x-previous.x,latest.z-previous.z);
      const limit = latest.mode==='walk' ? Math.max(1,finite(latest.speed,13))*extra/1000 : Infinity;
      const k = Math.min(extra/span,distance>0 ? limit/distance : Infinity);
      const y = finite(latest.y, 0);
      const py = finite(previous.y, 0);
      const ry = finite(latest.ry, 0);
      const pry = finite(previous.ry, ry);
      const turn = Math.atan2(Math.sin(ry - pry), Math.cos(ry - pry));
      return this.view(latest, {
        x: latest.x + (latest.x - previous.x) * k,
        y: latest.mode==='walk' ? y : y + (y - py) * k,
        z: latest.z + (latest.z - previous.z) * k,
        ry: ry + turn * k,
        extrapolated: extra,
      });
    }

    let index = 0;
    while (index < count - 2 && this.samples[index + 1].ts <= renderTs) index++;
    const a = this.samples[index];
    const b = this.samples[index + 1];
    if (renderTs <= a.ts) return this.view(a);
    const span = b.ts - a.ts;
    const alpha = span > 0 ? (renderTs - a.ts) / span : 1;
    return this.view(b, {
      x: a.x + (b.x - a.x) * alpha,
      y: finite(a.y, 0) + (finite(b.y, 0) - finite(a.y, 0)) * alpha,
      z: a.z + (b.z - a.z) * alpha,
      ry: lerpAngle(a.ry, b.ry, alpha),
      speed: lerpOptional(a.speed, b.speed, alpha),
      jump: lerpOptional(a.jump, b.jump, alpha),
      renderTs,
      extrapolated: 0,
    });
  }
}
