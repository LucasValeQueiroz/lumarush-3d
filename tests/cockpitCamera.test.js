import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCockpitShakeAmplitude,
  computeChaseDynamicFov,
  clampPhotoCameraLens,
} from '../src/core/renderMath.js';

test('computeCockpitShakeAmplitude strictly clamps 1st-person cockpit shake <= 2.4cm even on heavy guardrail smash', () => {
  const maxTraumaCockpit = computeCockpitShakeAmplitude(true, true, 1.0, 1.5);
  assert.ok(maxTraumaCockpit > 0, 'Expected subtle tactile cockpit feedback');
  assert.ok(maxTraumaCockpit <= 0.024, `Cockpit shake too large (${maxTraumaCockpit}m) — risks clipping roof/dash!`);

  const boostCockpit = computeCockpitShakeAmplitude(true, true, 0, 0);
  assert.ok(boostCockpit < 0.005, `Boost micro-shake should be subtle in cockpit (got ${boostCockpit})`);

  const chaseTrauma = computeCockpitShakeAmplitude(false, true, 1.0, 1.2);
  assert.ok(chaseTrauma > 0.5, 'Chase camera preserves dramatic Burnout impact punch');
});

test('computeChaseDynamicFov expands on speed/Nitro/Slipstream and compresses on hard braking', () => {
  const cruise = computeChaseDynamicFov({ mode: 'CHASE', speedRatio: 0.8 });
  const slip = computeChaseDynamicFov({ mode: 'CHASE', speedRatio: 0.8, slipstream: 0.9 });
  const nitro = computeChaseDynamicFov({ mode: 'CHASE', speedRatio: 1.0, boostActive: true });
  const brake = computeChaseDynamicFov({ mode: 'CHASE', speedRatio: 0.8, hardBraking: true });
  assert.ok(slip > cruise, 'Slipstream must widen FOV for wind-tunnel sensation');
  assert.ok(nitro > slip, 'Nitro boost must surge FOV beyond slipstream');
  assert.ok(brake < cruise, 'Hard braking must subtly compress FOV for forward weight dive');
});

test('clampPhotoCameraLens clamps telephoto FOV, Dutch roll tilt, and macro zoom distance cleanly', () => {
  assert.deepEqual(clampPhotoCameraLens({ fov: 12, rollDeg: 45, distance: 1.0 }), {
    fov: 28,
    rollDeg: 22,
    distance: 3.8,
  });
  assert.deepEqual(clampPhotoCameraLens({ fov: 95, rollDeg: -40, distance: 35 }), {
    fov: 78,
    rollDeg: -22,
    distance: 19.0,
  });
});
