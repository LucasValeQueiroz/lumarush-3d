/**
 * True 2D vector-velocity (vx, vz) arcade-sim physics with authentic handbrake
 * initiation (Space) + throttle-sustained counter-steering Drift, proportional
 * elastic wall ricochet, boost pads, and checkpoint-validated laps.
 */

import { projectOntoTrack, sampleTrackAt } from './track.js';

export const DEFAULT_CAR_CONFIG = {
  maxSpeed: 64,              // world units/s (~230 km/h realistic sports car top speed)
  boostMaxSpeed: 76,         // world units/s (~274 km/h) during Mini-Turbo / Boost Pad
  reverseMaxSpeed: 16,       // world units/s
  acceleration: 14.5,        // realistic progressive 0-100 km/h (~2.5s), 0-200 km/h (~7.5s)
  boostAcceleration: 28,     // thrilling Mini-Turbo surge
  boostKick: 8,              // smooth turbo kick
  braking: 36,               // world units/s^2
  coastDecel: 6.5,           // rolling + aero coasting deceleration
  steerRate: 2.35,           // base steering yaw rate (rad/s)
  highSpeedSteerFactor: 0.58,
  steerSmooth: 11,           // crisp steering response
  // True lateral grip & handbrake/drift parameters
  normalLateralGrip: 11.5,   // high lateral traction when gripping
  offRoadLateralGrip: 3.6,   // reduced traction on meadow grass/dirt off-road
  handbrakeLateralGrip: 1.5, // rear tires break loose immediately on Space
  driftLateralGrip: 2.55,    // sustained powerslide grip under throttle
  handbrakeDrag: 7.5,        // mild rear-brake scrub while holding Space
  handbrakeYawKick: 3.1,     // snappy rear kick-out when initiating drift with Space
  maxSlipAngle: 0.84,        // ~48 deg max drift angle (prevents frustrating 360 spinouts)
  driftMinSpeed: 14,         // ~50 km/h minimum speed to initiate/sustain drift
  driftSlipThreshold: 0.15,  // ~8.5 deg real slip angle counts as active drift
  driftChargeRate: 52,       // turbo charge points/s during drift (bonus on counter-steer!)
  driftMinChargeForBoost: 28,
  driftBaseBoostDuration: 1.15,
  driftMaxBoostDuration: 2.2,
  // Collision & wall ricochet parameters (matched to 1.70x hero car scale)
  carHalfWidth: 2.06,        // full visual tire-to-tire half-width
  carHalfLength: 3.54,       // full front-to-rear bumper half-length
  wallOffset: 1.32,          // matches visual barrier wall distance outside asphalt
  wallMargin: 0.14,          // safety clearance so tires/bumpers never clip wall
  wallRestitution: 0.36,     // proportional elastic bounce on angled wall impacts
  wallMinBounceVel: 2.4,     // gentle un-sticking nudge on light scrapes
  wallBounceSpeedFactor: 0.03,
  wallSpeedRetention: 0.88,  // retain 88% forward speed on crisp ricochet
  maxChassisRoll: 0.17,      // visual Pixar lean in turns
  wheelRadius: 0.77,
};

function normalizeAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function speedToKmh(speed) {
  return Math.round(Math.abs(speed) * 3.6);
}

export function createCarState(track, options = {}) {
  // Default grid slot (P12 center) sits cleanly BEFORE the start/finish line (t = 0)
  // behind all 11 friends so the full 12-car grid faces the F1 gantry & start lights.
  const startT = options.startT ?? 0.969;
  const lateralOffset = options.lateralOffset ?? 0;
  const startFrame = sampleTrackAt(track, startT);

  const x = startFrame.x + startFrame.rx * lateralOffset;
  const z = startFrame.z + startFrame.rz * lateralOffset;

  return {
    x,
    y: startFrame.y + 0.06,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    airborne: false,
    airTime: 0,
    lastJumpAirTime: 0,
    justLandedJump: false,
    onRamp: false,
    rampCooldown: 0,
    // Off-road / breakable guardrail / automatic checkpoint restore state
    offTrack: false,
    offTrackTimer: 0,
    offRoadBump: 0,
    surfaceType: 'asphalt',
    justBrokeGuardrail: null,
    justAutoRestored: false,
    justCrossedCheckpoint: -1,
    lastVisualCheckpoint: -1,
    lastSectorSplitTime: 0,
    lastCheckpointT: 0,
    // Launch burnout, rear tire wheelspin & hard braking physics
    wheelspin: 0,
    launchRevCharge: 0,
    launchBurnoutTimer: 0,
    hardBraking: false,
    perfectLaunch: false,
    brakeHeat: 0,
    tireTempC: 58,
    reversing: false,
    // Real spring-damper suspension compression, bottom-out sparks & FIA curb rumble
    suspensionOffset: 0,
    suspensionVel: 0,
    bottomOutSparks: 0,
    curbRumblePhase: 0,
    heading: startFrame.heading,
    yawRate: 0,
    speed: 0,
    steerInput: 0,
    steerAngle: 0,
    chassisRoll: 0,
    chassisPitch: 0,
    lateralG: 0,
    longitudinalG: 0,
    wheelSpin: 0,
    braking: false,
    handbrake: false,
    onCurb: false,
    wallHit: false,
    wallHitSide: 0,
    wallHitImpact: 0,
    wallBounceLatVel: 0,
    wallBounceCooldown: 0,
    wrongWay: false,
    // Authentic Drift & Boost state
    drifting: false,
    counterSteering: false,
    driftDir: 0,           // +1 left turn drift, -1 right turn drift, 0 none
    slipAngle: 0,          // real angle between car nose and velocity vector (rad)
    driftAngle: 0,         // kept 0 (heading itself rotates physically!)
    driftCharge: 0,        // 0..100
    driftLevel: 0,         // 0 = building, 1 = gold sparks, 2 = super blue sparks
    boostTimer: 0,
    boostDuration: 0,
    boostActive: false,
    padCooldown: 0,
    onBoostPad: false,
    // Track & Race progression
    trackIndex: startFrame.index ?? Math.floor(startT * track.samples.length) % track.samples.length,
    progress: startT,
    lastProgress: startT,
    crossedStart: startT <= 0.85,
    maxCheckpoint: 0,
    lap: 1,
    totalLaps: track.laps,
    currentLapTime: 0,
    totalTime: 0,
    lapTimes: [],
    bestLapTime: null,
    finished: false,
    finishTime: null,
  };
}

/**
 * Evaluates Launch Control at the exact green-light ("JÁ!") moment:
 * revving in the sweet spot (0.35..0.95) triggers a Mario-Kart / Forza
 * Perfect Launch Turbo + smoky rear-tire burnout!
 */
export function triggerLaunchControl(state, revCharge = 0) {
  const charge = clamp(revCharge, 0, 1);
  state.launchRevCharge = 0;
  if (charge >= 0.35 && charge <= 0.96) {
    state.perfectLaunch = true;
    state.boostActive = true;
    state.boostTimer = Math.max(state.boostTimer, 1.15);
    state.boostDuration = Math.max(state.boostDuration, 1.15);
    state.launchBurnoutTimer = 1.35;
    state.wheelspin = 1.0;
    return true;
  }
  state.perfectLaunch = false;
  if (charge > 0.1) {
    state.launchBurnoutTimer = 0.85;
    state.wheelspin = 0.72;
  }
  return false;
}

