/**
 * Pure post-finish AI Autopilot & Live Broadcast Scoreboard helpers.
 * Keeps the player's car cruising smoothly around the circuit after crossing
 * the finish line while all remaining competitors race to the checkered flag.
 */

import { projectOntoTrack, sampleTrackAt } from './track.js';

function normalizeAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes smooth driving inputs for a finished player car so stepCarPhysics
 * drives it naturally around the track on a victory lap without hitting walls.
 */
export function computeAutopilotInput(carState, track, options = {}) {
  const targetLane = options.targetLane ?? 0;
  const maxSpeed = options.maxSpeed ?? 64;
  const cruiseRatio = options.cruiseRatio ?? 0.64;

  const proj = projectOntoTrack(track, carState.x, carState.z, carState.trackIndex);
  const speedNorm = clamp(Math.abs(carState.speed || 0) / maxSpeed, 0, 1);

  // Adaptive lookahead along the track spline + far sample to anticipate curves
  const lookaheadT = 0.02 + speedNorm * 0.018;
  const nearFrame = sampleTrackAt(track, (proj.t + lookaheadT) % 1);
  const farFrame = sampleTrackAt(track, (proj.t + lookaheadT + 0.038) % 1);

  const safeHalfWidth = Math.max(2, (track.roadWidth ?? 24) * 0.5 - 4.2);
  const clampedLane = clamp(targetLane, -safeHalfWidth, safeHalfWidth);

  const targetX = nearFrame.x + nearFrame.rx * clampedLane;
  const targetZ = nearFrame.z + nearFrame.rz * clampedLane;

  const desiredHeading = Math.atan2(targetX - carState.x, targetZ - carState.z);
  const headingError = normalizeAngle(desiredHeading - carState.heading);

  // Proportional steering mapped to [-1, 1] (positive = left, negative = right)
  const steerAxis = clamp(headingError * 1.95, -1, 1);

  // Slow down smoothly for sharp corners and large heading corrections
  const curveAngle = Math.abs(normalizeAngle(farFrame.heading - nearFrame.heading));
  const cornerSlowdown = clamp(curveAngle * 0.55 + Math.abs(headingError) * 0.35, 0, 0.52);
  const targetCruiseSpeed = maxSpeed * cruiseRatio * (1 - cornerSlowdown);

  const currentSpeed = carState.speed || 0;
  let throttle = 0;
  let brake = 0;

  if (currentSpeed < targetCruiseSpeed - 1.5) {
    throttle = clamp((targetCruiseSpeed - currentSpeed) / 14, 0.28, 0.85);
  } else if (currentSpeed > targetCruiseSpeed + 4.5) {
    brake = clamp((currentSpeed - targetCruiseSpeed) / 24, 0.15, 0.72);
  } else {
    throttle = 0.24;
  }

  return {
    forward: throttle > 0,
    backward: false,
    left: false,
    right: false,
    throttle,
    brake,
    steerAxis,
    drift: false,
    autopilot: true,
  };
}

/**
 * Formats the gap between a finished competitor's time and the race leader's time.
 */
export function formatFinishGap(finishTime, leaderTime) {
  if (typeof finishTime !== 'number' || !Number.isFinite(finishTime)) return '';
  if (typeof leaderTime !== 'number' || !Number.isFinite(leaderTime)) return '';
  const delta = Math.max(0, finishTime - leaderTime);
  if (delta < 0.05) return '🏆 Líder';
  return `+${delta.toFixed(1)}s`;
}

/**
 * Builds structured, pure scoreboard rows from computeRaceStandings entries
 * so the live finish panel can update in real time as each racer crosses the line.
 */
export function buildLiveScoreboardRows(entries, formatTimeFn) {
  if (!Array.isArray(entries)) {
    return { rows: [], finishedCount: 0, totalCount: 0, allFinished: false };
  }

  let leaderFinishTime = null;
  let finishedCount = 0;

  for (const entry of entries) {
    const st = entry?.state;
    if (st?.finished) {
      finishedCount += 1;
      const ft = typeof st.finishTime === 'number' ? st.finishTime : st.totalTime;
      if (typeof ft === 'number' && Number.isFinite(ft)) {
        if (leaderFinishTime === null || ft < leaderFinishTime) {
          leaderFinishTime = ft;
        }
      }
    }
  }

  const rows = entries.map((entry, idx) => {
    const st = entry?.state || {};
    const rank = idx + 1;
    const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `${rank}º`;
    const finished = Boolean(st.finished);
    const finishTime = finished
      ? (typeof st.finishTime === 'number' ? st.finishTime : st.totalTime ?? null)
      : null;

    const timeLabel =
      finished && typeof finishTime === 'number' && Number.isFinite(finishTime)
        ? formatTimeFn(finishTime)
        : null;
    const gapLabel = finished ? formatFinishGap(finishTime, leaderFinishTime) : null;
    const lapNum = Math.min(st.lap ?? 1, st.totalLaps ?? 3);
    const statusLabel = finished ? timeLabel : `🏁 Em pista • V${lapNum}`;

    return {
      id: entry.id,
      rank,
      medal,
      name: entry.name,
      isPlayer: Boolean(entry.isPlayer),
      isPlayer2: Boolean(entry.isPlayer2),
      finished,
      finishTime,
      timeLabel,
      gapLabel,
      statusLabel,
    };
  });

  const totalCount = entries.length;
  return {
    rows,
    finishedCount,
    totalCount,
    allFinished: totalCount > 0 && finishedCount >= totalCount,
  };
}

/**
 * Pure helper computing post-race motorsport telemetry summary & earned trophies
 * for the podium broadcast overlay.
 */
export function computeRaceTelemetrySummary({
  topSpeedKmh = 0,
  takedownCount = 0,
  driftBoostCount = 0,
  rank = 1,
} = {}) {
  const topSpeed = Math.max(0, Math.round(Number(topSpeedKmh) || 0));
  const takedowns = Math.max(0, Math.floor(Number(takedownCount) || 0));
  const drifts = Math.max(0, Math.floor(Number(driftBoostCount) || 0));
  const awards = [];
  if (rank === 1) awards.push('🏆 Campeão da Etapa');
  else if (rank <= 3) awards.push('🥉 Pódio Garantido');
  if (topSpeed >= 255) awards.push('⚡ Demônio da Velocidade');
  if (drifts >= 4) awards.push('🔥 Rei do Drift');
  if (takedowns >= 1) awards.push(`💥 Takedowns x${takedowns}`);
  if (awards.length === 0) awards.push('🏁 Corrida Concluída');
  return {
    topSpeedKmh: topSpeed,
    topSpeedLabel: `${topSpeed} KM/H`,
    takedownCount: takedowns,
    driftBoostCount: drifts,
    awards,
  };
}
