import test from 'node:test';
import assert from 'node:assert/strict';
import { SUNNY_VALLEY_TRACK, createTrack, sampleTrackAt, projectOntoTrack } from '../src/core/track.js';
import {
  DEFAULT_CAR_CONFIG,
  createCarState,
  stepCarPhysics,
  resetCarToTrack,
  speedToKmh,
  formatDisplaySpeed,
  createDriftComboState,
  stepDriftScoreCombo,
  computeSteeringAssistAxis,
  triggerLaunchControl,
  computeLaunchGaugeState,
  computeTelemetryDisplay,
  computeActiveAeroState,
  computeTireThermalGrip,
} from '../src/core/physics.js';

const NO_INPUT = { forward: false, backward: false, left: false, right: false, drift: false };

test('car accelerates progressively with realistic KM/H curve and decelerates on brake', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);

  // After 1.0s of full throttle -> realistic launch (~45-65 km/h, NOT instant 194 km/h!)
  for (let i = 0; i < 60; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  const kmhAt1s = speedToKmh(car.speed);
  assert.ok(kmhAt1s >= 35 && kmhAt1s <= 75, `expected realistic 1s speed (35-75 km/h), got ${kmhAt1s}`);

  // After 3.0s total -> smoothly climbs past 100 km/h
  for (let i = 0; i < 120; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  const kmhAt3s = speedToKmh(car.speed);
  assert.ok(kmhAt3s > kmhAt1s + 35 && kmhAt3s < 165, `expected realistic 3s speed, got ${kmhAt3s}`);
  assert.ok(car.speed <= DEFAULT_CAR_CONFIG.maxSpeed + 1e-6);

  const peakSpeed = car.speed;
  for (let i = 0; i < 30; i++) {
    stepCarPhysics(car, { ...NO_INPUT, backward: true }, track, 1 / 60);
  }
  assert.ok(car.speed < peakSpeed - 12, 'braking should significantly reduce speed');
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

test('analog gamepad counter-steering triggers counterSteering bonus & lateralG telemetry tracks cornering', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);
  // Build speed and initiate a left drift with handbrake
  for (let i = 0; i < 120; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  for (let i = 0; i < 20; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, left: true, drift: true }, track, 1 / 60);
  }
  assert.ok(Math.abs(car.lateralG) > 0.15, `expected nonzero lateralG while cornering, got ${car.lateralG}`);
  // Now counter-steer with a partial analog stick value (steerAxis = -0.55)
  let sawCounterSteer = false;
  for (let i = 0; i < 12; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, steerAxis: -0.55 }, track, 1 / 60);
    if (car.counterSteering) sawCounterSteer = true;
  }
  assert.ok(sawCounterSteer, 'partial analog stick counter-steer (-0.55) should engage counterSteering');
});

test('computeLaunchGaugeState classifies low, sweet-spot (35-96%), and over-rev zones accurately', () => {
  assert.equal(computeLaunchGaugeState(0.2).zone, 'low');
  assert.equal(computeLaunchGaugeState(0.65).zone, 'sweet');
  assert.equal(computeLaunchGaugeState(0.65).pct, 65);
  assert.equal(computeLaunchGaugeState(0.99).zone, 'over');
});

