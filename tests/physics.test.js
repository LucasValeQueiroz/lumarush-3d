import test from 'node:test';
import assert from 'node:assert/strict';
import { SUNNY_VALLEY_TRACK, createTrack, sampleTrackAt, projectOntoTrack } from '../src/core/track.js';
import {
  DEFAULT_CAR_CONFIG,
  createCarState,
  stepCarPhysics,
  resetCarToTrack,
  speedToKmh,
} from '../src/core/physics.js';

const NO_INPUT = { forward: false, backward: false, left: false, right: false, drift: false };

test('car accelerates smoothly up to maxSpeed and decelerates on brake', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);

  for (let i = 0; i < 80; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  assert.ok(car.speed > 40, `car should reach high speed, got ${car.speed}`);
  assert.ok(car.speed <= DEFAULT_CAR_CONFIG.maxSpeed + 1e-6);
  assert.ok(speedToKmh(car.speed) >= 140);

  const peakSpeed = car.speed;
  for (let i = 0; i < 30; i++) {
    stepCarPhysics(car, { ...NO_INPUT, backward: true }, track, 1 / 60);
  }
  assert.ok(car.speed < peakSpeed - 15, 'braking should significantly reduce speed');
});

test('steering turns the car and leans chassis in Pixar style', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);
  const initialHeading = car.heading;

  for (let i = 0; i < 45; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, left: true }, track, 1 / 60);
  }

  assert.notEqual(car.heading, initialHeading);
  assert.ok(car.chassisRoll < -0.02, 'turning left should produce noticeable chassis roll');
  assert.ok(car.wheelSpin > 0, 'wheels should spin forward');
});

test('barrier collision keeps car inside track bounds without freezing', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);

  // Steer hard right into the barrier
  let hitDetected = false;
  for (let i = 0; i < 120; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, right: true }, track, 1 / 60);
    if (car.wallHit) hitDetected = true;
  }

  assert.ok(hitDetected, 'steering continuously into barrier should trigger wallHit');
  assert.ok(car.speed > 5, 'friendly wall slide should keep car moving');
});

test('lap counter requires passing all checkpoints before counting a lap', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);

  // Teleport near finish line without checkpoints -> should NOT count a lap
  const beforeFinish = sampleTrackAt(track, 0.95);
  car.x = beforeFinish.x;
  car.z = beforeFinish.z;
  car.progress = 0.95;

  const afterFinish = sampleTrackAt(track, 0.02);
  car.x = afterFinish.x;
  car.z = afterFinish.z;
  car.heading = afterFinish.heading;
  stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  assert.equal(car.lap, 1, 'crossing start line without checkpoints must not increment lap');

  // Now walk through checkpoints 1, 2, 3 and cross finish line
  for (const t of [0.25, 0.55, 0.85]) {
    const p = sampleTrackAt(track, t);
    car.x = p.x;
    car.z = p.z;
    car.heading = p.heading;
    car.trackIndex = null;
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  assert.equal(car.maxCheckpoint, 3);

  const cross = sampleTrackAt(track, 0.03);
  car.x = cross.x;
  car.z = cross.z;
  car.heading = cross.heading;
  car.trackIndex = null;
  stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);

  assert.equal(car.lap, 2, 'valid full lap should increment lap counter');
  assert.equal(car.lapTimes.length, 1);
  assert.ok(car.bestLapTime > 0);
});

test('resetCarToTrack realigns car to track center and zeros speed', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);
  car.speed = 35;
  car.x += 5;
  car.heading += 1.5;

  resetCarToTrack(car, track);
  assert.equal(car.speed, 0);
  assert.equal(car.wrongWay, false);
});

test('holding Space while turning at speed initiates drift, charges turbo, and triggers Mini-Turbo on release', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);

  // Build speed past driftMinSpeed
  for (let i = 0; i < 60; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  assert.ok(car.speed >= DEFAULT_CAR_CONFIG.driftMinSpeed);

  // Hold Space + Right for ~0.6s to charge drift past threshold
  for (let i = 0; i < 38; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, right: true, drift: true }, track, 1 / 60);
  }
  assert.equal(car.drifting, true, 'car should be drifting');
  assert.equal(car.driftDir, -1, 'drift direction should lock right (-1)');
  assert.ok(car.driftCharge >= DEFAULT_CAR_CONFIG.driftMinChargeForBoost, `expected driftCharge >= 28, got ${car.driftCharge}`);
  assert.ok(Math.abs(car.driftAngle) > 0.15, 'car should show visual drift slip angle');
  assert.ok(car.driftLevel >= 1, 'drift level should reach at least 1');

  // Re-center heading along straight before releasing Space so Mini-Turbo accelerates cleanly
  const straight = sampleTrackAt(track, 0.02);
  car.x = straight.x;
  car.z = straight.z;
  car.heading = straight.heading;
  car.trackIndex = 0;

  // Release Space -> should trigger Mini-Turbo above normal maxSpeed
  for (let i = 0; i < 35; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, drift: false }, track, 1 / 60);
  }
  assert.equal(car.drifting, false);
  assert.equal(car.boostActive, true, 'releasing charged drift should activate Mini-Turbo');
  assert.ok(car.speed > DEFAULT_CAR_CONFIG.maxSpeed, `Mini-Turbo should exceed normal maxSpeed (${DEFAULT_CAR_CONFIG.maxSpeed}), got ${car.speed}`);
});

