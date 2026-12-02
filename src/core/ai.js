/**
 * Pure AI rival racers, friendly car-to-car bump physics, and live race standings.
 */

import { sampleTrackAt } from './track.js';
import { DEFAULT_CAR_CONFIG } from './physics.js';
import { DIFFICULTY_PRESETS } from './settings.js';

export const BOT_ROSTER = [
  {
    id: 'estrela',
    name: 'Estrela',
    primaryColor: '#ff5c77',
    accentColor: '#fef08a',
    startT: 0.009,
    baseLane: -6.8,
    skill: 1.0,
    waveFreq: 0.36,
    wavePhase: 0.4,
  },
  {
    id: 'pipoca',
    name: 'Pipoca',
    primaryColor: '#facc15',
    accentColor: '#ef4444',
    startT: 0.015,
    baseLane: 6.8,
    skill: 0.95,
    waveFreq: 0.31,
    wavePhase: 2.2,
  },
  {
    id: 'nuvem',
    name: 'Nuvem',
    primaryColor: '#14b8a6',
    accentColor: '#ffffff',
    startT: 0.021,
    baseLane: 0.0,
    skill: 0.90,
    waveFreq: 0.42,
    wavePhase: 4.1,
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
      progress: spec.startT,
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
    // Finished racers stay ahead of unfinished racers, ordered by earliest finishTime
    return racer.totalLaps + 1 + 1 / (1 + (racer.finishTime ?? racer.totalTime ?? 1));
  }
  return (racer.lap - 1) + racer.progress;
}

/**
 * Advances one AI rival along the spline with smooth lane weaving and fair rubber-banding.
 */
export function stepBotRacer(bot, playerState, track, dt, difficultyKey = 'normal') {
  const safeDt = clamp(dt, 0, 0.05);
  if (safeDt === 0) return bot;

  const diff = DIFFICULTY_PRESETS[difficultyKey] ?? DIFFICULTY_PRESETS.normal;
  bot.totalTime += safeDt;

  // Fair rubber-banding relative to player's race distance
  const playerDist = getRaceDistance(playerState);
  const botDist = getRaceDistance(bot);
  const gap = botDist - playerDist; // positive means bot is ahead

  let rubberFactor = 1.0;
  if (!bot.finished) {
    if (gap > 0.12) {
      // Bot is far ahead -> ease off slightly so race stays exciting
      rubberFactor = Math.max(0.82, 1 - (gap - 0.12) * diff.rubberBand * 2.5);
    } else if (gap < -0.1) {
      // Bot is behind -> catch up gently
      rubberFactor = Math.min(1.16, 1 + (-gap - 0.1) * diff.rubberBand * 2.8);
    }
  } else {
    // Cool-down cruise after crossing finish line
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
    if (bot.lap >= bot.totalLaps) {
      bot.finished = true;
      bot.finishTime = bot.totalTime;
    } else {
      bot.lap += 1;
    }
  }

  // Smooth lane weaving within road bounds
  const laneWave = Math.sin(bot.totalTime * bot.waveFreq + bot.wavePhase) * 2.2;
  const desiredLane = clamp(bot.baseLane + laneWave, -(track.halfWidth - 2.2), track.halfWidth - 2.2);
  const laneDelta = desiredLane - bot.currentLane;
  bot.currentLane += laneDelta * Math.min(1, 2.5 * safeDt);

  const frame = sampleTrackAt(track, bot.progress);
  const prevHeading = bot.heading;
  bot.x = frame.x + frame.rx * bot.currentLane;
  bot.y = frame.y + 0.06;
  bot.z = frame.z + frame.rz * bot.currentLane;
  bot.heading = frame.heading;

  // Visual Pixar lean & wheel rotation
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
 * Resolves friendly elastic bumps between the player car and AI bots.
 */
export function resolveCarCollisions(playerState, bots) {
  const minDist = 2.65;
  const minDistSq = minDist * minDist;
  let bumped = false;

  for (const bot of bots) {
    const dx = playerState.x - bot.x;
    const dz = playerState.z - bot.z;
    const distSq = dx * dx + dz * dz;
    if (distSq > 0.0001 && distSq < minDistSq) {
      const dist = Math.sqrt(distSq);
      const overlap = (minDist - dist) * 0.55;
      const nx = dx / dist;
      const nz = dz / dist;

      playerState.x += nx * overlap;
      playerState.z += nz * overlap;
      // Gentle speed exchange without stalling the player
      playerState.speed = Math.max(10, playerState.speed * 0.96);
      bumped = true;
    }
  }
  return bumped;
}

/**
 * Computes sorted standings (1st..4th) and player's 1-based rank.
 */
export function computeRaceStandings(playerState, bots) {
  const entries = [
    { id: 'player', name: 'Você (LUMAIRAM)', isPlayer: true, distance: getRaceDistance(playerState), state: playerState },
    ...bots.map((b) => ({ id: b.id, name: b.name, isPlayer: false, distance: getRaceDistance(b), state: b })),
  ];

  entries.sort((a, b) => b.distance - a.distance);
  const playerRank = entries.findIndex((e) => e.isPlayer) + 1;
  return { entries, playerRank };
}