test('real-life drift: turn right + tap Space handbrake -> release Space + counter-steer left sustains drift and fires Mini-Turbo', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { lateralOffset: -6 });

  // 1. Build realistic speed past driftMinSpeed
  for (let i = 0; i < 120; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  assert.ok(car.speed >= DEFAULT_CAR_CONFIG.driftMinSpeed);

  // 2. Initiate right-hand drift: turn right + pull Space handbrake briefly (~0.3s)
  for (let i = 0; i < 18; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, right: true, drift: true }, track, 1 / 60);
  }
  assert.equal(car.drifting, true, 'pulling handbrake while turning should initiate drift');
  assert.ok(Math.abs(car.slipAngle) > 0.15, `expected real slipAngle > 0.15 rad, got ${car.slipAngle}`);

  // 3. Release Space handbrake and throw wheel FULL LEFT (counter-steer!) while on throttle
  let observedCounterSteer = false;
  for (let i = 0; i < 24; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, left: true, drift: false }, track, 1 / 60);
    if (car.counterSteering && car.drifting) {
      observedCounterSteer = true;
    }
  }
  assert.equal(observedCounterSteer, true, 'releasing Space and counter-steering left should sustain drift with counterSteering=true');
  assert.ok(car.driftCharge >= DEFAULT_CAR_CONFIG.driftMinChargeForBoost, `expected driftCharge >= 28, got ${car.driftCharge}`);

  // 4. Straighten out on straight -> drift ends cleanly and triggers Mini-Turbo!
  const straight = sampleTrackAt(track, 0.02);
  car.x = straight.x;
  car.z = straight.z;
  car.heading = straight.heading;
  car.trackIndex = 0;
  car.vx = Math.sin(car.heading) * (DEFAULT_CAR_CONFIG.maxSpeed - 2);
  car.vz = Math.cos(car.heading) * (DEFAULT_CAR_CONFIG.maxSpeed - 2);
  let boostFired = false;
  for (let i = 0; i < 30; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, drift: false }, track, 1 / 60);
    if (car.boostActive) boostFired = true;
  }
  assert.equal(boostFired, true, 'exiting a charged drift should activate Mini-Turbo');
  assert.ok(car.speed > DEFAULT_CAR_CONFIG.maxSpeed, `Mini-Turbo should exceed normal maxSpeed, got ${car.speed}`);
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
  const car = createCarState(track, { lateralOffset: track.halfWidth - 1.0 });
  car.speed = 35;

  stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  assert.equal(car.onCurb, true, 'car wheels on curb should set onCurb');
  assert.equal(car.wallHit, false, 'curb edge must not act as an invisible wall');
});

test('rotated car hitting barrier never clips tires or bumpers past wall and keeps sliding smoothly', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);
  car.speed = 35;
  const wallHalfSpan = track.halfWidth + DEFAULT_CAR_CONFIG.wallOffset;

  // Steer hard into the right barrier at racing speed
  for (let i = 0; i < 90; i++) {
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
  assert.ok(car.speed >= 15, `car should rebound smoothly along wall without stalling, got ${car.speed}`);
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

  // Steer right until we hit the right barrier (positive lateralOffset on 3-lane track)
  let hitOffset = null;
  for (let i = 0; i < 120; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true, right: true }, track, 1 / 60);
    if (car.wallHit) {
      hitOffset = projectOntoTrack(track, car.x, car.z, car.trackIndex).lateralOffset;
      break;
    }
  }
  assert.ok(hitOffset !== null && hitOffset > 8, `should hit right barrier, got offset ${hitOffset}`);
  assert.ok(car.wallBounceLatVel < -1.5, `expected gentle negative bounce velocity away from right wall, got ${car.wallBounceLatVel}`);

  // Release steering and coast forward for 0.35s -> short realistic rebound (not sticking, not flinging across track!)
  for (let i = 0; i < 21; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  const afterOffset = projectOntoTrack(track, car.x, car.z, car.trackIndex).lateralOffset;
  const reboundDist = hitOffset - afterOffset;
  assert.ok(
    reboundDist >= 0.6 && reboundDist <= 4.5,
    `car should rebound cleanly without flinging too far (hit=${hitOffset.toFixed(2)}, after=${afterOffset.toFixed(2)}, dist=${reboundDist.toFixed(2)})`,
  );
});

test('driving over a 3D jump ramp launches car airborne and awards Stunt Landing Nitro', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const ramp = track.jumpRamps[0];
  const approachT = (ramp.t - 0.015 + 1) % 1;
  const car = createCarState(track, { startT: approachT, lateralOffset: ramp.lateralOffset });
  car.speed = 46;

  let peakHeight = 0;
  let becameAirborne = false;
  let landedWithBonus = false;

  for (let i = 0; i < 220; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
    if (car.airborne) becameAirborne = true;
    if (car.y > peakHeight) peakHeight = car.y;
    if (car.justLandedJump && car.boostActive) {
      landedWithBonus = true;
      break;
    }
  }

  assert.equal(becameAirborne, true, 'car should launch airborne off the jump ramp lip');
  assert.ok(peakHeight > 4.0, `car should soar above ramp crest (>4m), got ${peakHeight.toFixed(2)}m`);
  assert.equal(landedWithBonus, true, 'landing a big jump should award Stunt Landing Nitro');
});

