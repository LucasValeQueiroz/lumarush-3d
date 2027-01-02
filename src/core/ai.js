/**
 * Pure AI rival racers, realistic car-to-car collisions, Asphalt-style Nitro Takedowns
 * (wreck + tumble + automatic track realignment), and live race standings.
 */

import { sampleTrackAt } from './track.js';
import { DEFAULT_CAR_CONFIG } from './physics.js';
import { DIFFICULTY_PRESETS } from './settings.js';

export const BOT_ROSTER = [
  // Row 1 (closest to start/finish line)
  {
    id: 'marcelo',
    name: 'Marcelo',
    primaryColor: '#dc2626',
    accentColor: '#facc15',
    startT: 0.994,
    baseLane: -6.8,
    skill: 1.02,
    waveFreq: 0.38,
    wavePhase: 0.3,
  },
  {
    id: 'igor',
    name: 'Igor',
    primaryColor: '#2563eb',
    accentColor: '#38bdf8',
    startT: 0.994,
    baseLane: 0.0,
    skill: 1.00,
    waveFreq: 0.34,
    wavePhase: 1.1,
  },
  {
    id: 'vitor',
    name: 'Vitor',
    primaryColor: '#10b981',
    accentColor: '#fde047',
    startT: 0.994,
    baseLane: 6.8,
    skill: 0.99,
    waveFreq: 0.41,
    wavePhase: 2.0,
  },
  // Row 2
  {
    id: 'bernardo',
    name: 'Bernardo',
    primaryColor: '#f59e0b',
    accentColor: '#1e293b',
    startT: 0.987,
    baseLane: -6.8,
    skill: 0.97,
    waveFreq: 0.32,
    wavePhase: 2.8,
  },
  {
    id: 'isac',
    name: 'Isac',
    primaryColor: '#8b5cf6',
    accentColor: '#38bdf8',
    startT: 0.987,
    baseLane: 0.0,
    skill: 0.96,
    waveFreq: 0.44,
    wavePhase: 3.5,
  },
  {
    id: 'breno',
    name: 'Breno',
    primaryColor: '#ff5c77',
    accentColor: '#fef08a',
    startT: 0.987,
    baseLane: 6.8,
    skill: 0.95,
    waveFreq: 0.36,
    wavePhase: 4.2,
  },
  // Row 3
  {
    id: 'davi',
    name: 'Davi',
    primaryColor: '#14b8a6',
    accentColor: '#ffffff',
    startT: 0.980,
    baseLane: -6.8,
    skill: 0.94,
    waveFreq: 0.39,
    wavePhase: 4.9,
  },
  {
    id: 'joao',
    name: 'João',
    primaryColor: '#f97316',
    accentColor: '#facc15',
    startT: 0.980,
    baseLane: 0.0,
    skill: 0.93,
    waveFreq: 0.33,
    wavePhase: 5.4,
  },
  {
    id: 'arthur',
    name: 'Arthur',
    primaryColor: '#15803d',
    accentColor: '#fde047',
    startT: 0.980,
    baseLane: 6.8,
    skill: 0.92,
    waveFreq: 0.42,
    wavePhase: 0.8,
  },
  // Row 4 (flanking Lucas in center P12)
  {
    id: 'henrique',
    name: 'Henrique',
    primaryColor: '#0284c7',
    accentColor: '#f8fafc',
    startT: 0.973,
    baseLane: -6.8,
    skill: 0.90,
    waveFreq: 0.35,
    wavePhase: 1.7,
  },
  {
    id: 'tulio',
    name: 'Túlio',
    primaryColor: '#db2777',
    accentColor: '#fef08a',
    startT: 0.973,
    baseLane: 6.8,
    skill: 0.89,
    waveFreq: 0.40,
    wavePhase: 2.5,
  },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function createBotRacers(track) {
  return BOT_ROSTER.map((spec) => {
    const frame = sampleTrackAt(track, spec.startT);
    const x = frame.x + frame.rx * spec.baseLane;
    const z = frame.z + frame.rz * spec.baseLane;
    return {
      id: spec.id,
      name: spec.name,
      primaryColor: spec.primaryColor,
      accentColor: spec.accentColor,
      baseLane: spec.baseLane,
      currentLane: spec.baseLane,
      skill: spec.skill,
      waveFreq: spec.waveFreq,
      wavePhase: spec.wavePhase,
      x,
      y: frame.y + 0.06,
      z,
      heading: frame.heading,
      speed: 0,
      steerAngle: 0,
      chassisRoll: 0,
      chassisPitch: 0,
      driftAngle: 0,
      wheelSpin: 0,
      braking: false,
      boostActive: false,
      boostTimer: 0,
      padCooldown: 0,
      // Real 3D jump ramp airtime state for AI friends!
      vy: 0,
      airborne: false,
      airTime: 0,
      rampCooldown: 0,
      // Takedown / wreck & realignment state
      wrecked: false,
      wreckTimer: 0,
      wreckVelY: 0,
      wreckSpinX: 0,
      wreckSpinY: 0,
      wreckSpinZ: 0,
      respawnBlink: 0,
      progress: spec.startT,
      crossedStart: spec.startT <= 0.85,
      lap: 1,
      totalLaps: track.laps,
      totalTime: 0,
      finished: false,
      finishTime: null,
    };
  });
}

export function getRaceDistance(racer) {
  if (racer.finished) {
    return racer.totalLaps + 1 + 1 / (1 + (racer.finishTime ?? racer.totalTime ?? 1));
  }
  const effectiveProgress =
    racer.crossedStart === false && racer.progress > 0.85
      ? racer.progress - 1
      : racer.progress;
  return (racer.lap - 1) + effectiveProgress;
}

/**
 * Pure GT3 pack slipstream drafting & clean inside/outside overtake lane selection
 * for AI rivals. Returns { slipstreamMult, overtakeOffset }.
 */
export function computeAiPackOvertake(bot, peers, track) {
  if (!bot || !Array.isArray(peers) || peers.length === 0 || !track) {
    return { slipstreamMult: 1.0, overtakeOffset: 0 };
  }
  const totalLen = Math.max(1, track.totalLength || 2000);
  const maxLane = Math.max(2.5, (track.halfWidth || 10) - 2.5);
  let slipstreamMult = 1.0;
  let overtakeOffset = 0;
  let nearestAhead = Infinity;

  for (let i = 0; i < peers.length; i++) {
    const other = peers[i];
    if (!other || other === bot || other.wrecked) continue;
    let dt = (other.progress ?? 0) - (bot.progress ?? 0);
    if (dt > 0.5) dt -= 1;
    if (dt < -0.5) dt += 1;
    const aheadMeters = dt * totalLen;
    if (aheadMeters < 3.5 || aheadMeters > 28) continue;

    const otherLane = Number.isFinite(other.currentLane) ? other.currentLane : (other.lateralOffset || 0);
    const latDiff = Math.abs(otherLane - (bot.currentLane || 0));
    if (latDiff > 3.2) continue;

    // 1. Slipstream tow behind rival on straight (6..28m ahead)
    if (aheadMeters >= 6 && (bot.speed || 0) >= 22) {
      const tow = (1 - (aheadMeters - 6) / 22) * (1 - latDiff / 3.2);
      const mult = 1 + clamp(tow, 0, 1) * 0.065;
      if (mult > slipstreamMult) slipstreamMult = mult;
    }

    // 2. Clean inside/outside overtake pull-out when closing within 18m of a slower/close car
    if (aheadMeters <= 18 && aheadMeters < nearestAhead && (other.speed || 0) <= (bot.speed || 0) + 4) {
      nearestAhead = aheadMeters;
      const roomRight = maxLane - otherLane;
      const roomLeft = otherLane + maxLane;
      const passDir = roomRight >= roomLeft ? 1 : -1;
      const urgency = clamp(1 - (aheadMeters - 3.5) / 14.5, 0.35, 1.0);
      overtakeOffset = passDir * 3.8 * urgency;
    }
  }
  return { slipstreamMult, overtakeOffset };
}

/**
 * Advances one AI rival along the spline (or animates its wrecked tumble -> automatic realignment).
 */
export function stepBotRacer(bot, playerState, track, dt, difficultyKey = 'normal', peers = null) {
  const safeDt = clamp(dt, 0, 0.05);
  if (safeDt === 0) return bot;

  const diff = DIFFICULTY_PRESETS[difficultyKey] ?? DIFFICULTY_PRESETS.normal;
  bot.totalTime += safeDt;

  if (bot.respawnBlink > 0) {
    bot.respawnBlink = Math.max(0, bot.respawnBlink - safeDt);
  }

  // Handle wrecked state (tumble dramatically, then realign cleanly on the track!)
  if (bot.wrecked) {
    bot.wreckTimer = Math.max(0, bot.wreckTimer - safeDt);
    bot.speed = Math.max(0, bot.speed - 28 * safeDt);
    bot.progress = (bot.progress + (bot.speed * safeDt) / track.totalLength) % 1;

    const frame = sampleTrackAt(track, bot.progress);
    const groundY = frame.y + 0.06;
    bot.wreckVelY -= 26 * safeDt;
    bot.y = Math.max(groundY, bot.y + bot.wreckVelY * safeDt);
    if (bot.y <= groundY && bot.wreckVelY < 0) {
      bot.wreckVelY = -bot.wreckVelY * 0.32;
    }

    bot.x = frame.x + frame.rx * bot.currentLane;
    bot.z = frame.z + frame.rz * bot.currentLane;
    bot.wreckSpinX += 6.2 * safeDt;
    bot.wreckSpinY += 4.8 * safeDt;
    bot.wreckSpinZ += 5.4 * safeDt;

    // Realign bot cleanly onto track once wreck animation ends!
    if (bot.wreckTimer === 0) {
      bot.wrecked = false;
      bot.wreckVelY = 0;
      bot.wreckSpinX = 0;
      bot.wreckSpinY = 0;
      bot.wreckSpinZ = 0;
      bot.currentLane = clamp(bot.baseLane, -(track.halfWidth - 2.5), track.halfWidth - 2.5);
      bot.x = frame.x + frame.rx * bot.currentLane;
      bot.y = groundY;
      bot.z = frame.z + frame.rz * bot.currentLane;
      bot.heading = frame.heading;
      bot.speed = 14;
      bot.respawnBlink = 1.3;
    }
    return bot;
  }

  // Fair rubber-banding relative to player's race distance
  const playerDist = getRaceDistance(playerState);
  const botDist = getRaceDistance(bot);
  const gap = botDist - playerDist;

  let rubberFactor = 1.0;
  if (!bot.finished) {
    if (gap > 0.12) {
      rubberFactor = Math.max(0.82, 1 - (gap - 0.12) * diff.rubberBand * 2.5);
    } else if (gap < -0.1) {
      rubberFactor = Math.min(1.16, 1 + (-gap - 0.1) * diff.rubberBand * 2.8);
    }
  } else {
    rubberFactor = 0.55;
  }

  // Boost Pad & Jump Ramp Nitro timers for AI friends
  if (bot.boostTimer > 0) {
    bot.boostTimer = Math.max(0, bot.boostTimer - safeDt);
    bot.boostActive = bot.boostTimer > 0;
  } else {
    bot.boostActive = false;
  }
  if (bot.padCooldown > 0) bot.padCooldown = Math.max(0, bot.padCooldown - safeDt);
  if (bot.rampCooldown > 0) bot.rampCooldown = Math.max(0, bot.rampCooldown - safeDt);

  // Anticipatory corner curvature lookahead (~100m ahead, matching the FIA 100m brake markers):
  // rivals brake realistically into tight turns, illuminate ruby rear brake lights & tuck toward the apex!
  const curLookFrame = sampleTrackAt(track, bot.progress);
  const aheadLookFrame = sampleTrackAt(track, (bot.progress + 0.048) % 1);
  let signedCornerAngle = aheadLookFrame.heading - curLookFrame.heading;
  while (signedCornerAngle > Math.PI) signedCornerAngle -= Math.PI * 2;
  while (signedCornerAngle < -Math.PI) signedCornerAngle += Math.PI * 2;
  const cornerAngle = Math.abs(signedCornerAngle);
  const cornerSpeedFactor = bot.boostActive
    ? 1.0
    : clamp(1 - Math.max(0, cornerAngle - 0.18) * 0.45, 0.70, 1.0);

  const packMove = !bot.finished && !bot.airborne
    ? computeAiPackOvertake(bot, peers, track)
    : { slipstreamMult: 1.0, overtakeOffset: 0 };
  const boostMult = (bot.boostActive ? 1.18 : 1.0) * packMove.slipstreamMult;
  const targetSpeed =
    DEFAULT_CAR_CONFIG.maxSpeed * diff.speedFactor * bot.skill * rubberFactor * boostMult * cornerSpeedFactor;
  const accelRate = targetSpeed > bot.speed ? (bot.boostActive ? 24.0 : 13.0) : 21.0;
  bot.braking = !bot.airborne && !bot.finished && targetSpeed < bot.speed - 1.8;
  bot.speed += clamp(targetSpeed - bot.speed, -accelRate * safeDt, accelRate * safeDt);

  // Advance arc-length progress along closed track
  const prevT = bot.progress;
  const deltaT = (bot.speed * safeDt) / track.totalLength;
  const nextT = (prevT + deltaT) % 1;
  bot.progress = nextT;

  if (!bot.finished && prevT > 0.85 && nextT < 0.15) {
    if (bot.crossedStart === false) {
      bot.crossedStart = true;
    } else if (bot.lap >= bot.totalLaps) {
      bot.finished = true;
      bot.finishTime = bot.totalTime;
    } else {
      bot.lap += 1;
    }
  }

  // Smooth racing-line weaving + inside-apex corner bias within road bounds
  const laneWave = Math.sin(bot.totalTime * bot.waveFreq + bot.wavePhase) * 2.0;
  const apexBias = cornerAngle > 0.20 ? -Math.sign(signedCornerAngle) * clamp(cornerAngle * 2.4, 0, 2.6) : 0;
  const desiredLane = clamp(
    bot.baseLane + laneWave + apexBias + packMove.overtakeOffset,
    -(track.halfWidth - 2.5),
    track.halfWidth - 2.5,
  );
  const laneDelta = desiredLane - bot.currentLane;
  bot.currentLane += laneDelta * Math.min(1, 2.5 * safeDt);

  // 1. AI Boost Pad reactivity: friends driving over boost pads surge with Nitro!
  if (!bot.finished && bot.padCooldown === 0 && Array.isArray(track.boostPads)) {
    for (const pad of track.boostPads) {
      let dtPad = Math.abs(bot.progress - pad.t);
      if (dtPad > 0.5) dtPad = 1 - dtPad;
      const inLength = dtPad <= (pad.length ?? 0.012);
      const inWidth = Math.abs(bot.currentLane - (pad.lateralOffset ?? 0)) <= (pad.halfWidth ?? 3.0);
      if (inLength && inWidth) {
        bot.boostTimer = Math.max(bot.boostTimer, 1.35);
        bot.boostActive = true;
        bot.padCooldown = 0.8;
        bot.speed = Math.min(DEFAULT_CAR_CONFIG.boostMaxSpeed, bot.speed + 9);
        break;
      }
    }
  }

  const frame = sampleTrackAt(track, bot.progress);
  const roadSurfaceY = frame.y + 0.06;
  const prevHeading = bot.heading;
  bot.x = frame.x + frame.rx * bot.currentLane;
  bot.z = frame.z + frame.rz * bot.currentLane;
  bot.heading = frame.heading;

  // 2. AI 3D Jump Ramp reactivity: friends climb parabolic kicker ramps & soar airborne!
  let activeRampHeight = 0;
  let onRampPitch = 0;
  let launchedThisStep = false;
  if (!bot.airborne && bot.rampCooldown === 0 && Array.isArray(track.jumpRamps)) {
    const totalLen = Math.max(1, track.totalLength);
    for (const ramp of track.jumpRamps) {
      const halfSpanT = (ramp.lengthMeters * 0.5) / totalLen;
      let dtRamp = bot.progress - ramp.t;
      if (dtRamp > 0.5) dtRamp -= 1;
      if (dtRamp < -0.5) dtRamp += 1;
      const inWidth = Math.abs(bot.currentLane - (ramp.lateralOffset ?? 0)) <= (ramp.halfWidth ?? 4.5);
      if (inWidth && dtRamp >= -halfSpanT && dtRamp <= halfSpanT) {
        const rampFrac = clamp((dtRamp + halfSpanT) / (halfSpanT * 2), 0, 1);
        activeRampHeight = (ramp.height ?? 3.0) * Math.pow(rampFrac, 1.65);
        onRampPitch = -clamp(0.06 + rampFrac * 0.24, 0.06, 0.30);
        if (rampFrac >= 0.72 && bot.speed > 16) {
          const speedScale = clamp(bot.speed / DEFAULT_CAR_CONFIG.maxSpeed, 0.6, 1.2);
          bot.airborne = true;
          bot.airTime = 0;
          bot.vy = (ramp.launchVy ?? 16.0) * speedScale;
          bot.y = Math.max(bot.y, roadSurfaceY + activeRampHeight);
          bot.rampCooldown = 0.85;
          launchedThisStep = true;
        }
        break;
      }
    }
  }

  if (bot.airborne) {
    if (!launchedThisStep) {
      bot.vy -= 30.0 * safeDt;
      bot.y += bot.vy * safeDt;
      bot.airTime += safeDt;
    }
    if (bot.y <= roadSurfaceY && bot.vy <= 0) {
      bot.y = roadSurfaceY;
      bot.vy = 0;
      bot.airborne = false;
      if (bot.airTime >= 0.4) {
        bot.boostTimer = Math.max(bot.boostTimer, 1.0);
        bot.boostActive = true;
      }
      bot.airTime = 0;
    }
  } else {
    bot.y = roadSurfaceY + activeRampHeight;
  }

  let headingDelta = bot.heading - prevHeading;
  while (headingDelta > Math.PI) headingDelta -= Math.PI * 2;
  while (headingDelta < -Math.PI) headingDelta += Math.PI * 2;
  const turnRate = clamp(headingDelta / Math.max(safeDt, 0.001), -2.5, 2.5);

  bot.steerAngle = clamp(turnRate * 0.22, -0.4, 0.4);
  const targetRoll = -turnRate * 0.06;
  bot.chassisRoll += (targetRoll - bot.chassisRoll) * Math.min(1, 8 * safeDt);
  const targetPitch = bot.airborne
    ? clamp(-bot.vy * 0.022, -0.28, 0.24)
    : onRampPitch !== 0
      ? onRampPitch
      : bot.braking
        ? 0.048
        : 0;
  bot.chassisPitch += (targetPitch - bot.chassisPitch) * Math.min(1, 10 * safeDt);
  bot.wheelSpin += (bot.speed * safeDt) / DEFAULT_CAR_CONFIG.wheelRadius;

  return bot;
}

/**
 * Resolves real car-to-car collisions (player <-> bots and bot <-> bot).
 * If the player hits a rival while Nitro/Mini-Turbo (`boostActive`) is active,
 * triggers an Asphalt-style TAKEDOWN (wrecks & tumbles the rival, then realigns it!).
 */
export function resolveCarCollisions(playerState, bots, track = null) {
  const minDist = 5.10;
  const minDistSq = minDist * minDist;
  const maxLane = track ? track.halfWidth - 3.1 : 8.8;

  let bumped = false;
  const takedowns = [];

  // 1. Player <-> Bot collisions
  for (const bot of bots) {
    if (bot.wrecked || bot.respawnBlink > 0) continue;

    const dx = playerState.x - bot.x;
    const dz = playerState.z - bot.z;
    const distSq = dx * dx + dz * dz;
    if (distSq > 0.0001 && distSq < minDistSq) {
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const nz = dz / dist;
      const overlap = minDist - dist;

      if (playerState.boostActive) {
        // NITRO TAKEDOWN!! Smash rival into dramatic tumble and extend player boost!
        bot.wrecked = true;
        bot.wreckTimer = 1.65;
        bot.wreckVelY = 11.5;
        bot.speed *= 0.45;
        playerState.boostTimer = Math.min(3.2, (playerState.boostTimer || 0) + 0.55);
        playerState.boostDuration = Math.max(playerState.boostDuration || 0, playerState.boostTimer);
        playerState.wallHitImpact = 0.9;
        takedowns.push({ bot, x: bot.x, y: bot.y, z: bot.z });
        bumped = true;
      } else {
        // Real elastic two-way bump between player and bot
        const pushPlayer = overlap * 0.55;
        playerState.x += nx * pushPlayer;
        playerState.z += nz * pushPlayer;

        // Impulse on player velocity vector (vx, vz) so car physically recoils
        if (typeof playerState.vx === 'number' && typeof playerState.vz === 'number') {
          playerState.vx += nx * 6.5;
          playerState.vz += nz * 6.5;
          playerState.vx *= 0.94;
          playerState.vz *= 0.94;
          playerState.speed = Math.max(8, Math.hypot(playerState.vx, playerState.vz));
        } else {
          playerState.speed = Math.max(10, playerState.speed * 0.94);
        }
        playerState.wallHitImpact = Math.max(playerState.wallHitImpact || 0, 0.5);

        // Push bot laterally out of overlap too
        const botRx = -Math.cos(bot.heading);
        const botRz = Math.sin(bot.heading);
        const latPushSign = -(nx * botRx + nz * botRz) >= 0 ? 1 : -1;
        bot.currentLane = clamp(bot.currentLane + latPushSign * (overlap * 0.65 + 0.5), -maxLane, maxLane);
        bot.speed = Math.max(10, bot.speed * 0.92);
        bumped = true;
      }
    }
  }

  // 2. Bot <-> Bot gentle separation so rivals never clip through each other
  for (let i = 0; i < bots.length; i++) {
    const a = bots[i];
    if (a.wrecked) continue;
    for (let j = i + 1; j < bots.length; j++) {
      const b = bots[j];
      if (b.wrecked) continue;
      const dx = a.x - b.x;
      const dz = a.z - b.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 0.0001 && dSq < minDistSq) {
        const sep = a.currentLane >= b.currentLane ? 1 : -1;
        a.currentLane = clamp(a.currentLane + sep * 0.45, -maxLane, maxLane);
        b.currentLane = clamp(b.currentLane - sep * 0.45, -maxLane, maxLane);
      }
    }
  }

  return { bumped, takedowns };
}

