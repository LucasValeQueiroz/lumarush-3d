import test from 'node:test';
import assert from 'node:assert/strict';

import { SUNNY_VALLEY_TRACK, createTrack, projectOntoTrack } from '../src/core/track.js';
import { createCarState, stepCarPhysics, DEFAULT_CAR_CONFIG } from '../src/core/physics.js';
import { createBotRacers, stepBotRacer, computeRaceStandings } from '../src/core/ai.js';
import {
  computeAutopilotInput,
  formatFinishGap,
  buildLiveScoreboardRows,
  computeRaceTelemetrySummary,
} from '../src/core/autopilot.js';

function formatTime(seconds) {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const tenths = Math.floor((s * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

test('computeAutopilotInput drives a finished player car smoothly around the track while locking finishTime', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const car = createCarState(track, { startT: 0.05 });
  car.finished = true;
  car.totalTime = 66.6;
  car.finishTime = 66.6;
  car.speed = 40;

  const startX = car.x;
  const startZ = car.z;

  // Simulate 4 seconds of live post-finish autopilot driving at 60Hz
  for (let i = 0; i < 240; i++) {
    const apInput = computeAutopilotInput(car, track, { maxSpeed: DEFAULT_CAR_CONFIG.maxSpeed });
    assert.equal(apInput.autopilot, true);
    assert.equal(apInput.drift, false);
    stepCarPhysics(car, apInput, track, 1 / 60, DEFAULT_CAR_CONFIG);
  }

  const movedDist = Math.hypot(car.x - startX, car.z - startZ);
  assert.ok(movedDist > 40, `Expected autopilot car to keep cruising smoothly, moved ${movedDist.toFixed(1)}m`);
  assert.ok(car.speed > 15 && car.speed < DEFAULT_CAR_CONFIG.maxSpeed, `Expected controlled cruise speed, got ${car.speed.toFixed(1)}`);
  assert.equal(car.finishTime, 66.6, 'finishTime must stay locked after crossing the finish line');
  assert.equal(car.totalTime, 66.6, 'totalTime must stay locked after crossing the finish line');

  const proj = projectOntoTrack(track, car.x, car.z, car.trackIndex);
  assert.ok(Math.abs(proj.lateralOffset) < track.roadWidth * 0.55, `Autopilot car should stay on track, offset=${proj.lateralOffset.toFixed(2)}`);
});

test('buildLiveScoreboardRows shows exact finish times, leader badge, gaps and live on-track status as bots finish', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track, { startT: 0.02 });
  player.finished = true;
  player.totalTime = 66.6;
  player.finishTime = 66.6;
  player.lap = 3;

  const bots = createBotRacers(track).slice(0, 3);
  // Bot 0 finished 1.8s behind player
  bots[0].finished = true;
  bots[0].finishTime = 68.4;
  bots[0].totalTime = 68.4;
  bots[0].lap = 3;
  // Bot 1 is about to cross the finish line on lap 3
  bots[1].finished = false;
  bots[1].crossedStart = true;
  bots[1].lap = 3;
  bots[1].progress = 0.96;
  bots[1].totalTime = 69.0;
  bots[1].speed = 45;
  // Bot 2 is still on lap 2
  bots[2].finished = false;
  bots[2].crossedStart = true;
  bots[2].lap = 2;
  bots[2].progress = 0.72;
  bots[2].totalTime = 69.0;

  const standingsBefore = computeRaceStandings(player, bots, null, 'Lucas');
  const boardBefore = buildLiveScoreboardRows(standingsBefore.entries, formatTime);

  assert.equal(boardBefore.totalCount, 4);
  assert.equal(boardBefore.finishedCount, 2);
  assert.equal(boardBefore.allFinished, false);

  assert.equal(boardBefore.rows[0].isPlayer, true);
  assert.equal(boardBefore.rows[0].timeLabel, '01:06.6');
  assert.equal(boardBefore.rows[0].gapLabel, '🏆 Líder');

  assert.equal(boardBefore.rows[1].finished, true);
  assert.equal(boardBefore.rows[1].timeLabel, '01:08.4');
  assert.equal(boardBefore.rows[1].gapLabel, '+1.8s');

  assert.equal(boardBefore.rows[2].finished, false);
  assert.match(boardBefore.rows[2].statusLabel, /Em pista • V3/);

  // Advance Bot 1 across the finish line live without pausing the race
  for (let i = 0; i < 120 && !bots[1].finished; i++) {
    stepBotRacer(bots[1], player, track, 1 / 60, 'medium');
  }
  assert.equal(bots[1].finished, true, 'Bot 1 should cross the finish line while race remains live');
  assert.ok(typeof bots[1].finishTime === 'number' && bots[1].finishTime > 69.0);

  const standingsAfter = computeRaceStandings(player, bots, null, 'Lucas');
  const boardAfter = buildLiveScoreboardRows(standingsAfter.entries, formatTime);
  assert.equal(boardAfter.finishedCount, 3);
  assert.equal(boardAfter.rows[2].finished, true);
  assert.ok(boardAfter.rows[2].timeLabel.startsWith('01:'));
  assert.ok(boardAfter.rows[2].gapLabel.startsWith('+'));
});

test('formatFinishGap formats leader and positive deltas accurately', () => {
  assert.equal(formatFinishGap(60.0, 60.0), '🏆 Líder');
  assert.equal(formatFinishGap(60.02, 60.0), '🏆 Líder');
  assert.equal(formatFinishGap(62.45, 60.0), '+2.5s');
});

test('computeRaceTelemetrySummary builds top speed, takedown, drift, and trophy awards cleanly', () => {
  const s = computeRaceTelemetrySummary({
    topSpeedKmh: 268.4,
    takedownCount: 2,
    driftBoostCount: 5,
    rank: 1,
  });
  assert.equal(s.topSpeedLabel, '268 KM/H');
  assert.equal(s.takedownCount, 2);
  assert.equal(s.driftBoostCount, 5);
  assert.ok(s.awards.includes('🏆 Campeão da Etapa'));
  assert.ok(s.awards.includes('⚡ Demônio da Velocidade'));
  assert.ok(s.awards.includes('🔥 Rei do Drift'));
  assert.ok(s.awards.includes('💥 Takedowns x2'));
});