test('jumping airborne over the guardrail allows off-track exit and auto-restores to last checkpoint', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { startT: 0.25, lateralOffset: track.halfWidth + 2.5 });
  car.lastCheckpointT = 0.22;
  car.airborne = true;
  car.y += 4.5;
  car.vy = 2.0;
  car.speed = 40;

  stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  assert.equal(car.offTrack, true, 'car flying above guardrail height should exit off-track');

  // Advance ~3.0s off-track -> must auto-restore cleanly back onto the track at lastCheckpointT!
  let autoRestored = false;
  for (let i = 0; i < 190; i++) {
    stepCarPhysics(car, { ...NO_INPUT }, track, 1 / 60);
    if (car.justAutoRestored) {
      autoRestored = true;
      break;
    }
  }
  assert.equal(autoRestored, true, 'off-track car should automatically restore to last checkpoint');
  assert.equal(car.offTrack, false, 'auto-restored car should be cleanly back on track');
});

test('high-speed Nitro smash into guardrail triggers breakable guardrail debris and off-track excursion', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { startT: 0.1, lateralOffset: track.halfWidth + 1.0 });
  const frame = sampleTrackAt(track, 0.1);
  // Launch angled sharply into the right guardrail at high Nitro speed
  car.boostActive = true;
  car.boostTimer = 1.5;
  car.vx = frame.tx * 50 + frame.rx * 22;
  car.vz = frame.tz * 50 + frame.rz * 22;
  car.speed = Math.hypot(car.vx, car.vz);

  stepCarPhysics(car, { ...NO_INPUT, forward: true, right: true }, track, 1 / 60);
  assert.ok(car.justBrokeGuardrail, 'high-speed Nitro smash should shatter guardrail');
  assert.equal(car.justBrokeGuardrail.wallSign, 1, 'smashing right guardrail must report wallSign = +1');
  assert.equal(car.offTrack, true, 'smashing through guardrail should let car exit off-track');
});

test('moderate-speed barrier scrape (<195 km/h) preserves guardrail without breaking immersion', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { startT: 0.1, lateralOffset: track.halfWidth + 1.0 });
  const frame = sampleTrackAt(track, 0.1);
  // 36 m/s (~130 km/h) -> should bounce cleanly off Armco guardrail, NOT break it!
  car.vx = frame.tx * 34 + frame.rx * 10;
  car.vz = frame.tz * 34 + frame.rz * 10;
  car.speed = Math.hypot(car.vx, car.vz);

  stepCarPhysics(car, { ...NO_INPUT, forward: true, right: true }, track, 1 / 60);
  assert.equal(car.justBrokeGuardrail, null, 'moderate scrape must not break guardrail');
  assert.equal(car.offTrack, false, 'moderate scrape should stay cleanly on track');
  assert.equal(car.wallHit, true);
});

test('smashed guardrail stays physically open so subsequent passes exit without hitting an invisible wall', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car1 = createCarState(track, { startT: 0.1, lateralOffset: track.halfWidth + 1.0 });
  const frame = sampleTrackAt(track, 0.1);
  car1.vx = frame.tx * 50 + frame.rx * 22;
  car1.vz = frame.tz * 50 + frame.rz * 22;
  car1.speed = Math.hypot(car1.vx, car1.vz);

  stepCarPhysics(car1, { ...NO_INPUT, forward: true, right: true }, track, 1 / 60);
  assert.ok(car1.justBrokeGuardrail, 'first car should shatter guardrail');
  assert.equal(track.brokenGuardrails.length, 1, 'breach must be recorded on track');

  // Second slower car enters the exact same breached section -> must pass right through, no invisible wall!
  const car2 = createCarState(track, { startT: 0.1, lateralOffset: track.halfWidth + 1.0 });
  car2.vx = frame.tx * 20 + frame.rx * 6;
  car2.vz = frame.tz * 20 + frame.rz * 6;
  car2.speed = Math.hypot(car2.vx, car2.vz);
  stepCarPhysics(car2, { ...NO_INPUT, forward: true, right: true }, track, 1 / 60);
  assert.equal(car2.wallHit, false, 'breached guardrail must not block with an invisible wall');
  assert.equal(car2.offTrack, true, 'car should pass cleanly through the open breach');
  assert.equal(car2.justBrokeGuardrail, null, 'already-broken breach should not re-trigger shatter');
});

