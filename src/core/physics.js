/**
 * Pure arcade vehicle physics, Space-bar Drift + Mini-Turbo boost, and lap state.
 * Designed for joyous Pixar/Asphalt-style handling for both kids and adults.
 */

import { projectOntoTrack, sampleTrackAt } from './track.js';

export const DEFAULT_CAR_CONFIG = {
  maxSpeed: 54,             // world units/s (~194 km/h)
  boostMaxSpeed: 68,        // world units/s (~245 km/h) during Mini-Turbo
  reverseMaxSpeed: 16,      // world units/s
  acceleration: 34,         // world units/s^2
  boostAcceleration: 72,    // punchy Asphalt-style Mini-Turbo thrust
  boostKick: 12,            // instant speed kick on Mini-Turbo launch
  braking: 52,              // world units/s^2
  coastDecel: 10,           // natural deceleration when coasting
  steerRate: 2.35,          // rad/s base turn rate
  highSpeedSteerFactor: 0.62,
  steerSmooth: 10,          // steering response smoothness
  carHalfWidth: 1.15,       // collision margin inside barriers
  curbWidth: 1.25,          // drivable curb width outside asphalt edge
  wallDragRate: 1.8,        // frame-rate independent gentle wall friction (1/s)
  wallAlignRate: 7.5,       // friendly Asphalt-style wall slide alignment (1/s)
  maxChassisRoll: 0.16,     // visual Pixar lean in turns
  wheelRadius: 0.45,
  // Drift & Mini-Turbo parameters
  driftMinSpeed: 18,        // minimum speed (~65 km/h) to initiate/hold drift
  driftSteerBoost: 1.32,    // sharper carving rate while drifting
  driftSpeedCapRatio: 0.95, // slight cornering scrub while sliding
  driftMaxVisualAngle: 0.34,// ~19.5 deg rear slip angle
  driftChargeRate: 58,      // charge points per second (0..100)
  driftMinChargeForBoost: 28,
  driftBaseBoostDuration: 1.05,
  driftMaxBoostDuration: 2.15,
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
  if (state.boostActive && !state.finished) {
    // Mini-turbo propels car strongly even while easing off throttle
    state.speed = Math.min(
      effectiveMaxSpeed,
      state.speed + (config.acceleration + config.boostAcceleration) * safeDt,
    );
  } else if (throttle > 0 && !state.finished) {
    if (state.speed > effectiveMaxSpeed) {
      // Smoothly bleed excess post-boost speed back toward normal maxSpeed
      state.speed = Math.max(effectiveMaxSpeed, state.speed - config.coastDecel * 1.4 * safeDt);
    } else {
      const speedRatio = clamp(state.speed / config.maxSpeed, 0, 1);
      const punch = 1.25 - 0.35 * speedRatio;
      state.speed = Math.min(effectiveMaxSpeed, state.speed + config.acceleration * punch * safeDt);
    }
  } else if (brakeOrReverse > 0 && !state.finished) {
    if (state.speed > 0.5) {
      state.braking = true;
      state.speed = Math.max(0, state.speed - config.braking * safeDt);
    } else {
      state.speed = Math.max(
        -config.reverseMaxSpeed,
        state.speed - config.acceleration * 0.65 * safeDt,
      );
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
      // Blend locked drift direction with player modulation (tighten or widen arc)
      effectiveSteer = state.driftDir * 0.65 + state.steerInput * 0.55;
      steerMultiplier = config.driftSteerBoost;
    }

    const angularVel =
      effectiveSteer * config.steerRate * steerMultiplier * lowSpeedRamp * highSpeedDamp * directionSign;
    state.heading = normalizeAngle(state.heading + angularVel * safeDt);
  }

  // Integrate XZ position
  const forwardX = Math.sin(state.heading);
  const forwardZ = Math.cos(state.heading);
  state.x += forwardX * state.speed * safeDt;
  state.z += forwardZ * state.speed * safeDt;

  // Project onto track for elevation, smooth curb driving, barrier collision, and progress
  const proj = projectOntoTrack(track, state.x, state.z, state.trackIndex);
  state.trackIndex = proj.index;
  const roadSurfaceY = proj.y + 0.06;
  state.y += (roadSurfaceY - state.y) * Math.min(1, 18 * safeDt);

  const curbLimit = track.halfWidth - config.carHalfWidth * 0.5;
  state.onCurb = Math.abs(proj.lateralOffset) > curbLimit;

  const barrierLimit = track.halfWidth + (config.curbWidth ?? 1.25) - config.carHalfWidth;
  state.wallHit = false;
  if (Math.abs(proj.lateralOffset) > barrierLimit) {
    state.wallHit = true;
    const clampedOffset = Math.sign(proj.lateralOffset) * barrierLimit;
    state.x = proj.x + proj.rx * clampedOffset;
    state.z = proj.z + proj.rz * clampedOffset;

    // Gentle frame-rate-independent wall slide: nudge heading along track tangent
    const trackHeading = Math.atan2(proj.tx, proj.tz);
    state.heading = lerpAngle(state.heading, trackHeading, Math.min(1, config.wallAlignRate * safeDt));
    state.speed *= Math.exp(-config.wallDragRate * safeDt);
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
