import test from 'node:test';
import assert from 'node:assert/strict';
import { solveTwoBoneElbow } from '../src/core/armIk.js';

test('solveTwoBoneElbow preserves exact upperArm and foreArm bone lengths and bends toward pole hint', () => {
  const S = { x: 0.2, y: 0.7, z: -0.1 };
  const T = { x: 0.16, y: 0.78, z: 0.35 };
  const P = { x: 0.45, y: 0.35, z: 0.05 }; // elbow downward & outward
  const L1 = 0.29;
  const L2 = 0.27;

  const E = solveTwoBoneElbow(S, T, P, L1, L2);
  const distSE = Math.hypot(E.x - S.x, E.y - S.y, E.z - S.z);
  const distET = Math.hypot(T.x - E.x, T.y - E.y, T.z - E.z);

  assert.ok(Math.abs(distSE - L1) < 1e-4, `upper arm length preserved (${distSE.toFixed(5)} vs ${L1})`);
  assert.ok(Math.abs(distET - L2) < 1e-4, `forearm length preserved (${distET.toFixed(5)} vs ${L2})`);
  assert.ok(E.y < S.y, 'elbow must bend downward toward pole hint (never flying up into gauges)');
  assert.ok(E.x > S.x, 'left elbow must bend outward toward pole hint');
});