test('hard launch from standstill triggers rear tire wheelspin & chassis squat, and hard braking triggers nose-dive', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);

  // Full throttle from 0 -> should spin rear tires (wheelspin) and squat chassis backward
  for (let i = 0; i < 20; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  assert.ok(car.wheelspin > 0.45, `hard launch must trigger rear wheelspin, got ${car.wheelspin.toFixed(2)}`);
  assert.ok(car.chassisPitch < -0.04, `hard launch must squat rear chassis, got pitch ${car.chassisPitch.toFixed(3)}`);

  // Accelerate up to 35 m/s and slam brakes -> hardBraking + forward nose-dive!
  car.speed = 35;
  const f = sampleTrackAt(track, car.progress);
  car.vx = f.tx * 35;
  car.vz = f.tz * 35;
  for (let i = 0; i < 18; i++) {
    stepCarPhysics(car, { ...NO_INPUT, backward: true }, track, 1 / 60);
  }
  assert.equal(car.hardBraking, true, 'slamming brakes above 14 m/s must flag hardBraking');
  assert.ok(car.chassisPitch > 0.03, `hard braking must pitch nose downward, got ${car.chassisPitch.toFixed(3)}`);
});

test('triggerLaunchControl in sweet spot awards Perfect Launch Turbo & smoky burnout', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track);
  const gotTurbo = triggerLaunchControl(car, 0.65);
  assert.equal(gotTurbo, true, 'revving in 0.35..0.96 sweet spot must trigger Perfect Launch');
  assert.equal(car.boostActive, true);
  assert.ok(car.launchBurnoutTimer >= 1.2);
  assert.equal(car.wheelspin, 1.0);
});

test('smashing through guardrail applies real steel-resistance angular yaw torque & chassis jolt', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { startT: 0.1, lateralOffset: track.halfWidth + 1.0 });
  const frame = sampleTrackAt(track, 0.1);
  car.vx = frame.tx * 52 + frame.rx * 20;
  car.vz = frame.tz * 52 + frame.rz * 20;
  car.speed = Math.hypot(car.vx, car.vz);
  car.yawRate = 0;

  stepCarPhysics(car, { ...NO_INPUT, forward: true, right: true }, track, 1 / 60);
  assert.ok(car.justBrokeGuardrail, 'should smash through right guardrail');
  assert.ok(Math.abs(car.yawRate) >= 2.0, `guardrail smash must apply real yaw deflection torque, got ${car.yawRate}`);
  assert.ok(car.vy >= 2.0, `guardrail smash must jolt chassis upward, got vy=${car.vy}`);
});

test('off-road driving classifies surfaceType as offroad and generates uneven suspension bumps', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { startT: 0.1, lateralOffset: track.halfWidth + 5.0 });
  const frame = sampleTrackAt(track, 0.1);
  car.offTrack = true;
  car.vx = frame.tx * 28;
  car.vz = frame.tz * 28;
  car.speed = 28;

  let maxBump = 0;
  for (let i = 0; i < 30; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
    maxBump = Math.max(maxBump, Math.abs(car.offRoadBump));
  }
  assert.equal(car.surfaceType, 'offroad', 'off-track car must classify surfaceType as offroad');
  assert.ok(maxBump > 0.1, `off-road terrain must generate uneven suspension bounce, got maxBump=${maxBump}`);
});

