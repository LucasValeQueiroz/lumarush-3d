/**
 * Pure arcade vehicle physics, Space-bar Drift + Mini-Turbo boost, and lap state.
 * Designed for joyous Pixar/Asphalt-style handling for both kids and adults.
 */

import { projectOntoTrack, sampleTrackAt } from './track.js';

export const DEFAULT_CAR_CONFIG = {
  maxSpeed: 64,             // world units/s (~230 km/h realistic sports car top speed)
  boostMaxSpeed: 76,        // world units/s (~274 km/h) during Mini-Turbo / Boost Pad
  reverseMaxSpeed: 16,      // world units/s
  acceleration: 14.5,       // realistic progressive 0-100 km/h (~2.5s), 0-200 km/h (~7.5s)
  boostAcceleration: 28,    // thrilling Mini-Turbo surge
  boostKick: 8,             // smooth turbo kick without teleporting speed
  braking: 36,              // world units/s^2
  coastDecel: 6.5,          // realistic rolling + aero coasting deceleration
  steerRate: 2.25,          // rad/s base turn rate
  highSpeedSteerFactor: 0.56,
  steerSmooth: 10,          // steering response smoothness
  carHalfWidth: 1.26,       // full visual tire-to-tire half-width
  carHalfLength: 2.08,      // full front-to-rear bumper half-length
  wallOffset: 1.32,         // matches visual barrier wall distance outside asphalt
  wallMargin: 0.12,         // safety clearance so tires/bumpers never clip into wall
  wallRestitution: 0.36,    // proportional elastic bounce on angled wall impacts
  wallMinBounceVel: 2.4,    // gentle un-sticking nudge on light scrapes (no exaggerated fling!)
  wallBounceSpeedFactor: 0.03,
  wallBounceDecay: 10.5,    // crisp, natural settle back to driver control (1/s)
  wallSpeedRetention: 0.88, // retain 88% forward speed on crisp ricochet
  maxChassisRoll: 0.16,     // visual Pixar lean in turns
  wheelRadius: 0.45,
  // Drift & Mini-Turbo parameters
  driftMinSpeed: 18,        // minimum speed (~65 km/h) to initiate/hold drift
  driftSteerBoost: 1.32,    // sharper carving rate while drifting
  driftSpeedCapRatio: 0.94, // slight cornering scrub while sliding
  driftMaxVisualAngle: 0.34,// ~19.5 deg rear slip angle
  driftChargeRate: 58,      // charge points per second (0..100)
  driftMinChargeForBoost: 28,
  driftBaseBoostDuration: 1.15,
  driftMaxBoostDuration: 2.2,
};

function normalizeAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(current, target, alpha) {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * alpha);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function speedToKmh(speed) {
  return Math.round(Math.abs(speed) * 3.6);
}

export function createCarState(track, options = {}) {
  const startT = options.startT ?? 0;
  const lateralOffset = options.lateralOffset ?? 0;
  const startFrame = sampleTrackAt(track, startT);

  const x = startFrame.x + startFrame.rx * lateralOffset;
  const z = startFrame.z + startFrame.rz * lateralOffset;

  return {
    x,
    y: startFrame.y,
    z,
    heading: startFrame.heading,
    speed: 0,
    steerInput: 0,
    steerAngle: 0,
    chassisRoll: 0,
    chassisPitch: 0,
    wheelSpin: 0,
    braking: false,
    onCurb: false,
    wallHit: false,
    wallHitSide: 0,       // +1 right wall, -1 left wall (for impact sparks)
    wallHitImpact: 0,     // 0..1 impact intensity for SFX & camera shake
    wallBounceLatVel: 0,  // decaying lateral velocity kicking car away from wall
    wallBounceCooldown: 0,
    wrongWay: false,
    // Drift & Boost state
    drifting: false,
    driftDir: 0,          // +1 left, -1 right, 0 none
    driftAngle: 0,        // visual slip yaw offset (rad)
    driftCharge: 0,       // 0..100
    driftLevel: 0,        // 0 = building, 1 = gold sparks, 2 = super blue sparks
    boostTimer: 0,        // remaining mini-turbo time (s)
    boostDuration: 0,     // total duration of current boost (for HUD ratio)
    boostActive: false,
    padCooldown: 0,       // prevents re-triggering same boost pad every frame
    onBoostPad: false,
    // Track & Race progression
    trackIndex: 0,
    progress: startT,
    lastProgress: startT,
    maxCheckpoint: 0, // 0 -> 1 (25%) -> 2 (50%) -> 3 (75%)
    lap: 1,
    totalLaps: track.laps,
    currentLapTime: 0,
    totalTime: 0,
    lapTimes: [],
    bestLapTime: null,
    finished: false,
  };
}