/**
 * Pure helper computing Launch Control countdown gauge zone & hint text
 * matching `triggerLaunchControl` sweet spot (0.35..0.96).
 */
export function computeLaunchGaugeState(revCharge = 0) {
  const pct = Math.round(clamp(Number(revCharge) || 0, 0, 1) * 100);
  if (pct >= 35 && pct <= 96) {
    return { pct, zone: 'sweet', label: '🔥 ZONA PERFEITA! Mantenha até o JÁ!' };
  }
  if (pct > 96) {
    return { pct, zone: 'over', label: '⚠️ RPM ALTO — solte um pouco!' };
  }
  return { pct, zone: 'low', label: '⚡ Segure ACELERAR para Largada Turbo!' };
}

export function resetCarToTrack(state, track) {
  const proj = projectOntoTrack(track, state.x, state.z, state.trackIndex);
  state.x = proj.x;
  state.y = proj.y + 0.06;
  state.z = proj.z;
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.airborne = false;
  state.airTime = 0;
  state.offTrack = false;
  state.offTrackTimer = 0;
  state.heading = Math.atan2(proj.tx, proj.tz);
  state.yawRate = 0;
  state.speed = 0;
  state.steerInput = 0;
  state.steerAngle = 0;
  state.chassisRoll = 0;
  state.chassisPitch = 0;
  state.handbrake = false;
  state.drifting = false;
  state.counterSteering = false;
  state.driftDir = 0;
  state.slipAngle = 0;
  state.driftAngle = 0;
  state.driftCharge = 0;
  state.driftLevel = 0;
  state.boostTimer = 0;
  state.boostDuration = 0;
  state.boostActive = false;
  state.wallHit = false;
  state.wallHitSide = 0;
  state.wallHitImpact = 0;
  state.wallBounceLatVel = 0;
  state.wallBounceCooldown = 0;
  state.wrongWay = false;
  state.trackIndex = proj.index;
  return state;
}

/**
 * Automatically restores a car that jumped or smashed off-track cleanly onto
 * the center of its last passed checkpoint with smooth rolling momentum.
 */
export function resetCarToLastCheckpoint(state, track) {
  const cpT = typeof state.lastCheckpointT === 'number' ? state.lastCheckpointT : 0;
  const frame = sampleTrackAt(track, cpT);
  state.x = frame.x;
  state.y = frame.y + 0.06;
  state.z = frame.z;
  state.heading = frame.heading;
  const rollSpeed = 14;
  state.vx = Math.sin(frame.heading) * rollSpeed;
  state.vy = 0;
  state.vz = Math.cos(frame.heading) * rollSpeed;
  state.speed = rollSpeed;
  state.airborne = false;
  state.airTime = 0;
  state.offTrack = false;
  state.offTrackTimer = 0;
  state.justAutoRestored = true;
  state.yawRate = 0;
  state.steerInput = 0;
  state.steerAngle = 0;
  state.chassisRoll = 0;
  state.chassisPitch = 0;
  state.wrongWay = false;
  state.drifting = false;
  state.counterSteering = false;
  state.driftDir = 0;
  state.slipAngle = 0;
  state.trackIndex = frame.index ?? null;
  return state;
}

/**
 * Advances true 2D vector-velocity physics, handbrake + counter-steer drift,
 * proportional wall ricochet, boost pads, and lap progression by dt seconds.
 */