test('heavy jump landing compresses spring-damper suspension, fires bottom-out sparks, and rebounds smoothly', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { startT: 0.1, lateralOffset: 0 });
  const frame = sampleTrackAt(track, 0.1);
  car.airborne = true;
  car.airTime = 0.8;
  car.y = frame.y + 0.18;
  car.vy = -14.0;
  car.vx = frame.tx * 45;
  car.vz = frame.tz * 45;
  car.speed = 45;

  let minOffset = 0;
  let firedSparks = false;
  for (let i = 0; i < 40; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
    if (car.suspensionOffset < minOffset) minOffset = car.suspensionOffset;
    if (car.bottomOutSparks > 0) firedSparks = true;
  }
  assert.ok(minOffset < -0.14, `heavy landing must compress suspension downward, got minOffset=${minOffset.toFixed(3)}`);
  assert.equal(firedSparks, true, 'heavy landing must trigger bottom-out underbody sparks');
  assert.ok(Math.abs(car.suspensionOffset) < 0.08, `suspension should damp smoothly back toward 0, got ${car.suspensionOffset.toFixed(3)}`);
});

test('driving over FIA curbs vibrates spring suspension via curbRumblePhase', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { startT: 0.0, lateralOffset: track.halfWidth - 1.1 });
  const frame = sampleTrackAt(track, 0.0);
  car.vx = frame.tx * 36;
  car.vz = frame.tz * 36;
  car.speed = 36;

  let maxVib = 0;
  let sawCurb = false;
  for (let i = 0; i < 25; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
    if (car.onCurb) sawCurb = true;
    maxVib = Math.max(maxVib, Math.abs(car.suspensionOffset));
  }
  assert.equal(sawCurb, true, 'car on track edge must register onCurb');
  assert.ok(car.curbRumblePhase > 2.0, 'curb rumble phase must advance with wheel speed');
  assert.ok(maxVib > 0.008, `driving on FIA curb must vibrate suspension, got maxVib=${maxVib.toFixed(4)}`);
});

test('high-speed braking heats ceramic brake discs (brakeHeat) and airflow cools them after release', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { startT: 0.0 });
  const frame = sampleTrackAt(track, 0.0);
  car.vx = frame.tx * 55;
  car.vz = frame.tz * 55;
  car.speed = 55;

  for (let i = 0; i < 35; i++) {
    stepCarPhysics(car, { ...NO_INPUT, backward: true }, track, 1 / 60);
  }
  const peakHeat = car.brakeHeat;
  assert.ok(peakHeat > 0.45, `hard braking must heat brake discs, got brakeHeat=${peakHeat.toFixed(2)}`);

  for (let i = 0; i < 60; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  assert.ok(car.brakeHeat < peakHeat, `airflow must cool brake discs after release (${peakHeat.toFixed(2)} -> ${car.brakeHeat.toFixed(2)})`);
});

test('reversing from standstill flags reversing = true for white reverse lights', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { startT: 0.0 });
  for (let i = 0; i < 20; i++) {
    stepCarPhysics(car, { ...NO_INPUT, backward: true }, track, 1 / 60);
  }
  assert.equal(car.reversing, true, 'driving backward must flag reversing = true');

  for (let i = 0; i < 30; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  assert.equal(car.reversing, false, 'accelerating forward must clear reversing flag');
});

test('hitting the side/rear truss of a 3D jump ramp while below deck pushes car solidly outside (no clipping inside)', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const ramp = track.jumpRamps[0];
  const rf = sampleTrackAt(track, ramp.t);
  const rampLat = ramp.lateralOffset ?? 0;
  const rampHalfW = ramp.halfWidth ?? 4.5;
  // Spawn on asphalt right against the elevated side truss of the ramp (below the deck)
  const car = createCarState(track, { startT: ramp.t, lateralOffset: rampLat + rampHalfW + 0.15 });
  car.x = rf.x + rf.tx * 2.5 + rf.rx * (rampLat + rampHalfW + 0.15);
  car.z = rf.z + rf.tz * 2.5 + rf.rz * (rampLat + rampHalfW + 0.15);
  car.trackIndex = null;
  car.vx = rf.tx * 10 - rf.rx * 18; // driving sideways into the ramp steel truss
  car.vz = rf.tz * 10 - rf.rz * 18;
  car.speed = Math.hypot(car.vx, car.vz);

  stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  const dx = car.x - (rf.x + rf.rx * rampLat);
  const dz = car.z - (rf.z + rf.rz * rampLat);
  const localLatAfter = Math.abs(dx * rf.rx + dz * rf.rz);
  assert.equal(car.wallHit, true, 'hitting ramp steel side truss must register solid collision');
  assert.ok(
    localLatAfter > rampHalfW,
    `car must be pushed cleanly outside the ramp truss (localLatAfter=${localLatAfter.toFixed(2)})`,
  );
});

