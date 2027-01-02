import test from 'node:test';
import assert from 'node:assert/strict';
import { computeWindshieldDropStreak } from '../src/render/windshieldRain.js';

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