export function stepCarPhysics(state, input, track, dt, config = DEFAULT_CAR_CONFIG) {
  const safeDt = clamp(dt, 0, 0.05);
  if (safeDt === 0) return state;

  const throttle =
    typeof input.throttle === 'number' && input.throttle > 0
      ? clamp(input.throttle, 0, 1)
      : input.forward
        ? 1
        : 0;
  const brakeOrReverse =
    typeof input.brake === 'number' && input.brake > 0
      ? clamp(input.brake, 0, 1)
      : input.backward
        ? 1
        : 0;
  const digitalSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const rawSteer =
    digitalSteer !== 0
      ? digitalSteer
      : typeof input.steerAxis === 'number'
        ? clamp(input.steerAxis, -1, 1)
        : 0;
  const handbrake = Boolean(input.drift) && !state.finished;
  state.handbrake = handbrake;

  // Sync vx/vz if a test or external caller mutated state.speed directly
  const currentVecSpeed = Math.hypot(state.vx, state.vz);
  if (Math.abs(state.speed) > 0.5 && currentVecSpeed < 0.01) {
    state.vx = Math.sin(state.heading) * state.speed;
    state.vz = Math.cos(state.heading) * state.speed;
  }

  // Smooth steering input (front wheels visually point where the player steers — including counter-steer!)
  const steerAlpha = Math.min(1, config.steerSmooth * safeDt);
  state.steerInput += (rawSteer - state.steerInput) * steerAlpha;
  state.steerAngle = state.steerInput * 0.52;

  // Update active Mini-Turbo timer
  if (state.boostTimer > 0 && !state.finished) {
    state.boostTimer = Math.max(0, state.boostTimer - safeDt);
    state.boostActive = state.boostTimer > 0;
    if (!state.boostActive) state.boostDuration = 0;
  } else {
    state.boostActive = false;
    state.boostTimer = 0;
    state.boostDuration = 0;
  }

  // Car local frame: forward = (fx, fz), right = (rx, rz)
  let fx = Math.sin(state.heading);
  let fz = Math.cos(state.heading);
  let rx = -fz;
  let rz = fx;

  // Decompose world velocity into car-local forward and lateral components
  let vForward = state.vx * fx + state.vz * fz;
  let vLateral = state.vx * rx + state.vz * rz;
  const speedMag = Math.hypot(vForward, vLateral);

  // Real slip angle: angle between car nose and actual travel direction
  // Right turn -> car nose turns right while inertia pushes left (vLateral < 0 -> slipAngle < 0)
  // Left turn  -> car nose turns left while inertia pushes right (vLateral > 0 -> slipAngle > 0)
  let slipAngle = speedMag > 2.5 ? Math.atan2(vLateral, Math.max(2.5, Math.abs(vForward))) : 0;

  // Detect authentic drift state:
  // 1) Initiated by pulling handbrake (Space) at speed while turning, OR
  // 2) Sustained naturally WITHOUT holding Space while real slipAngle is high & throttling!
  const wasDrifting = state.drifting;
  const highSlip = Math.abs(slipAngle) >= config.driftSlipThreshold;
  const canSustainDrift =
    !state.finished &&
    vForward > config.driftMinSpeed * 0.7 &&
    ((handbrake && vForward >= config.driftMinSpeed && (Math.abs(state.steerInput) > 0.1 || highSlip)) ||
      (highSlip && (throttle > 0 || handbrake)));

  state.drifting = canSustainDrift;

  if (state.drifting) {
    if (Math.abs(slipAngle) > 0.08) {
      state.driftDir = slipAngle > 0 ? 1 : -1;
    } else if (rawSteer !== 0) {
      state.driftDir = rawSteer > 0 ? 1 : -1;
    }

    // Counter-steering detection: steering opposite to the turn direction to hold the slide!
    // Left drift (driftDir = +1) -> counter-steer is RIGHT (rawSteer < 0)
    // Right drift (driftDir = -1) -> counter-steer is LEFT (rawSteer > 0)
    state.counterSteering =
      Math.abs(slipAngle) >= config.driftSlipThreshold &&
      rawSteer * state.driftDir < -0.15;

    const chargeMult = state.counterSteering ? 1.45 : 1.0;
    state.driftCharge = Math.min(100, state.driftCharge + config.driftChargeRate * chargeMult * safeDt);
    state.driftLevel =
      state.driftCharge >= 72 ? 2 : state.driftCharge >= config.driftMinChargeForBoost ? 1 : 0;
  } else {
    // Exiting a charged drift cleanly -> fire Mini-Turbo!
    if (wasDrifting && state.driftCharge >= config.driftMinChargeForBoost && !state.finished && brakeOrReverse === 0) {
      const chargeRatio = clamp(
        (state.driftCharge - config.driftMinChargeForBoost) / (100 - config.driftMinChargeForBoost),
        0,
        1,
      );
      const duration =
        config.driftBaseBoostDuration +
        chargeRatio * (config.driftMaxBoostDuration - config.driftBaseBoostDuration);
      state.boostTimer = Math.max(state.boostTimer, duration);
      state.boostDuration = Math.max(state.boostDuration, duration);
      state.boostActive = true;
      vForward = Math.min(
        config.boostMaxSpeed,
        Math.max(vForward + config.boostKick, config.maxSpeed * 1.04),
      );
    }
    state.counterSteering = false;
    state.driftDir = 0;
    state.driftCharge = Math.max(0, state.driftCharge - 85 * safeDt);
    state.driftLevel = 0;
  }

  // --- Longitudinal forces (engine, progressive torque curve, braking, handbrake drag) ---
  const effectiveMaxSpeed = state.boostActive ? config.boostMaxSpeed : config.maxSpeed;
  state.braking = false;
  state.hardBraking = false;
  state.perfectLaunch = false;
  if (state.launchBurnoutTimer > 0) {
    state.launchBurnoutTimer = Math.max(0, state.launchBurnoutTimer - safeDt);
  }

  const allowDrive = !state.finished || Boolean(input.autopilot);
  if (brakeOrReverse > 0 && allowDrive) {
    state.boostActive = false;
    state.boostTimer = 0;
    state.launchBurnoutTimer = 0;
    if (vForward > 0.5) {
      state.braking = true;
      state.hardBraking = !state.finished && vForward > 14 && !state.airborne && !state.offTrack;
      vForward = Math.max(0, vForward - config.braking * brakeOrReverse * safeDt);
    } else if (!state.finished) {
      vForward = Math.max(-config.reverseMaxSpeed, vForward - config.acceleration * 0.85 * safeDt);
    }
  } else if (state.boostActive && !state.finished) {
    vForward = Math.min(
      effectiveMaxSpeed,
      vForward + (config.acceleration + config.boostAcceleration) * safeDt,
    );
  } else if (throttle > 0 && allowDrive) {
    if (vForward > effectiveMaxSpeed) {
      vForward = Math.max(effectiveMaxSpeed, vForward - config.coastDecel * 1.4 * safeDt);
    } else {
      const speedRatio = clamp(vForward / config.maxSpeed, 0, 1);
      const torqueCurve = 1.0 - 0.68 * Math.pow(speedRatio, 1.35);
      vForward = Math.min(effectiveMaxSpeed, vForward + config.acceleration * torqueCurve * safeDt);
    }
  } else {
    if (vForward > 0) {
      vForward = Math.max(0, vForward - config.coastDecel * safeDt);
    } else if (vForward < 0) {
      vForward = Math.min(0, vForward + config.coastDecel * safeDt);
    }
  }

  // Authentic Launch Wheelspin Burnout (rear tires break traction under hard low-speed throttle!)
  const wantsBurnout =
    !state.airborne &&
    !state.offTrack &&
    !state.finished &&
    throttle > 0.55 &&
    brakeOrReverse === 0 &&
    vForward >= 0 &&
    vForward < 24;
  if (wantsBurnout) {
    const lowSpeedSlip = clamp((1 - vForward / 24) * throttle * 1.25, 0, 1);
    const launchBonus = state.launchBurnoutTimer > 0 ? 0.45 : 0;
    const targetSpin = clamp(lowSpeedSlip + launchBonus, 0, 1);
    state.wheelspin += (targetSpin - state.wheelspin) * Math.min(1, 14 * safeDt);
  } else {
    state.wheelspin *= Math.exp(-10 * safeDt);
    if (state.wheelspin < 0.02) state.wheelspin = 0;
  }

  // Handbrake applies mild rear scrub ONLY while Space is held
  if (handbrake && vForward > 4) {
    vForward = Math.max(4, vForward - config.handbrakeDrag * safeDt);
  }

  // --- Steering & Yaw Dynamics (authentic handbrake kick + counter-steer balance!) ---
  const absFwd = Math.abs(vForward);
  if (absFwd > 0.15) {
    const speedNorm = clamp(absFwd / config.maxSpeed, 0, 1);
    const lowSpeedRamp = clamp(absFwd / 7, 0, 1);
    const highSpeedDamp = 1 - (1 - config.highSpeedSteerFactor) * speedNorm;
    const dirSign = vForward >= 0 ? 1 : -1;

    let targetYawRate = state.steerInput * config.steerRate * lowSpeedRamp * highSpeedDamp * dirSign;

    if (handbrake && vForward >= config.driftMinSpeed) {
      // Pulling handbrake kicks the tail out sharply in the steering direction!
      const kickDir = Math.abs(state.steerInput) > 0.08 ? Math.sign(state.steerInput) : state.driftDir;
      targetYawRate += kickDir * config.handbrakeYawKick * Math.max(0.45, Math.abs(state.steerInput));
    } else if (state.drifting) {
      // Sustained power-slide without holding Space:
      // - Counter-steering balances yawRate smoothly so you hold a clean sideways slide!
      // - Natural self-aligning caster torque gently resists over-rotation so the car won't spin out.
      const selfAlignTorque = -slipAngle * 1.65;
      targetYawRate = targetYawRate * 1.15 + selfAlignTorque;
    }

    const yawSmooth = handbrake ? 11 : state.drifting ? 8.5 : 14;
    state.yawRate += (targetYawRate - state.yawRate) * Math.min(1, yawSmooth * safeDt);
    state.heading = normalizeAngle(state.heading + state.yawRate * safeDt);
  } else {
    state.yawRate = 0;
  }

  // --- Lateral Tire Grip (the heart of real drift physics!) ---
  // Re-evaluate car frame after heading rotation; inertia keeps world (vx, vz) pointing along old heading!
  const oldVx = vForward * fx + vLateral * rx;
  const oldVz = vForward * fz + vLateral * rz;

  fx = Math.sin(state.heading);
  fz = Math.cos(state.heading);
  rx = -fz;
  rz = fx;

  vForward = oldVx * fx + oldVz * fz;
  vLateral = oldVx * rx + oldVz * rz;

  // Choose lateral grip based on surface (off-road grass vs asphalt), weather wetness & drift state
  const gripMult = config.weatherGripFactor ?? 1.0;
  const tireThermal = computeTireThermalGrip(state.tireTempC ?? 58);
  let lateralGrip = state.offTrack && !state.airborne
    ? config.offRoadLateralGrip * gripMult
    : config.normalLateralGrip * gripMult * tireThermal.gripMultiplier;
  if (handbrake && vForward >= config.driftMinSpeed * 0.7) {
    lateralGrip = config.handbrakeLateralGrip;
  } else if (state.drifting) {
    // Counter-steering under throttle holds a long, glorious sideways drift!
    lateralGrip = state.counterSteering ? config.driftLateralGrip * 0.78 : config.driftLateralGrip;
  }
  vLateral *= Math.exp(-lateralGrip * safeDt);

  // Clamp maximum slip angle (~48 deg) so aggressive drift stays fun & controllable (no 360 spinouts)
  if (vForward > 3) {
    const maxLat = Math.tan(config.maxSlipAngle) * vForward;
    vLateral = clamp(vLateral, -maxLat, maxLat);
  }

  // Reconstruct world velocity vector (vx, vz)
  state.vx = vForward * fx + vLateral * rx;
  state.vz = vForward * fz + vLateral * rz;
  state.speed = vForward >= -0.2 ? Math.hypot(state.vx, state.vz) : -Math.hypot(state.vx, state.vz);
  state.slipAngle = Math.abs(vForward) > 2.5 ? Math.atan2(vLateral, Math.abs(vForward)) : 0;
  state.driftAngle = 0;

  // Integrate world XZ position
  state.x += state.vx * safeDt;
  state.z += state.vz * safeDt;

  // Project onto track for elevation, radical jump ramps, airborne flight, curb driving & progress
  const proj = projectOntoTrack(track, state.x, state.z, state.trackIndex);
  state.trackIndex = proj.index;
  const roadSurfaceY = proj.y + 0.06;

  const wasOnRamp = Boolean(state.onRamp);
  state.justLandedJump = false;
  state.onRamp = false;
  if (state.rampCooldown > 0) {
    state.rampCooldown = Math.max(0, state.rampCooldown - safeDt);
  }

  let activeRampHeight = 0;
  let launchedThisStep = false;
  let hitRampStructure = false;
  if (!state.airborne && state.rampCooldown === 0 && Array.isArray(track.jumpRamps)) {
    const carHalfLen = config.carHalfLength * 0.92;
    for (const ramp of track.jumpRamps) {
      // Exact world-space local projection against sampleTrackAt(track, ramp.t) so physics
      // matches the 3D steel-truss mesh millimeter-for-millimeter (zero spline-t drift!)
      const rf = sampleTrackAt(track, ramp.t);
      const halfLen = (ramp.lengthMeters ?? 17) * 0.5;
      const rampLat = ramp.lateralOffset ?? 0;
      const rampHalfW = ramp.halfWidth ?? 4.5;
      const rampCenterX = rf.x + rf.rx * rampLat;
      const rampCenterZ = rf.z + rf.rz * rampLat;
      const dxR = state.x - rampCenterX;
      const dzR = state.z - rampCenterZ;
      const localFwd = dxR * rf.tx + dzR * rf.tz;
      const localLat = dxR * rf.rx + dzR * rf.rz;
      const absLocalLat = Math.abs(localLat);

      // Include carHalfLen on the rear/high side so wrong-way impacts bounce BEFORE the nose enters the steel truss!
      if (localFwd >= -halfLen && localFwd <= halfLen + carHalfLen) {
        const rampFrac = clamp((localFwd + halfLen) / (halfLen * 2), 0, 1);
        const rampDeckH = (ramp.height ?? 3.0) * Math.pow(rampFrac, 1.65);
        const onDeckFootprint = localFwd <= halfLen && absLocalLat <= rampHalfW;
        const canRideDeck =
          onDeckFootprint &&
          (wasOnRamp || rampFrac <= 0.36 || state.y >= roadSurfaceY + rampDeckH - 0.85);

        if (canRideDeck) {
          // Smooth parabolic kicker curve (y = h * u^1.65) for seamless asphalt entry & crisp launch lip!
          activeRampHeight = rampDeckH;
          state.onRamp = true;
          state.rampSlopePitch = -clamp(0.06 + rampFrac * 0.24, 0.06, 0.30);
          // Launch into ballistic flight off the upper lip when carrying racing speed!
          if (rampFrac >= 0.72 && Math.abs(state.speed) > 16) {
            const speedScale = clamp(Math.abs(state.speed) / config.maxSpeed, 0.58, 1.25);
            state.airborne = true;
            state.airTime = 0;
            state.vy = (ramp.launchVy ?? 16.0) * speedScale;
            state.y = Math.max(state.y, roadSurfaceY + activeRampHeight);
            state.rampCooldown = 0.75;
            launchedThisStep = true;
          }
          break;
        } else if (
          absLocalLat <= rampHalfW + config.carHalfWidth * 0.85 &&
          rampDeckH > 0.45 &&
          state.y < roadSurfaceY + rampDeckH - 0.45
        ) {
          // Solid 3D steel-truss collision: prevent clipping inside the ramp from the side OR wrong-way rear!
          hitRampStructure = true;
          const distToBack = Math.max(0, halfLen + carHalfLen - localFwd);
          const distToSide = Math.max(0, rampHalfW + config.carHalfWidth * 0.85 - absLocalLat);
          if (distToBack <= distToSide && rampFrac > 0.45) {
            // Hit the rear vertical wall of the ramp (wrong-way/reversing) -> push nose cleanly behind ramp!
            const pushBack = distToBack + 0.35;
            state.x += rf.tx * pushBack;
            state.z += rf.tz * pushBack;
            const vTanNow = state.vx * rf.tx + state.vz * rf.tz;
            if (vTanNow < 0) {
              state.vx -= rf.tx * vTanNow * 1.5;
              state.vz -= rf.tz * vTanNow * 1.5;
            }
          } else {
            // Hit the steel X-truss side wall of the ramp -> push cleanly outward!
            const sideSign = localLat >= 0 ? 1 : -1;
            const targetLat = sideSign * (rampHalfW + config.carHalfWidth * 0.88 + 0.22);
            state.x = rampCenterX + rf.tx * localFwd + rf.rx * targetLat;
            state.z = rampCenterZ + rf.tz * localFwd + rf.rz * targetLat;
            const vLatNow = state.vx * rf.rx + state.vz * rf.rz;
            if (vLatNow * sideSign < 0) {
              state.vx -= rf.rx * vLatNow * 1.45;
              state.vz -= rf.rz * vLatNow * 1.45;
            }
          }
          state.speed = Math.hypot(state.vx, state.vz);
          state.wallHit = true;
          state.wallHitImpact = Math.max(state.wallHitImpact || 0, 0.78);
          break;
        }
      }
    }
  }

  const offTrackGroundY = -0.29;
  const groundSupportY = state.offTrack ? offTrackGroundY : roadSurfaceY + activeRampHeight;

  // Driving off an elevated bridge/viaduct while offTrack triggers true gravity free-fall!
  if (state.offTrack && !state.airborne && state.y > offTrackGroundY + 0.55) {
    state.airborne = true;
    state.airTime = 0;
  }

  if (state.airborne) {
    if (!launchedThisStep) {
      state.vy -= 30.0 * safeDt; // Crisp arcade-Forza gravity
      state.y += state.vy * safeDt;
      state.airTime += safeDt;
    }
    if (state.y <= groundSupportY && state.vy <= 0) {
      const landingImpact = Math.abs(state.vy);
      state.y = groundSupportY;
      state.vy = 0;
      state.airborne = false;
      state.lastJumpAirTime = state.airTime;
      // Inject real vertical landing impulse into spring-damper suspension & front nose-dip pitch!
      state.suspensionVel -= clamp(landingImpact * 0.38, 1.0, 6.4);
      if (landingImpact >= 4.5) {
        state.chassisPitch = clamp(state.chassisPitch + landingImpact * 0.011, -0.22, 0.14);
      }
      if (landingImpact >= 9.0 && !state.offTrack) {
        state.bottomOutSparks = Math.max(state.bottomOutSparks || 0, 0.32);
      }
      if (state.airTime >= 0.4 && !state.offTrack) {
        state.justLandedJump = true;
        // Stunt Landing Nitro Bonus!
        state.boostTimer = Math.max(state.boostTimer || 0, 1.15);
        state.boostDuration = Math.max(state.boostDuration || 0, state.boostTimer);
        state.boostActive = true;
      }
      state.airTime = 0;
    }
  } else if (!state.offTrack) {
    state.y += (groundSupportY - state.y) * Math.min(1, 22 * safeDt);
  }

  const curbLimit = track.halfWidth - config.carHalfWidth * 0.65;
  state.onCurb = Math.abs(proj.lateralOffset) > curbLimit;

  // --- Real Spring-Damper Suspension (Hooke + Critical Sport Damping) + FIA Curb Ripple ---
  if (state.bottomOutSparks > 0) {
    state.bottomOutSparks = Math.max(0, state.bottomOutSparks - safeDt);
  }
  const suspSpeedNorm = clamp(Math.abs(state.speed) / config.maxSpeed, 0, 1);
  let targetSuspOffset = 0;
  let curbRollJolt = 0;
  if (state.airborne) {
    // Suspension extends smoothly when wheels unload in mid-air
    targetSuspOffset = 0.085;
  } else if (state.onCurb && !state.offTrack && Math.abs(state.speed) > 4) {
    // High-frequency FIA sawtooth curb vibration synced to wheel speed!
    state.curbRumblePhase = (state.curbRumblePhase || 0) + Math.abs(state.speed) * safeDt * 0.75;
    targetSuspOffset = Math.sin(state.curbRumblePhase) * 0.085 * Math.max(0.35, suspSpeedNorm);
    curbRollJolt = Math.sin(state.curbRumblePhase * 1.05) * 0.032 * Math.max(0.35, suspSpeedNorm);
  }
  const springK = 135;
  const damperC = 15.5;
  const springAccel = -springK * (state.suspensionOffset - targetSuspOffset) - damperC * state.suspensionVel;
  state.suspensionVel += springAccel * safeDt;
  state.suspensionOffset = clamp(state.suspensionOffset + state.suspensionVel * safeDt, -0.26, 0.12);
  if (state.suspensionOffset <= -0.21 && !state.airborne && Math.abs(state.speed) > 10) {
    state.bottomOutSparks = Math.max(state.bottomOutSparks || 0, 0.14);
  }

  if (state.wallBounceCooldown > 0) {
    state.wallBounceCooldown = Math.max(0, state.wallBounceCooldown - safeDt);
  }
  state.wallHitImpact = Math.max(0, state.wallHitImpact - 4.5 * safeDt);
  state.wallBounceLatVel *= Math.exp(-10 * safeDt);

  // True rotated bounding-box lateral extent so tires/bumpers NEVER clip through the barrier wall
  const trackHeading = Math.atan2(proj.tx, proj.tz);
  const relYaw = normalizeAngle(state.heading - trackHeading);
  const lateralExtent =
    Math.abs(Math.cos(relYaw)) * config.carHalfWidth +
    Math.abs(Math.sin(relYaw)) * config.carHalfLength;
  const wallHalfSpan = track.halfWidth + config.wallOffset;
  const barrierLimit = Math.max(1.0, wallHalfSpan - lateralExtent - config.wallMargin);

  state.wallHit = hitRampStructure;
  state.justBrokeGuardrail = null;
  state.justAutoRestored = false;
  state.justCrossedCheckpoint = -1;

  if (state.offTrack) {
    // Free off-road driving in the open alpine valley with grass rolling drag,
    // uneven suspension bounce & auto-restore countdown!
    state.vx *= Math.exp(-1.15 * safeDt);
    state.vz *= Math.exp(-1.15 * safeDt);
    state.speed = Math.hypot(state.vx, state.vz);
    const speedFactor = clamp(state.speed / 28, 0, 1);
    const bumpWave =
      (Math.sin(state.x * 0.55) * Math.cos(state.z * 0.48) +
        Math.sin((state.x + state.z) * 1.15) * 0.48) *
      speedFactor;
    state.offRoadBump = bumpWave;
    if (!state.airborne) {
      const targetOffY = offTrackGroundY + bumpWave * 0.11;
      state.y += (targetOffY - state.y) * Math.min(1, 16 * safeDt);
    }
    state.offTrackTimer += safeDt;

    // Solid viaduct retaining-wall collision: NEVER let an off-track car clip underneath an elevated road/bridge!
    const viaductOuterEdge = track.halfWidth + config.wallOffset + config.carHalfWidth + 0.35;
    if (roadSurfaceY - state.y > 1.5 && Math.abs(proj.lateralOffset) < viaductOuterEdge) {
      const outSign = proj.lateralOffset >= 0 ? 1 : -1;
      state.x = proj.x + proj.rx * outSign * viaductOuterEdge;
      state.z = proj.z + proj.rz * outSign * viaductOuterEdge;
      const vLatNow = state.vx * proj.rx + state.vz * proj.rz;
      if (vLatNow * outSign < 0) {
        state.vx -= proj.rx * vLatNow * 1.45;
        state.vz -= proj.rz * vLatNow * 1.45;
      }
      state.wallHit = true;
      state.wallHitImpact = Math.max(state.wallHitImpact || 0, 0.7);
    }

    // If driver steers cleanly back onto road level, cancel off-track immediately!
    if (Math.abs(proj.lateralOffset) < track.halfWidth - 1.5 && Math.abs(state.y - roadSurfaceY) < 1.8) {
      state.offTrack = false;
      state.offTrackTimer = 0;
      state.offRoadBump = 0;
    } else if (state.offTrackTimer >= 2.8 || state.y < roadSurfaceY - 7.0) {
      resetCarToLastCheckpoint(state, track);
      state.offRoadBump = 0;
    }
  } else {
    state.offRoadBump = 0;
  }
  if (!state.offTrack && Math.abs(proj.lateralOffset) > barrierLimit) {
    const wallSign = Math.sign(proj.lateralOffset); // +1 right wall, -1 left wall
    const vLatNow = state.vx * proj.rx + state.vz * proj.rz;
    const impactLatNow = Math.max(0, vLatNow * wallSign);

    const jumpedOverBarrier = state.airborne && state.y > roadSurfaceY + 1.35;

    // Check if this exact guardrail section was already smashed open earlier in the race!
    const breaches = Array.isArray(track.brokenGuardrails) ? track.brokenGuardrails : [];
    const alreadyBreached = breaches.some((b) => {
      if (b.wallSign !== wallSign) return false;
      const dt = Math.abs(b.t - proj.t);
      return Math.min(dt, 1 - dt) < 0.0045;
    });

    // Guardrail only breaks on truly high-speed angled crashes (>= 180 KM/H / 50 m/s)
    // so normal racing scrapes keep clean immersion!
    const smashedGuardrail =
      !alreadyBreached && !state.airborne && Math.abs(state.speed) >= 50 && impactLatNow >= 11.0;

    if (jumpedOverBarrier || alreadyBreached || smashedGuardrail) {
      state.offTrack = true;
      state.offTrackTimer = 0;
      if (smashedGuardrail) {
        if (!Array.isArray(track.brokenGuardrails)) track.brokenGuardrails = [];
        track.brokenGuardrails.push({ t: proj.t, wallSign });
        state.justBrokeGuardrail = {
          x: proj.x + proj.rx * wallSign * wallHalfSpan,
          y: roadSurfaceY + 0.6,
          z: proj.z + proj.rz * wallSign * wallHalfSpan,
          nx: proj.rx * wallSign,
          nz: proj.rz * wallSign,
          vx: state.vx,
          vz: state.vz,
          wallSign,
        };
        state.vx *= 0.76;
        state.vz *= 0.76;
        state.speed = Math.hypot(state.vx, state.vz);
        // Real physical steel-resistance impulse: angular yaw deflection, chassis roll/pitch jolt & hop!
        state.yawRate += -wallSign * (2.6 + Math.min(2.0, impactLatNow * 0.08));
        state.chassisRoll = wallSign * 0.24;
        state.chassisPitch = 0.095;
        state.vy = Math.max(state.vy, 2.2);
        state.wallHitImpact = 1.0;
      }
    } else {
      state.wallHit = true;

      // Push car cleanly inside barrier with separation cushion
      const clampedOffset = wallSign * Math.max(0, barrierLimit - 0.16);
      state.x = proj.x + proj.rx * clampedOffset;
      state.z = proj.z + proj.rz * clampedOffset;

      if (state.wallBounceCooldown === 0) {
        // True vector reflection of world velocity (vx, vz) against barrier normal!
        const vTan = state.vx * proj.tx + state.vz * proj.tz;
        const vLat = state.vx * proj.rx + state.vz * proj.rz;

        const impactLatSpeed = Math.max(0, vLat * wallSign);
        const bounceMag = Math.min(
          11.0,
          Math.max(
            impactLatSpeed * config.wallRestitution,
            config.wallMinBounceVel + Math.abs(state.speed) * config.wallBounceSpeedFactor,
          ),
        );

        const vLatReflected = -wallSign * bounceMag;
        const minTan = throttle > 0 ? Math.min(Math.max(15, vTan), 18) : 10;
        const vTanReflected = vTan >= 0
          ? Math.max(minTan, vTan * config.wallSpeedRetention)
          : vTan * config.wallSpeedRetention;

        state.vx = proj.tx * vTanReflected + proj.rx * vLatReflected;
        state.vz = proj.tz * vTanReflected + proj.rz * vLatReflected;
        state.speed = Math.sign(state.speed || 1) * Math.min(config.boostMaxSpeed, Math.hypot(state.vx, state.vz));

        if (vTan >= 0) {
          state.heading = Math.atan2(state.vx, state.vz);
        }
        state.yawRate *= 0.25;
        state.wallHitSide = wallSign;
        state.wallBounceLatVel = vLatReflected;
        state.wallBounceCooldown = 0.16;
        state.wallHitImpact = clamp(0.3 + impactLatSpeed / 26, 0.3, 1.0);
        state.drifting = false;
        state.counterSteering = false;
        state.driftDir = 0;
      } else {
        // During cooldown, cancel any residual velocity pushing into the wall while keeping forward glide
        const vTan = state.vx * proj.tx + state.vz * proj.tz;
        const vLat = state.vx * proj.rx + state.vz * proj.rz;
        if (vLat * wallSign > 0) {
          const keepTan = throttle > 0 && vTan >= 0 ? Math.max(vTan, 15) : vTan;
          state.vx = proj.tx * keepTan;
          state.vz = proj.tz * keepTan;
          state.speed = Math.hypot(state.vx, state.vz);
        }
      }
    }
  }

  // Track Boost Pads detection
  state.onBoostPad = false;
  if (state.padCooldown > 0) {
    state.padCooldown = Math.max(0, state.padCooldown - safeDt);
  }
  if (!state.finished && !state.braking && state.padCooldown === 0 && Array.isArray(track.boostPads)) {
    for (const pad of track.boostPads) {
      let dtPad = Math.abs(proj.t - pad.t);
      if (dtPad > 0.5) dtPad = 1 - dtPad;
      const inLength = dtPad <= (pad.length ?? 0.018);
      const inWidth = Math.abs(proj.lateralOffset - (pad.lateralOffset ?? 0)) <= (pad.halfWidth ?? 2.8);
      if (inLength && inWidth) {
        state.onBoostPad = true;
        state.padCooldown = 0.7;
        state.boostTimer = Math.max(state.boostTimer, 1.35);
        state.boostDuration = Math.max(state.boostDuration, 1.35);
        state.boostActive = true;
        const boostSpeed = Math.min(
          config.boostMaxSpeed,
          Math.max(Math.abs(state.speed) + config.boostKick, config.maxSpeed * 1.12),
        );
        const dirX = Math.sin(state.heading);
        const dirZ = Math.cos(state.heading);
        state.vx = dirX * boostSpeed;
        state.vz = dirZ * boostSpeed;
        state.speed = boostSpeed;
        break;
      }
    }
  }

  // Surface classification (reused by off-road FX, future surface audio & open-world biomes!)
  state.surfaceType = state.airborne
    ? 'air'
    : state.offTrack
      ? 'offroad'
      : state.onCurb
        ? 'curb'
        : 'asphalt';

  // Brake disc thermal model (heats up under speed braking, cools via airflow!) & reverse gear flag
  const speedRatio = clamp(Math.abs(state.speed) / config.maxSpeed, 0, 1);
  if (state.braking && Math.abs(state.speed) > 4 && !state.airborne) {
    state.brakeHeat = clamp((state.brakeHeat || 0) + (0.68 + speedRatio * 1.25) * safeDt, 0, 1);
  } else {
    const coolRate = 0.2 + speedRatio * 0.48;
    state.brakeHeat = Math.max(0, (state.brakeHeat || 0) - coolRate * safeDt);
  }
  state.reversing = state.speed < -0.5;

  // GT3 progressive tire thermal model (warms up via cornering/drift/braking into 70..98°C optimal bite!)
  const ambientTireC = state.isRaining ? 42 : 52;
  const heatLoad =
    (!state.airborne ? Math.abs(state.lateralG || 0) * 5.2 + (state.drifting ? 11.5 : 0) + (state.braking ? 3.5 : 0) * speedRatio : 0);
  const coolPull = ((state.tireTempC ?? 58) - ambientTireC) * (state.isRaining ? 0.14 : 0.085);
  state.tireTempC = clamp((state.tireTempC ?? 58) + (heatLoad - coolPull) * safeDt, 38, 114);

  // Live lateral & longitudinal G-force telemetry for realistic cornering roll & cockpit weight transfer
  const prevSpeed = state.speed || 0;
  const rawLatG = clamp((vForward * (state.yawRate || 0)) / 9.81, -2.5, 2.5);
  state.lateralG = (state.lateralG || 0) + (rawLatG - (state.lateralG || 0)) * Math.min(1, 10 * safeDt);
  const rawLonG = clamp(((state.speed - prevSpeed) / Math.max(0.008, safeDt)) / 9.81, -2.5, 2.5);
  state.longitudinalG = (state.longitudinalG || 0) + (rawLonG - (state.longitudinalG || 0)) * Math.min(1, 10 * safeDt);

  // Visual Pixar chassis lean & longitudinal weight-transfer pitch (squat on launch/boost, nose-dive on braking!)
  const leanFactor = state.drifting
    ? clamp(state.slipAngle * 2.2, -1.35, 1.35)
    : clamp(state.steerInput * 0.65 + (state.lateralG / 1.8) * 0.45, -1.35, 1.35);
  const wheelspinWiggle =
    state.wheelspin > 0.25 && Math.abs(state.steerInput) < 0.15
      ? Math.sin(state.totalTime * 22) * 0.014 * state.wheelspin
      : 0;
  const offRoadRollJolt = state.offTrack ? (state.offRoadBump || 0) * 0.065 : 0;
  const offRoadPitchJolt = state.offTrack ? Math.cos(state.x * 0.7 - state.z * 0.6) * 0.038 * speedRatio : 0;
  const targetRoll = -leanFactor * config.maxChassisRoll * speedRatio + wheelspinWiggle + offRoadRollJolt + curbRollJolt;
  state.chassisRoll += (targetRoll - state.chassisRoll) * Math.min(1, 9 * safeDt);

  const targetPitch = state.airborne
    ? clamp(-state.vy * 0.022, -0.28, 0.24)
    : state.onRamp
      ? (state.rampSlopePitch ?? -0.22)
      : state.hardBraking
        ? 0.085
        : state.braking
          ? 0.055
          : state.wheelspin > 0.25 || state.boostActive
            ? -0.082
            : throttle > 0
              ? -0.045 * (1 - speedRatio * 0.5) + offRoadPitchJolt
              : offRoadPitchJolt;
  state.chassisPitch += (targetPitch - state.chassisPitch) * Math.min(1, 9.5 * safeDt);

  // Wheel rotation (rear tires spin visibly faster during launch wheelspin burnout!)
  const effectiveWheelSpeed = state.speed + (state.wheelspin || 0) * 28;
  state.wheelSpin += (effectiveWheelSpeed * safeDt) / config.wheelRadius;

  // Wrong-way detection
  const alignDot = Math.sin(state.heading) * proj.tx + Math.cos(state.heading) * proj.tz;
  state.wrongWay = state.speed > 4 && alignDot < -0.35;

  // Race timers & checkpoint-validated lap counter
  if (!state.finished) {
    state.totalTime += safeDt;
    state.currentLapTime += safeDt;

    const prevT = state.progress;
    const currT = proj.t;
    state.lastProgress = prevT;
    state.progress = currT;

    if (state.crossedStart === false && prevT > 0.85 && currT < 0.15) {
      state.crossedStart = true;
    }

    if (state.maxCheckpoint === 0 && currT >= 0.2 && currT < 0.45) {
      state.maxCheckpoint = 1;
      state.lastCheckpointT = 0.22;
    } else if (state.maxCheckpoint === 1 && currT >= 0.45 && currT < 0.7) {
      state.maxCheckpoint = 2;
      state.lastCheckpointT = 0.48;
    } else if (state.maxCheckpoint === 2 && currT >= 0.7 && currT < 0.98) {
      state.maxCheckpoint = 3;
      state.lastCheckpointT = 0.72;
    }

    // Visual & telemetry sector gate crossing detection across all track.checkpoints
    const cpList = Array.isArray(track.checkpoints) ? track.checkpoints : [];
    const nextCpIdx = state.lastVisualCheckpoint + 1;
    if (nextCpIdx >= 0 && nextCpIdx < cpList.length) {
      const targetCpT = cpList[nextCpIdx];
      const crossedForward =
        prevT < targetCpT &&
        currT >= targetCpT &&
        currT - prevT < 0.25;
      if (crossedForward) {
        state.lastVisualCheckpoint = nextCpIdx;
        state.justCrossedCheckpoint = nextCpIdx;
        state.lastCheckpointT = targetCpT;
        state.lastSectorSplitTime = state.currentLapTime;
      }
    }

    if (state.maxCheckpoint === 3 && prevT > 0.8 && currT < 0.2) {
      const completedLapTime = state.currentLapTime;
      state.lapTimes.push(completedLapTime);
      if (state.bestLapTime === null || completedLapTime < state.bestLapTime) {
        state.bestLapTime = completedLapTime;
      }
      state.currentLapTime = 0;
      state.maxCheckpoint = 0;
      state.lastVisualCheckpoint = -1;

      if (state.lap >= state.totalLaps) {
        state.finished = true;
        state.finishTime = state.totalTime;
      } else {
        state.lap += 1;
      }
    }
  }

  return state;
}