/**
 * Computes sorted standings (1st..N) including optional Player 2 in Split-Screen mode.
 */
export function computeRaceStandings(playerState, bots, player2State = null, playerName = 'Lucas') {
  const entries = [
    { id: 'player', name: playerName || 'Lucas', isPlayer: true, distance: getRaceDistance(playerState), state: playerState },
    ...(player2State
      ? [{ id: 'player2', name: 'J2 (LUMAIRAM)', isPlayer2: true, distance: getRaceDistance(player2State), state: player2State }]
      : []),
    ...bots.map((b) => ({ id: b.id, name: b.name, isPlayer: false, distance: getRaceDistance(b), state: b })),
  ];

  entries.sort((a, b) => b.distance - a.distance);
  const playerRank = entries.findIndex((e) => e.isPlayer) + 1;
  const player2Rank = player2State ? entries.findIndex((e) => e.isPlayer2) + 1 : null;
  return { entries, playerRank, player2Rank };
}

/**
 * Elastic two-way bump between Player 1 and Player 2 in local Split-Screen mode.
 */
export function resolvePlayerVsPlayerCollision(p1, p2) {
  const minDist = 5.10;
  const dx = p1.x - p2.x;
  const dz = p1.z - p2.z;
  const distSq = dx * dx + dz * dz;
  if (distSq <= 0.0001 || distSq >= minDist * minDist) return false;

  const dist = Math.sqrt(distSq);
  const nx = dx / dist;
  const nz = dz / dist;
  const halfOverlap = (minDist - dist) * 0.55;

  p1.x += nx * halfOverlap;
  p1.z += nz * halfOverlap;
  p2.x -= nx * halfOverlap;
  p2.z -= nz * halfOverlap;

  p1.vx = (p1.vx || 0) + nx * 5.5;
  p1.vz = (p1.vz || 0) + nz * 5.5;
  p2.vx = (p2.vx || 0) - nx * 5.5;
  p2.vz = (p2.vz || 0) - nz * 5.5;
  p1.wallHitImpact = Math.max(p1.wallHitImpact || 0, 0.45);
  p2.wallHitImpact = Math.max(p2.wallHitImpact || 0, 0.45);
  return true;
}