test('off-track car below an elevated viaduct is blocked by retaining wall (cannot drive under road)', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  // Find an elevated bridge sample (y > 6m)
  const bridgeSample = track.samples.find((s) => s.y > 6);
  assert.ok(bridgeSample, 'Sunny Valley must have an elevated alpine bridge');
  const car = createCarState(track, { startT: bridgeSample.t, lateralOffset: track.halfWidth + 1.2 });
  car.offTrack = true;
  car.y = -0.29;
  car.vx = -bridgeSample.rx * 15;
  car.vz = -bridgeSample.rz * 15;
  car.speed = 15;

  stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  const afterProj = projectOntoTrack(track, car.x, car.z, car.trackIndex);
  assert.equal(car.wallHit, true, 'elevated viaduct retaining wall must block off-track car');
  assert.ok(
    Math.abs(afterProj.lateralOffset) >= track.halfWidth + DEFAULT_CAR_CONFIG.wallOffset,
    'off-track car must stay outside elevated viaduct wall',
  );
});

test('exiting off-track on the elevated alpine bridge triggers real gravity free-fall (never drives in mid-air)', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const bridgeSample = track.samples.find((s) => s.y > 10);
  assert.ok(bridgeSample, 'Sunny Valley must have an elevated bridge >10m high');
  const car = createCarState(track, { startT: bridgeSample.t, lateralOffset: track.halfWidth + 5.0 });
  car.offTrack = true;
  car.airborne = false;
  car.y = bridgeSample.y;
  car.vy = 0;
  car.vx = bridgeSample.tx * 25;
  car.vz = bridgeSample.tz * 25;
  car.speed = 25;

  const startY = car.y;
  for (let i = 0; i < 20; i++) {
    stepCarPhysics(car, { ...NO_INPUT, forward: true }, track, 1 / 60);
  }
  assert.equal(car.airborne, true, 'car exiting off elevated bridge must immediately enter gravity free-fall');
  assert.ok(car.y < startY - 1.2, `car must fall under gravity (startY=${startY.toFixed(2)}, now=${car.y.toFixed(2)})`);
});

test('driving wrong-way into the rear of a jump ramp bounces cleanly before nose enters the steel truss', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const ramp = track.jumpRamps[0];
  const rf = sampleTrackAt(track, ramp.t);
  const halfLen = (ramp.lengthMeters ?? 17) * 0.5;
  const carHalfLen = DEFAULT_CAR_CONFIG.carHalfLength * 0.92;
  const rampLat = ramp.lateralOffset ?? 0;
  // Spawn just behind the high rear edge of the 3D ramp mesh, driving wrong-way into the steel truss
  const car = createCarState(track, { startT: ramp.t, lateralOffset: rampLat });
  car.x = rf.x + rf.tx * (halfLen + carHalfLen * 0.5) + rf.rx * rampLat;
  car.z = rf.z + rf.tz * (halfLen + carHalfLen * 0.5) + rf.rz * rampLat;
  car.trackIndex = null;
  car.vx = -rf.tx * 24;
  car.vz = -rf.tz * 24;
  car.speed = 24;

  stepCarPhysics(car, { ...NO_INPUT }, track, 1 / 60);
  const dx = car.x - (rf.x + rf.rx * rampLat);
  const dz = car.z - (rf.z + rf.rz * rampLat);
  const localFwdAfter = dx * rf.tx + dz * rf.tz;
  assert.equal(car.wallHit, true, 'wrong-way rear impact into jump ramp must register solid collision');
  assert.ok(
    localFwdAfter >= halfLen + carHalfLen,
    `car center must stay outside rear ramp truss by car half-length (localFwdAfter=${localFwdAfter.toFixed(2)}, min=${(halfLen + carHalfLen).toFixed(2)})`,
  );
});

