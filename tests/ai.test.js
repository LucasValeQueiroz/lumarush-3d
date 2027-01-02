import test from 'node:test';
import assert from 'node:assert/strict';
import { SUNNY_VALLEY_TRACK, createTrack } from '../src/core/track.js';
import { createCarState } from '../src/core/physics.js';
import {
  applySlipstreamDrafting,
  computeSlipstreamVisualState,
  computeRivalProximityArrows,
  computeAiPackOvertake,
  createBotRacers,
  stepBotRacer,
  resolveCarCollisions,
  resolvePlayerVsPlayerCollision,
  computeRaceStandings,
} from '../src/core/ai.js';

test('createBotRacers spawns 11 named friend rivals ahead on the starting grid (12-car grid)', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const bots = createBotRacers(track);
  const player = createCarState(track);

  assert.equal(bots.length, 11);
  const names = bots.map((b) => b.name);
  for (const expected of ['Marcelo', 'Igor', 'Vitor', 'Bernardo', 'Isac', 'Breno', 'Davi', 'João', 'Arthur', 'Henrique', 'Túlio']) {
    assert.ok(names.includes(expected), `roster should include ${expected}`);
  }
  assert.ok(player.progress > 0.9 && player.crossedStart === false, 'player must start before the start/finish line');
  for (const bot of bots) {
    assert.ok(bot.progress > player.progress && bot.progress < 1.0, 'bots should line up ahead of player but still before the start/finish line');
    assert.equal(bot.crossedStart, false);
    assert.equal(bot.lap, 1);
  }

  // Crossing the start/finish line at launch must mark crossedStart=true without prematurely incrementing lap
  for (let i = 0; i < 100; i++) {
    stepBotRacer(bots[0], player, track, 1 / 60, 'normal');
  }
  assert.equal(bots[0].crossedStart, true, 'lead bot should cross start/finish line cleanly on launch');
  assert.equal(bots[0].lap, 1, 'crossing start line at launch must stay on lap 1');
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

test('AI rivals anticipate sharp corners, trigger brake lights (bot.braking) and modulate corner speed', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track);
  const bots = createBotRacers(track);
  const bot = bots[0];
  bot.speed = 62;
  // Walk full lap at high entry speed to verify rival brakes before tight corners
  let sawBraking = false;
  for (let t = 0; t < 1.0; t += 0.02) {
    bot.progress = t;
    bot.speed = 62;
    bot.boostTimer = 0;
    bot.boostActive = false;
    bot.airborne = false;
    stepBotRacer(bot, player, track, 1 / 60, 'pro');
    if (bot.braking) sawBraking = true;
  }
  assert.ok(sawBraking, 'AI rival should engage bot.braking when approaching sharp Sunny Valley corners at high speed');
});

test('computeRaceStandings ranks player accurately against bots', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track);
  const bots = createBotRacers(track);

  // At start line, player (Lucas) is behind all 11 friends (12th)
  let standings = computeRaceStandings(player, bots);
  assert.equal(standings.playerRank, 12);

  // Advance player to lap 2 -> should be 1st
  player.lap = 2;
  player.progress = 0.2;
  standings = computeRaceStandings(player, bots);
  assert.equal(standings.playerRank, 1);
  assert.equal(standings.entries[0].isPlayer, true);
});

test('resolveCarCollisions pushes overlapping cars apart smoothly without wrecking when Nitro is off', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track);
  const bots = createBotRacers(track);

  player.x = bots[0].x + 0.5;
  player.z = bots[0].z;
  player.speed = 35;
  player.boostActive = false;

  const { bumped, takedowns } = resolveCarCollisions(player, bots, track);
  assert.equal(bumped, true);
  assert.equal(takedowns.length, 0);
  assert.equal(bots[0].wrecked, false);
  assert.ok(player.x > bots[0].x + 0.5, 'player should be nudged away from bot');
  assert.ok(player.speed >= 8, 'bump should not stall player');
});

