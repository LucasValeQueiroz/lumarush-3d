import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_PLAUSIBLE_LAP_MS,
  computeGhostChecksum,
  createGhostRecorder,
  formatGhostTime,
  loadBestGhost,
  sampleGhostPose,
  saveBestGhost,
  validateGhostLap,
  computeLiveGhostDelta,
} from '../src/core/ghostReplay.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

function buildValidGhost(lapTimeSec = 52.4, pilotName = 'Lucas') {
  const rec = createGhostRecorder({
    trackId: 'sunny-valley',
    weather: 'sunny',
    pilotName,
    carPreset: 'titanium',
  });
  for (let i = 0; i <= 30; i++) {
    const t = i * 0.1;
    rec.record({ x: i * 1.5, y: 0.1, z: i * 3.0, heading: i * 0.02, speed: 35 }, t);
  }
  return rec.finalize(lapTimeSec);
}

test('createGhostRecorder records 10 Hz quantized frames and passes validateGhostLap', () => {
  const ghost = buildValidGhost(54.82, 'Lucas');
  assert.equal(ghost.v, 1);
  assert.equal(ghost.lapTimeMs, 54820);
  assert.equal(ghost.frames.length, 31);
  assert.equal(ghost.checksum, computeGhostChecksum(ghost));
  assert.deepEqual(validateGhostLap(ghost), { valid: true, reason: 'ok' });
});

test('validateGhostLap rejects implausibly fast laps, speed hacks, teleportation, and tampered checksums', () => {
  const tooFast = buildValidGhost((MIN_PLAUSIBLE_LAP_MS - 5000) / 1000);
  assert.equal(validateGhostLap(tooFast).valid, false);
  assert.equal(validateGhostLap(tooFast).reason, 'lap_too_fast');

  const speedHack = buildValidGhost(50.0);
  speedHack.peakKmh = 490;
  speedHack.checksum = computeGhostChecksum(speedHack);
  assert.equal(validateGhostLap(speedHack).reason, 'speed_exceeds_limit');

  const teleport = buildValidGhost(50.0);
  teleport.frames[10][1] += 250;
  teleport.checksum = computeGhostChecksum(teleport);
  assert.equal(validateGhostLap(teleport).reason, 'teleport_detected');

  const tampered = buildValidGhost(50.0);
  tampered.lapTimeMs = 45000;
  assert.equal(validateGhostLap(tampered).reason, 'checksum_mismatch');
});

test('sampleGhostPose smoothly interpolates position and shortest-arc heading wrap', () => {
  const ghost = {
    v: 1,
    frames: [
      [0, 0, 0, 0, Math.PI - 0.1],
      [100, 10, 2, 20, -Math.PI + 0.1],
    ],
  };
  const mid = sampleGhostPose(ghost, 0.05);
  assert.ok(Math.abs(mid.x - 5) < 1e-6);
  assert.ok(Math.abs(mid.y - 1) < 1e-6);
  assert.ok(Math.abs(mid.z - 10) < 1e-6);
  // Shortest arc across ±PI passes through PI (not 0!)
  assert.ok(Math.abs(Math.abs(mid.heading) - Math.PI) < 1e-5);
  assert.equal(mid.finished, false);
});

test('saveBestGhost and loadBestGhost persist only faster validated records per circuit+weather', () => {
  const storage = createMemoryStorage();
  const slow = buildValidGhost(58.5, 'Lucas');
  const fast = buildValidGhost(51.2, 'Lucas');
  const slower = buildValidGhost(55.0, 'Lucas');

  const res1 = saveBestGhost(slow, storage);
  assert.equal(res1.saved, true);
  assert.equal(res1.isNewRecord, true);

  const res2 = saveBestGhost(slower, storage);
  assert.equal(res2.saved, true);

  const res3 = saveBestGhost(fast, storage);
  assert.equal(res3.saved, true);

  const res4 = saveBestGhost(slower, storage);
  assert.equal(res4.saved, false);
  assert.equal(res4.reason, 'not_faster');

  const loaded = loadBestGhost('sunny-valley', 'sunny', storage);
  assert.equal(loaded.lapTimeMs, 51200);
  assert.equal(formatGhostTime(loaded.lapTimeMs), '00:51.20');
});

test('computeLiveGhostDelta computes ahead (-green) and behind (+red) live gap vs Ghost Car', () => {
  const ghost = {
    v: 1,
    frames: [
      [0, 0, 0, 0, 0],
      [2000, 0, 0, 80, 0],
    ],
  };
  // At t=1.0s, ghost is at z=40; player at z=60 (20m ahead @ 40m/s -> -0.50s faster!)
  const ahead = computeLiveGhostDelta(ghost, { x: 0, z: 60, heading: 0, speed: 40, currentLapTime: 1.0 });
  assert.equal(ahead.active, true);
  assert.equal(ahead.faster, true);
  assert.equal(ahead.text, '👻 -0.50s');

  // Player at z=20 (20m behind @ 40m/s -> +0.50s slower!)
  const behind = computeLiveGhostDelta(ghost, { x: 0, z: 20, heading: 0, speed: 40, currentLapTime: 1.0 });
  assert.equal(behind.active, true);
  assert.equal(behind.faster, false);
  assert.equal(behind.text, '👻 +0.50s');
});