export function resetCarToTrack(state, track) {
  const proj = projectOntoTrack(track, state.x, state.z, state.trackIndex);
  state.x = proj.x;
  state.y = proj.y;
  state.z = proj.z;
  state.heading = Math.atan2(proj.tx, proj.tz);
  state.speed = 0;
  state.steerInput = 0;
  state.steerAngle = 0;
  state.chassisRoll = 0;
  state.chassisPitch = 0;
  state.drifting = false;
  state.driftDir = 0;
  state.driftAngle = 0;
  state.driftCharge = 0;
  state.driftLevel = 0;
  state.boostTimer = 0;
  state.boostDuration = 0;
  state.boostActive = false;
  state.wallHit = false;
  state.wallHitImpact = 0;
  state.wallBounceLatVel = 0;
  state.wallBounceCooldown = 0;
  state.wrongWay = false;
  state.trackIndex = proj.index;
  return state;
}

/**
 * Advances vehicle physics, Space-bar drift, mini-turbo boost, and lap progression by dt seconds.
 * Mutates and returns `state` for zero-GC game loops.
 */
export function stepCarPhysics(state, input, track, dt, config = DEFAULT_CAR_CONFIG) {
  const safeDt = clamp(dt, 0, 0.05);
  if (safeDt === 0) return state;

  const throttle = input.forward ? 1 : 0;
  const brakeOrReverse = input.backward ? 1 : 0;
  const rawSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const driftPressed = Boolean(input.drift) && !state.finished;

  // Smooth steering input
  const steerAlpha = Math.min(1, config.steerSmooth * safeDt);
  state.steerInput += (rawSteer - state.steerInput) * steerAlpha;
  state.steerAngle = state.steerInput * 0.44;

  // --- Drift state machine (Space bar) ---
  const canDrift = driftPressed && state.speed >= config.driftMinSpeed && brakeOrReverse === 0;
  if (canDrift) {
    if (!state.drifting && rawSteer !== 0) {
      state.drifting = true;
      state.driftDir = rawSteer > 0 ? 1 : -1;
    }
    if (state.drifting) {
      // Charge boost faster when leaning deeper into the drift
      const intensity = rawSteer === state.driftDir ? 1.15 : 0.75;
      state.driftCharge = Math.min(100, state.driftCharge + config.driftChargeRate * intensity * safeDt);
      state.driftLevel = state.driftCharge >= 72 ? 2 : state.driftCharge >= config.driftMinChargeForBoost ? 1 : 0;
    }
  } else if (state.drifting) {
    // Release drift -> trigger Mini-Turbo if charged enough!
    if (state.driftCharge >= config.driftMinChargeForBoost && !state.finished) {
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
      // Instant Asphalt-style Mini-Turbo launch kick
      state.speed = Math.min(
        config.boostMaxSpeed,
        Math.max(state.speed + config.boostKick, config.maxSpeed * 1.05),
      );
    }
    state.drifting = false;
    state.driftDir = 0;
    state.driftCharge = 0;
    state.driftLevel = 0;
  } else if (state.driftCharge > 0) {
    state.driftCharge = Math.max(0, state.driftCharge - 80 * safeDt);
    state.driftLevel = 0;
  }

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

  // Smooth visual drift slip angle
  const targetDriftAngle = state.drifting
    ? state.driftDir * config.driftMaxVisualAngle * (0.75 + 0.25 * Math.abs(state.steerInput))
    : 0;
  state.driftAngle += (targetDriftAngle - state.driftAngle) * Math.min(1, 9 * safeDt);

  // --- Longitudinal dynamics ---
  const effectiveMaxSpeed = state.boostActive
    ? config.boostMaxSpeed
    : state.drifting
      ? config.maxSpeed * config.driftSpeedCapRatio
      : config.maxSpeed;

  state.braking = false;
  if (brakeOrReverse > 0 && !state.finished) {
    // Player braking always overrides active boost for crisp corner control
    state.boostActive = false;
    state.boostTimer = 0;
    if (state.speed > 0.5) {
      state.braking = true;
      state.speed = Math.max(0, state.speed - config.braking * safeDt);
    } else {
      state.speed = Math.max(
        -config.reverseMaxSpeed,
        state.speed - config.acceleration * 0.65 * safeDt,
      );
    }
  } else if (state.boostActive && !state.finished) {
    // Mini-turbo / Boost Pad propels car strongly even while easing off throttle
    state.speed = Math.min(
      effectiveMaxSpeed,
      state.speed + (config.acceleration + config.boostAcceleration) * safeDt,
    );
  } else if (throttle > 0 && !state.finished) {
    if (state.speed > effectiveMaxSpeed) {
      // Smoothly bleed excess post-boost speed back toward normal maxSpeed
      state.speed = Math.max(effectiveMaxSpeed, state.speed - config.coastDecel * 1.4 * safeDt);
    } else {
      // Realistic progressive acceleration curve: strong off-the-line torque tapering with aero drag
      const speedRatio = clamp(state.speed / config.maxSpeed, 0, 1);
      const torqueCurve = 1.0 - 0.68 * Math.pow(speedRatio, 1.35);
      state.speed = Math.min(effectiveMaxSpeed, state.speed + config.acceleration * torqueCurve * safeDt);
    }
  } else {
    // Natural coasting friction
    if (state.speed > 0) {
      state.speed = Math.max(0, state.speed - config.coastDecel * safeDt);
    } else if (state.speed < 0) {
      state.speed = Math.min(0, state.speed + config.coastDecel * safeDt);
    }
  }

  // --- Steering ---
  const absSpeed = Math.abs(state.speed);
  if (absSpeed > 0.15) {
    const speedNorm = clamp(absSpeed / config.maxSpeed, 0, 1);
    const lowSpeedRamp = clamp(absSpeed / 8, 0, 1);
    const highSpeedDamp = 1 - (1 - config.highSpeedSteerFactor) * speedNorm;
    const directionSign = state.speed >= 0 ? 1 : -1;

    let effectiveSteer = state.steerInput;
    let steerMultiplier = 1;
    if (state.drifting) {
      // True counter-steering drift control:
      // - Steer into drift -> tight apex carving
      // - Neutral -> smooth sweeping drift arc
      // - Counter-steer opposite -> widens arc cleanly without hitting inner/outer walls
      if (rawSteer === state.driftDir) {
        effectiveSteer = state.driftDir * 1.15;
      } else if (rawSteer === -state.driftDir) {
        effectiveSteer = state.driftDir * 0.22;
      } else {
        effectiveSteer = state.driftDir * 0.68;
      }
      steerMultiplier = config.driftSteerBoost;
    }

    const angularVel =
      effectiveSteer * config.steerRate * steerMultiplier * lowSpeedRamp * highSpeedDamp * directionSign;
    state.heading = normalizeAngle(state.heading + angularVel * safeDt);
  }

  // Integrate XZ position (forward velocity + any active wall-ricochet lateral velocity)
  const forwardX = Math.sin(state.heading);
  const forwardZ = Math.cos(state.heading);
  const currentSample = track.samples[state.trackIndex] ?? track.samples[0];
  if (Math.abs(state.wallBounceLatVel) > 0.05) {
    state.x += currentSample.rx * state.wallBounceLatVel * safeDt;
    state.z += currentSample.rz * state.wallBounceLatVel * safeDt;
    state.wallBounceLatVel *= Math.exp(-config.wallBounceDecay * safeDt);
  } else {
    state.wallBounceLatVel = 0;
  }
  state.x += forwardX * state.speed * safeDt;
  state.z += forwardZ * state.speed * safeDt;
  // Subtle outward lateral powerslide inertia during Space-bar drift
  if (state.drifting && state.speed > 12) {
    const rightVecX = -forwardZ;
    const rightVecZ = forwardX;
    const slideVel = -state.driftDir * Math.min(4.8, state.speed * 0.085);
    state.x += rightVecX * slideVel * safeDt;
    state.z += rightVecZ * slideVel * safeDt;
  }

  // Project onto track for elevation, smooth curb driving, barrier ricochet, and progress
  const proj = projectOntoTrack(track, state.x, state.z, state.trackIndex);
  state.trackIndex = proj.index;
  const roadSurfaceY = proj.y + 0.06;
  state.y += (roadSurfaceY - state.y) * Math.min(1, 18 * safeDt);

  const curbLimit = track.halfWidth - config.carHalfWidth * 0.5;
  state.onCurb = Math.abs(proj.lateralOffset) > curbLimit;

  if (state.wallBounceCooldown > 0) {
    state.wallBounceCooldown = Math.max(0, state.wallBounceCooldown - safeDt);
  }
  state.wallHitImpact = Math.max(0, state.wallHitImpact - 4.5 * safeDt);

  // Compute true rotated bounding-box lateral extent so wheels/bumpers NEVER clip through the barrier wall
  const trackHeading = Math.atan2(proj.tx, proj.tz);
  const relYaw = normalizeAngle(state.heading + (state.driftAngle || 0) - trackHeading);
  const lateralExtent =
    Math.abs(Math.cos(relYaw)) * config.carHalfWidth +
    Math.abs(Math.sin(relYaw)) * config.carHalfLength;
  const wallHalfSpan = track.halfWidth + config.wallOffset;
  const barrierLimit = Math.max(1.0, wallHalfSpan - lateralExtent - config.wallMargin);

  state.wallHit = false;
  if (Math.abs(proj.lateralOffset) > barrierLimit) {
    state.wallHit = true;
    const wallSign = Math.sign(proj.lateralOffset); // +1 = right wall, -1 = left wall

    // Push car cleanly inside barrier with immediate separation cushion
    const clampedOffset = wallSign * Math.max(0, barrierLimit - 0.16);
    state.x = proj.x + proj.rx * clampedOffset;
    state.z = proj.z + proj.rz * clampedOffset;

    if (state.wallBounceCooldown === 0) {
      // Real physics vector reflection on the barrier plane!
      const vx = forwardX * state.speed;
      const vz = forwardZ * state.speed;
      const vTan = vx * proj.tx + vz * proj.tz;
      const vLat = vx * proj.rx + vz * proj.rz; // positive = moving toward +rx (right wall)

      // Reflect lateral component away from the wall with controlled, short elastic rebound
      const impactLatSpeed = Math.max(0, vLat * wallSign);
      const bounceMag = Math.min(
        11.0,
        Math.max(
          impactLatSpeed * config.wallRestitution,
          config.wallMinBounceVel + Math.abs(state.speed) * (config.wallBounceSpeedFactor ?? 0.05),
        ),
      );
      const vLatReflected = -wallSign * bounceMag;
      const vTanReflected = vTan >= 0
        ? Math.max(10, vTan * config.wallSpeedRetention)
        : vTan * config.wallSpeedRetention;

      // Reconstruct reflected world velocity and new ricochet heading
      const newVx = proj.tx * vTanReflected + proj.rx * vLatReflected;
      const newVz = proj.tz * vTanReflected + proj.rz * vLatReflected;
      if (state.speed >= 0) {
        state.heading = Math.atan2(newVx, newVz);
      }
      state.speed = Math.sign(state.speed || 1) * Math.min(config.maxSpeed, Math.hypot(newVx, newVz));

      // Apply proportional short decaying lateral bounce velocity (gentle on scrape, crisper on hard hit)
      state.wallHitSide = wallSign;
      state.wallBounceLatVel = -wallSign * bounceMag * 0.38;
      state.wallBounceCooldown = 0.16;
      state.wallHitImpact = clamp(0.35 + impactLatSpeed / 25, 0.35, 1.0);
      // Cancel drift on hard wall bounce so car recovers cleanly
      state.drifting = false;
      state.driftDir = 0;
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
        state.speed = Math.min(
          config.boostMaxSpeed,
          Math.max(state.speed + config.boostKick, config.maxSpeed * 1.12),
        );
        break;
      }
    }
  }

  // Visual Pixar chassis lean & pitch
  const speedRatio = clamp(absSpeed / config.maxSpeed, 0, 1);
  const leanInput = state.drifting ? state.driftDir * 1.25 : state.steerInput;
  const targetRoll = -leanInput * config.maxChassisRoll * speedRatio;
  state.chassisRoll += (targetRoll - state.chassisRoll) * Math.min(1, 9 * safeDt);

  const targetPitch = state.braking
    ? 0.055
    : state.boostActive
      ? -0.06
      : throttle > 0
        ? -0.035 * (1 - speedRatio * 0.5)
        : 0;
  state.chassisPitch += (targetPitch - state.chassisPitch) * Math.min(1, 8 * safeDt);

  // Wheel rotation
  state.wheelSpin += (state.speed * safeDt) / config.wheelRadius;

  // Wrong-way detection
  const alignDot = forwardX * proj.tx + forwardZ * proj.tz;
  state.wrongWay = state.speed > 4 && alignDot < -0.35;

  // Race timers & checkpoint-validated lap counter
  if (!state.finished) {
    state.totalTime += safeDt;
    state.currentLapTime += safeDt;

    const prevT = state.progress;
    const currT = proj.t;
    state.lastProgress = prevT;
    state.progress = currT;

    // Advance sequential checkpoints: 0.25, 0.50, 0.75
    if (state.maxCheckpoint === 0 && currT >= 0.2 && currT < 0.45) {
      state.maxCheckpoint = 1;
    } else if (state.maxCheckpoint === 1 && currT >= 0.45 && currT < 0.7) {
      state.maxCheckpoint = 2;
    } else if (state.maxCheckpoint === 2 && currT >= 0.7 && currT < 0.98) {
      state.maxCheckpoint = 3;
    }

    // Finish-line crossing: wrapped from near 1.0 to near 0.0 with all checkpoints cleared
    if (state.maxCheckpoint === 3 && prevT > 0.8 && currT < 0.2) {
      const completedLapTime = state.currentLapTime;
      state.lapTimes.push(completedLapTime);
      if (state.bestLapTime === null || completedLapTime < state.bestLapTime) {
        state.bestLapTime = completedLapTime;
      }
      state.currentLapTime = 0;
      state.maxCheckpoint = 0;

      if (state.lap >= state.totalLaps) {
        state.finished = true;
      } else {
        state.lap += 1;
      }
    }
  }

  return state;
}
