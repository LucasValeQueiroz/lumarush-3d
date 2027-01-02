import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCockpitShakeAmplitude,
  computeChaseDynamicFov,
  clampPhotoCameraLens,
  computeSurfaceCameraRumble,
  computeWeatherRimAtmosphere,
  computeRivalDetailLod,
} from '../src/core/renderMath.js';
import { HAPTIC_PATTERNS } from '../src/input/mobileControls.js';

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

test('computeSurfaceCameraRumble vibrates on FIA curbs/grass and stays silent airborne or stopped', () => {
  assert.equal(computeSurfaceCameraRumble({ onCurb: true, airborne: true, speedRatio: 0.9, shakeTime: 0.5 }), 0);
  assert.equal(computeSurfaceCameraRumble({ onCurb: false, offTrack: false, speedRatio: 0.9, shakeTime: 0.5 }), 0);
  const chaseCurb = Math.abs(computeSurfaceCameraRumble({ onCurb: true, speedRatio: 0.8, shakeTime: Math.PI / (2 * 76), isCockpit: false }));
  const cockpitCurb = Math.abs(computeSurfaceCameraRumble({ onCurb: true, speedRatio: 0.8, shakeTime: Math.PI / (2 * 76), isCockpit: true }));
  assert.ok(chaseCurb > cockpitCurb && cockpitCurb > 0 && cockpitCurb <= 0.012);
  assert.equal(HAPTIC_PATTERNS.curb, 8);
});

test('computeWeatherRimAtmosphere shifts rim lighting for Golden-Hour sunset and Alpine rain', () => {
  const sunny = computeWeatherRimAtmosphere('sunny', 0.5, 0);
  const sunset = computeWeatherRimAtmosphere('sunset', 0.5, 1);
  const rain = computeWeatherRimAtmosphere('rain', 0.5, 0);
  assert.equal(sunny.color, '#93c5fd');
  assert.equal(sunset.color, '#fb923c');
  assert.ok(sunset.intensity > sunny.intensity && sunset.shaftBaseOpacity > 0);
  assert.equal(rain.color, '#7dd3fc');
  assert.ok(rain.intensity < sunny.intensity);
});

test('computeRivalDetailLod preserves full hero detail up close and sheds invisible interior/shadow draw calls far away', () => {
  const closeMob = computeRivalDetailLod(20 * 20, true);
  assert.deepEqual(closeMob, { visible: true, showCabin: true, castShadow: true, animateWheels: true });

  const midMob = computeRivalDetailLod(60 * 60, true);
  assert.equal(midMob.visible, true);
  assert.equal(midMob.showCabin, false, 'interior cabin should cull past 42m on mobile');
  assert.equal(midMob.castShadow, true);

  const farMob = computeRivalDetailLod(240 * 240, true);
  assert.equal(farMob.visible, false);

  const farDesk = computeRivalDetailLod(240 * 240, false);
  assert.equal(farDesk.visible, true, 'desktop rivals stay visible across the valley');
  assert.equal(farDesk.showCabin, false);
});
