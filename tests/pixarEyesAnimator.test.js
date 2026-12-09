import test from 'node:test';
import assert from 'node:assert/strict';
import { createPixarEyesController } from '../src/render/pixarEyesAnimator.js';

test('Pixar eyes blink naturally over time and reopen cleanly', () => {
  const ctrl = createPixarEyesController(2);
  let sawBlinkPeak = false;
  let reopenedAfterBlink = false;

  for (let i = 0; i < 360; i++) {
    const st = ctrl.step(1 / 60, { speed: 10, steerAngle: 0 });
    if (st.blink > 0.75) sawBlinkPeak = true;
    if (sawBlinkPeak && st.blink === 0) {
      reopenedAfterBlink = true;
      break;
    }
  }

  assert.equal(sawBlinkPeak, true, 'eyes should blink periodically');
  assert.equal(reopenedAfterBlink, true, 'eyes should smoothly reopen after blinking');
});

test('Pixar eyes track steering direction left and right into turns', () => {
  const ctrl = createPixarEyesController(1);

  // Steer RIGHT (negative steerAngle) -> lookX should become positive (right side of windshield)
  let rightState;
  for (let i = 0; i < 35; i++) {
    rightState = ctrl.step(1 / 60, { speed: 40, steerAngle: -0.45 });
  }
  assert.ok(rightState.lookX > 0.5, `expected eyes looking right (>0.5), got ${rightState.lookX}`);

  // Steer LEFT (positive steerAngle) -> lookX should become negative (left side of windshield)
  let leftState;
  for (let i = 0; i < 45; i++) {
    leftState = ctrl.step(1 / 60, { speed: 40, steerAngle: 0.45 });
  }
  assert.ok(leftState.lookX < -0.5, `expected eyes looking left (<-0.5), got ${leftState.lookX}`);
});

test('Pixar eyes open wider and dilate pupils when accelerating and activating Nitro boost', () => {
  const ctrl = createPixarEyesController(3);
  let idleState;
  for (let i = 0; i < 20; i++) {
    idleState = ctrl.step(1 / 60, { speed: 0, steerAngle: 0, boostActive: false });
  }

  let boostState;
  for (let i = 0; i < 40; i++) {
    boostState = ctrl.step(1 / 60, { speed: 72, steerAngle: 0, boostActive: true });
  }

  assert.ok(boostState.openness > idleState.openness + 0.2, 'eyelids should open significantly wider on Nitro');
  assert.ok(boostState.pupilScale > 1.25, `pupils should dilate on Nitro (>1.25), got ${boostState.pupilScale}`);
});
