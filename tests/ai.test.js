import test from 'node:test';
import assert from 'node:assert/strict';
import { SUNNY_VALLEY_TRACK, createTrack } from '../src/core/track.js';
import { createCarState } from '../src/core/physics.js';
import {
  createBotRacers,
  stepBotRacer,
  resolveCarCollisions,
  computeRaceStandings,
} from '../src/core/ai.js';

test('createBotRacers spawns 3 distinct rivals ahead on the starting grid', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const bots = createBotRacers(track);

  assert.equal(bots.length, 3);
  for (const bot of bots) {
    assert.ok(bot.progress > 0, 'bots should start slightly ahead of start line');
    assert.equal(bot.lap, 1);
  }
});

test('stepBotRacer advances rivals along track and respects difficulty presets', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track);

  const kidsBots = createBotRacers(track);
  const proBots = createBotRacers(track);

  for (let i = 0; i < 280; i++) {
    stepBotRacer(kidsBots[0], player, track, 1 / 60, 'kids');
    stepBotRacer(proBots[0], player, track, 1 / 60, 'pro');
  }

  assert.ok(kidsBots[0].speed > 20, 'kids bot should accelerate');
  assert.ok(proBots[0].speed > kidsBots[0].speed, 'pro bot should drive faster than kids bot');
});

test('computeRaceStandings ranks player accurately against bots', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track);
  const bots = createBotRacers(track);

  // At start line, player is behind all 3 bots (4th)
  let standings = computeRaceStandings(player, bots);
  assert.equal(standings.playerRank, 4);

  // Advance player to lap 2 -> should be 1st
  player.lap = 2;
  player.progress = 0.2;
  standings = computeRaceStandings(player, bots);
  assert.equal(standings.playerRank, 1);
  assert.equal(standings.entries[0].isPlayer, true);
});

test('resolveCarCollisions pushes overlapping cars apart smoothly', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track);
  const bots = createBotRacers(track);

  player.x = bots[0].x + 0.5;
  player.z = bots[0].z;
  player.speed = 35;

  const bumped = resolveCarCollisions(player, bots);
  assert.equal(bumped, true);
  assert.ok(player.x > bots[0].x + 0.5, 'player should be nudged away from bot');
  assert.ok(player.speed >= 10, 'bump should not stall player');
});
