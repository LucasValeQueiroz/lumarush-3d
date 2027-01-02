import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHECKPOINT_FLASH_DURATION,
  computeCheckpointPierHeight,
  computeCheckpointPulse,
  computeFlagWindDisplacement,
  createSectorDeltaTracker,
  detectFinalLapTransition,
} from '../src/core/checkpointFx.js';
import { createTrack, sampleTrackAt, SUNNY_VALLEY_TRACK } from '../src/core/track.js';
import { createCarState, stepCarPhysics } from '../src/core/physics.js';

test('computeCheckpointPierHeight anchors elevated alpine checkpoints deep into the meadow floor', () => {
  const elevatedPier = computeCheckpointPierHeight(10.94, -0.35);
  assert.ok(elevatedPier >= 11.29, `expected pier >= 11.29m for 10.94m road, got ${elevatedPier}`);

  const flatPier = computeCheckpointPierHeight(0, -0.35);
  assert.ok(flatPier >= 0.6, `expected minimum 0.6m embed on flat road, got ${flatPier}`);
});

test('computeCheckpointPulse boosts LED & beacon intensity during crossing flash and decays cleanly', () => {
  const idle = computeCheckpointPulse(1.2, 0, 0);
  assert.equal(idle.isFlashing, false);
  assert.equal(idle.flashMix, 0);
  assert.ok(idle.ledIntensity >= 1.8 && idle.ledIntensity <= 3.2);
  assert.ok(idle.beaconIntensity >= 1.6 && idle.beaconIntensity <= 3.4);

  const flashing = computeCheckpointPulse(1.2, 0, CHECKPOINT_FLASH_DURATION);
  assert.equal(flashing.isFlashing, true);
  assert.equal(flashing.flashMix, 1);
  assert.ok(flashing.ledIntensity > idle.ledIntensity + 2.0);
  assert.ok(flashing.beaconIntensity > idle.beaconIntensity + 1.8);
});

test('computeFlagWindDisplacement keeps mast edge rigidly bolted (u=0) and waves trailing edge (u=1)', () => {
  for (const t of [0, 0.7, 2.3, 5.1]) {
    const pinned = computeFlagWindDisplacement(0, 0.5, t, 1.2);
    assert.equal(pinned.dz, 0);
    assert.equal(pinned.dy, 0);

    const tip = computeFlagWindDisplacement(1, 0.5, t, 1.2);
    assert.ok(Math.abs(tip.dz) <= 0.35, `tip dz out of realistic bounds: ${tip.dz}`);
    assert.ok(Math.abs(tip.dy) <= 0.08, `tip dy out of realistic bounds: ${tip.dy}`);
  }
});

test('stepCarPhysics fires justCrossedCheckpoint once when crossing sector gate 1 (t=0.22)', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const state = createCarState(track, { startT: 0.218 });
  state.speed = 38;
  const s = sampleTrackAt(track, 0.218);
  state.vx = s.tx * 38;
  state.vz = s.tz * 38;
  state.heading = Math.atan2(s.tx, s.tz);

  let triggeredIdx = -1;
  let triggerCount = 0;
  for (let i = 0; i < 40; i++) {
    stepCarPhysics(state, { throttle: 1, brake: 0, steer: 0, drift: false }, track, 1 / 60);
    if (state.justCrossedCheckpoint >= 0) {
      triggeredIdx = state.justCrossedCheckpoint;
      triggerCount++;
    }
  }

  assert.equal(triggeredIdx, 0, 'expected Sector 1 gate (index 0) to trigger');
  assert.equal(triggerCount, 1, 'expected sector crossing event to fire exactly once');
  assert.ok(state.lastSectorSplitTime > 0, 'expected sector split time to be recorded');
});

test('createSectorDeltaTracker formats benchmark, faster (-green), and slower (+red) F1 sector deltas', () => {
  const tracker = createSectorDeltaTracker();
  const s1 = tracker.recordSector(0, 10.5);
  assert.equal(s1.status, 'benchmark');
  assert.match(s1.text, /SETOR 1 • 10\.50s/);

  const s2 = tracker.recordSector(0, 10.12);
  assert.equal(s2.status, 'faster');
  assert.match(s2.text, /SETOR 1 • -0\.38s ⚡/);
  assert.equal(tracker.getBestSplit(0), 10.12);

  const s3 = tracker.recordSector(0, 10.42);
  assert.equal(s3.status, 'slower');
  assert.match(s3.text, /SETOR 1 • \+0\.30s/);
});

test('detectFinalLapTransition fires once when entering the final lap in PT and EN', () => {
  assert.equal(detectFinalLapTransition({ lap: 2, totalLaps: 3, prevLap: 1 }).trigger, false);
  const flPt = detectFinalLapTransition({ lap: 3, totalLaps: 3, prevLap: 2, language: 'pt' });
  assert.equal(flPt.trigger, true);
  assert.equal(flPt.isFinalLap, true);
  assert.match(flPt.bannerText, /ÚLTIMA VOLTA/);

  const alreadyOnFinal = detectFinalLapTransition({ lap: 3, totalLaps: 3, prevLap: 3, language: 'en' });
  assert.equal(alreadyOnFinal.trigger, false);
  assert.equal(alreadyOnFinal.isFinalLap, true);
  assert.match(alreadyOnFinal.bannerText, /FINAL LAP/);
});