/**
 * Aerodynamic Slipstream / Drafting physics:
 * Driving closely behind an active rival car (5.5m..28m ahead, within ±3.6m laterally)
 * at >= 24 m/s (~86 km/h) builds slipstream charge (0..1) and grants a real forward
 * aerodynamic speed pull (+30 km/h above normal maxSpeed) for exciting overtakes!
 */
export function applySlipstreamDrafting(playerState, rivals, dt, config = DEFAULT_CAR_CONFIG) {
  const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
  if (
    !playerState ||
    playerState.finished ||
    playerState.airborne ||
    playerState.offTrack ||
    playerState.braking ||
    playerState.speed < 24 ||
    !Array.isArray(rivals) ||
    rivals.length === 0
  ) {
    if (playerState) {
      playerState.slipstream = Math.max(0, (playerState.slipstream || 0) - 1.4 * safeDt);
      if (playerState.slipstream < 0.05) playerState.slipstreamTarget = null;
    }
    return 0;
  }

  const fx = Math.sin(playerState.heading);
  const fz = Math.cos(playerState.heading);
  const rx = -fz;
  const rz = fx;

  let bestStrength = 0;
  let bestTarget = null;

  for (const rival of rivals) {
    if (!rival || rival.wrecked) continue;
    const dx = rival.x - playerState.x;
    const dz = rival.z - playerState.z;
    const fwdDist = dx * fx + dz * fz;
    if (fwdDist < 5.5 || fwdDist > 28.0) continue;

    const latDist = Math.abs(dx * rx + dz * rz);
    if (latDist > 3.6) continue;

    const distFactor = 1 - Math.abs(fwdDist - 12.5) / 16.5;
    const latFactor = 1 - latDist / 3.6;
    const strength = clamp(distFactor * latFactor * 1.35, 0, 1);
    if (strength > bestStrength) {
      bestStrength = strength;
      bestTarget = rival.name || 'RIVAL';
    }
  }

  if (bestStrength > 0.1) {
    playerState.slipstream = clamp((playerState.slipstream || 0) + bestStrength * 1.45 * safeDt, 0, 1);
    playerState.slipstreamTarget = bestTarget;

    // Real aerodynamic suction pull up to maxSpeed + 8.5 m/s (~+30 km/h extra!)
    const slipCap = Math.max(config.maxSpeed + 8.5, playerState.boostActive ? config.boostMaxSpeed : 0);
    if (playerState.speed < slipCap) {
      const pull = 12.0 * playerState.slipstream * safeDt;
      const curSpd = Math.hypot(playerState.vx, playerState.vz) || 1;
      const nextSpd = Math.min(slipCap, curSpd + pull);
      const scale = nextSpd / curSpd;
      playerState.vx *= scale;
      playerState.vz *= scale;
      playerState.speed = nextSpd;
    }
  } else {
    playerState.slipstream = Math.max(0, (playerState.slipstream || 0) - 1.25 * safeDt);
    if (playerState.slipstream < 0.05) {
      playerState.slipstreamTarget = null;
    }
  }

  return playerState.slipstream;
}