/**
 * Pure helper computing compact Motorsport G-Force, brake-disc heat, and slip angle
 * telemetry values for the optional `#telemetry-hud` mini-widget.
 */
export function computeTelemetryDisplay(state = {}) {
  const latG = clamp(Number(state.lateralG) || 0, -2.2, 2.2);
  const lonG = clamp(Number(state.longitudinalG) || 0, -2.2, 2.2);
  const normX = clamp(latG / 1.6, -1, 1);
  const normY = clamp(-lonG / 1.6, -1, 1);
  const mag = Math.hypot(normX, normY);
  const radialScale = mag > 1 ? 1 / mag : 1;
  const dotX = Math.round(normX * radialScale * 20) || 0;
  const dotY = Math.round(normY * radialScale * 20) || 0;
  const totalG = Math.min(2.5, Math.hypot(latG, lonG));
  const brakeHeat = clamp(Number(state.brakeHeat) || 0, 0, 1);
  const brakePct = Math.round(brakeHeat * 100);
  const slipDeg = Math.round(Math.min(45, Math.abs(Number(state.slipAngle) || 0) * (180 / Math.PI)));
  return {
    dotX,
    dotY,
    totalGLabel: `${totalG.toFixed(1)}G`,
    brakePct,
    brakeHot: brakeHeat >= 0.55,
    slipDeg,
  };
}

