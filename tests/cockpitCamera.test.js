import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCockpitShakeAmplitude } from '../src/core/renderMath.js';

test('computeCockpitShakeAmplitude strictly clamps 1st-person cockpit shake <= 2.4cm even on heavy guardrail smash', () => {
  const maxTraumaCockpit = computeCockpitShakeAmplitude(true, true, 1.0, 1.5);
  assert.ok(maxTraumaCockpit > 0, 'Expected subtle tactile cockpit feedback');
  assert.ok(maxTraumaCockpit <= 0.024, `Cockpit shake too large (${maxTraumaCockpit}m) — risks clipping roof/dash!`);

  const boostCockpit = computeCockpitShakeAmplitude(true, true, 0, 0);
  assert.ok(boostCockpit < 0.005, `Boost micro-shake should be subtle in cockpit (got ${boostCockpit})`);

  const chaseTrauma = computeCockpitShakeAmplitude(false, true, 1.0, 1.2);
  assert.ok(chaseTrauma > 0.5, 'Chase camera preserves dramatic Burnout impact punch');
});