/**
 * Pure helper computing aerodynamic slipstream wind-tunnel HUD & haptic lock state.
 */
export function computeSlipstreamVisualState(slipstream = 0, targetName = '') {
  const s = clamp(Number(slipstream) || 0, 0, 1);
  if (s < 0.2) {
    return { active: false, pct: 0, locked: false, label: '', vignetteOpacity: 0 };
  }
  const pct = Math.round(s * 100);
  const locked = s >= 0.8;
  const who = String(targetName || 'RIVAL').toUpperCase();
  const label = locked ? `⚡ VÁCUO MÁXIMO • ULTRAPASSE ${who}!` : `💨 VÁCUO +${pct}% • ${who}`;
  return {
    active: true,
    pct,
    locked,
    label,
    vignetteOpacity: Number((s * 0.72).toFixed(2)),
  };
}

/**
 * Pure zero-allocation GT7/ACC-style Blind-Spot Lateral Proximity detector.
 * Returns `left` and `right` alert levels: `0` (clear), `1` (amber close), `2` (red wheel-to-wheel).
 */
export function computeRivalProximityArrows(playerState, rivals) {
  if (!playerState || !Array.isArray(rivals) || rivals.length === 0) {
    return { left: 0, right: 0 };
  }
  const fx = Math.sin(playerState.heading || 0);
  const fz = Math.cos(playerState.heading || 0);
  // Right vector in Three.js (+Z forward, +X left -> right is (-fz, fx))
  const rx = -fz;
  const rz = fx;

  let left = 0;
  let right = 0;
  for (let i = 0; i < rivals.length; i++) {
    const r = rivals[i];
    if (!r || r.wrecked) continue;
    const dx = r.x - playerState.x;
    const dz = r.z - playerState.z;
    const fwd = dx * fx + dz * fz;
    if (fwd < -8.5 || fwd > 5.5) continue;
    const lat = dx * rx + dz * rz;
    const absLat = Math.abs(lat);
    if (absLat < 0.8 || absLat > 6.5) continue;
    const lvl = absLat <= 3.8 && Math.abs(fwd) <= 5.2 ? 2 : 1;
    if (lat > 0) {
      if (lvl > right) right = lvl;
    } else {
      if (lvl > left) left = lvl;
    }
  }
  return { left, right };
}