/**
 * Pure helper computing physical carbon-ceramic brake rotor thermal emissive RGB & intensity
 * (dark steel -> cherry red -> bright orange-amber under heavy braking).
 */
export function computeBrakeRotorThermalGlow(brakeHeat = 0) {
  const h = clamp(Number(brakeHeat) || 0, 0, 1);
  if (h <= 0.08) {
    return { active: false, r: 0, g: 0, b: 0, intensity: 0 };
  }
  const t = clamp((h - 0.08) / 0.92, 0, 1);
  return {
    active: true,
    r: 1.0,
    g: Number((0.12 + t * 0.42).toFixed(3)),
    b: Number((0.02 + t * t * 0.08).toFixed(3)),
    intensity: Number((t * t * 3.4 + t * 0.45).toFixed(3)),
  };
}

/**
 * Pure helper computing Luma701 GT-RS Active Rear Wing aero mode & blade pitch:
 * - Hard/normal braking -> steep Airbrake (-0.42 / -0.28 rad)
 * - Nitro or Slipstream (>= 35%) -> low-drag DRS (+0.09 rad)
 * - High-G cornering -> extra cornering Downforce (-0.14 rad)
 * - Cruise -> balanced GT-RS stance (-0.05 rad)
 */
export function computeActiveAeroState(state = {}) {
  const speed = Math.abs(Number(state.speed) || 0);
  if (state.hardBraking && speed > 14) {
    return { mode: 'airbrake', wingPitchRad: -0.42, label: 'AIRBRAKE' };
  }
  if (state.braking && speed > 14) {
    return { mode: 'airbrake', wingPitchRad: -0.28, label: 'AIRBRAKE' };
  }
  if (state.boostActive || (Number(state.slipstream) || 0) >= 0.35) {
    return { mode: 'drs', wingPitchRad: 0.09, label: 'DRS' };
  }
  if (Math.abs(Number(state.lateralG) || 0) > 0.65 && speed > 24) {
    return { mode: 'downforce', wingPitchRad: -0.14, label: 'DOWNFORCE' };
  }
  return { mode: 'cruise', wingPitchRad: -0.05, label: 'AUTO' };
}

