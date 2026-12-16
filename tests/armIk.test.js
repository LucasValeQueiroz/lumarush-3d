import test from 'node:test';
import assert from 'node:assert/strict';
import {
  solveTwoBoneElbow,
  computeGearShiftBlend,
  computeShiftLightState,
  computeContinuousRimTangent,
  computeSolidRimWristTarget,
} from '../src/core/armIk.js';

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

test('computeGearShiftBlend smoothly reaches to shifter, throws lever, and returns to wheel', () => {
  const idle = computeGearShiftBlend(0, 0.46, 1);
  assert.equal(idle.handBlend, 0);
  assert.equal(idle.leverPitch, 0);

  const reaching = computeGearShiftBlend(0.46 * 0.86, 0.46, 1); // u = 0.14
  assert.ok(reaching.handBlend > 0.3 && reaching.handBlend < 0.7);

  const holdingUpshift = computeGearShiftBlend(0.46 * 0.5, 0.46, 1); // u = 0.50
  assert.equal(holdingUpshift.handBlend, 1);
  assert.ok(holdingUpshift.leverPitch > 0.2, 'upshift throws lever forward (+pitch)');

  const holdingDownshift = computeGearShiftBlend(0.46 * 0.5, 0.46, -1);
  assert.equal(holdingDownshift.handBlend, 1);
  assert.ok(holdingDownshift.leverPitch < -0.2, 'downshift throws lever backward (-pitch)');

  const returning = computeGearShiftBlend(0.46 * 0.15, 0.46, 1); // u = 0.85
  assert.ok(returning.handBlend > 0.1 && returning.handBlend < 0.6);
});

test('computeShiftLightState climbs 0..9 LEDs with RPM and flashes at redline', () => {
  assert.equal(computeShiftLightState(0.35, 0).litCount, 0);
  const mid = computeShiftLightState(0.72, 0);
  assert.ok(mid.litCount >= 4 && mid.litCount <= 6 && !mid.redline);
  const redOn = computeShiftLightState(0.95, 0.0);
  const redOff = computeShiftLightState(0.95, 0.08);
  assert.equal(redOn.redline, true);
  assert.equal(redOn.litCount, 9);
  assert.equal(redOff.litCount, 0);
});

test('computeContinuousRimTangent stays continuous past ±90° steering lock without 180° hand flips', () => {
  const fwd = { x: 0, y: 0, z: 1 };
  // Straight ahead: Left (+X) and Right (-X) both have upward (+Y) tangent
  const tLeft0 = computeContinuousRimTangent(fwd, { x: 1, y: 0, z: 0 }, 1);
  const tRight0 = computeContinuousRimTangent(fwd, { x: -1, y: 0, z: 0 }, -1);
  assert.ok(tLeft0.y > 0.99 && tRight0.y > 0.99);

  // Sweep left hand from 85° to 105° past top dead center: dot product between adjacent steps must stay > 0.9!
  const rad85 = { x: Math.cos(1.48), y: Math.sin(1.48), z: 0 };
  const rad105 = { x: Math.cos(1.83), y: Math.sin(1.83), z: 0 };
  const t85 = computeContinuousRimTangent(fwd, rad85, 1);
  const t105 = computeContinuousRimTangent(fwd, rad105, 1);
  const dot = t85.x * t105.x + t85.y * t105.y + t85.z * t105.z;
  assert.ok(dot > 0.9, `Expected continuous tangent across 90° (dot=${dot.toFixed(3)}, no 180° flip)`);
});

test('computeSolidRimWristTarget keeps wrist strictly outside steering rim radius across -110°..+110° turns', () => {
  const center = { x: 0.34, y: 0.78, z: 0.35 };
  const rimRadius = 0.175;
  for (const deg of [-110, -90, -45, 0, 45, 90, 110]) {
    const rad = (deg * Math.PI) / 180;
    const grip = {
      x: center.x + Math.cos(rad) * rimRadius,
      y: center.y + Math.sin(rad) * rimRadius,
      z: center.z,
    };
    const wrist = computeSolidRimWristTarget(center, grip, 0.054, 0.072, 0.008);
    const wristRadialDist = Math.hypot(wrist.x - center.x, wrist.y - center.y);
    assert.ok(
      wristRadialDist > rimRadius + 0.04,
      `Expected wrist strictly outside rim at ${deg}° (got ${wristRadialDist.toFixed(3)} vs rim ${rimRadius})`,
    );
    assert.ok(wrist.z < grip.z - 0.06, 'Expected wrist cleanly behind rim plane toward driver');
  }
});
