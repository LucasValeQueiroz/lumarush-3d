import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createVehicleLightsState,
  toggleLeftTurn,
  toggleRightTurn,
  toggleHazard,
  cycleHeadlights,
  stepVehicleLights,
  computeEnvironmentLightRig,
} from '../src/core/vehicleLights.js';

test('turn signals blink at 1.5Hz, emit mechanical tick/tock relay events, and auto-cancel after turn', () => {
  const lights = createVehicleLightsState();
  toggleLeftTurn(lights);
  assert.equal(lights.turnSignal, -1);

  const first = stepVehicleLights(lights, { dt: 0.05, steerInput: 0 });
  assert.equal(first.leftBlink, true, 'left blinker lights immediately on activation');
  assert.equal(first.rightBlink, false);
  assert.equal(first.relayTick, 'tick');

  // Advance past half-period (~0.35s) -> should turn off and emit 'tock'
  let sawTock = false;
  for (let i = 0; i < 10; i++) {
    const snap = stepVehicleLights(lights, { dt: 0.05, steerInput: 0 });
    if (snap.relayTick === 'tock') {
      sawTock = true;
      assert.equal(snap.leftBlink, false);
      break;
    }
  }
  assert.equal(sawTock, true, 'flasher must emit mechanical tock on off-transition');

  // Steer left (steerInput > 0.35) then straighten -> auto-cancel!
  stepVehicleLights(lights, { dt: 0.05, steerInput: 0.7 });
  assert.equal(lights.armedAutoCancel, true);
  const afterStraight = stepVehicleLights(lights, { dt: 0.05, steerInput: 0.02 });
  assert.equal(lights.turnSignal, 0, 'left turn signal must auto-cancel after completing left turn');
  assert.equal(afterStraight.leftBlink, false);
});

test('hazard lights blink both sides together and override single turn signals', () => {
  const lights = createVehicleLightsState();
  toggleRightTurn(lights);
  assert.equal(lights.turnSignal, 1);

  toggleHazard(lights);
  assert.equal(lights.hazard, true);
  assert.equal(lights.turnSignal, 0);

  const snap = stepVehicleLights(lights, { dt: 0.05 });
  assert.equal(snap.leftBlink, true);
  assert.equal(snap.rightBlink, true);
});

test('headlight cycling supports auto (weather-reactive), low beam, high beam, and off', () => {
  const lights = createVehicleLightsState();
  assert.equal(stepVehicleLights(lights, { weatherId: 'sunny' }).headlightLevel, 0);
  assert.equal(stepVehicleLights(lights, { weatherId: 'rain' }).headlightLevel, 1);
  assert.equal(stepVehicleLights(lights, { weatherId: 'sunset' }).headlightLevel, 1);

  assert.equal(cycleHeadlights(lights), 'low');
  assert.equal(stepVehicleLights(lights, { weatherId: 'sunny' }).headlightLevel, 1);

  assert.equal(cycleHeadlights(lights), 'high');
  assert.equal(stepVehicleLights(lights, { weatherId: 'sunny' }).headlightLevel, 2);

  assert.equal(cycleHeadlights(lights), 'off');
  assert.equal(stepVehicleLights(lights, { weatherId: 'rain' }).headlightLevel, 0);
});

test('computeEnvironmentLightRig scales real SpotLight/PointLight intensity for headlights, brake, reverse, and amber turn spill', () => {
  const lights = createVehicleLightsState();
  cycleHeadlights(lights); // low
  cycleHeadlights(lights); // high
  toggleLeftTurn(lights);

  const highSnap = stepVehicleLights(lights, { dt: 0.05, weatherId: 'rain', hardBraking: true });
  const rig = computeEnvironmentLightRig(highSnap, { weatherId: 'rain', enabled: true });

  assert.equal(rig.headlights.active, true);
  assert.ok(rig.headlights.intensity > 180 && rig.headlights.distance >= 120, 'high beam must project long bright SpotLight');
  assert.equal(rig.rear.active, true);
  assert.equal(rig.rear.color, '#ff0e24');
  assert.equal(rig.blinker.active, true);
  assert.equal(rig.blinker.color, '#ff9500');
  assert.ok(rig.blinker.offsetX > 0, 'left blinker light spill must sit on driver left (+X)');

  // Reversing turns rear spill pure white
  const revSnap = stepVehicleLights(lights, { dt: 0.05, weatherId: 'rain', reversing: true });
  const revRig = computeEnvironmentLightRig(revSnap, { weatherId: 'rain', enabled: true });
  assert.equal(revRig.rear.color, '#ffffff');

  // Disabled preset (Potato/Low) zeroes all dynamic environment lights
  const offRig = computeEnvironmentLightRig(highSnap, { weatherId: 'rain', enabled: false });
  assert.equal(offRig.headlights.active, false);
  assert.equal(offRig.rear.active, false);
  assert.equal(offRig.blinker.active, false);
});