/**
 * Pure GT3 tire thermal grip curve:
 * - Cold (<70°C): 0.97..1.00x (blue)
 * - Optimal (70..98°C): 1.04x peak cornering bite (green)
 * - Overheated (>98°C): eases to 0.96x (orange)
 */
export function computeTireThermalGrip(tireTempC = 58) {
  const t = clamp(Number(tireTempC) || 58, 35, 120);
  if (t < 70) {
    const frac = clamp((t - 40) / 30, 0, 1);
    return {
      tempC: Math.round(t),
      zone: 'cold',
      color: '#38bdf8',
      gripMultiplier: Number((0.97 + frac * 0.03).toFixed(3)),
    };
  }
  if (t <= 98) {
    return {
      tempC: Math.round(t),
      zone: 'optimal',
      color: '#22c55e',
      gripMultiplier: 1.04,
    };
  }
  const overFrac = clamp((t - 98) / 16, 0, 1);
  return {
    tempC: Math.round(t),
    zone: 'hot',
    color: '#f97316',
    gripMultiplier: Number((1.04 - overFrac * 0.08).toFixed(3)),
  };
}

/**
 * Pure helper formatting speed in either KM/H or MPH for HUD, 1P cluster, and Photo Mode.
 */
export function formatDisplaySpeed(speedMetersPerSec, unit = 'kmh') {
  const isMph = unit === 'mph';
  const mult = isMph ? 2.236936 : 3.6;
  return {
    value: Math.round(Math.abs(Number(speedMetersPerSec) || 0) * mult),
    unitLabel: isMph ? 'MPH' : 'KM/H',
  };
}