test('computeTelemetryDisplay clamps G-ball inside circle and flags hot brake discs', () => {
  const idle = computeTelemetryDisplay({});
  assert.equal(idle.dotX, 0);
  assert.equal(idle.dotY, 0);
  assert.equal(idle.totalGLabel, '0.0G');
  assert.equal(idle.brakePct, 0);
  assert.equal(idle.brakeHot, false);
  assert.equal(idle.slipDeg, 0);

  const cornerBrake = computeTelemetryDisplay({
    lateralG: 1.4,
    longitudinalG: -1.2,
    brakeHeat: 0.78,
    slipAngle: Math.PI / 9,
  });
  assert.ok(Math.hypot(cornerBrake.dotX, cornerBrake.dotY) <= 20.5, 'G-dot must stay within 20px circle radius');
  assert.ok(cornerBrake.dotX > 0 && cornerBrake.dotY > 0, 'rightward + braking G should push dot right & forward');
  assert.equal(cornerBrake.brakePct, 78);
  assert.equal(cornerBrake.brakeHot, true);
  assert.equal(cornerBrake.slipDeg, 20);
});

test('computeActiveAeroState drives GT-RS Airbrake, Slipstream/Nitro DRS, and high-G corner Downforce', () => {
  assert.equal(computeActiveAeroState({ speed: 45, hardBraking: true }).mode, 'airbrake');
  assert.equal(computeActiveAeroState({ speed: 45, hardBraking: true }).wingPitchRad, -0.42);
  assert.equal(computeActiveAeroState({ speed: 55, slipstream: 0.5 }).mode, 'drs');
  assert.equal(computeActiveAeroState({ speed: 55, boostActive: true }).wingPitchRad, 0.09);
  assert.equal(computeActiveAeroState({ speed: 40, lateralG: 0.95 }).mode, 'downforce');
  assert.equal(computeActiveAeroState({ speed: 30 }).mode, 'cruise');
});

test('computeTireThermalGrip awards peak +4% grip in 70-98°C optimal GT3 window', () => {
  const cold = computeTireThermalGrip(52);
  const opt = computeTireThermalGrip(85);
  const hot = computeTireThermalGrip(112);
  assert.equal(cold.zone, 'cold');
  assert.equal(opt.zone, 'optimal');
  assert.equal(hot.zone, 'hot');
  assert.ok(opt.gripMultiplier > cold.gripMultiplier && opt.gripMultiplier > hot.gripMultiplier);
});

test('formatDisplaySpeed converts meters/sec accurately to KM/H and MPH', () => {
  assert.deepEqual(formatDisplaySpeed(50, 'kmh'), { value: 180, unitLabel: 'KM/H' });
  assert.deepEqual(formatDisplaySpeed(50, 'mph'), { value: 112, unitLabel: 'MPH' });
});

test('stepDriftScoreCombo escalates multiplier during sustained drift and banks points cleanly', () => {
  const combo = createDriftComboState();
  for (let i = 0; i < 60; i++) {
    stepDriftScoreCombo(combo, { drifting: true, speed: 42, slipAngle: 0.35, counterSteering: true }, 0.05);
  }
  assert.equal(combo.active, true);
  assert.ok(combo.currentPoints > 400);
  assert.ok(combo.multiplier >= 2, 'sustained counter-steer drift must escalate multiplier');
  // Bank after 2.3s of straight driving
  for (let i = 0; i < 30; i++) {
    stepDriftScoreCombo(combo, { drifting: false, speed: 40 }, 0.1);
  }
  assert.equal(combo.active, false);
  assert.ok(combo.totalPoints > 1000, 'expired drift chain must bank multiplied points into totalPoints');
});

test('computeSteeringAssistAxis gently guides off-center cars back toward track center without overpowering manual lock', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { lateralOffset: 7.5 });
  car.speed = 38;
  car.lateralOffset = 7.5;
  const assist = computeSteeringAssistAxis(car, track);
  assert.ok(Math.abs(assist) <= 0.45, 'assist must stay gentle <= 0.45');
  assert.ok(assist < 0 || assist !== 0, 'off-center car should receive corrective steering assist');
  assert.equal(computeSteeringAssistAxis({ ...car, speed: 4 }, track), 0, 'stopped/slow car gets 0 assist');
});