test('drift does not activate below minimum speed', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);
  car.speed = 5;

  stepCarPhysics(car, { ...NO_INPUT, forward: true, left: true, drift: true }, track, 1 / 60);
  assert.equal(car.drifting, false);
  assert.equal(car.driftCharge, 0);
});

test('driving onto the curb sets onCurb without triggering an invisible wall hit', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { lateralOffset: track.halfWidth - 0.1 });
  car.speed = 35;

  stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  assert.equal(car.onCurb, true, 'car wheels on curb should set onCurb');
  assert.equal(car.wallHit, false, 'curb edge must not act as an invisible wall');
});

test('rotated car hitting barrier never clips tires or bumpers past wall and keeps sliding smoothly', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);
  const wallHalfSpan = track.halfWidth + DEFAULT_CAR_CONFIG.wallOffset;

  // Accelerate and steer hard into the right barrier
  for (let i = 0; i < 120; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, right: true }, track, 1 / 60);
    const proj = projectOntoTrack(track, car.x, car.z, car.trackIndex);
    const trackHeading = Math.atan2(proj.tx, proj.tz);
    let relYaw = car.heading + car.driftAngle - trackHeading;
    while (relYaw > Math.PI) relYaw -= Math.PI * 2;
    while (relYaw < -Math.PI) relYaw += Math.PI * 2;
    const lateralExtent =
      Math.abs(Math.cos(relYaw)) * DEFAULT_CAR_CONFIG.carHalfWidth +
      Math.abs(Math.sin(relYaw)) * DEFAULT_CAR_CONFIG.carHalfLength;
    assert.ok(
      Math.abs(proj.lateralOffset) + lateralExtent <= wallHalfSpan + 0.05,
      `car clipped wall: offset=${proj.lateralOffset}, extent=${lateralExtent}, wall=${wallHalfSpan}`,
    );
  }
  assert.ok(car.speed >= 20, `car should glide smoothly along wall without stalling, got ${car.speed}`);
});

test('driving over a track Boost Pad triggers turbo above maxSpeed', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const pad = track.boostPads[0];
  const frame = sampleTrackAt(track, pad.t);
  const car = createCarState(track);
  car.x = frame.x + frame.rx * pad.lateralOffset;
  car.z = frame.z + frame.rz * pad.lateralOffset;
  car.heading = frame.heading;
  car.speed = 35;
  car.trackIndex = null;

  stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  assert.equal(car.onBoostPad, true);
  assert.equal(car.boostActive, true);
  assert.ok(car.speed > DEFAULT_CAR_CONFIG.maxSpeed, `expected speed > ${DEFAULT_CAR_CONFIG.maxSpeed}, got ${car.speed}`);
});

test('hitting the right barrier ricochets the car back toward the center instead of sticking', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);
  car.speed = 42;

  // Steer right until we hit the right barrier (positive lateralOffset)
  let hitOffset = null;
  for (let i = 0; i < 90; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, right: true }, track, 1 / 60);
    if (car.wallHit) {
      hitOffset = projectOntoTrack(track, car.x, car.z, car.trackIndex).lateralOffset;
      break;
    }
  }
  assert.ok(hitOffset !== null && hitOffset > 5, `should hit right barrier, got offset ${hitOffset}`);
  assert.ok(car.wallBounceLatVel < -3, `expected negative bounce velocity away from right wall, got ${car.wallBounceLatVel}`);

  // Release steering and coast forward for 0.35s -> car must visibly rebound inward toward track center!
  for (let i = 0; i < 21; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  const afterOffset = projectOntoTrack(track, car.x, car.z, car.trackIndex).lateralOffset;
  assert.ok(
    afterOffset < hitOffset - 2.0,
    `car must ricochet inward away from wall (hit=${hitOffset.toFixed(2)}, after=${afterOffset.toFixed(2)})`,
  );
});
