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
    startT: 0.990,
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
    startT: 0.990,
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
    startT: 0.990,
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
    startT: 0.977,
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
    startT: 0.977,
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
    startT: 0.977,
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
    startT: 0.964,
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
    startT: 0.964,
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
    startT: 0.964,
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
    startT: 0.951,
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
    startT: 0.951,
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
 * Advances one AI rival along the spline (or animates its wrecked tumble -> automatic realignment).
 */
export function stepBotRacer(bot, playerState, track, dt, difficultyKey = 'normal') {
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

  const targetSpeed = DEFAULT_CAR_CONFIG.maxSpeed * diff.speedFactor * bot.skill * rubberFactor;
  const accelRate = targetSpeed > bot.speed ? 13.0 : 18.0;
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

  // Smooth lane weaving within road bounds
  const laneWave = Math.sin(bot.totalTime * bot.waveFreq + bot.wavePhase) * 2.2;
  const desiredLane = clamp(bot.baseLane + laneWave, -(track.halfWidth - 2.5), track.halfWidth - 2.5);
  const laneDelta = desiredLane - bot.currentLane;
  bot.currentLane += laneDelta * Math.min(1, 2.5 * safeDt);

  const frame = sampleTrackAt(track, bot.progress);
  const prevHeading = bot.heading;
  bot.x = frame.x + frame.rx * bot.currentLane;
  bot.y = frame.y + 0.06;
  bot.z = frame.z + frame.rz * bot.currentLane;
  bot.heading = frame.heading;

  let headingDelta = bot.heading - prevHeading;
  while (headingDelta > Math.PI) headingDelta -= Math.PI * 2;
  while (headingDelta < -Math.PI) headingDelta += Math.PI * 2;
  const turnRate = clamp(headingDelta / Math.max(safeDt, 0.001), -2.5, 2.5);

  bot.steerAngle = clamp(turnRate * 0.22, -0.4, 0.4);
  const targetRoll = -turnRate * 0.06;
  bot.chassisRoll += (targetRoll - bot.chassisRoll) * Math.min(1, 8 * safeDt);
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
