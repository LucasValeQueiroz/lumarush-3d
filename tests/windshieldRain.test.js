import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWindshieldDropStreak, computeWiperSweepRate } from '../src/render/windshieldRain.js';

test('computeWindshieldDropStreak disables overlay in dry weather or 3rd-person and reverses streaks upward at speed', () => {
  const dry = computeWindshieldDropStreak({ speedRatio: 0.9, isCockpit: true, rainIntensity: 0 });
  assert.equal(dry.active, false);
  assert.equal(dry.dropCount, 0);

  const thirdPerson = computeWindshieldDropStreak({ speedRatio: 0.9, isCockpit: false, rainIntensity: 1 });
  assert.equal(thirdPerson.active, false);

  const slowRain = computeWindshieldDropStreak({ speedRatio: 0.05, isCockpit: true, rainIntensity: 0.9 });
  assert.equal(slowRain.active, true);
  assert.ok(slowRain.vyNormalized > 0, 'stationary/slow drops should roll downward');

  const fastRain = computeWindshieldDropStreak({ speedRatio: 0.95, isCockpit: true, rainIntensity: 1.0 });
  assert.equal(fastRain.active, true);
  assert.ok(fastRain.vyNormalized < -0.5, 'high-speed wind must streak raindrops upward across windshield');
  assert.ok(fastRain.streakPx > slowRain.streakPx * 2, 'fast streaks must elongate with speed');
});

test('computeWiperSweepRate scales smoothly from drizzle to high-speed rainstorm', () => {
  assert.equal(computeWiperSweepRate({ rainIntensity: 0, speedRatio: 0.8 }), 0);
  const drizzle = computeWiperSweepRate({ rainIntensity: 0.25, speedRatio: 0.1 });
  const storm = computeWiperSweepRate({ rainIntensity: 1.0, speedRatio: 1.0 });
  assert.ok(drizzle >= 3.0 && drizzle < 4.0);
  assert.ok(storm > drizzle + 2.0, 'storm at speed must sweep significantly faster than slow drizzle');
});
