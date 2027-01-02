/**
 * Pure deterministic Ghost Lap telemetry recorder, anti-cheat validator,
 * pose interpolator, and offline-first localStorage persistence.
 *
 * Designed as Pillar 1 (O1) of the LumaRush 3D Online Ecosystem:
 * - Zero rendering dependencies (100% unit-testable in Node)
 * - Compact 10 Hz quantized frames (~2 KB gzipped per lap) ready for cloud Firestore upload
 * - Anti-cheat plausibility checks (min lap time, max speed, monotonic timestamps, anti-teleport)
 */

export const GHOST_STORAGE_PREFIX = 'lumarush-ghost-v1:';
export const MIN_PLAUSIBLE_LAP_MS = 22000;
export const MAX_PLAUSIBLE_KMH = 380;
export const MAX_STEP_DISTANCE_M = 24;
export const SAMPLE_INTERVAL_MS = 100;

function round2(v) {
  return Math.round((Number.isFinite(v) ? v : 0) * 100) / 100;
}

function round3(v) {
  return Math.round((Number.isFinite(v) ? v : 0) * 1000) / 1000;
}

function shortestAngleDiff(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Computes a deterministic lightweight FNV-1a integrity checksum over lap metadata & keyframes
 * so cloud leaderboard submissions can quickly detect tampered payloads.
 */
export function computeGhostChecksum(ghost) {
  if (!ghost || !Array.isArray(ghost.frames)) return '00000000';
  let hash = 0x811c9dc5;
  const mix = (str) => {
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  };
  mix(`${ghost.v || 1}|${ghost.trackId || ''}|${ghost.weather || ''}|${ghost.lapTimeMs || 0}|${ghost.frames.length}`);
  const stride = Math.max(1, Math.floor(ghost.frames.length / 16));
  for (let i = 0; i < ghost.frames.length; i += stride) {
    const f = ghost.frames[i];
    if (Array.isArray(f) && f.length >= 5) {
      mix(`|${f[0]},${f[1]},${f[3]}`);
    }
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Creates a compact 10 Hz lap telemetry recorder for the active player car.
 */
export function createGhostRecorder({
  trackId = 'sunny-valley',
  weather = 'sunny',
  pilotName = 'Piloto',
  carPreset = 'titanium',
} = {}) {
  let frames = [];
  let lastTMs = -SAMPLE_INTERVAL_MS;
  let peakKmh = 0;

  return {
    reset() {
      frames = [];
      lastTMs = -SAMPLE_INTERVAL_MS;
      peakKmh = 0;
    },
    record(carState, lapElapsedSec) {
      if (!carState || !Number.isFinite(lapElapsedSec) || lapElapsedSec < 0) return;
      const tMs = Math.round(lapElapsedSec * 1000);
      const kmh = Math.abs(carState.speed || 0) * 3.6;
      if (kmh > peakKmh) peakKmh = kmh;

      if (tMs - lastTMs < SAMPLE_INTERVAL_MS - 5) return;
      lastTMs = tMs;
      frames.push([
        tMs,
        round2(carState.x),
        round2(carState.y),
        round2(carState.z),
        round3(carState.heading || 0),
      ]);
    },
    finalize(lapTimeSec) {
      const lapTimeMs = Math.round(Math.max(0, Number(lapTimeSec) || 0) * 1000);
      const ghost = {
        v: 1,
        trackId,
        weather,
        pilotName: String(pilotName || 'Piloto').slice(0, 24),
        carPreset,
        lapTimeMs,
        peakKmh: Math.round(peakKmh),
        recordedAt: Date.now(),
        frames: frames.slice(),
      };
      ghost.checksum = computeGhostChecksum(ghost);
      return ghost;
    },
    getFrameCount() {
      return frames.length;
    },
  };
}

/**
 * Pure anti-cheat telemetry validator for both local Personal Best saves and cloud leaderboard uploads.
 */
export function validateGhostLap(ghost) {
  if (!ghost || typeof ghost !== 'object') {
    return { valid: false, reason: 'missing_ghost' };
  }
  if (ghost.v !== 1 || !ghost.trackId || !Array.isArray(ghost.frames)) {
    return { valid: false, reason: 'invalid_schema' };
  }
  if (!Number.isFinite(ghost.lapTimeMs) || ghost.lapTimeMs < MIN_PLAUSIBLE_LAP_MS) {
    return { valid: false, reason: 'lap_too_fast' };
  }
  if (Number.isFinite(ghost.peakKmh) && ghost.peakKmh > MAX_PLAUSIBLE_KMH) {
    return { valid: false, reason: 'speed_exceeds_limit' };
  }
  if (ghost.frames.length < 20) {
    return { valid: false, reason: 'insufficient_frames' };
  }
  if (ghost.checksum && ghost.checksum !== computeGhostChecksum(ghost)) {
    return { valid: false, reason: 'checksum_mismatch' };
  }

  let prev = null;
  for (let i = 0; i < ghost.frames.length; i++) {
    const f = ghost.frames[i];
    if (!Array.isArray(f) || f.length < 5) {
      return { valid: false, reason: 'malformed_frame' };
    }
    if (prev) {
      const dtMs = f[0] - prev[0];
      if (dtMs <= 0) {
        return { valid: false, reason: 'non_monotonic_time' };
      }
      const dist = Math.hypot(f[1] - prev[1], f[3] - prev[3]);
      // Scale allowed distance linearly if a frame gap exceeded 100ms (e.g., momentary tab lag)
      const allowedDist = MAX_STEP_DISTANCE_M * Math.max(1, dtMs / SAMPLE_INTERVAL_MS);
      if (dist > allowedDist) {
        return { valid: false, reason: 'teleport_detected' };
      }
    }
    prev = f;
  }

  return { valid: true, reason: 'ok' };
}

/**
 * Smoothly interpolates the Ghost Car 3D pose at `lapElapsedSec` via binary search
 * + linear position + shortest-arc heading interpolation.
 */
export function sampleGhostPose(ghost, lapElapsedSec) {
  if (!ghost || !Array.isArray(ghost.frames) || ghost.frames.length === 0) return null;
  const frames = ghost.frames;
  const tMs = Math.max(0, (Number.isFinite(lapElapsedSec) ? lapElapsedSec : 0) * 1000);

  if (tMs <= frames[0][0]) {
    const f = frames[0];
    return { x: f[1], y: f[2], z: f[3], heading: f[4], finished: false };
  }
  const last = frames[frames.length - 1];
  if (tMs >= last[0]) {
    return { x: last[1], y: last[2], z: last[3], heading: last[4], finished: true };
  }

  // Binary search for frame interval [lo, lo + 1]
  let lo = 0;
  let hi = frames.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid][0] <= tMs) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const a = frames[lo];
  const b = frames[lo + 1];
  const span = Math.max(1, b[0] - a[0]);
  const alpha = Math.max(0, Math.min(1, (tMs - a[0]) / span));

  return {
    x: a[1] + (b[1] - a[1]) * alpha,
    y: a[2] + (b[2] - a[2]) * alpha,
    z: a[3] + (b[3] - a[3]) * alpha,
    heading: a[4] + shortestAngleDiff(a[4], b[4]) * alpha,
    finished: false,
  };
}

/**
 * Builds the scoped localStorage key per circuit + weather preset.
 */
export function getGhostStorageKey(trackId = 'sunny-valley', weather = 'sunny') {
  return `${GHOST_STORAGE_PREFIX}${trackId}:${weather}`;
}

/**
 * Loads the saved Personal Best Ghost Lap safely from storage (returns null if none or corrupt).
 */
export function loadBestGhost(trackId = 'sunny-valley', weather = 'sunny', storage = globalThis.localStorage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return null;
    const raw = storage.getItem(getGhostStorageKey(trackId, weather));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validateGhostLap(parsed).valid ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Saves a validated Ghost Lap ONLY if it beats the current saved Personal Best.
 * Returns `{ saved: boolean, isNewRecord: boolean, reason: string }`.
 */
export function saveBestGhost(ghost, storage = globalThis.localStorage) {
  const check = validateGhostLap(ghost);
  if (!check.valid) {
    return { saved: false, isNewRecord: false, reason: check.reason };
  }
  const existing = loadBestGhost(ghost.trackId, ghost.weather, storage);
  if (existing && existing.lapTimeMs <= ghost.lapTimeMs) {
    return { saved: false, isNewRecord: false, reason: 'not_faster' };
  }
  try {
    if (storage && typeof storage.setItem === 'function') {
      storage.setItem(getGhostStorageKey(ghost.trackId, ghost.weather), JSON.stringify(ghost));
    }
    return { saved: true, isNewRecord: true, reason: 'new_record' };
  } catch {
    return { saved: false, isNewRecord: false, reason: 'storage_error' };
  }
}

/**
 * Formats milliseconds into crisp motorsport lap format `MM:SS.dd`.
 */
export function formatGhostTime(ms) {
  const safe = Math.max(0, Number(ms) || 0);
  const totalSec = safe / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec - mins * 60;
  return `${String(mins).padStart(2, '0')}:${secs.toFixed(2).padStart(5, '0')}`;
}

/**
 * Pure live Time-Trial delta vs Ghost Car (`-0.42s` emerald ahead / `+0.31s` crimson behind).
 */
export function computeLiveGhostDelta(ghost, carState) {
  if (!ghost || !carState || !Array.isArray(ghost.frames) || ghost.frames.length < 2) {
    return { active: false, deltaSec: 0, faster: false, text: '' };
  }
  const lapTime = Number(carState.currentLapTime) || 0;
  if (lapTime < 0.8) {
    return { active: false, deltaSec: 0, faster: false, text: '' };
  }
  const pose = sampleGhostPose(ghost, lapTime);
  if (!pose) {
    return { active: false, deltaSec: 0, faster: false, text: '' };
  }
  const fx = Math.sin(carState.heading || 0);
  const fz = Math.cos(carState.heading || 0);
  // Positive alongFwd means ghost is AHEAD of player -> player is slower (+delta)
  const alongFwd = (pose.x - carState.x) * fx + (pose.z - carState.z) * fz;
  const refSpeed = Math.max(18, Math.abs(Number(carState.speed) || 0));
  const deltaSec = Math.max(-15, Math.min(15, alongFwd / refSpeed));
  const faster = deltaSec <= 0;
  const sign = faster ? '-' : '+';
  return {
    active: true,
    deltaSec: Number(deltaSec.toFixed(2)),
    faster,
    text: `👻 ${sign}${Math.abs(deltaSec).toFixed(2)}s`,
  };
}