test('hitting a rival while Nitro (boostActive) is active wrecks the rival and later realigns it on track', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track);
  const bots = createBotRacers(track);
  const targetBot = bots[0];

  player.x = targetBot.x + 0.4;
  player.z = targetBot.z;
  player.speed = 68;
  player.boostActive = true;
  player.boostTimer = 1.0;

  const { bumped, takedowns } = resolveCarCollisions(player, bots, track);
  assert.equal(bumped, true);
  assert.equal(takedowns.length, 1);
  assert.equal(takedowns[0].bot.id, targetBot.id);
  assert.equal(targetBot.wrecked, true, 'rival must be wrecked on Nitro Takedown');
  assert.ok(targetBot.wreckTimer > 1.0, 'rival should tumble for wreckTimer duration');
  assert.ok(player.boostTimer > 1.2, 'player should get Nitro Takedown boost extension');

  // Advance bot through wreck tumble (~1.8s) -> must realign cleanly onto track!
  for (let i = 0; i < 110; i++) {
    stepBotRacer(targetBot, player, track, 1 / 60, 'normal');
  }
  assert.equal(targetBot.wrecked, false, 'rival must realign after wreckTimer expires');
  assert.equal(targetBot.wreckSpinX, 0);
  assert.ok(targetBot.respawnBlink > 0, 'realigned rival should briefly blink invulnerable');
  assert.ok(targetBot.speed >= 10, 'realigned rival should resume racing smoothly');
});

test('2-player Split-Screen standings and P1 vs P2 elastic bump work cleanly', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const p1 = createCarState(track, { lateralOffset: -3 });
  const p2 = createCarState(track, { lateralOffset: 3 });
  const bots = createBotRacers(track);

  p2.lap = 2;
  p2.progress = 0.3;
  const standings = computeRaceStandings(p1, bots, p2);
  assert.equal(standings.player2Rank, 1);
  assert.equal(standings.entries.length, 13);

  p1.x = p2.x + 0.4;
  p1.z = p2.z;
  const bumped = resolvePlayerVsPlayerCollision(p1, p2);
  assert.equal(bumped, true);
  assert.ok(p1.x > p2.x + 0.4);
});

test('AI friend cars react to track Boost Pads (Nitro) and launch airborne off 3D Jump Ramps', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track);
  const bots = createBotRacers(track);

  // 1. Boost Pad reactivity
  const pad = track.boostPads[0];
  const padBot = bots[0];
  padBot.progress = (pad.t - 0.004 + 1) % 1;
  padBot.baseLane = pad.lateralOffset;
  padBot.currentLane = pad.lateralOffset;
  padBot.speed = 40;
  let triggeredBoost = false;
  for (let i = 0; i < 40; i++) {
    stepBotRacer(padBot, player, track, 1 / 60, 'normal');
    if (padBot.boostActive) {
      triggeredBoost = true;
      break;
    }
  }
  assert.equal(triggeredBoost, true, 'AI friend car should trigger Nitro boost when hitting a Boost Pad');

  // 2. 3D Jump Ramp airtime reactivity
  const ramp = track.jumpRamps[0];
  const jumpBot = bots[1];
  jumpBot.progress = (ramp.t - 0.008 + 1) % 1;
  jumpBot.baseLane = ramp.lateralOffset;
  jumpBot.currentLane = ramp.lateralOffset;
  jumpBot.speed = 55;
  let becameAirborne = false;
  let peakY = 0;
  for (let i = 0; i < 90; i++) {
    stepBotRacer(jumpBot, player, track, 1 / 60, 'normal');
    if (jumpBot.airborne) becameAirborne = true;
    if (jumpBot.y > peakY) peakY = jumpBot.y;
  }
  assert.equal(becameAirborne, true, 'AI friend car should launch airborne off 3D Jump Ramp');
  assert.ok(peakY > 3.5, `AI friend car should soar >3.5m high off ramp, got ${peakY.toFixed(2)}m`);
});