/**
 * Forza Horizon-style live drift score & chain multiplier tracker (in-place, zero-alloc).
 */
export function createDriftComboState() {
  return {
    currentPoints: 0,
    multiplier: 1,
    bankTimer: 0,
    totalPoints: 0,
    active: false,
  };
}

export function stepDriftScoreCombo(combo, carState, dt) {
  if (!combo || !carState) return combo;
  const safeDt = clamp(Number(dt) || 0, 0, 0.1);
  if (safeDt === 0) return combo;

  const spd = Math.abs(Number(carState.speed) || 0);
  if (carState.drifting && spd > 14 && !carState.airborne) {
    const slipBoost = 0.45 + Math.min(0.85, Math.abs(Number(carState.slipAngle) || 0) * 1.4);
    const counterMult = carState.counterSteering ? 1.5 : 1.0;
    combo.currentPoints += spd * slipBoost * counterMult * 12 * safeDt;
    if (carState.wallHit) {
      combo.multiplier = 1;
    } else if (combo.currentPoints >= 4800) {
      combo.multiplier = 5;
    } else if (combo.currentPoints >= 2600) {
      combo.multiplier = 4;
    } else if (combo.currentPoints >= 1200) {
      combo.multiplier = 3;
    } else if (combo.currentPoints >= 400) {
      combo.multiplier = 2;
    }
    combo.bankTimer = 2.2;
    combo.active = true;
  } else if (combo.active) {
    combo.bankTimer = Math.max(0, combo.bankTimer - safeDt);
    if (combo.bankTimer === 0) {
      combo.totalPoints += Math.round(combo.currentPoints * combo.multiplier);
      combo.currentPoints = 0;
      combo.multiplier = 1;
      combo.active = false;
    }
  }
  return combo;
}

/**
 * Optional Asphalt/Real-Racing-style gentle steering assist for mobile & tilt play.
 * Returns a subtle steering correction in [-0.45, +0.45] (+ = left, - = right)
 * using upcoming track tangent + lateral edge centering without overriding manual lock.
 */
export function computeSteeringAssistAxis(carState, track) {
  if (!carState || !track || carState.airborne || Math.abs(carState.speed || 0) < 10) {
    return 0;
  }
  const aheadT = ((carState.progress || 0) + 0.016) % 1;
  const aheadFrame = sampleTrackAt(track, aheadT);
  let headingErr = aheadFrame.heading - (carState.heading || 0);
  while (headingErr > Math.PI) headingErr -= Math.PI * 2;
  while (headingErr < -Math.PI) headingErr += Math.PI * 2;

  const halfW = Math.max(4, track.halfWidth || 10);
  const lat = Number(carState.lateralOffset) || 0;
  // Positive lateralOffset is along track right (+rx); pull gently back toward center when near edge
  const edgePull = Math.abs(lat) > halfW * 0.45 ? -clamp((lat / halfW) * 0.42, -0.35, 0.35) : 0;
  return clamp(headingErr * 0.85 + edgePull, -0.45, 0.45);
}
