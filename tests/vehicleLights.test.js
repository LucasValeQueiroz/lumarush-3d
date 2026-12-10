import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createVehicleLightsState,
  toggleLeftTurn,
  toggleRightTurn,
  toggleHazard,
  cycleHeadlights,
  stepVehicleLights,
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