test('applySlipstreamDrafting builds aerodynamic draft behind a rival and boosts speed above maxSpeed', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track, { startT: 0.0 });
  const fx = Math.sin(player.heading);
  const fz = Math.cos(player.heading);
  player.speed = 62;
  player.vx = fx * 62;
  player.vz = fz * 62;

  const rival = {
    name: 'Marcelo',
    wrecked: false,
    x: player.x + fx * 12,
    z: player.z + fz * 12,
  };

  for (let i = 0; i < 45; i++) {
    applySlipstreamDrafting(player, [rival], 1 / 60);
  }
  assert.ok(player.slipstream > 0.5, `drafting behind rival must charge slipstream, got ${player.slipstream.toFixed(2)}`);
  assert.equal(player.slipstreamTarget, 'Marcelo');
  assert.ok(player.speed > 64.5, `slipstream must pull speed above normal maxSpeed (64), got ${player.speed.toFixed(2)}`);
});

test('applySlipstreamDrafting decays cleanly when no rival is ahead in the draft cone', () => {
  const track = createTrack(SUNNY_VALLEY_TRACK);
  const player = createCarState(track, { startT: 0.0 });
  player.speed = 50;
  player.slipstream = 0.8;
  player.slipstreamTarget = 'Igor';

  for (let i = 0; i < 50; i++) {
    applySlipstreamDrafting(player, [], 1 / 60);
  }
  assert.equal(player.slipstream, 0);
  assert.equal(player.slipstreamTarget, null);
});

test('computeSlipstreamVisualState activates draft pill above 20% and locks at 80%+', () => {
  const off = computeSlipstreamVisualState(0.12, 'Marcelo');
  assert.equal(off.active, false);
  assert.equal(off.locked, false);

  const building = computeSlipstreamVisualState(0.55, 'Igor');
  assert.equal(building.active, true);
  assert.equal(building.locked, false);
  assert.equal(building.pct, 55);
  assert.ok(building.label.includes('IGOR'));

  const locked = computeSlipstreamVisualState(0.92, 'Bernardo');
  assert.equal(locked.active, true);
  assert.equal(locked.locked, true);
  assert.ok(locked.label.includes('BERNARDO'));
  assert.ok(locked.vignetteOpacity >= 0.6);
});

test('computeRivalProximityArrows flags amber/red blind-spot alerts on left and right sides accurately', () => {
  const player = { x: 0, z: 0, heading: 0 };
  // Heading 0 -> +X is left, -X is right
  const leftClose = { x: 3.1, z: -1.0, wrecked: false };
  const rightFar = { x: -5.4, z: -6.0, wrecked: false };
  const res = computeRivalProximityArrows(player, [leftClose, rightFar]);
  assert.equal(res.left, 2, 'wheel-to-wheel rival on left must trigger red level 2');
  assert.equal(res.right, 1, 'nearby blind-spot rival on right must trigger amber level 1');

  assert.deepEqual(computeRivalProximityArrows(player, [{ x: 18, z: 0, wrecked: false }]), {
    left: 0,
    right: 0,
  });
});

test('computeAiPackOvertake grants slipstream tow and pulls out cleanly to the open side', () => {
  const track = { totalLength: 2000, halfWidth: 11 };
  const bot = { progress: 0.20, currentLane: 4.0, speed: 52, wrecked: false };
  const slowerAhead = { progress: 0.20 + 10 / 2000, currentLane: 4.2, speed: 46, wrecked: false };
  const res = computeAiPackOvertake(bot, [bot, slowerAhead], track);
  assert.ok(res.slipstreamMult > 1.02, 'rival drafting 10m behind must gain slipstream speed');
  assert.ok(res.overtakeOffset < -2.0, 'when rival ahead is on +4.2m right side, pull-out must choose cleaner left (-X) lane');

  const clear = computeAiPackOvertake(bot, [bot], track);
  assert.deepEqual(clear, { slipstreamMult: 1.0, overtakeOffset: 0 });
});
